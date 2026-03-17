const mongoose = require('mongoose');

const loginAttemptSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  email: { type: String, required: true },
  ipAddress: { type: String },
  userAgent: { type: String },
  fingerprint: { type: String },
  location: {
    city: String,
    region: String,
    country: String,
    lat: Number,
    lon: Number
  },
  riskScore: { type: Number, default: 0 },
  riskFlags: [{ type: String }],
  status: {
    type: String,
    enum: ['pending_whatsapp', 'pending_sms', 'pending_mfa', 'approved', 'rejected', 'blocked', 'failed'],
    default: 'failed'
  },
  whatsappRequestId: { type: mongoose.Schema.Types.ObjectId, ref: 'WhatsappRequest' },
  timestamp: { type: Date, default: Date.now }
});

module.exports = mongoose.model('LoginAttempt', loginAttemptSchema);
