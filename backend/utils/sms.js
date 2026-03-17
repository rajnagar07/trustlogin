/**
 * SMS / Twilio helper
 * Supports MOCK_SMS=true for local dev without real Twilio credentials
 */

function normalizePhone(input) {
  if (!input) return '';
  let phone = String(input).trim();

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

async function sendSMSCode(phone, otp) {
  const to = normalizePhone(phone);
  const body = `Your TrustLogin verification code is ${otp}. It expires in 5 minutes.`;

  // Mock Mode
  if (process.env.MOCK_SMS === 'true') {
    console.log('\n===== MOCK SMS =====');
    console.log(`TO: ${to}`);
    console.log(body);
    console.log('====================\n');
    return { success: true, messageSid: 'MOCK_SMS_' + Date.now() };
  }

  if (!process.env.TWILIO_ACCOUNT_SID || !process.env.TWILIO_AUTH_TOKEN) {
    console.warn('Twilio not configured. Set MOCK_SMS=true for local dev.');
    return { success: false, error: 'Twilio credentials not configured' };
  }

  // Backward compatible: some envs use TWILIO_PHONE_NUMBER for SMS sender.
  const from = process.env.TWILIO_SMS_FROM || process.env.TWILIO_PHONE_NUMBER;
  if (!from) {
    return { success: false, error: 'TWILIO_SMS_FROM (or TWILIO_PHONE_NUMBER) not configured' };
  }

  try {
    const twilio = require('twilio');
    const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
    const msg = await client.messages.create({
      from,
      to,
      body
    });

    // Best-effort immediate status fetch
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
    console.error('SMS send error:', error.message);
    return { success: false, error: error.message, errorCode: error.code };
  }
}

module.exports = { sendSMSCode };

