const mongoose = require('mongoose');
const { v4: uuidv4 } = require('uuid');

const whatsappRequestSchema = new mongoose.Schema({
  sessionId: { type: String, default: uuidv4, unique: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  loginAttemptId: { type: mongoose.Schema.Types.ObjectId, ref: 'LoginAttempt' },
  phone: { type: String, required: true },
  messageSid: { type: String }, // Twilio message SID
  status: {
    type: String,
    enum: ['sent', 'approved', 'rejected', 'expired'],
    default: 'sent'
  },
  ipAddress: { type: String },
  deviceLabel: { type: String },
  expiresAt: { type: Date, default: () => new Date(Date.now() + 5 * 60 * 1000) }, // 5 min TTL
  respondedAt: { type: Date },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('WhatsappRequest', whatsappRequestSchema);
