import { useState, useEffect, useRef, useCallback } from 'react';
import { feed as feedApi, sessions } from '../services/api';
import PoemCard from '../components/PoemCard';
import TopBar from '../components/TopBar';

// Detect device type for session logging
function getDeviceType() {
  const ua = navigator.userAgent;
  if (/Mobi|Android/i.test(ua)) return 'mobile';
  if (/Tablet|iPad/i.test(ua)) return 'tablet';
  return 'desktop';
}

export default function FeedPage() {
  const [poems, setPoems] = useState([]);
  const [sessionId, setSessionId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [currentIndex, setCurrentIndex] = useState(0);
  const sessionIdRef = useRef(null);

  // Start session + load initial feed
  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const sess = await sessions.start(getDeviceType());
        if (!active) return;
        sessionIdRef.current = sess.session_id;
        setSessionId(sess.session_id);

        const feedData = await feedApi.get(sess.session_id);
        if (!active) return;
        setPoems(feedData.poems || []);
      } catch (err) {
        if (active) setError('Could not load poems. Is the backend running?');
      } finally {
        if (active) setLoading(false);
      }
    }
    init();

    // End session on page leave
    function handleUnload() {
      if (sessionIdRef.current) {
        navigator.sendBeacon &&
          navigator.sendBeacon(`${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/session/end`,
            JSON.stringify({ session_id: sessionIdRef.current })
          );
      }
    }
    window.addEventListener('beforeunload', handleUnload);
    return () => {
      active = false;
      window.removeEventListener('beforeunload', handleUnload);
    };
  }, []);

  // Load more poems when user reaches the last card
  const loadMore = useCallback(async () => {
    if (loadingMore || !sessionId) return;
    setLoadingMore(true);
    try {
      const feedData = await feedApi.get(sessionId);
      setPoems(prev => [...prev, ...(feedData.poems || [])]);
    } catch {}
    finally { setLoadingMore(false); }
  }, [loadingMore, sessionId]);

  // Refresh the whole feed (start fresh)
  async function refreshFeed() {
    setLoading(true);
    setCurrentIndex(0);
    try {
      // End old session, start new one
      if (sessionId) await sessions.end(sessionId).catch(() => {});
      const sess = await sessions.start(getDeviceType());
      sessionIdRef.current = sess.session_id;
      setSessionId(sess.session_id);
      const feedData = await feedApi.get(sess.session_id);
      setPoems(feedData.poems || []);
    } catch (err) {
      setError('Could not refresh feed.');
    } finally {
      setLoading(false);
    }
  }

  // Keyboard navigation
  useEffect(() => {
    function onKey(e) {
      if (e.key === 'ArrowDown' || e.key === 'j') {
        setCurrentIndex(i => Math.min(i + 1, poems.length - 1));
      }
      if (e.key === 'ArrowUp' || e.key === 'k') {
        setCurrentIndex(i => Math.max(i - 1, 0));
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [poems.length]);

  // Scroll to current card and load more when near end
  useEffect(() => {
    document.getElementById(`poem-${currentIndex}`)?.scrollIntoView({
      behavior: 'smooth', block: 'start',
    });
    if (currentIndex >= poems.length - 2) loadMore();
  }, [currentIndex]);

  // ── Render states ────────────────────────────────────────────

  if (loading) return <LoadingScreen />;
  if (error) return <ErrorScreen message={error} onRetry={refreshFeed} />;

  return (
    <div style={{ background: '#0F0E0A', minHeight: '100vh' }}>
      <TopBar onRefreshFeed={refreshFeed} />

      {/* Poem feed */}
      <main style={{
        paddingTop: '72px',
        paddingBottom: '40px',
        maxWidth: '680px',
        margin: '0 auto',
        padding: '72px 16px 60px',
      }}>
        {poems.length === 0 && !loading && (
          <EmptyState onRefresh={refreshFeed} />
        )}

        {poems.map((poem, index) => (
          <div
            key={`${poem.poem_id}-${index}`}
            id={`poem-${index}`}
            style={{ marginBottom: '20px', scrollMarginTop: '72px' }}
          >
            <PoemCard
              poem={poem}
              sessionId={sessionId}
              position={index + 1}
              onSignalSent={(type) => {
                // Auto-advance on skip
                if (type === 'skip') {
                  setTimeout(() => setCurrentIndex(i => Math.min(i + 1, poems.length - 1)), 300);
                }
              }}
            />
          </div>
        ))}

        {loadingMore && (
          <div style={{ textAlign: 'center', padding: '20px' }}>
            <span style={{ fontFamily: 'Noto Serif Devanagari', color: '#E8871A', fontSize: '20px' }}>
              ॐ
            </span>
          </div>
        )}
      </main>

      {/* Navigation hint */}
      <NavHint
        current={currentIndex + 1}
        total={poems.length}
        onPrev={() => setCurrentIndex(i => Math.max(i - 1, 0))}
        onNext={() => setCurrentIndex(i => Math.min(i + 1, poems.length - 1))}
      />
    </div>
  );
}

// ── Sub-components ────────────────────────────────────────────

function NavHint({ current, total, onPrev, onNext }) {
  return (
    <div style={{
      position: 'fixed',
      bottom: '20px',
      right: '20px',
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
      background: 'rgba(22,21,16,0.9)',
      backdropFilter: 'blur(12px)',
      border: '1px solid rgba(255,255,255,0.08)',
      borderRadius: '24px',
      padding: '6px 14px',
      zIndex: 40,
    }}>
      <button
        onClick={onPrev}
        disabled={current <= 1}
        style={navBtnStyle(current <= 1)}
        aria-label="Previous poem"
      >↑</button>
      <span style={{
        fontFamily: 'Inter, sans-serif',
        fontSize: '12px',
        color: '#8A8070',
        minWidth: '36px',
        textAlign: 'center',
      }}>{current}/{total}</span>
      <button
        onClick={onNext}
        disabled={current >= total}
        style={navBtnStyle(current >= total)}
        aria-label="Next poem"
      >↓</button>
    </div>
  );
}

function navBtnStyle(disabled) {
  return {
    background: 'none',
    border: 'none',
    color: disabled ? '#3A3830' : '#8A8070',
    fontSize: '16px',
    cursor: disabled ? 'default' : 'pointer',
    padding: '2px 4px',
    lineHeight: 1,
  };
}

function LoadingScreen() {
  return (
    <div style={{
      minHeight: '100vh',
      background: '#0F0E0A',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '20px',
    }}>
      <span style={{
        fontFamily: 'Noto Serif Devanagari, serif',
        fontSize: '48px',
        color: '#E8871A',
        animation: 'pulse 1.8s ease-in-out infinite',
      }}>ॐ</span>
      <p style={{
        fontFamily: 'DM Serif Display, serif',
        fontStyle: 'italic',
        fontSize: '16px',
        color: '#8A8070',
        margin: 0,
      }}>Finding poems for you…</p>
      <style>{`@keyframes pulse { 0%,100%{opacity:0.4} 50%{opacity:1} }`}</style>
    </div>
  );
}

function ErrorScreen({ message, onRetry }) {
  return (
    <div style={{
      minHeight: '100vh',
      background: '#0F0E0A',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '16px',
      padding: '20px',
    }}>
      <p style={{ fontFamily: 'Inter', color: '#C4637A', fontSize: '15px', textAlign: 'center', margin: 0 }}>
        {message}
      </p>
      <button
        onClick={onRetry}
        style={{
          padding: '10px 24px',
          background: '#E8871A',
          border: 'none',
          borderRadius: '8px',
          color: '#0F0E0A',
          fontFamily: 'Inter',
          fontSize: '13px',
          fontWeight: 600,
          cursor: 'pointer',
        }}
      >Try again</button>
    </div>
  );
}

function EmptyState({ onRefresh }) {
  return (
    <div style={{ textAlign: 'center', padding: '80px 20px' }}>
      <p style={{
        fontFamily: 'Noto Serif Devanagari, serif',
        fontSize: '32px',
        color: '#E8871A',
        margin: '0 0 16px',
      }}>॥</p>
      <p style={{ fontFamily: 'DM Serif Display, serif', fontStyle: 'italic', color: '#8A8070', fontSize: '16px', margin: '0 0 20px' }}>
        No poems yet. Try refreshing.
      </p>
      <button
        onClick={onRefresh}
        style={{
          padding: '10px 24px',
          background: 'rgba(232,135,26,0.15)',
          border: '1px solid rgba(232,135,26,0.3)',
          borderRadius: '8px',
          color: '#E8871A',
          fontFamily: 'Inter',
          fontSize: '13px',
          cursor: 'pointer',
        }}
      >Load poems</button>
    </div>
  );
}
