const jwt = require('jsonwebtoken');

const User = require('../models/User');
const Device = require('../models/Device');
const LoginAttempt = require('../models/LoginAttempt');
const WhatsappRequest = require('../models/WhatsappRequest');

const { calculateRiskScore } = require('../utils/riskEngine');
const { sendWhatsAppApproval } = require('../utils/whatsapp');
const { sendSMSCode } = require('../utils/sms');
const { generateOtp6, hashOtp, maskPhone } = require('./otpService');

function getClientIp(req) {
  return req.headers['x-forwarded-for']?.split(',')[0] || req.ip;
}

async function issueJwtForUser(user) {
  const token = jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d'
  });
  return token;
}

async function startTwoFactorSession({
  user,
  email,
  fingerprint,
  userAgent,
  ipAddress,
  refererUrl
}) {
  // Known devices & recent attempts
  const knownDevices = await Device.find({ userId: user._id });
  const recentAttempts = await LoginAttempt.find({ userId: user._id }).sort({ timestamp: -1 }).limit(10);

  // Risk engine
  const { score, flags, ipInfo, requiresWhatsApp } = await calculateRiskScore({
    user, fingerprint, ipAddress, userAgent, knownDevices, recentAttempts, refererUrl
  });

  const location = ipInfo ? {
    city: ipInfo.city, region: ipInfo.region, country: ipInfo.country,
    lat: ipInfo.lat, lon: ipInfo.lon
  } : null;

  // Low risk or 2FA not required: approve directly
  if (!(requiresWhatsApp && user.twoFactorRequired)) {
    await Device.findOneAndUpdate(
      { userId: user._id, fingerprint },
      { userId: user._id, fingerprint, userAgent, trusted: true, lastSeen: new Date() },
      { upsert: true }
    );

    await LoginAttempt.create({
      userId: user._id, email, ipAddress, userAgent, fingerprint,
      location, riskScore: score, riskFlags: flags, status: 'approved'
    });

    user.lastLogin = new Date();
    await user.save();

    const token = await issueJwtForUser(user);
    return {
      kind: 'approved',
      token,
      user: { id: user._id, name: user.name, email: user.email, role: user.role }
    };
  }

  // 2FA required: create verification session
  const deviceLabel = `${userAgent?.split('(')[1]?.split(')')[0] || 'Unknown'} - ${ipAddress}`;
  await Device.findOneAndUpdate(
    { userId: user._id, fingerprint },
    { userId: user._id, fingerprint, userAgent, label: deviceLabel, lastSeen: new Date() },
    { upsert: true, new: true }
  );

  const session = await WhatsappRequest.create({
    userId: user._id,
    phone: user.phone,
    ipAddress,
    deviceLabel,
    location,
    channel: 'both'
  });

  const attempt = await LoginAttempt.create({
    userId: user._id, email, ipAddress, userAgent, fingerprint,
    location, riskScore: score, riskFlags: flags,
    status: 'pending_mfa',
    whatsappRequestId: session._id
  });

  session.loginAttemptId = attempt._id;
  await session.save();

  // Try WhatsApp first
  const waResult = await sendWhatsAppApproval({
    to: user.phone,
    sessionId: session.sessionId,
    ipAddress,
    deviceLabel,
    location
  });

  if (waResult.success) {
    session.messageSid = waResult.messageSid;
    await session.save();
  } else {
    await LoginAttempt.findByIdAndUpdate(attempt._id, { status: 'blocked' });
    return {
      kind: 'error',
      httpStatus: 502,
      error: 'WhatsApp delivery failed. Please try again.',
      details: { twilioCode: waResult.errorCode || null }
    };
  }

  // BOTH required: send SMS OTP too
  const otp = generateOtp6();
  const now = new Date();
  const otpExpiresAt = new Date(Date.now() + 5 * 60 * 1000);

  session.otpCode = hashOtp(otp);
  session.otpExpiresAt = otpExpiresAt;
  session.otpAttempts = 0;
  session.otpLastSentAt = now;
  session.otpSendCount = (session.otpSendCount || 0) + 1;
  await session.save();

  const smsResult = await sendSMSCode(user.phone, otp);
  if (!smsResult.success) {
    await LoginAttempt.findByIdAndUpdate(attempt._id, { status: 'blocked' });
    return {
      kind: 'error',
      httpStatus: 502,
      error: 'SMS OTP delivery failed. Please try again.',
      details: { twilioCode: smsResult.errorCode || null }
    };
  }

  return {
    kind: 'verification',
    requiresVerification: true,
    channel: 'both',
    channels: ['whatsapp', 'sms'],
    sessionId: session.sessionId,
    maskedPhone: maskPhone(user.phone),
    expiresInSeconds: Math.max(0, Math.floor((otpExpiresAt.getTime() - Date.now()) / 1000)),
    riskScore: score,
    riskFlags: flags,
    // backward-compat for older frontend checks
    requiresWhatsApp: true
  };
}

async function loginWithPassword(req) {
  const { email, password, fingerprint, userAgent } = req.body;
  const ipAddress = getClientIp(req);
  const refererUrl = req.headers['referer'];

  // Find user
  const user = await User.findOne({ email });
  if (!user || !user.isActive) {
    await LoginAttempt.create({ email, ipAddress, userAgent, fingerprint, status: 'failed' });
    return { kind: 'error', httpStatus: 401, error: 'Invalid credentials' };
  }

  const isValid = await user.comparePassword(password);
  if (!isValid) {
    await LoginAttempt.create({ email, userId: user._id, ipAddress, userAgent, fingerprint, status: 'failed' });
    return { kind: 'error', httpStatus: 401, error: 'Invalid credentials' };
  }

  return await startTwoFactorSession({
    user,
    email,
    fingerprint,
    userAgent,
    ipAddress,
    refererUrl
  });
}

