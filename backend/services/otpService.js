const crypto = require('crypto');

function generateOtp6() {
  // Crypto-safe 6-digit code
  const n = crypto.randomInt(0, 1000000);
  return String(n).padStart(6, '0');
}

function hashOtp(otp) {
  const secret = process.env.OTP_SECRET || process.env.JWT_SECRET || 'trustlogin-dev-secret';
  return crypto.createHash('sha256').update(`${otp}:${secret}`).digest('hex');
}

function maskPhone(phone) {
  if (!phone) return '';
  const s = String(phone);
  return s.replace(/\d(?=\d{4})/g, '*');
}

module.exports = { generateOtp6, hashOtp, maskPhone };

