const express = require('express');
const router = express.Router();
const twilio = require('twilio');

const WhatsappRequest = require('../models/WhatsappRequest');
const LoginAttempt = require('../models/LoginAttempt');
const Device = require('../models/Device');



// POST /api/webhook/whatsapp
// Twilio sends incoming WhatsApp messages here
const handleIncomingWhatsapp = async (req, res) => {
  try {
    // Optional: validate Twilio signature in production
    // const signature = req.headers['x-twilio-signature'];
    // const isValid = twilio.validateRequest(process.env.TWILIO_AUTH_TOKEN, signature, url, req.body);

    const { Body, From, To } = req.body;
    const reply = Body?.trim().toUpperCase();
    const fromPhone = From?.replace('whatsapp:', '');

    console.log(`📱 WhatsApp reply from ${fromPhone}: ${reply}`);

    if (!reply || !fromPhone) {
      return res.status(400).send('<Response></Response>');
    }

    // Find the most recent pending WhatsApp request for this phone
    const waRequest = await WhatsappRequest.findOne({
      phone: fromPhone,
      status: 'sent',
      expiresAt: { $gt: new Date() }
    }).sort({ createdAt: -1 });

    if (!waRequest) {
      // Session expired or not found
      const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Message>⚠️ This login request has expired or was already processed. Please try logging in again.</Message>
</Response>`;
      return res.type('text/xml').send(twiml);
    }

    if (reply === 'YES') {
      waRequest.status = 'approved';
      waRequest.respondedAt = new Date();
      await waRequest.save();

      // Update login attempt
      if (waRequest.smsVerifiedAt) {
        await LoginAttempt.findByIdAndUpdate(waRequest.loginAttemptId, { status: 'approved' });
      } else {
        await LoginAttempt.findByIdAndUpdate(waRequest.loginAttemptId, { status: 'pending_sms' });
      }

      // Trust this device
      if (waRequest.smsVerifiedAt) {
        const attempt = await LoginAttempt.findById(waRequest.loginAttemptId);
        if (attempt?.fingerprint) {
          await Device.findOneAndUpdate(
            { userId: waRequest.userId, fingerprint: attempt.fingerprint },
            { trusted: true, lastSeen: new Date() }
          );
        }
      }

      const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Message>✅ WhatsApp approved. If SMS OTP is required, please complete OTP verification in the app.</Message>
</Response>`;
      return res.type('text/xml').send(twiml);

    } else if (reply === 'NO') {
      waRequest.status = 'rejected';
      waRequest.respondedAt = new Date();
      await waRequest.save();

      // Update login attempt as blocked
      await LoginAttempt.findByIdAndUpdate(waRequest.loginAttemptId, { status: 'blocked' });

      const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Message>🚫 Login blocked! This login attempt has been denied and logged. If you didn't make this attempt, consider changing your password immediately.</Message>
</Response>`;
      return res.type('text/xml').send(twiml);

    } else {
      const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Message>❓ Please reply with *YES* to approve or *NO* to block this login attempt.</Message>
</Response>`;
      return res.type('text/xml').send(twiml);
    }

  } catch (err) {
    console.error('Webhook error:', err);
    res.status(500).send('<Response></Response>');
  }
};

router.post('/whatsapp', handleIncomingWhatsapp);
// Backward-compatible path when mounted at /api/webhook
router.post('/', handleIncomingWhatsapp);

// GET /api/webhook/whatsapp
// Helpful browser check endpoint (Twilio should still use POST)
router.get("/status/:attemptId", async (req, res) => {

  try {

    const attempt = await LoginAttempt.findById(req.params.attemptId);

    if (!attempt) {
      return res.status(404).json({ status: "not_found" });
    }

    res.json({
      status: attempt.status
    });

  } catch (err) {
    res.status(500).json({ error: "Server error" });
  }

});
module.exports = router;
module.exports.handleIncomingWhatsapp = handleIncomingWhatsapp;
