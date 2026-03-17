import { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import Cookies from 'js-cookie';
import API from '../lib/api';
import Head from 'next/head';

export default function Dashboard() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [stats, setStats] = useState(null);
  const [attempts, setAttempts] = useState([]);
  const [riskEvents, setRiskEvents] = useState([]);
  const [tab, setTab] = useState('overview');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = Cookies.get('trustlogin_token');
    if (!token) { router.replace('/'); return; }
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const { data: meData } = await API.get('/auth/me');
      setUser(meData.user);

      if (meData.user.role === 'admin') {
        const [statsRes, attemptsRes, riskRes] = await Promise.all([
          API.get('/admin/stats'),
          API.get('/admin/login-attempts?limit=10'),
          API.get('/admin/risk-events')
        ]);
        setStats(statsRes.data);
        setAttempts(attemptsRes.data.attempts || []);
        setRiskEvents(riskRes.data || []);
      }
    } catch (e) {
      Cookies.remove('trustlogin_token');
      router.replace('/');
    }
    setLoading(false);
  };

  const logout = () => {
    Cookies.remove('trustlogin_token');
    router.replace('/');
  };

  const statusColor = (s) => {
    if (s === 'approved') return '#22c55e';
    if (s === 'blocked' || s === 'rejected') return '#ef4444';
    if (s === 'pending_whatsapp') return '#eab308';
    return '#6b7280';
  };

  if (loading) return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ color: 'var(--green)', fontFamily: 'monospace' }}>Loading TrustLogin...</div>
    </div>
  );

  return (
    <>
      <Head><title>Dashboard — TrustLogin</title></Head>
      <div style={{ minHeight: '100vh', background: 'var(--bg)', color: 'var(--text)' }}>
        
        {/* Top Nav */}
        <nav style={{ borderBottom: '1px solid var(--border)', padding: '0 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: '56px', background: 'var(--surface)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ width: '28px', height: '28px', background: 'var(--green)', borderRadius: '7px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M12 2L4 6v6c0 5.5 3.8 10.7 8 12 4.2-1.3 8-6.5 8-12V6l-8-4z" fill="white"/></svg>
            </div>
            <span style={{ fontWeight: '700', fontSize: '16px' }}>TrustLogin</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div style={{ width: '8px', height: '8px', background: 'var(--green)', borderRadius: '50%' }} className="animate-pulse-green" />
              <span style={{ color: 'var(--text-dim)', fontSize: '13px' }}>{user?.email}</span>
              {user?.role === 'admin' && <span style={{ background: 'rgba(34,197,94,0.15)', color: 'var(--green)', fontSize: '10px', padding: '2px 8px', borderRadius: '100px', fontWeight: '600' }}>ADMIN</span>}
            </div>
            <button onClick={logout} style={{ background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--text-dim)', padding: '6px 14px', borderRadius: '6px', fontSize: '12px', cursor: 'pointer' }}>Logout</button>
            {user?.role === 'admin' && <button onClick={() => router.push('/settings')} style={{ background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--text-dim)', padding: '6px 14px', borderRadius: '6px', fontSize: '12px', cursor: 'pointer' }}>⚙ Settings</button>}
          </div>
        </nav>

        <div style={{ maxWidth: '1100px', margin: '0 auto', padding: '32px 24px' }}>
          
          {/* Welcome */}
          <div style={{ marginBottom: '32px' }}>
            <h1 style={{ fontSize: '24px', fontWeight: '700', marginBottom: '4px' }}>Welcome back, {user?.name?.split(' ')[0]} 👋</h1>
            <p style={{ color: 'var(--text-dim)', fontSize: '14px' }}>Last login: {user?.lastLogin ? new Date(user.lastLogin).toLocaleString('en-IN') : 'First login'}</p>
          </div>

          {user?.role === 'admin' ? (
            <>
              {/* Admin Tabs */}
              <div style={{ display: 'flex', gap: '4px', marginBottom: '28px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '10px', padding: '4px', width: 'fit-content' }}>
                {['overview', 'attempts', 'risk'].map(t => (
                  <button key={t} onClick={() => setTab(t)} style={{ padding: '8px 18px', borderRadius: '7px', border: 'none', background: tab === t ? 'var(--green)' : 'transparent', color: tab === t ? '#000' : 'var(--text-dim)', fontSize: '13px', fontWeight: '600', cursor: 'pointer', textTransform: 'capitalize', transition: 'all 0.2s' }}>{t}</button>
                ))}
              </div>

              {tab === 'overview' && stats && (
                <div className="animate-fadeIn">
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '16px', marginBottom: '28px' }}>
                    {[
                      { label: 'Total Users', value: stats.totalUsers, color: 'var(--green)' },
                      { label: 'Login Attempts', value: stats.totalAttempts, color: '#60a5fa' },
                      { label: 'Blocked Logins', value: stats.blockedAttempts, color: '#ef4444' },
                      { label: 'Last 24 Hours', value: stats.last24h, color: '#eab308' },
                      { label: 'Pending 2FA', value: stats.pendingRequests, color: '#a78bfa' },
                    ].map(s => (
                      <div key={s.label} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '12px', padding: '20px' }} className="glow-border">
                        <div style={{ color: 'var(--text-dim)', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.8px', marginBottom: '8px' }}>{s.label}</div>
                        <div style={{ fontSize: '32px', fontWeight: '700', color: s.color, fontFamily: 'monospace' }}>{s.value}</div>
                      </div>
                    ))}
                  </div>

                  {/* Security status */}
                  <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '12px', padding: '20px' }}>
                    <h3 style={{ fontSize: '14px', fontWeight: '600', marginBottom: '16px', color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>System Status</h3>
                    {[
                      { name: 'Device Fingerprinting', status: 'Active' },
                      { name: 'WhatsApp 2FA (Twilio)', status: 'Active' },
                      { name: 'Risk Scoring Engine', status: 'Active' },
                      { name: 'Google Safe Browsing', status: process.env.NEXT_PUBLIC_SAFE_BROWSING ? 'Active' : 'Configure API Key' },
                    ].map(s => (
                      <div key={s.name} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                        <span style={{ fontSize: '13px' }}>{s.name}</span>
                        <span style={{ fontSize: '11px', color: s.status === 'Active' ? 'var(--green)' : '#eab308', background: s.status === 'Active' ? 'rgba(34,197,94,0.1)' : 'rgba(234,179,8,0.1)', padding: '3px 10px', borderRadius: '100px' }}>{s.status}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {tab === 'attempts' && (
                <div className="animate-fadeIn" style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '12px', overflow: 'hidden' }}>
                  <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)' }}>
                    <h3 style={{ fontSize: '14px', fontWeight: '600' }}>Recent Login Attempts</h3>
                  </div>
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                      <thead>
                        <tr style={{ background: 'var(--bg)' }}>
                          {['User', 'IP', 'Risk', 'Flags', 'Status', 'Time'].map(h => (
                            <th key={h} style={{ padding: '10px 16px', textAlign: 'left', color: 'var(--text-dim)', fontWeight: '500', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {attempts.map((a, i) => (
                          <tr key={a._id} style={{ borderTop: '1px solid var(--border)', background: i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.01)' }}>
                            <td style={{ padding: '10px 16px' }}>{a.userId?.email || a.email}</td>
                            <td style={{ padding: '10px 16px', fontFamily: 'monospace', color: 'var(--text-dim)', fontSize: '12px' }}>{a.ipAddress}</td>
                            <td style={{ padding: '10px 16px' }}>
                              <span style={{ color: a.riskScore >= 70 ? '#ef4444' : a.riskScore >= 40 ? '#eab308' : '#22c55e', fontFamily: 'monospace' }}>{a.riskScore}</span>
                            </td>
                            <td style={{ padding: '10px 16px' }}>
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '3px' }}>
                                {(a.riskFlags || []).slice(0, 2).map(f => (
                                  <span key={f} style={{ background: 'rgba(234,179,8,0.1)', color: '#eab308', fontSize: '9px', padding: '1px 6px', borderRadius: '100px' }}>{f}</span>
                                ))}
                              </div>
                            </td>
                            <td style={{ padding: '10px 16px' }}>
                              <span style={{ color: statusColor(a.status), background: `${statusColor(a.status)}20`, fontSize: '11px', padding: '3px 10px', borderRadius: '100px' }}>{a.status}</span>
                            </td>
                            <td style={{ padding: '10px 16px', color: 'var(--text-dim)', fontSize: '11px' }}>{new Date(a.timestamp).toLocaleString('en-IN')}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {attempts.length === 0 && <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-dim)' }}>No login attempts yet</div>}
                  </div>
                </div>
              )}

              {tab === 'risk' && (
                <div className="animate-fadeIn" style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '12px', overflow: 'hidden' }}>
                  <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{ width: '8px', height: '8px', background: '#ef4444', borderRadius: '50%' }} className="animate-pulse-green" />
                    <h3 style={{ fontSize: '14px', fontWeight: '600' }}>High Risk Events</h3>
                  </div>
                  {riskEvents.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-dim)' }}>🟢 No high risk events detected</div>
                  ) : (
                    riskEvents.map(e => (
                      <div key={e._id} style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div>
                          <div style={{ fontSize: '13px', marginBottom: '4px' }}>{e.userId?.email || e.email}</div>
                          <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                            {(e.riskFlags || []).map(f => (
                              <span key={f} style={{ background: 'rgba(239,68,68,0.1)', color: '#ef4444', fontSize: '10px', padding: '2px 8px', borderRadius: '100px' }}>{f}</span>
                            ))}
                          </div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontSize: '20px', fontWeight: '700', color: '#ef4444', fontFamily: 'monospace' }}>{e.riskScore}</div>
                          <div style={{ fontSize: '11px', color: 'var(--text-dim)' }}>{new Date(e.timestamp).toLocaleDateString('en-IN')}</div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </>
          ) : (
            // Regular user dashboard
            <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '16px', padding: '32px', textAlign: 'center', maxWidth: '500px' }}>
              <div style={{ width: '64px', height: '64px', background: 'rgba(34,197,94,0.1)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px' }}>
                <svg width="32" height="32" viewBox="0 0 24 24" fill="none"><path d="M12 2L4 6v6c0 5.5 3.8 10.7 8 12 4.2-1.3 8-6.5 8-12V6l-8-4z" fill="var(--green)"/></svg>
              </div>
              <h2 style={{ fontSize: '20px', fontWeight: '700', marginBottom: '8px' }}>You're securely logged in</h2>
              <p style={{ color: 'var(--text-dim)', fontSize: '14px', lineHeight: '1.6' }}>
                Your account is protected by WhatsApp 2FA and device fingerprinting. Any suspicious login will require your WhatsApp approval.
              </p>
              <div style={{ marginTop: '20px', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: '10px', padding: '16px', textAlign: 'left' }}>
                <div style={{ color: 'var(--text-dim)', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '10px' }}>Account Info</div>
                <div style={{ fontSize: '13px', marginBottom: '8px' }}>📧 {user?.email}</div>
                <div style={{ fontSize: '13px', marginBottom: '8px' }}>📱 {user?.phone?.replace(/\d(?=\d{4})/g, '*')}</div>
                <div style={{ fontSize: '13px' }}>🛡️ WhatsApp 2FA: <span style={{ color: 'var(--green)' }}>Enabled</span></div>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
