const express = require('express');
const router = express.Router();
const { protect, adminOnly } = require('../middleware/auth');
const LoginAttempt = require('../models/LoginAttempt');
const User = require('../models/User');
const Device = require('../models/Device');
const WhatsappRequest = require('../models/WhatsappRequest');

// All admin routes require auth + admin role
router.use(protect, adminOnly);

// GET /api/admin/stats
router.get('/stats', async (req, res) => {
  try {
    const [totalUsers, totalAttempts, blockedAttempts, approvedAttempts, pendingRequests] = await Promise.all([
      User.countDocuments(),
      LoginAttempt.countDocuments(),
      LoginAttempt.countDocuments({ status: 'blocked' }),
      LoginAttempt.countDocuments({ status: 'approved' }),
      WhatsappRequest.countDocuments({ status: 'sent' })
    ]);

    // Attempts in last 24h
    const last24h = await LoginAttempt.countDocuments({
      timestamp: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }
    });

    res.json({ totalUsers, totalAttempts, blockedAttempts, approvedAttempts, pendingRequests, last24h });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/admin/login-attempts
router.get('/login-attempts', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const skip = (page - 1) * limit;

    const attempts = await LoginAttempt.find()
      .populate('userId', 'name email')
      .sort({ timestamp: -1 })
      .skip(skip)
      .limit(limit);

    const total = await LoginAttempt.countDocuments();

    res.json({ attempts, total, page, pages: Math.ceil(total / limit) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/admin/users
router.get('/users', async (req, res) => {
  try {
    const users = await User.find().select('-password').sort({ createdAt: -1 });
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/admin/devices/:userId
router.get('/devices/:userId', async (req, res) => {
  try {
    const devices = await Device.find({ userId: req.params.userId });
    res.json(devices);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/admin/risk-events
router.get('/risk-events', async (req, res) => {
  try {
    const events = await LoginAttempt.find({
      $or: [{ status: 'blocked' }, { riskScore: { $gte: 50 } }]
    })
      .populate('userId', 'name email')
      .sort({ timestamp: -1 })
      .limit(50);
    res.json(events);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
