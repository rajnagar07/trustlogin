const mongoose = require('mongoose');

const deviceSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  fingerprint: { type: String, required: true },
  userAgent: { type: String },
  platform: { type: String },
  trusted: { type: Boolean, default: false },
  firstSeen: { type: Date, default: Date.now },
  lastSeen: { type: Date, default: Date.now },
  label: { type: String, default: 'Unknown Device' }
});

deviceSchema.index({ userId: 1, fingerprint: 1 }, { unique: true });

module.exports = mongoose.model('Device', deviceSchema);
