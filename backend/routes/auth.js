const express = require('express');
const jwt = require('jsonwebtoken');
const router = express.Router();

const User = require('../models/User');
const Device = require('../models/Device');
const LoginAttempt = require('../models/LoginAttempt');
const WhatsappRequest = require('../models/WhatsappRequest');
const { calculateRiskScore } = require('../utils/riskEngine');
const { sendWhatsAppApproval } = require('../utils/whatsapp');
const { protect } = require('../middleware/auth');


router.post('/register', async (req, res) => {
  try {
    const { name, email, password, phone } = req.body;
    if (!name || !email || !password || !phone) {
      return res.status(400).json({ error: 'All fields are required' });
    }
    const normalizedPhone = String(phone).trim().replace(/[\s\-()]/g, '');
    if (!/^\+[1-9]\d{7,14}$/.test(normalizedPhone)) {
      return res.status(400).json({ error: 'Phone must be in international format, e.g. +919876543210' });
    }
    const exists = await User.findOne({ email });
    if (exists) return res.status(400).json({ error: 'Email already registered' });

    const user = await User.create({ name, email, password, phone: normalizedPhone });
    res.status(201).json({ message: 'Account created successfully', userId: user._id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password, fingerprint, userAgent } = req.body;
    const ipAddress = req.headers['x-forwarded-for']?.split(',')[0] || req.ip;
    const refererUrl = req.headers['referer'];

    // 1. Find user
    const user = await User.findOne({ email });
    if (!user || !user.isActive) {
      await LoginAttempt.create({ email, ipAddress, userAgent, fingerprint, status: 'failed' });
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // 2. Verify password
    const isValid = await user.comparePassword(password);
    if (!isValid) {
      await LoginAttempt.create({ email, userId: user._id, ipAddress, userAgent, fingerprint, status: 'failed' });
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // 3. Get known devices & recent attempts
    const knownDevices = await Device.find({ userId: user._id });
    const recentAttempts = await LoginAttempt.find({ userId: user._id }).sort({ timestamp: -1 }).limit(10);

    // 4. Run risk engine
    const { score, flags, ipInfo, requiresWhatsApp } = await calculateRiskScore({
      user, fingerprint, ipAddress, userAgent, knownDevices, recentAttempts, refererUrl
    });

    const location = ipInfo ? {
      city: ipInfo.city, region: ipInfo.region, country: ipInfo.country,
      lat: ipInfo.lat, lon: ipInfo.lon
    } : null;

    // 5. If high risk or new device → send WhatsApp
    if (requiresWhatsApp && user.twoFactorRequired) {
      // Upsert device record
      const deviceLabel = `${userAgent?.split('(')[1]?.split(')')[0] || 'Unknown'} - ${ipAddress}`;
      await Device.findOneAndUpdate(
        { userId: user._id, fingerprint },
        { userId: user._id, fingerprint, userAgent, label: deviceLabel, lastSeen: new Date() },
        { upsert: true, new: true }
      );

      // Create WhatsApp request
      const waRequest = await WhatsappRequest.create({
        userId: user._id,
        phone: user.phone,
        ipAddress,
        deviceLabel,
        location
      });

      // Log login attempt
      const attempt = await LoginAttempt.create({
        userId: user._id, email, ipAddress, userAgent, fingerprint,
        location, riskScore: score, riskFlags: flags,
        status: 'pending_whatsapp',
        whatsappRequestId: waRequest._id
      });

      // Update waRequest with attempt id
      waRequest.loginAttemptId = attempt._id;
      await waRequest.save();

      // Send WhatsApp message
      const waResult = await sendWhatsAppApproval({
        to: user.phone,
        sessionId: waRequest.sessionId,
        ipAddress,
        deviceLabel,
        location
      });

      if (waResult.success) {
        waRequest.messageSid = waResult.messageSid;
        await waRequest.save();
      } else {
        await LoginAttempt.findByIdAndUpdate(attempt._id, { status: 'blocked' });
        return res.status(502).json({
          error: 'WhatsApp delivery failed. Please ensure your number has joined the Twilio WhatsApp Sandbox and try again.',
          twilioCode: waResult.errorCode || null
        });
      }

      return res.json({
        requiresWhatsApp: true,
        sessionId: waRequest.sessionId,
        message: `Verification sent to WhatsApp ${user.phone.replace(/\d(?=\d{4})/g, '*')}`,
        riskScore: score,
        riskFlags: flags
      });
    }

    // 6. Low risk + known device → issue JWT directly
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

    const token = jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, {
      expiresIn: process.env.JWT_EXPIRES_IN || '7d'
    });

    res.json({
      requiresWhatsApp: false,
      token,
      user: { id: user._id, name: user.name, email: user.email, role: user.role }
    });

  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Login failed. Please try again.' });
  }
});

// GET /api/auth/poll/:sessionId — frontend polls this
router.get('/poll/:sessionId', async (req, res) => {
  try {
    const waRequest = await WhatsappRequest.findOne({ sessionId: req.params.sessionId });
    if (!waRequest) {
      console.warn(`Poll session not found: ${req.params.sessionId}`);
      return res.status(404).json({ error: 'Session not found' });
    }

    // Check expiry
    if (new Date() > waRequest.expiresAt && waRequest.status === 'sent') {
      waRequest.status = 'expired';
      await waRequest.save();
      await LoginAttempt.findByIdAndUpdate(waRequest.loginAttemptId, { status: 'blocked' });
      return res.json({ status: 'expired' });
    }

    if (waRequest.status === 'expired') {
      return res.json({ status: 'expired' });
    }

    if (waRequest.status === 'approved') {
      const user = await User.findById(waRequest.userId);
      user.lastLogin = new Date();
      await user.save();

      const token = jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, {
        expiresIn: process.env.JWT_EXPIRES_IN || '7d'
      });

      return res.json({
        status: 'approved',
        token,
        user: { id: user._id, name: user.name, email: user.email, role: user.role }
      });
    }

    if (waRequest.status === 'rejected') {
      return res.json({ status: 'rejected' });
    }

    res.json({ status: 'pending' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/auth/me
router.get('/me', protect, (req, res) => {
  res.json({ user: req.user });
});

module.exports = router;
