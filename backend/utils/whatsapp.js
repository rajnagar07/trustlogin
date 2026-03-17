/**
 * WhatsApp / Twilio helper
 * Supports MOCK_WHATSAPP=true for local dev without real Twilio credentials
 */

function normalizePhone(input) {
  if (!input) return '';
  let phone = String(input).trim();

  // Remove whatsapp: prefix if present
  if (phone.toLowerCase().startsWith('whatsapp:')) {
    phone = phone.slice('whatsapp:'.length);
  }

  // Remove spaces/dashes/brackets
  phone = phone.replace(/[\s\-()]/g, '');

  // If user entered 10-digit Indian mobile number, normalize to +91
  if (/^\d{10}$/.test(phone)) {
    phone = `+91${phone}`;
  }

  // Ensure leading + for E.164-like format
  if (!phone.startsWith('+') && /^\d+$/.test(phone)) {
    phone = `+${phone}`;
  }

  return phone;
}

async function sendWhatsAppApproval({ to, sessionId, ipAddress, deviceLabel, location }) {
  const normalizedTo = normalizePhone(to);
  const locationStr = location
    ? `${location.city || 'Unknown'}, ${location.country || 'Unknown'}`
    : 'Unknown Location';

  const message = `TrustLogin Security Alert\n\nLogin attempt detected:\nLocation: ${locationStr}\nDevice: ${deviceLabel || 'Unknown'}\nIP: ${ipAddress || 'Unknown'}\nTime: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST\n\nReply YES to approve or NO to block.\nSession: ${sessionId}`;

  // Mock Mode
  if (process.env.MOCK_WHATSAPP === 'true') {
    console.log('\n===== MOCK WHATSAPP =====');
    console.log(`TO: whatsapp:${to}`);
    console.log(message);
    console.log('=========================\n');
    console.log(`Auto-approving session ${sessionId} in 5s...`);

    setTimeout(async () => {
      try {
        const WhatsappRequest = require('../models/WhatsappRequest');
        const LoginAttempt = require('../models/LoginAttempt');
        const req = await WhatsappRequest.findOne({ token: sessionId, status: 'sent' });
        if (req) {
          req.status = 'approved';
          req.respondedAt = new Date();
          await req.save();
          await LoginAttempt.findByIdAndUpdate(req.loginAttemptId, { status: 'approved' });
          console.log(`Mock auto-approved: ${sessionId}`);
        }
      } catch (e) { console.error('Mock error:', e.message); }
    }, 5000);

    return { success: true, messageSid: 'MOCK_' + Date.now() };
  }

  // Real Twilio
  if (!process.env.TWILIO_ACCOUNT_SID || !process.env.TWILIO_AUTH_TOKEN) {
    console.warn('Twilio not configured. Set MOCK_WHATSAPP=true for local dev.');
    return { success: false, error: 'Twilio credentials not configured' };
  }

  try {
    const twilio = require('twilio');
    const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
    const msg = await client.messages.create({
      from: process.env.TWILIO_WHATSAPP_FROM,
      to: `whatsapp:${normalizedTo}`,
      body: message
    });

    // Fetch latest status immediately; sandbox failures often show up instantly.
    let latest = msg;
    try {
      latest = await client.messages(msg.sid).fetch();
    } catch (_) {}

    if (latest.status === 'failed' || latest.status === 'undelivered') {
      return {
        success: false,
        messageSid: msg.sid,
        errorCode: latest.errorCode,
        error: latest.errorMessage || `Twilio delivery failed with status '${latest.status}'`
      };
    }

    return { success: true, messageSid: msg.sid };
  } catch (error) {
    console.error('WhatsApp send error:', error.message);
    return { success: false, error: error.message, errorCode: error.code };
  }
}

module.exports = { sendWhatsAppApproval };
