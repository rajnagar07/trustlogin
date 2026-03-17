const authService = require('../services/authService');

async function login(req, res) {
  try {
    const result = await authService.loginWithPassword(req);
    if (result.kind === 'error') {
      return res.status(result.httpStatus || 400).json({ error: result.error, ...(result.details || {}) });
    }
    return res.json(result);
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Login failed. Please try again.' });
  }
}

async function verifySms(req, res) {
  try {
    const { sessionId, otp, fingerprint } = req.body || {};
    if (!sessionId || !otp) {
      return res.status(400).json({ error: 'sessionId and otp are required' });
    }

    const result = await authService.verifySmsOtp({ sessionId, otp, fingerprint });
    if (result.kind === 'error') {
      return res.status(result.httpStatus || 400).json({ error: result.error });
    }
    return res.json({ success: true, ...result });
  } catch (err) {
    console.error('verify-sms error:', err);
    return res.status(500).json({ error: 'Verification failed. Please try again.' });
  }
}

async function resendSms(req, res) {
  try {
    const { sessionId } = req.body || {};
    if (!sessionId) return res.status(400).json({ error: 'sessionId is required' });

    const result = await authService.resendSmsOtp({ sessionId });
    if (result.kind === 'error') {
      return res.status(result.httpStatus || 400).json({ error: result.error });
    }
    return res.json({ success: true, ...result });
  } catch (err) {
    console.error('resend-sms error:', err);
    return res.status(500).json({ error: 'Could not resend OTP. Please try again.' });
  }
}

module.exports = { login, verifySms, resendSms };

