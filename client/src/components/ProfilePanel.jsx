import { useState, useEffect } from 'react';
import { profile as profileApi } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { RASA_CONFIG } from './RasaBadge';

export default function ProfilePanel({ onClose }) {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    profileApi.get()
      .then(res => setData(res.profile))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const rasas = [
    { key: 'h_score', name: 'Hasya',    label: 'हास्य — Joy',        obs: 'h_observations' },
    { key: 'b_score', name: 'Bhakti',   label: 'भक्ति — Devotion',   obs: 'b_observations' },
    { key: 's_score', name: 'Shringar', label: 'श्रृंगार — Love',    obs: 's_observations' },
    { key: 'v_score', name: 'Veer',     label: 'वीर — Valor',        obs: 'v_observations' },
  ];

  const dominant = data
    ? rasas.reduce((a, b) => (data[a.key] > data[b.key] ? a : b)).name
    : null;

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        style={{
          position: 'fixed', inset: 0,
          background: 'rgba(0,0,0,0.6)',
          backdropFilter: 'blur(4px)',
          zIndex: 100,
        }}
      />

      {/* Panel */}
      <aside style={{
        position: 'fixed',
        top: 0, right: 0,
        width: 'min(380px, 92vw)',
        height: '100vh',
        background: '#161510',
        borderLeft: '1px solid rgba(255,255,255,0.08)',
        zIndex: 101,
        display: 'flex',
        flexDirection: 'column',
        overflowY: 'auto',
        padding: '28px 24px',
        boxShadow: '-20px 0 60px rgba(0,0,0,0.5)',
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '28px' }}>
          <div>
            <h2 style={{
              fontFamily: 'DM Serif Display, serif',
              fontSize: '22px',
              color: '#F2EAD8',
              margin: 0,
            }}>आपकी रुचि</h2>
            <p style={{
              fontFamily: 'Inter, sans-serif',
              fontSize: '12px',
              color: '#8A8070',
              margin: '4px 0 0',
            }}>Your taste profile · {user?.username}</p>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'rgba(255,255,255,0.06)',
              border: 'none',
              borderRadius: '8px',
              color: '#8A8070',
              fontSize: '18px',
              width: '36px', height: '36px',
              cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}
          >✕</button>
        </div>

        {loading && (
          <p style={{ color: '#8A8070', fontFamily: 'Inter', fontSize: '14px', textAlign: 'center', marginTop: '40px' }}>
            Loading...
          </p>
        )}

        {data && (
          <>
            {/* Dominant rasa callout */}
            {dominant && (
              <div style={{
                background: `${RASA_CONFIG[dominant]?.color}18`,
                border: `1px solid ${RASA_CONFIG[dominant]?.color}44`,
                borderRadius: '12px',
                padding: '16px 20px',
                marginBottom: '28px',
              }}>
                <p style={{ fontFamily: 'Inter', fontSize: '11px', color: '#8A8070', margin: '0 0 6px', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                  Dominant Rasa
                </p>
                <p style={{
                  fontFamily: 'Noto Serif Devanagari, serif',
                  fontSize: '26px',
                  color: RASA_CONFIG[dominant]?.color,
                  margin: 0,
                }}>
                  {RASA_CONFIG[dominant]?.label}
                </p>
                <p style={{ fontFamily: 'Inter', fontSize: '12px', color: '#8A8070', margin: '4px 0 0' }}>
                  {RASA_CONFIG[dominant]?.en}
                </p>
              </div>
            )}

            {/* Rasa score bars */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              {rasas.map(({ key, name, label, obs }) => {
                const score = data[key] || 0;
                const pct = Math.round(score * 100);
                const observations = data[obs] || 0;
                const cfg = RASA_CONFIG[name];
                return (
                  <div key={key}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '8px' }}>
                      <span style={{
                        fontFamily: 'Noto Serif Devanagari, serif',
                        fontSize: '15px',
                        color: '#F2EAD8',
                      }}>{label}</span>
                      <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                        <span style={{ fontFamily: 'Inter', fontSize: '11px', color: '#8A8070' }}>
                          {observations} signals
                        </span>
                        <span style={{ fontFamily: 'Inter', fontSize: '14px', fontWeight: 600, color: cfg?.color }}>
                          {pct}%
                        </span>
                      </div>
                    </div>
                    <div style={{ height: '6px', background: 'rgba(255,255,255,0.07)', borderRadius: '3px', overflow: 'hidden' }}>
                      <div style={{
                        height: '100%',
                        width: `${pct}%`,
                        background: cfg?.color,
                        borderRadius: '3px',
                        transition: 'width 0.6s ease',
                        boxShadow: `0 0 8px ${cfg?.color}88`,
                      }} />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Stats */}
            <div style={{
              marginTop: '32px',
              padding: '16px 0',
              borderTop: '1px solid rgba(255,255,255,0.06)',
              display: 'flex',
              gap: '24px',
            }}>
              <StatBox label="Total signals" value={data.interaction_count || 0} />
              <StatBox
                label="Mode"
                value={
                  (data.interaction_count || 0) < 5 ? 'Exploring'
                  : (data.interaction_count || 0) < 20 ? 'Learning'
                  : 'Personalised'
                }
              />
            </div>
          </>
        )}
      </aside>
    </>
  );
}

function StatBox({ label, value }) {
  return (
    <div>
      <p style={{ fontFamily: 'Inter', fontSize: '11px', color: '#8A8070', margin: '0 0 4px', letterSpacing: '0.06em', textTransform: 'uppercase' }}>{label}</p>
      <p style={{ fontFamily: 'DM Serif Display, serif', fontSize: '22px', color: '#F2EAD8', margin: 0 }}>{value}</p>
    </div>
  );
}
