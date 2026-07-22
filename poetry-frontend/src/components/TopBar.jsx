import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import ProfilePanel from './ProfilePanel';

export default function TopBar({ onRefreshFeed }) {
  const { user, logout } = useAuth();
  const [showProfile, setShowProfile] = useState(false);
  const [showMenu, setShowMenu] = useState(false);

  return (
    <>
      <header style={{
        position: 'fixed',
        top: 0, left: 0, right: 0,
        zIndex: 50,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 20px',
        height: '56px',
        background: 'rgba(15,14,10,0.85)',
        backdropFilter: 'blur(16px)',
        borderBottom: '1px solid rgba(255,255,255,0.06)',
      }}>
        {/* Logo */}
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
          <span style={{
            fontFamily: 'Noto Serif Devanagari, serif',
            fontSize: '20px',
            color: '#E8871A',
            fontWeight: 600,
          }}>काव्यधारा</span>
          <span style={{
            fontFamily: 'DM Serif Display, serif',
            fontSize: '11px',
            color: '#8A8070',
            letterSpacing: '0.12em',
            textTransform: 'uppercase',
          }}>Kavyadhara</span>
        </div>

        {/* Right controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {/* Refresh feed */}
          <IconBtn
            onClick={onRefreshFeed}
            title="नई कविताएँ — Refresh feed"
            aria-label="Refresh feed"
          >
            ↻
          </IconBtn>

          {/* Profile */}
          <IconBtn
            onClick={() => setShowProfile(true)}
            title="आपकी रुचि — Your taste profile"
            aria-label="Your profile"
          >
            ◉
          </IconBtn>

          {/* Menu */}
          <div style={{ position: 'relative' }}>
            <IconBtn onClick={() => setShowMenu(v => !v)} aria-label="Menu">
              ⋯
            </IconBtn>
            {showMenu && (
              <div style={{
                position: 'absolute',
                top: '44px',
                right: 0,
                background: '#1E1C17',
                border: '1px solid rgba(255,255,255,0.09)',
                borderRadius: '10px',
                overflow: 'hidden',
                minWidth: '160px',
                boxShadow: '0 8px 32px rgba(0,0,0,0.4)',
              }}>
                <MenuRow label={`Signed in as ${user?.username}`} subtle />
                <MenuDivider />
                <MenuRow label="आपकी रुचि  · Profile" onClick={() => { setShowProfile(true); setShowMenu(false); }} />
                <MenuRow label="Sign out" onClick={() => { logout(); setShowMenu(false); }} danger />
              </div>
            )}
          </div>
        </div>
      </header>

      {showProfile && <ProfilePanel onClose={() => setShowProfile(false)} />}
    </>
  );
}

function IconBtn({ children, onClick, title, 'aria-label': ariaLabel }) {
  const [hover, setHover] = useState(false);
  return (
    <button
      onClick={onClick}
      title={title}
      aria-label={ariaLabel}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        background: hover ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.04)',
        border: '1px solid rgba(255,255,255,0.08)',
        borderRadius: '8px',
        color: hover ? '#F2EAD8' : '#8A8070',
        fontSize: '18px',
        width: '36px',
        height: '36px',
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        transition: 'all 0.15s',
        flexShrink: 0,
      }}
    >{children}</button>
  );
}

function MenuRow({ label, onClick, danger, subtle }) {
  const [hover, setHover] = useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        display: 'block',
        width: '100%',
        textAlign: 'left',
        background: hover && !subtle ? 'rgba(255,255,255,0.05)' : 'transparent',
        border: 'none',
        padding: '11px 16px',
        fontFamily: 'Inter, sans-serif',
        fontSize: '13px',
        color: danger ? '#C4637A' : subtle ? '#5A5448' : '#C8BEA8',
        cursor: subtle ? 'default' : 'pointer',
        transition: 'background 0.1s',
      }}
    >{label}</button>
  );
}

function MenuDivider() {
  return <div style={{ height: '1px', background: 'rgba(255,255,255,0.07)', margin: '2px 0' }} />;
}
