import { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import Head from 'next/head';
import Cookies from 'js-cookie';
import API from '../lib/api';

export default function Settings() {
  const router = useRouter();
  const [config, setConfig] = useState(null);
  const [status, setStatus] = useState({});
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState({});
  const [msg, setMsg] = useState(null);
  const [showSecrets, setShowSecrets] = useState({});

  useEffect(() => {
    const token = Cookies.get('trustlogin_token');
    if (!token) { router.replace('/'); return; }
    fetchConfig();
  }, []);

  const fetchConfig = async () => {
    try {
      const { data } = await API.get('/config');
      setConfig(data.config);
      setStatus(data.status);
      setForm(data.config);
    } catch (err) {
      if (err.response?.status === 403) {
        setMsg({ type: 'error', text: 'Admin access required to view settings.' });
      }
    }
  };

  const save = async () => {
    setSaving(true);
    setMsg(null);
    try {
      const { data } = await API.post('/config', form);
      setMsg({ type: 'success', text: data.message });
      fetchConfig();
    } catch (err) {
      setMsg({ type: 'error', text: err.response?.data?.error || 'Save failed.' });
    }
    setSaving(false);
  };

  const testConnection = async (service) => {
    setTesting(t => ({ ...t, [service]: true }));
    setMsg(null);
    try {
      const { data } = await API.post(`/config/test-${service}`);
      setMsg({ type: 'success', text: `${service} connected! ${data.accountName || data.status || ''}` });
    } catch (err) {
      setMsg({ type: 'error', text: `${service} test failed: ${err.response?.data?.error || 'Connection error'}` });
    }
    setTesting(t => ({ ...t, [service]: false }));
  };

  const update = (key, val) => setForm(f => ({ ...f, [key]: val }));
  const toggleShow = (key) => setShowSecrets(s => ({ ...s, [key]: !s[key] }));

  const StatusDot = ({ ok }) => (
    <span style={{
      display: 'inline-block', width: 8, height: 8, borderRadius: '50%',
      background: ok ? '#639922' : '#E24B4A', marginRight: 6
    }} />
  );

  const Field = ({ label, fieldKey, placeholder, hint, secret }) => (
    <div style={{ marginBottom: 16 }}>
      <label style={{ display: 'block', fontSize: 12, color: 'var(--color-text-secondary)', marginBottom: 4 }}>{label}</label>
      <div style={{ display: 'flex', gap: 8 }}>
        <input
          type={secret && !showSecrets[fieldKey] ? 'password' : 'text'}
          value={form[fieldKey] || ''}
          onChange={e => update(fieldKey, e.target.value)}
          placeholder={placeholder}
          style={{ flex: 1, fontFamily: secret ? 'var(--font-mono)' : 'inherit', fontSize: 13 }}
        />
        {secret && (
          <button onClick={() => toggleShow(fieldKey)} style={{ padding: '0 12px', fontSize: 12, whiteSpace: 'nowrap' }}>
            {showSecrets[fieldKey] ? 'Hide' : 'Show'}
          </button>
        )}
      </div>
      {hint && <p style={{ fontSize: 11, color: 'var(--color-text-secondary)', marginTop: 4 }}>{hint}</p>}
    </div>
  );

  return (
    <>
      <Head><title>TrustLogin — Settings</title></Head>
      <div style={{ minHeight: '100vh', background: 'var(--color-background-tertiary)', padding: 24 }}>
        <div style={{ maxWidth: 640, margin: '0 auto' }}>

          {/* Header */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
            <button onClick={() => router.push('/dashboard')} style={{ fontSize: 13, color: 'var(--color-text-secondary)', background: 'none', border: 'none', cursor: 'pointer' }}>
              ← Dashboard
            </button>
            <span style={{ fontSize: 18, fontWeight: 500, color: 'var(--color-text-primary)' }}>Settings & API Keys</span>
          </div>

          {/* Status bar */}
          <div style={{ background: 'var(--color-background-primary)', border: '0.5px solid var(--color-border-tertiary)', borderRadius: 12, padding: '14px 18px', marginBottom: 16, display: 'flex', gap: 20, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 13 }}><StatusDot ok={status.mongodb} />MongoDB</span>
            <span style={{ fontSize: 13 }}><StatusDot ok={status.twilio} />Twilio</span>
            <span style={{ fontSize: 13 }}><StatusDot ok={status.safeBrowsing} />Safe Browsing</span>
            <span style={{ fontSize: 13 }}>
              <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: status.mockMode ? '#BA7517' : '#888', marginRight: 6 }} />
              Mock mode {status.mockMode ? 'ON' : 'OFF'}
            </span>
          </div>

          {/* Alert message */}
          {msg && (
            <div style={{
              background: msg.type === 'success' ? '#EAF3DE' : '#FCEBEB',
              border: `0.5px solid ${msg.type === 'success' ? '#C0DD97' : '#F09595'}`,
              borderRadius: 8, padding: '10px 14px', marginBottom: 16,
              fontSize: 13, color: msg.type === 'success' ? '#27500A' : '#A32D2D'
            }}>
              {msg.text}
            </div>
          )}

          {/* MongoDB */}
          <div style={{ background: 'var(--color-background-primary)', border: '0.5px solid var(--color-border-tertiary)', borderRadius: 12, padding: '18px 20px', marginBottom: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 18 }}>🍃</span>
                <span style={{ fontWeight: 500, fontSize: 14 }}>MongoDB</span>
                <StatusDot ok={status.mongodb} />
              </div>
              <button onClick={() => testConnection('mongodb')} disabled={testing.mongodb} style={{ fontSize: 12, padding: '4px 12px' }}>
                {testing.mongodb ? 'Testing...' : 'Test connection'}
              </button>
            </div>
            <Field fieldKey="MONGODB_URI" label="Connection URI" placeholder="mongodb+srv://user:pass@cluster.mongodb.net/trustlogin" secret hint="Get from MongoDB Atlas → Connect → Drivers" />
          </div>

          {/* Twilio */}
          <div style={{ background: 'var(--color-background-primary)', border: '0.5px solid var(--color-border-tertiary)', borderRadius: 12, padding: '18px 20px', marginBottom: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 18 }}>📱</span>
                <span style={{ fontWeight: 500, fontSize: 14 }}>Twilio WhatsApp</span>
                <StatusDot ok={status.twilio} />
              </div>
              <button onClick={() => testConnection('twilio')} disabled={testing.twilio} style={{ fontSize: 12, padding: '4px 12px' }}>
                {testing.twilio ? 'Testing...' : 'Test connection'}
              </button>
            </div>
            <Field fieldKey="TWILIO_ACCOUNT_SID" label="Account SID" placeholder="ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx" secret hint="Twilio Console → Account Info" />
            <Field fieldKey="TWILIO_AUTH_TOKEN" label="Auth Token" placeholder="your_auth_token_here" secret hint="Twilio Console → Account Info" />
            <Field fieldKey="TWILIO_WHATSAPP_FROM" label="WhatsApp From Number" placeholder="whatsapp:+14155238886" hint="Twilio Sandbox number (include whatsapp: prefix)" />

            <div style={{ background: '#E6F1FB', border: '0.5px solid #B5D4F4', borderRadius: 8, padding: '10px 14px', fontSize: 12, color: '#185FA5', lineHeight: 1.6 }}>
              <strong>Twilio sandbox setup:</strong> Users must first message <code>join &lt;sandbox-word&gt;</code> to your sandbox number. Get sandbox word from Twilio Console → Messaging → Try it out → Send a WhatsApp message.
            </div>
          </div>

          {/* Google Safe Browsing */}
          <div style={{ background: 'var(--color-background-primary)', border: '0.5px solid var(--color-border-tertiary)', borderRadius: 12, padding: '18px 20px', marginBottom: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
              <span style={{ fontSize: 18 }}>🔍</span>
              <span style={{ fontWeight: 500, fontSize: 14 }}>Google Safe Browsing</span>
              <span style={{ fontSize: 11, background: '#FAEEDA', color: '#854F0B', padding: '1px 8px', borderRadius: 100 }}>optional</span>
            </div>
            <Field fieldKey="GOOGLE_SAFE_BROWSING_API_KEY" label="API Key" placeholder="AIzaSyxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx" secret hint="Google Cloud Console → APIs → Safe Browsing API → Credentials" />
          </div>

          {/* JWT & Server */}
          <div style={{ background: 'var(--color-background-primary)', border: '0.5px solid var(--color-border-tertiary)', borderRadius: 12, padding: '18px 20px', marginBottom: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
              <span style={{ fontSize: 18 }}>🔑</span>
              <span style={{ fontWeight: 500, fontSize: 14 }}>JWT & Server</span>
            </div>
            <Field fieldKey="JWT_SECRET" label="JWT Secret" placeholder="a-long-random-secret-string" secret hint="Use a random 32+ character string. Never share this." />
            <Field fieldKey="JWT_EXPIRES_IN" label="Token Expiry" placeholder="7d" hint="e.g. 7d, 24h, 30d" />
            <Field fieldKey="FRONTEND_URL" label="Frontend URL" placeholder="http://localhost:3000" hint="Used for CORS. Change to your domain in production." />
          </div>

          {/* Mock Mode */}
          <div style={{ background: 'var(--color-background-primary)', border: '0.5px solid var(--color-border-tertiary)', borderRadius: 12, padding: '18px 20px', marginBottom: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                  <span style={{ fontSize: 18 }}>🧪</span>
                  <span style={{ fontWeight: 500, fontSize: 14 }}>Mock WhatsApp Mode</span>
                </div>
                <p style={{ fontSize: 12, color: 'var(--color-text-secondary)', lineHeight: 1.5 }}>
                  When ON, skips real Twilio and auto-approves logins after 5 seconds. Perfect for local testing without real credentials.
                </p>
              </div>
              <div>
                <select
                  value={form.MOCK_WHATSAPP || 'false'}
                  onChange={e => update('MOCK_WHATSAPP', e.target.value)}
                  style={{ fontSize: 13, width: 80 }}
                >
                  <option value="true">ON</option>
                  <option value="false">OFF</option>
                </select>
              </div>
            </div>
          </div>

          {/* Save button */}
          <button
            onClick={save}
            disabled={saving}
            style={{ width: '100%', padding: 13, background: '#639922', color: 'white', border: 'none', borderRadius: 8, fontSize: 14, fontWeight: 500, cursor: saving ? 'not-allowed' : 'pointer' }}
          >
            {saving ? 'Saving...' : 'Save all settings'}
          </button>
          <p style={{ fontSize: 11, color: 'var(--color-text-secondary)', textAlign: 'center', marginTop: 8 }}>
            Settings are saved to your local .env file. Restart the backend server to apply changes.
          </p>

        </div>
      </div>
    </>
  );
}
