import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { auth } from '../services/api';
import { useAuth } from '../context/AuthContext';

export default function AuthPage() {
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [form, setForm] = useState({ username: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  function set(field, value) {
    setForm(f => ({ ...f, [field]: value }));
    setError('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      let result;
      if (mode === 'register') {
        result = await auth.register(form.username, form.email, form.password);
      } else {
        result = await auth.login(form.username, form.password);
      }
      login(result.user, result.token);
      navigate('/feed');
    } catch (err) {
      setError(err.message || 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{
      minHeight: '100vh',
      background: '#0F0E0A',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '20px',
      position: 'relative',
      overflow: 'hidden',
    }}>
      {/* Ambient background orbs */}
      <div style={{
        position: 'absolute',
        top: '20%', left: '10%',
        width: '400px', height: '400px',
        background: 'radial-gradient(circle, rgba(196,154,42,0.06) 0%, transparent 70%)',
        pointerEvents: 'none',
      }} />
      <div style={{
        position: 'absolute',
        bottom: '20%', right: '10%',
        width: '350px', height: '350px',
        background: 'radial-gradient(circle, rgba(196,99,122,0.06) 0%, transparent 70%)',
        pointerEvents: 'none',
      }} />

      <div style={{
        width: '100%',
        maxWidth: '400px',
        position: 'relative',
        zIndex: 1,
      }}>
        {/* Brand */}
        <div style={{ textAlign: 'center', marginBottom: '40px' }}>
          <h1 style={{
            fontFamily: 'Noto Serif Devanagari, serif',
            fontSize: '38px',
            color: '#E8871A',
            margin: '0 0 8px',
            fontWeight: 600,
          }}>काव्यधारा</h1>
          <p style={{
            fontFamily: 'DM Serif Display, serif',
            fontStyle: 'italic',
            fontSize: '15px',
            color: '#8A8070',
            margin: 0,
          }}>
            Poetry that knows your soul
          </p>
        </div>

        {/* Card */}
        <div style={{
          background: '#161510',
          border: '1px solid rgba(255,255,255,0.08)',
          borderRadius: '16px',
          padding: '32px',
          boxShadow: '0 20px 60px rgba(0,0,0,0.4)',
        }}>
          {/* Tab switcher */}
          <div style={{
            display: 'flex',
            background: 'rgba(255,255,255,0.04)',
            borderRadius: '10px',
            padding: '3px',
            marginBottom: '28px',
          }}>
            {['login', 'register'].map(m => (
              <button
                key={m}
                onClick={() => { setMode(m); setError(''); }}
                style={{
                  flex: 1,
                  padding: '8px',
                  border: 'none',
                  borderRadius: '8px',
                  background: mode === m ? '#E8871A' : 'transparent',
                  color: mode === m ? '#0F0E0A' : '#8A8070',
                  fontFamily: 'Inter, sans-serif',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                }}
              >
                {m === 'login' ? 'Sign In' : 'Create Account'}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <Field
              label="Username"
              value={form.username}
              onChange={v => set('username', v)}
              placeholder="yourname"
              autoComplete="username"
            />

            {mode === 'register' && (
              <Field
                label="Email"
                type="email"
                value={form.email}
                onChange={v => set('email', v)}
                placeholder="you@example.com"
                autoComplete="email"
              />
            )}

            <Field
              label="Password"
              type="password"
              value={form.password}
              onChange={v => set('password', v)}
              placeholder="••••••••"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            />

            {error && (
              <p style={{
                fontFamily: 'Inter, sans-serif',
                fontSize: '13px',
                color: '#C4637A',
                margin: 0,
                padding: '10px 14px',
                background: 'rgba(196,99,122,0.1)',
                borderRadius: '8px',
                border: '1px solid rgba(196,99,122,0.2)',
              }}>{error}</p>
            )}

            <button
              type="submit"
              disabled={loading}
              style={{
                marginTop: '4px',
                padding: '13px',
                background: loading ? '#5A4020' : '#E8871A',
                color: '#0F0E0A',
                border: 'none',
                borderRadius: '10px',
                fontFamily: 'Inter, sans-serif',
                fontSize: '14px',
                fontWeight: 700,
                cursor: loading ? 'not-allowed' : 'pointer',
                transition: 'background 0.2s, transform 0.1s',
                letterSpacing: '0.02em',
              }}
              onMouseDown={e => { if (!loading) e.currentTarget.style.transform = 'scale(0.98)'; }}
              onMouseUp={e => e.currentTarget.style.transform = 'scale(1)'}
            >
              {loading ? 'Please wait...' : mode === 'login' ? 'Enter Kavyadhara' : 'Begin your journey'}
            </button>
          </form>
        </div>

        {/* Rasa legend */}
        <div style={{
          display: 'flex',
          justifyContent: 'center',
          gap: '16px',
          marginTop: '24px',
          flexWrap: 'wrap',
        }}>
          {[
            { label: 'हास्य', color: '#6B8F47' },
            { label: 'भक्ति', color: '#C49A2A' },
            { label: 'श्रृंगार', color: '#C4637A' },
            { label: 'वीर', color: '#4A7FA5' },
          ].map(({ label, color }) => (
            <span key={label} style={{
              fontFamily: 'Noto Serif Devanagari, serif',
              fontSize: '13px',
              color,
              opacity: 0.7,
            }}>{label}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

function Field({ label, type = 'text', value, onChange, placeholder, autoComplete }) {
  const [focused, setFocused] = useState(false);
  return (
    <div>
      <label style={{
        display: 'block',
        fontFamily: 'Inter, sans-serif',
        fontSize: '12px',
        fontWeight: 600,
        color: '#8A8070',
        letterSpacing: '0.06em',
        textTransform: 'uppercase',
        marginBottom: '6px',
      }}>{label}</label>
      <input
        type={type}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={{
          width: '100%',
          padding: '11px 14px',
          background: 'rgba(255,255,255,0.04)',
          border: `1px solid ${focused ? '#E8871A66' : 'rgba(255,255,255,0.09)'}`,
          borderRadius: '9px',
          color: '#F2EAD8',
          fontFamily: 'Inter, sans-serif',
          fontSize: '14px',
          outline: 'none',
          transition: 'border-color 0.2s',
          boxSizing: 'border-box',
          boxShadow: focused ? '0 0 0 3px rgba(232,135,26,0.12)' : 'none',
        }}
      />
    </div>
  );
}
