import { useEffect, useMemo, useState } from 'react';
import Cookies from 'js-cookie';
import API from '../lib/api';

function onlyDigits(s) {
  return String(s || '').replace(/\D/g, '').slice(0, 6);
}

function formatMMSS(seconds) {
  const s = Math.max(0, seconds);
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export default function OtpVerification({
  sessionId,
  maskedPhone,
  expiresInSeconds = 300,
  onCancel,
  onVerified
}) {
  const [otp, setOtp] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [remaining, setRemaining] = useState(expiresInSeconds);
  const [cooldown, setCooldown] = useState(30);

  const expired = remaining <= 0;

  useEffect(() => {
    setRemaining(expiresInSeconds);
  }, [expiresInSeconds]);

  useEffect(() => {
    if (remaining <= 0) return;
    const t = setInterval(() => setRemaining(r => Math.max(0, r - 1)), 1000);
    return () => clearInterval(t);
  }, [remaining]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown(c => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  const canResend = useMemo(() => !expired && cooldown === 0 && !resending, [expired, cooldown, resending]);

  const verify = async () => {
    setError('');
    setInfo('');
    const code = onlyDigits(otp);
    if (code.length !== 6) {
      setError('Enter the 6-digit code.');
      return;
    }
    setSubmitting(true);
    try {
      const { data } = await API.post('/auth/verify-sms', {
        sessionId,
        otp: code
      });
      if (data?.token) {
        Cookies.set('trustlogin_token', data.token, { expires: 7 });
      }
      onVerified?.(data);
    } catch (e) {
      setError(e.response?.data?.error || 'Verification failed.');
    }
    setSubmitting(false);
  };

  const resend = async () => {
    if (!canResend) return;
    setError('');
    setInfo('');
    setResending(true);
    try {
      const { data } = await API.post('/auth/resend-sms', { sessionId });
      setRemaining(data.expiresInSeconds ?? 300);
      setCooldown(30);
      setInfo(`New code sent to ${data.maskedPhone || maskedPhone}`);
    } catch (e) {
      setError(e.response?.data?.error || 'Could not resend code.');
    }
    setResending(false);
  };

  return (
    <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '16px', padding: '32px', textAlign: 'center' }} className="glow">
      <div style={{ width: '64px', height: '64px', margin: '0 auto 20px', background: 'rgba(96,165,250,0.12)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <svg width="30" height="30" viewBox="0 0 24 24" fill="none">
          <path d="M6 8V7a6 6 0 1112 0v1" stroke="var(--text)" strokeWidth="2" strokeLinecap="round"/>
          <path d="M7 8h10a2 2 0 012 2v9a2 2 0 01-2 2H7a2 2 0 01-2-2v-9a2 2 0 012-2z" stroke="var(--text)" strokeWidth="2"/>
          <path d="M12 14v3" stroke="var(--text)" strokeWidth="2" strokeLinecap="round"/>
        </svg>
      </div>

      <h2 style={{ color: 'var(--text)', fontSize: '18px', fontWeight: '600', marginBottom: '8px' }}>Enter SMS code</h2>
      <p style={{ color: 'var(--text-dim)', fontSize: '13px', marginBottom: '16px', lineHeight: '1.6' }}>
        We sent a 6-digit code to <strong style={{ color: 'var(--text)' }}>{maskedPhone}</strong>.
      </p>

      {error && (
        <div style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: '8px', padding: '12px', marginBottom: '12px', color: '#ef4444', fontSize: '13px', lineHeight: '1.5' }}>
          {error}
        </div>
      )}
      {info && (
        <div style={{ background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.25)', borderRadius: '8px', padding: '12px', marginBottom: '12px', color: 'var(--green)', fontSize: '13px', lineHeight: '1.5' }}>
          {info}
        </div>
      )}

      <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', marginBottom: '10px' }}>
        <input
          inputMode="numeric"
          autoComplete="one-time-code"
          value={otp}
          onChange={(e) => setOtp(onlyDigits(e.target.value))}
          placeholder="123456"
          disabled={expired}
          style={{
            width: '180px',
            textAlign: 'center',
            letterSpacing: '6px',
            fontFamily: 'var(--font-mono)',
            background: 'var(--bg)',
            border: '1px solid var(--border)',
            borderRadius: '10px',
            padding: '12px 14px',
            color: 'var(--text)',
            fontSize: '18px',
            outline: 'none'
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              verify();
            }
          }}
        />
      </div>

      <button
        onClick={verify}
        disabled={submitting || expired}
        style={{
          width: '100%',
          background: submitting || expired ? 'var(--green-dim)' : 'var(--green)',
          color: '#000',
          border: 'none',
          borderRadius: '8px',
          padding: '13px',
          fontSize: '14px',
          fontWeight: '700',
          cursor: submitting || expired ? 'not-allowed' : 'pointer',
          marginTop: '8px',
          transition: 'all 0.2s',
          letterSpacing: '0.3px',
          boxShadow: submitting || expired ? 'none' : '0 0 20px rgba(34,197,94,0.3)'
        }}
      >
        {expired ? 'Code expired' : (submitting ? 'Verifying...' : 'Verify & Continue')}
      </button>

      <div style={{ marginTop: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ color: 'var(--text-dim)', fontSize: '12px', fontFamily: 'monospace' }}>
          Expires in {formatMMSS(remaining)}
        </span>
        <button
          onClick={resend}
          disabled={!canResend}
          style={{
            background: 'none',
            border: 'none',
            color: canResend ? 'var(--text)' : 'var(--text-dim)',
            cursor: canResend ? 'pointer' : 'not-allowed',
            fontSize: '12px',
            textDecoration: 'underline'
          }}
        >
          {cooldown > 0 ? `Resend (${cooldown}s)` : (resending ? 'Resending...' : 'Resend code')}
        </button>
      </div>

      <button
        onClick={onCancel}
        style={{ marginTop: '18px', color: 'var(--text-dim)', fontSize: '12px', background: 'none', border: 'none', cursor: 'pointer', textDecoration: 'underline' }}
      >
        Cancel
      </button>
    </div>
  );
}

