const axios = require('axios');

/**
 * Risk Engine - calculates a risk score (0-100) for a login attempt
 * Higher score = more risky
 */

async function getIPInfo(ip) {
  try {
    // Skip for localhost
    if (ip === '127.0.0.1' || ip === '::1' || ip.startsWith('192.168')) {
      return { city: 'Local', region: 'Local', country: 'IN', lat: 0, lon: 0 };
    }
    const res = await axios.get(`http://ip-api.com/json/${ip}?fields=status,city,regionName,country,countryCode,lat,lon,proxy,hosting`, { timeout: 3000 });
    if (res.data.status === 'success') {
      return {
        city: res.data.city,
        region: res.data.regionName,
        country: res.data.countryCode,
        lat: res.data.lat,
        lon: res.data.lon,
        isProxy: res.data.proxy,
        isHosting: res.data.hosting
      };
    }
  } catch (e) {
    console.log('IP lookup failed:', e.message);
  }
  return null;
}

async function checkSafeBrowsing(url) {
  if (!process.env.GOOGLE_SAFE_BROWSING_API_KEY || !url) return false;
  try {
    const res = await axios.post(
      `https://safebrowsing.googleapis.com/v4/threatMatches:find?key=${process.env.GOOGLE_SAFE_BROWSING_API_KEY}`,
      {
        client: { clientId: 'trustlogin', clientVersion: '1.0' },
        threatInfo: {
          threatTypes: ['MALWARE', 'SOCIAL_ENGINEERING', 'UNWANTED_SOFTWARE'],
          platformTypes: ['ANY_PLATFORM'],
          threatEntryTypes: ['URL'],
          threatEntries: [{ url }]
        }
      },
      { timeout: 3000 }
    );
    return res.data.matches && res.data.matches.length > 0;
  } catch (e) {
    return false;
  }
}

async function calculateRiskScore({ user, fingerprint, ipAddress, userAgent, knownDevices, recentAttempts, refererUrl }) {
  let score = 0;
  const flags = [];

  // 1. New device check (high risk)
  const isKnownDevice = knownDevices.some(d => d.fingerprint === fingerprint && d.trusted);
  if (!isKnownDevice) {
    score += 40;
    flags.push('NEW_DEVICE');
  }

  // 2. IP geolocation
  const ipInfo = await getIPInfo(ipAddress);
  if (ipInfo) {
    if (ipInfo.isProxy) { score += 25; flags.push('PROXY_DETECTED'); }
    if (ipInfo.isHosting) { score += 20; flags.push('HOSTING_IP'); }
    if (ipInfo.country && ipInfo.country !== 'IN') { score += 15; flags.push('FOREIGN_IP'); }
  }

  // 3. Multiple failed attempts recently (brute force)
  const recentFailed = recentAttempts.filter(a =>
    a.status === 'failed' && Date.now() - new Date(a.timestamp).getTime() < 30 * 60 * 1000
  );
  if (recentFailed.length >= 3) { score += 30; flags.push('BRUTE_FORCE_SUSPECTED'); }
  if (recentFailed.length >= 5) { score += 20; flags.push('ACCOUNT_LOCKOUT_RISK'); }

  // 4. Suspicious user agent
  const suspiciousUA = /curl|wget|python|bot|spider|scrapy/i.test(userAgent);
  if (suspiciousUA) { score += 35; flags.push('SUSPICIOUS_USER_AGENT'); }

  // 5. Safe browsing check on referer
  if (refererUrl) {
    const isMalicious = await checkSafeBrowsing(refererUrl);
    if (isMalicious) { score += 50; flags.push('MALICIOUS_REFERER'); }
  }

  // 6. Odd hours login (11pm - 5am IST)
  const hour = new Date().getUTCHours() + 5.5; // IST offset
  const istHour = Math.floor(hour % 24);
  if (istHour >= 23 || istHour <= 5) { score += 10; flags.push('ODD_HOURS_LOGIN'); }

  return {
    score: Math.min(score, 100),
    flags,
    ipInfo,
    requiresWhatsApp: score >= 30 || !isKnownDevice
  };
}

module.exports = { calculateRiskScore, getIPInfo };
