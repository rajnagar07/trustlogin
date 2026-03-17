let fpPromise = null;

export async function getFingerprint() {
  if (typeof window === 'undefined') return 'server';
  try {
    if (!fpPromise) {
      const FingerprintJS = (await import('@fingerprintjs/fingerprintjs')).default;
      fpPromise = FingerprintJS.load();
    }
    const fp = await fpPromise;
    const result = await fp.get();
    return result.visitorId;
  } catch (e) {
    return 'unknown-' + Math.random().toString(36).substr(2, 9);
  }
}
