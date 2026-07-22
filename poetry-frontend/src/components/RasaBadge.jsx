// Rasa colour identity — used for badge, border accent, and ambient glow
export const RASA_CONFIG = {
  Hasya:    { label: 'हास्य',    color: '#6B8F47', glow: 'rgba(107,143,71,0.15)',  en: 'Joy' },
  Bhakti:   { label: 'भक्ति',   color: '#C49A2A', glow: 'rgba(196,154,42,0.15)',  en: 'Devotion' },
  Shringar: { label: 'श्रृंगार', color: '#C4637A', glow: 'rgba(196,99,122,0.15)', en: 'Love' },
  Veer:     { label: 'वीर',     color: '#4A7FA5', glow: 'rgba(74,127,165,0.15)',  en: 'Valor' },
};

export default function RasaBadge({ rasa, size = 'md' }) {
  const cfg = RASA_CONFIG[rasa] || RASA_CONFIG.Bhakti;
  const sizes = {
    sm: { fontSize: '10px', padding: '2px 8px' },
    md: { fontSize: '12px', padding: '4px 12px' },
    lg: { fontSize: '14px', padding: '6px 16px' },
  };
  return (
    <span style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: '5px',
      background: `${cfg.color}22`,
      color: cfg.color,
      border: `1px solid ${cfg.color}55`,
      borderRadius: '20px',
      fontFamily: 'Inter, sans-serif',
      fontWeight: 600,
      letterSpacing: '0.03em',
      ...sizes[size],
    }}>
      <span style={{ fontFamily: 'Noto Serif Devanagari, serif' }}>{cfg.label}</span>
      <span style={{ opacity: 0.7, fontSize: '0.85em' }}>{cfg.en}</span>
    </span>
  );
}
