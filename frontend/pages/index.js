import { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import Cookies from 'js-cookie';
import API from '../lib/api';
import { getFingerprint } from '../lib/fingerprint';
import Head from 'next/head';
import OtpVerification from '../components/OtpVerification';

export default function LoginPage() {
  const router = useRouter();
  const [tab, setTab] = useState('login'); // 'login' | 'register'
  const [form, setForm] = useState({ email: '', password: '', name: '', phone: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [whatsappPending, setWhatsappPending] = useState(false);
  const [sessionId, setSessionId] = useState(null);
  const [pollMsg, setPollMsg] = useState('Waiting for WhatsApp response...');
  const [riskInfo, setRiskInfo] = useState(null);
  const [smsPending, setSmsPending] = useState(false);
  const [maskedPhone, setMaskedPhone] = useState('');
  const [smsExpiresIn, setSmsExpiresIn] = useState(300);
  const [smsVerified, setSmsVerified] = useState(false);
  const [waApproved, setWaApproved] = useState(false);

  // Redirect if already logged in
  useEffect(() => {
    if (Cookies.get('trustlogin_token')) router.replace('/dashboard');
  }, []);

  // Poll for WhatsApp response
  useEffect(() => {
    if ((!whatsappPending && !smsPending) || !sessionId) return;
    const interval = setInterval(async () => {
      try {
        const { data } = await API.get(`/auth/poll/${sessionId}`);
        if (data.status === 'approved') {
          clearInterval(interval);
          Cookies.set('trustlogin_token', data.token, { expires: 7 });
          router.push('/dashboard');
        } else if (data.status === 'pending_sms') {
          setWaApproved(true);
          setPollMsg('WhatsApp approved. Now enter the SMS OTP to continue.');
        } else if (data.status === 'pending_whatsapp') {
          setSmsVerified(true);
          setPollMsg('SMS verified. Now approve the login on WhatsApp to continue.');
        } else if (data.status === 'rejected') {
          clearInterval(interval);
          setWhatsappPending(false);
          setSmsPending(false);
          setError('🚫 Login blocked by you on WhatsApp. If this wasn\'t you, your password is safe.');
        } else if (data.status === 'expired') {
          clearInterval(interval);
          setWhatsappPending(false);
          setSmsPending(false);
          setError('⏱️ WhatsApp request expired. Please try logging in again.');
        } else {
          setPollMsg('Waiting for your WhatsApp reply... (' + new Date().toLocaleTimeString() + ')');
        }
      } catch (e) {
        clearInterval(interval);
        setWhatsappPending(false);
        setSmsPending(false);
        setError(e.response?.data?.error || 'Could not verify WhatsApp session. Please log in again.');
      }
    }, 2000);
    return () => clearInterval(interval);
  }, [whatsappPending, smsPending, sessionId]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const fingerprint = await getFingerprint();
      const { data } = await API.post('/auth/login', {
        email: form.email,
        password: form.password,
        fingerprint,
        userAgent: navigator.userAgent
      });

      const requiresVerification = data.requiresVerification || data.requiresWhatsApp;

      if (requiresVerification && (data.channel === 'both')) {
        setSessionId(data.sessionId);
        setMaskedPhone(data.maskedPhone || '');
        setSmsExpiresIn(data.expiresInSeconds ?? 300);
        setSmsPending(true);
        setWhatsappPending(true);
        setSmsVerified(false);
        setWaApproved(false);
        setPollMsg('Complete both steps: approve on WhatsApp and enter the SMS OTP.');
        setRiskInfo({ score: data.riskScore, flags: data.riskFlags });
      } else if (requiresVerification && (data.channel === 'sms')) {
        setSessionId(data.sessionId);
        setMaskedPhone(data.maskedPhone || '');
        setSmsExpiresIn(data.expiresInSeconds ?? 300);
        setSmsPending(true);
        setWhatsappPending(false);
      } else if (requiresVerification && (data.channel === 'whatsapp' || data.requiresWhatsApp)) {
        setRiskInfo({ score: data.riskScore, flags: data.riskFlags });
        setSessionId(data.sessionId);
        setWhatsappPending(true);
        setSmsPending(false);
      } else {
        Cookies.set('trustlogin_token', data.token, { expires: 7 });
        router.push('/dashboard');
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Login failed. Please try again.');
    }
    setLoading(false);
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await API.post('/auth/register', form);
      setTab('login');
      setForm({ ...form, password: '' });
      setError('');
      alert('Account created! Please log in.');
    } catch (err) {
      setError(err.response?.data?.error || 'Registration failed.');
    }
    setLoading(false);
  };

  const riskColor = (score) => {
    if (score >= 70) return '#ef4444';
    if (score >= 40) return '#eab308';
    return '#22c55e';
  };

  return (
    <>
      <Head>
        <title>TrustLogin — Secure Authentication</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
      <div style={{ minHeight: '100vh', background: 'var(--bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px', position: 'relative', overflow: 'hidden' }}>
        
        {/* Background grid */}
        <div style={{ position: 'fixed', inset: 0, backgroundImage: 'linear-gradient(var(--border) 1px, transparent 1px), linear-gradient(90deg, var(--border) 1px, transparent 1px)', backgroundSize: '40px 40px', opacity: 0.4, pointerEvents: 'none' }} />
        
        {/* Glow orb */}
        <div style={{ position: 'fixed', top: '20%', left: '50%', transform: 'translateX(-50%)', width: '600px', height: '300px', background: 'radial-gradient(ellipse, rgba(34,197,94,0.08) 0%, transparent 70%)', pointerEvents: 'none' }} />

        <div style={{ width: '100%', maxWidth: '420px', position: 'relative', zIndex: 1 }} className="animate-fadeIn">
          
          {/* Logo */}
          <div style={{ textAlign: 'center', marginBottom: '32px' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '12px', marginBottom: '8px' }}>
              <div style={{ width: '40px', height: '40px', background: 'var(--green)', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 0 20px rgba(34,197,94,0.4)' }}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                  <path d="M12 2L4 6v6c0 5.5 3.8 10.7 8 12 4.2-1.3 8-6.5 8-12V6l-8-4z" fill="white"/>
                </svg>
              </div>
              <span style={{ fontSize: '24px', fontWeight: '700', color: 'var(--text)', letterSpacing: '-0.5px' }}>TrustLogin</span>
            </div>
            <p style={{ color: 'var(--text-dim)', fontSize: '13px' }}>WhatsApp-powered phishing-resistant auth</p>
          </div>

          {/* WhatsApp Pending State */}
          {whatsappPending && !smsPending ? (
            <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '16px', padding: '32px', textAlign: 'center' }} className="glow">
              <div style={{ width: '64px', height: '64px', margin: '0 auto 20px', background: 'rgba(34,197,94,0.1)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }} className="animate-pulse-green">
                <svg width="32" height="32" viewBox="0 0 24 24" fill="var(--green)">
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
                </svg>
              </div>
              <h2 style={{ color: 'var(--text)', fontSize: '18px', fontWeight: '600', marginBottom: '8px' }}>Check WhatsApp</h2>
              <p style={{ color: 'var(--text-dim)', fontSize: '13px', marginBottom: '16px', lineHeight: '1.6' }}>
                We sent a verification request to your WhatsApp number. Reply <strong style={{ color: 'var(--green)' }}>YES</strong> to approve or <strong style={{ color: 'var(--red)' }}>NO</strong> to block.
              </p>
              
              {riskInfo && (
                <div style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: '8px', padding: '12px', marginBottom: '16px', textAlign: 'left' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <span style={{ color: 'var(--text-dim)', fontSize: '12px' }}>Risk Score</span>
                    <span style={{ color: riskColor(riskInfo.score), fontSize: '14px', fontWeight: '600', fontFamily: 'var(--font-mono)' }}>{riskInfo.score}/100</span>
                  </div>
                  {riskInfo.flags?.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                      {riskInfo.flags.map(f => (
                        <span key={f} style={{ background: 'rgba(234,179,8,0.15)', color: '#eab308', fontSize: '10px', padding: '2px 8px', borderRadius: '100px', fontFamily: 'monospace' }}>{f}</span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <p style={{ color: 'var(--text-dim)', fontSize: '11px', fontFamily: 'monospace' }}>{pollMsg}</p>
              <div style={{ marginTop: '12px', height: '2px', background: 'var(--surface2)', borderRadius: '1px', overflow: 'hidden' }}>
                <div style={{ height: '100%', background: 'var(--green)', borderRadius: '1px', animation: 'scan 2s linear infinite', width: '40%' }} />
              </div>
              <button onClick={() => { setWhatsappPending(false); setSessionId(null); }} style={{ marginTop: '20px', color: 'var(--text-dim)', fontSize: '12px', background: 'none', border: 'none', cursor: 'pointer', textDecoration: 'underline' }}>Cancel</button>
            </div>
          ) : (whatsappPending && smsPending) ? (
            <div style={{ display: 'grid', gap: '12px' }}>
              <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '16px', padding: '20px', textAlign: 'center' }} className="glow">
                <h2 style={{ color: 'var(--text)', fontSize: '16px', fontWeight: '700', marginBottom: '6px' }}>Two-step verification</h2>
                <p style={{ color: 'var(--text-dim)', fontSize: '12px', marginBottom: '10px', lineHeight: '1.6' }}>
                  Complete both steps to finish login.
                </p>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', textAlign: 'left' }}>
                  <div style={{ flex: 1, background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: '10px', padding: '10px' }}>
                    <div style={{ color: 'var(--text-dim)', fontSize: '11px', marginBottom: '6px' }}>WhatsApp approval</div>
                    <div style={{ color: waApproved ? 'var(--green)' : 'var(--text)', fontWeight: 700, fontSize: '12px' }}>
                      {waApproved ? 'Approved' : 'Pending'}
                    </div>
                  </div>
                  <div style={{ flex: 1, background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: '10px', padding: '10px' }}>
                    <div style={{ color: 'var(--text-dim)', fontSize: '11px', marginBottom: '6px' }}>SMS OTP</div>
                    <div style={{ color: smsVerified ? 'var(--green)' : 'var(--text)', fontWeight: 700, fontSize: '12px' }}>
                      {smsVerified ? 'Verified' : 'Pending'}
                    </div>
                  </div>
                </div>
                <p style={{ marginTop: '10px', color: 'var(--text-dim)', fontSize: '11px', fontFamily: 'monospace' }}>{pollMsg}</p>
              </div>

              <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '16px', padding: '18px' }}>
                <div style={{ marginBottom: '12px', color: 'var(--text-dim)', fontSize: '12px' }}>
                  <strong style={{ color: 'var(--text)' }}>Step 1:</strong> Approve on WhatsApp (reply YES).<br/>
                  <strong style={{ color: 'var(--text)' }}>Step 2:</strong> Enter SMS OTP sent to {maskedPhone || 'your phone'}.
                </div>
                <OtpVerification
                  sessionId={sessionId}
                  maskedPhone={maskedPhone || 'your phone'}
                  expiresInSeconds={smsExpiresIn}
                  onCancel={() => { setSmsPending(false); setWhatsappPending(false); setSessionId(null); setMaskedPhone(''); }}
                  onVerified={(data) => {
                    if (data?.token) {
                      router.push('/dashboard');
                    } else {
                      setSmsVerified(true);
                      setPollMsg('SMS verified. Now approve on WhatsApp to continue.');
                    }
                  }}
                />
              </div>
            </div>
          ) : smsPending ? (
            <OtpVerification
              sessionId={sessionId}
              maskedPhone={maskedPhone || 'your phone'}
              expiresInSeconds={smsExpiresIn}
              onCancel={() => { setSmsPending(false); setSessionId(null); setMaskedPhone(''); }}
              onVerified={() => router.push('/dashboard')}
            />
          ) : (
            <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '16px', overflow: 'hidden' }} className="glow-border">
              
              {/* Tabs */}
              <div style={{ display: 'flex', borderBottom: '1px solid var(--border)' }}>
                {['login', 'register'].map(t => (
                  <button key={t} onClick={() => { setTab(t); setError(''); }} style={{ flex: 1, padding: '14px', background: tab === t ? 'var(--surface2)' : 'transparent', color: tab === t ? 'var(--green)' : 'var(--text-dim)', border: 'none', fontSize: '13px', fontWeight: '600', cursor: 'pointer', textTransform: 'capitalize', letterSpacing: '0.3px', borderBottom: tab === t ? '2px solid var(--green)' : '2px solid transparent', transition: 'all 0.2s' }}>
                    {t}
                  </button>
                ))}
              </div>

              <div style={{ padding: '28px' }}>
                {error && (
                  <div style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: '8px', padding: '12px', marginBottom: '20px', color: '#ef4444', fontSize: '13px', lineHeight: '1.5' }}>
                    {error}
                  </div>
                )}

                {tab === 'login' ? (
                  <form onSubmit={handleLogin}>
                    <InputField label="Email" type="email" value={form.email} onChange={v => setForm({...form, email: v})} placeholder="you@company.com" />
                    <InputField label="Password" type="password" value={form.password} onChange={v => setForm({...form, password: v})} placeholder="••••••••" />
                    <SubmitButton loading={loading} label="Login Securely" />
                    <p style={{ textAlign: 'center', color: 'var(--text-dim)', fontSize: '11px', marginTop: '16px', lineHeight: '1.6' }}>
                      🔒 Device fingerprinting active • Risk engine enabled
                    </p>
                  </form>
                ) : (
                  <form onSubmit={handleRegister}>
                    <InputField label="Full Name" type="text" value={form.name} onChange={v => setForm({...form, name: v})} placeholder="Ravi Kumar" />
                    <InputField label="Email" type="email" value={form.email} onChange={v => setForm({...form, email: v})} placeholder="ravi@company.com" />
                    <InputField label="WhatsApp Number" type="tel" value={form.phone} onChange={v => setForm({...form, phone: v})} placeholder="+919876543210" />
                    <InputField label="Password" type="password" value={form.password} onChange={v => setForm({...form, password: v})} placeholder="Min. 8 characters" />
                    <SubmitButton loading={loading} label="Create Account" />
                  </form>
                )}
              </div>
            </div>
          )}

          {/* Footer */}
          <p style={{ textAlign: 'center', color: 'var(--text-dim)', fontSize: '11px', marginTop: '20px' }}>
            Built for India's small businesses • Hackathon MVP
          </p>
        </div>
      </div>
    </>
  );
}

function InputField({ label, type, value, onChange, placeholder }) {
  return (
    <div style={{ marginBottom: '16px' }}>
      <label style={{ display: 'block', color: 'var(--text-dim)', fontSize: '12px', fontWeight: '500', marginBottom: '6px', letterSpacing: '0.5px', textTransform: 'uppercase' }}>{label}</label>
      <input
        type={type}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        required
        style={{ width: '100%', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: '8px', padding: '11px 14px', color: 'var(--text)', fontSize: '14px', outline: 'none', transition: 'border-color 0.2s', fontFamily: 'inherit' }}
        onFocus={e => e.target.style.borderColor = 'var(--green)'}
        onBlur={e => e.target.style.borderColor = 'var(--border)'}
      />
    </div>
  );
}

function SubmitButton({ loading, label }) {
  return (
    <button
      type="submit"
      disabled={loading}
      style={{ width: '100%', background: loading ? 'var(--green-dim)' : 'var(--green)', color: '#000', border: 'none', borderRadius: '8px', padding: '13px', fontSize: '14px', fontWeight: '700', cursor: loading ? 'not-allowed' : 'pointer', marginTop: '8px', transition: 'all 0.2s', letterSpacing: '0.3px', boxShadow: loading ? 'none' : '0 0 20px rgba(34,197,94,0.3)' }}
    >
      {loading ? 'Processing...' : label}
    </button>
  );
}
