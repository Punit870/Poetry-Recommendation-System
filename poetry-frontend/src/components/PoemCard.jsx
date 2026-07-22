import { useRef, useState } from 'react';
import { useDwellTimer } from '../hooks/useDwellTimer';
import { useScrollDepth } from '../hooks/useScrollDepth';
import { interactions } from '../services/api';
import RasaBadge, { RASA_CONFIG } from './RasaBadge';
import SignalBar from './SignalBar';

export default function PoemCard({ poem, sessionId, position, onSignalSent }) {
  const [signalling, setSignalling] = useState(false);
  const [lastSignal, setLastSignal] = useState(null);
  const { getDwellSeconds } = useDwellTimer(poem.poem_id);
  const { contentRef, getScrollDepth } = useScrollDepth(poem.poem_id);

  const cfg = RASA_CONFIG[poem.dominant_rasa] || RASA_CONFIG.Bhakti;

  async function handleSignal(type, value = null) {
    if (signalling) return;
    setSignalling(true);

    const dwell = getDwellSeconds();
    const scroll = getScrollDepth();

    // Auto-classify dwell into read signals to send alongside the explicit signal
    let dwellSignal = null;
    if (dwell >= 45) dwellSignal = 'read_full';
    else if (dwell >= 15) dwellSignal = 'read_partial';
    else if (dwell < 4 && type === 'skip') dwellSignal = 'auto_skip';

    const basePayload = {
      poem_id: poem.poem_id,
      session_id: sessionId,
      dwell_seconds: dwell,
      scroll_depth: scroll,
      session_position: position,
    };

    try {
      // Send explicit signal
      await interactions.signal({ ...basePayload, signal_type: type, signal_value: value });

      // Send dwell signal if different from explicit signal (avoid double-counting)
      if (dwellSignal && dwellSignal !== type) {
        await interactions.signal({ ...basePayload, signal_type: dwellSignal, signal_value: null });
      }

      setLastSignal(type);
      if (onSignalSent) onSignalSent(type, poem.poem_id);
    } catch (err) {
      console.error('Signal failed:', err);
    } finally {
      setSignalling(false);
    }
  }

  return (
    <article style={{
      position: 'relative',
      background: '#161510',
      borderRadius: '16px',
      overflow: 'hidden',
      border: `1px solid rgba(255,255,255,0.07)`,
      borderLeft: `3px solid ${cfg.color}`,
      display: 'flex',
      flexDirection: 'column',
      minHeight: '80vh',
      maxHeight: '90vh',
      /* Ambient rasa glow — the signature design element */
      boxShadow: `0 0 60px ${cfg.glow}, 0 2px 20px rgba(0,0,0,0.4)`,
      transition: 'box-shadow 0.6s ease',
    }}>

      {/* Card header */}
      <header style={{
        padding: '20px 24px 16px',
        borderBottom: '1px solid rgba(255,255,255,0.06)',
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        gap: '12px',
        flexShrink: 0,
      }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <RasaBadge rasa={poem.dominant_rasa} />
          {poem.is_exploration && (
            <span style={{
              fontFamily: 'Inter, sans-serif',
              fontSize: '10px',
              color: '#8A8070',
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
            }}>
              ✦ नई खोज
            </span>
          )}
        </div>

        {/* Rasa score mini-bars */}
        <RasaScores scores={poem.rasa_scores} dominant={poem.dominant_rasa} />
      </header>

      {/* Poem content — scrollable */}
      <div
        ref={contentRef}
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '28px 28px 20px',
          scrollbarWidth: 'thin',
          scrollbarColor: `${cfg.color}44 transparent`,
        }}
      >
        <p style={{
          fontFamily: 'Noto Serif Devanagari, serif',
          fontSize: 'clamp(17px, 2.2vw, 22px)',
          lineHeight: 2.1,
          color: '#F2EAD8',
          margin: 0,
          whiteSpace: 'pre-wrap',
          letterSpacing: '0.01em',
        }}>
          {poem.content}
        </p>
      </div>

      {/* Signal feedback flash */}
      {lastSignal && (
        <div style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          pointerEvents: 'none',
          animation: 'fadeOut 0.8s ease forwards',
          fontSize: '48px',
          zIndex: 10,
        }}>
          {signalEmoji(lastSignal)}
        </div>
      )}

      {/* Signal action bar */}
      <div style={{ flexShrink: 0 }}>
        <SignalBar
          poemId={poem.poem_id}
          sessionId={sessionId}
          position={position}
          onSignal={handleSignal}
          disabled={signalling}
        />
      </div>
    </article>
  );
}

function RasaScores({ scores, dominant }) {
  if (!scores) return null;
  const entries = [
    { key: 'hasya',    label: 'ह', color: '#6B8F47' },
    { key: 'bhakti',   label: 'भ', color: '#C49A2A' },
    { key: 'shringar', label: 'श', color: '#C4637A' },
    { key: 'veer',     label: 'वी', color: '#4A7FA5' },
  ];
  return (
    <div style={{ display: 'flex', gap: '6px', alignItems: 'flex-end', height: '36px' }}>
      {entries.map(({ key, label, color }) => {
        const val = scores[key] || 0;
        const height = Math.max(4, Math.round(val * 36));
        return (
          <div key={key} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px' }}>
            <div style={{
              width: '14px',
              height: `${height}px`,
              background: color,
              borderRadius: '3px 3px 1px 1px',
              opacity: val > 0.25 ? 1 : 0.35,
              transition: 'height 0.3s ease',
            }} />
            <span style={{
              fontFamily: 'Noto Serif Devanagari, serif',
              fontSize: '9px',
              color: color,
              opacity: 0.8,
            }}>{label}</span>
          </div>
        );
      })}
    </div>
  );
}

function signalEmoji(signal) {
  const map = {
    like: '🤍', dislike: '👎', share: '↗️',
    skip: '⏭️', save: '🔖', rating: '⭐',
  };
  return map[signal] || '';
}
