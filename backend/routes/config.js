const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const { protect, adminOnly } = require('../middleware/auth');

const ENV_PATH = path.join(__dirname, '../.env');

// ── Helper: parse .env file ───────────────────────────────────────────────────
function parseEnv(content) {
  const result = {};
  content.split('\n').forEach(line => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    const idx = trimmed.indexOf('=');
    if (idx === -1) return;
    const key = trimmed.substring(0, idx).trim();
    const val = trimmed.substring(idx + 1).trim().replace(/^["']|["']$/g, '');
    result[key] = val;
  });
  return result;
}

// ── Helper: write .env file ───────────────────────────────────────────────────
function writeEnv(data) {
  const lines = [
    '# TrustLogin Environment — auto-generated',
    '',
    '# Server',
    `PORT=${data.PORT || 5000}`,
    `MONGODB_URI=${data.MONGODB_URI || ''}`,
    `JWT_SECRET=${data.JWT_SECRET || ''}`,
    `JWT_EXPIRES_IN=${data.JWT_EXPIRES_IN || '7d'}`,
    `FRONTEND_URL=${data.FRONTEND_URL || 'http://localhost:3000'}`,
    '',
    '# Twilio WhatsApp',
    `TWILIO_ACCOUNT_SID=${data.TWILIO_ACCOUNT_SID || ''}`,
    `TWILIO_AUTH_TOKEN=${data.TWILIO_AUTH_TOKEN || ''}`,
    `TWILIO_WHATSAPP_FROM=${data.TWILIO_WHATSAPP_FROM || 'whatsapp:+14155238886'}`,
    '',
    '# Google Safe Browsing (optional)',
    `GOOGLE_SAFE_BROWSING_API_KEY=${data.GOOGLE_SAFE_BROWSING_API_KEY || ''}`,
    '',
    '# Mock mode (true = skip real WhatsApp, auto-approve for testing)',
    `MOCK_WHATSAPP=${data.MOCK_WHATSAPP || 'false'}`,
  ];
  fs.writeFileSync(ENV_PATH, lines.join('\n'), 'utf8');
}

// ── GET /api/config ───────────────────────────────────────────────────────────
// Returns current config with secrets masked
router.get('/', protect, adminOnly, (req, res) => {
  try {
    const raw = fs.existsSync(ENV_PATH) ? fs.readFileSync(ENV_PATH, 'utf8') : '';
    const env = parseEnv(raw);

    const mask = (val) => val && val.length > 6
      ? val.substring(0, 4) + '••••' + val.slice(-2)
      : val ? '••••••' : '';

    res.json({
      config: {
        PORT: env.PORT || '5000',
        MONGODB_URI: mask(env.MONGODB_URI),
        JWT_SECRET: mask(env.JWT_SECRET),
        JWT_EXPIRES_IN: env.JWT_EXPIRES_IN || '7d',
        FRONTEND_URL: env.FRONTEND_URL || 'http://localhost:3000',
        TWILIO_ACCOUNT_SID: mask(env.TWILIO_ACCOUNT_SID),
        TWILIO_AUTH_TOKEN: mask(env.TWILIO_AUTH_TOKEN),
        TWILIO_WHATSAPP_FROM: env.TWILIO_WHATSAPP_FROM || '',
        GOOGLE_SAFE_BROWSING_API_KEY: mask(env.GOOGLE_SAFE_BROWSING_API_KEY),
        MOCK_WHATSAPP: env.MOCK_WHATSAPP || 'false',
      },
      status: {
        twilio: !!(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN),
        mongodb: !!env.MONGODB_URI,
        safeBrowsing: !!env.GOOGLE_SAFE_BROWSING_API_KEY,
        mockMode: env.MOCK_WHATSAPP === 'true',
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/config ──────────────────────────────────────────────────────────
// Save new config values to .env and reload process.env
router.post('/', protect, adminOnly, (req, res) => {
  try {
    const raw = fs.existsSync(ENV_PATH) ? fs.readFileSync(ENV_PATH, 'utf8') : '';
    const existing = parseEnv(raw);

    // Merge: only update keys that are provided and not masked
    const updates = req.body;
    const merged = { ...existing };

    Object.keys(updates).forEach(key => {
      const val = updates[key];
      // Skip if it looks like a masked value
      if (val && val.includes('••••')) return;
      if (val !== undefined && val !== null) {
        merged[key] = val;
        // Also hot-reload into process.env
        process.env[key] = val;
      }
    });

    writeEnv(merged);

    res.json({ success: true, message: 'Configuration saved. Restart server to apply all changes.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/config/test-twilio ──────────────────────────────────────────────
router.post('/test-twilio', protect, adminOnly, async (req, res) => {
  try {
    const twilio = require('twilio');
    const client = twilio(
      process.env.TWILIO_ACCOUNT_SID,
      process.env.TWILIO_AUTH_TOKEN
    );
    const account = await client.api.accounts(process.env.TWILIO_ACCOUNT_SID).fetch();
    res.json({ success: true, accountName: account.friendlyName, status: account.status });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// ── POST /api/config/test-mongodb ─────────────────────────────────────────────
router.post('/test-mongodb', protect, adminOnly, async (req, res) => {
  try {
    const mongoose = require('mongoose');
    const state = mongoose.connection.readyState;
    const states = { 0: 'disconnected', 1: 'connected', 2: 'connecting', 3: 'disconnecting' };
    res.json({ success: state === 1, status: states[state] });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

module.exports = router;
