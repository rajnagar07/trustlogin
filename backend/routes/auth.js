const express = require('express');
const jwt = require('jsonwebtoken');
const router = express.Router();

const User = require('../models/User');
const Device = require('../models/Device');
const LoginAttempt = require('../models/LoginAttempt');
const WhatsappRequest = require('../models/WhatsappRequest');
const { protect } = require('../middleware/auth');
const authController = require('../controllers/authController');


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
router.post('/login', authController.login);

// POST /api/auth/verify-sms
router.post('/verify-sms', authController.verifySms);

// POST /api/auth/resend-sms
router.post('/resend-sms', authController.resendSms);

// GET /api/auth/poll/:sessionId — frontend polls this
router.get('/poll/:sessionId', async (req, res) => {
  try {
    const waRequest = await WhatsappRequest.findOne({ sessionId: req.params.sessionId });
    if (!waRequest) {
      console.warn(`Poll session not found: ${req.params.sessionId}`);
      return res.status(404).json({ error: 'Session not found' });
    }

    // Check expiry
    const now = new Date();
    const otpExpired = waRequest.otpExpiresAt ? now > waRequest.otpExpiresAt : false;
    const waExpired = now > waRequest.expiresAt;
    const incomplete = waRequest.status === 'sent' || (waRequest.status === 'approved' && !waRequest.smsVerifiedAt);

    if (incomplete && (waExpired || otpExpired)) {
      waRequest.status = 'expired';
      await waRequest.save();
      await LoginAttempt.findByIdAndUpdate(waRequest.loginAttemptId, { status: 'blocked' });
      return res.json({ status: 'expired' });
    }

    if (waRequest.status === 'expired') {
      return res.json({ status: 'expired' });
    }

    // BOTH required: only approve if WhatsApp approved AND SMS verified
    if (waRequest.status === 'approved' && waRequest.smsVerifiedAt) {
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

    if (waRequest.status === 'approved' && !waRequest.smsVerifiedAt) {
      return res.json({ status: 'pending_sms' });
    }

    if (waRequest.status === 'sent' && waRequest.smsVerifiedAt) {
      return res.json({ status: 'pending_whatsapp' });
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
