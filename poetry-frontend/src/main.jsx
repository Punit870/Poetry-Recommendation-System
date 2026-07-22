import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';

// Global styles — minimal reset + CSS vars + animation keyframes
const style = document.createElement('style');
style.textContent = `
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  html { -webkit-text-size-adjust: 100%; scroll-behavior: smooth; }

  body {
    background: #0F0E0A;
    color: #F2EAD8;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
    overflow-x: hidden;
  }

  /* Thin scrollbar on poem content areas */
  ::-webkit-scrollbar { width: 4px; }
  ::-webkit-scrollbar-track { background: transparent; }
  ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.12); border-radius: 2px; }

  /* Signal feedback flash animation */
  @keyframes fadeOut {
    0%   { opacity: 1; transform: translate(-50%, -50%) scale(1); }
    60%  { opacity: 1; transform: translate(-50%, -60%) scale(1.3); }
    100% { opacity: 0; transform: translate(-50%, -70%) scale(0.9); }
  }

  /* Respect reduced motion */
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }
  }

  /* Mobile tap highlight off globally */
  * { -webkit-tap-highlight-color: transparent; }
`;
document.head.appendChild(style);

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
