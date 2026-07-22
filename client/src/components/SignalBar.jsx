import { useState } from 'react';

const BTN = {
  base: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '4px',
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    padding: '8px 10px',
    borderRadius: '12px',
    transition: 'background 0.15s, transform 0.1s',
    color: '#8A8070',
    fontFamily: 'Inter, sans-serif',
    fontSize: '10px',
    fontWeight: 500,
    letterSpacing: '0.04em',
    userSelect: 'none',
    WebkitTapHighlightColor: 'transparent',
  },
};

function ActionBtn({ icon, label, onClick, activeColor, active }) {
  const [pressing, setPressing] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseDown={() => setPressing(true)}
      onMouseUp={() => setPressing(false)}
      onMouseLeave={() => setPressing(false)}
      onTouchStart={() => setPressing(true)}
      onTouchEnd={() => setPressing(false)}
      style={{
        ...BTN.base,
        color: active ? activeColor : '#8A8070',
        background: pressing ? 'rgba(255,255,255,0.05)' : 'transparent',
        transform: pressing ? 'scale(0.93)' : 'scale(1)',
      }}
      aria-label={label}
    >
      <span style={{ fontSize: '22px', lineHeight: 1 }}>{icon}</span>
      <span>{label}</span>
    </button>
  );
}

export default function SignalBar({ poemId, sessionId, position, onSignal, disabled }) {
  const [liked, setLiked] = useState(false);
  const [saved, setSaved] = useState(false);
  const [showRating, setShowRating] = useState(false);

  function handle(type, value = null) {
    if (disabled) return;
    onSignal(type, value);
    if (type === 'like') setLiked(true);
    if (type === 'save') setSaved(true);
    if (type === 'rating') setShowRating(false);
  }

  if (showRating) {
    return (
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '6px',
        padding: '14px 0',
        background: 'rgba(15,14,10,0.8)',
        backdropFilter: 'blur(8px)',
      }}>
        <span style={{ color: '#8A8070', fontFamily: 'Inter', fontSize: '12px', marginRight: '8px' }}>
          Rate this poem:
        </span>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            onClick={() => handle('rating', n)}
            style={{
              background: 'none', border: 'none', cursor: 'pointer',
              fontSize: '24px', padding: '4px', lineHeight: 1,
              transition: 'transform 0.1s',
            }}
            onMouseEnter={e => e.target.style.transform = 'scale(1.3)'}
            onMouseLeave={e => e.target.style.transform = 'scale(1)'}
            aria-label={`Rate ${n} star${n > 1 ? 's' : ''}`}
          >
            ⭐
          </button>
        ))}
        <button
          onClick={() => setShowRating(false)}
          style={{
            background: 'none', border: 'none', cursor: 'pointer',
            color: '#8A8070', fontSize: '18px', padding: '4px', marginLeft: '4px',
          }}
        >✕</button>
      </div>
    );
  }

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-around',
      padding: '10px 0',
      background: 'rgba(15,14,10,0.7)',
      backdropFilter: 'blur(12px)',
      borderTop: '1px solid rgba(255,255,255,0.06)',
    }}>
      <ActionBtn icon="🤍" label="पसंद" onClick={() => handle('like')}
        active={liked} activeColor="#E8871A" />
      <ActionBtn icon="↗️" label="शेयर" onClick={() => handle('share')}
        active={false} activeColor="#6B8F47" />
      <ActionBtn icon="🔖" label="सहेजें" onClick={() => handle('save')}
        active={saved} activeColor="#C49A2A" />
      <ActionBtn icon="⭐" label="रेटिंग" onClick={() => setShowRating(true)}
        active={false} activeColor="#C49A2A" />
      <ActionBtn icon="👎" label="नापसंद" onClick={() => handle('dislike')}
        active={false} activeColor="#C4637A" />
      <ActionBtn icon="⏭️" label="छोड़ें" onClick={() => handle('skip')}
        active={false} activeColor="#8A8070" />
    </div>
  );
}