async function verifySmsOtp({ sessionId, otp, fingerprint }) {
  const session = await WhatsappRequest.findOne({ sessionId });
  if (!session) return { kind: 'error', httpStatus: 404, error: 'Session not found' };

  // In BOTH mode, WhatsApp approval sets status=approved while SMS may still be pending.
  // Only block verification for terminal session states.
  if (session.status === 'rejected') {
    return { kind: 'error', httpStatus: 409, error: 'Session rejected' };
  }
  if (session.status === 'expired') {
    return { kind: 'error', httpStatus: 410, error: 'Session expired. Please log in again.' };
  }
  if (session.smsVerifiedAt) {
    return { kind: 'error', httpStatus: 409, error: 'SMS already verified for this session' };
  }

  if (!session.otpCode || !session.otpExpiresAt) {
    return { kind: 'error', httpStatus: 400, error: 'SMS verification not available for this session' };
  }

  if (new Date() > session.otpExpiresAt) {
    session.status = 'expired';
    await session.save();
    if (session.loginAttemptId) {
      await LoginAttempt.findByIdAndUpdate(session.loginAttemptId, { status: 'blocked' });
    }
    return { kind: 'error', httpStatus: 410, error: 'OTP expired. Please log in again.' };
  }

  if ((session.otpAttempts || 0) >= 3) {
    return { kind: 'error', httpStatus: 429, error: 'Too many incorrect attempts. Please log in again.' };
  }

  const hashed = hashOtp(String(otp || '').trim());
  if (hashed !== session.otpCode) {
    session.otpAttempts = (session.otpAttempts || 0) + 1;
    await session.save();

    if (session.otpAttempts >= 3) {
      session.status = 'rejected';
      await session.save();
      if (session.loginAttemptId) {
        await LoginAttempt.findByIdAndUpdate(session.loginAttemptId, { status: 'blocked' });
      }
      return { kind: 'error', httpStatus: 429, error: 'Too many incorrect attempts. Please log in again.' };
    }

    return { kind: 'error', httpStatus: 401, error: 'Invalid OTP' };
  }

  // SMS verified (do NOT mark WhatsApp status here)
  session.smsVerifiedAt = new Date();
  session.otpCode = undefined; // prevent reuse
  await session.save();

  // If WhatsApp already approved, we can finalize now; otherwise wait for poll/webhook.
  if (session.status !== 'approved') {
    if (session.loginAttemptId) {
      await LoginAttempt.findByIdAndUpdate(session.loginAttemptId, { status: 'pending_whatsapp' });
    }
    return { kind: 'verification', status: 'pending_whatsapp' };
  }

  // Finalize: both factors satisfied
  if (session.loginAttemptId) {
    await LoginAttempt.findByIdAndUpdate(session.loginAttemptId, { status: 'approved' });
    const attempt = await LoginAttempt.findById(session.loginAttemptId);
    if (attempt?.fingerprint) {
      await Device.findOneAndUpdate(
        { userId: session.userId, fingerprint: attempt.fingerprint },
        { trusted: true, lastSeen: new Date() }
      );
    }
  } else if (fingerprint) {
    await Device.findOneAndUpdate(
      { userId: session.userId, fingerprint },
      { trusted: true, lastSeen: new Date() },
      { upsert: false }
    );
  }

  const user = await User.findById(session.userId);
  user.lastLogin = new Date();
  await user.save();

  const token = await issueJwtForUser(user);
  return {
    kind: 'approved',
    token,
    user: { id: user._id, name: user.name, email: user.email, role: user.role }
  };
}

async function resendSmsOtp({ sessionId }) {
  const session = await WhatsappRequest.findOne({ sessionId });
  if (!session) return { kind: 'error', httpStatus: 404, error: 'Session not found' };

  if (session.status === 'rejected') {
    return { kind: 'error', httpStatus: 409, error: 'Session rejected' };
  }
  if (session.status === 'expired') {
    return { kind: 'error', httpStatus: 410, error: 'Session expired. Please log in again.' };
  }
  if (session.smsVerifiedAt) {
    return { kind: 'error', httpStatus: 409, error: 'SMS already verified for this session' };
  }

  const now = Date.now();
  const lastSent = session.otpLastSentAt ? session.otpLastSentAt.getTime() : 0;
  if (now - lastSent < 30 * 1000) {
    return { kind: 'error', httpStatus: 429, error: 'Please wait before resending OTP.' };
  }

  const sendCount = session.otpSendCount || 0;
  if (sendCount >= 3) {
    return { kind: 'error', httpStatus: 429, error: 'Resend limit reached. Please log in again.' };
  }

  const otp = generateOtp6();
  const otpExpiresAt = new Date(Date.now() + 5 * 60 * 1000);
  session.channel = 'sms';
  session.otpCode = hashOtp(otp);
  session.otpExpiresAt = otpExpiresAt;
  session.otpLastSentAt = new Date();
  session.otpSendCount = sendCount + 1;
  await session.save();

  const smsResult = await sendSMSCode(session.phone, otp);
  if (!smsResult.success) {
    return { kind: 'error', httpStatus: 502, error: 'SMS delivery failed. Please try again.' };
  }

  return {
    kind: 'ok',
    maskedPhone: maskPhone(session.phone),
    expiresInSeconds: Math.max(0, Math.floor((otpExpiresAt.getTime() - Date.now()) / 1000))
  };
}

module.exports = {
  loginWithPassword,
  verifySmsOtp,
  resendSmsOtp
};

