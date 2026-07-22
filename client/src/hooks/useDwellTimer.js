// ============================================================
// Measures how long the user spends on a poem card.
// Called with the poem id — resets automatically when id changes.
// ============================================================
import { useRef, useEffect } from 'react';

export function useDwellTimer(poemId) {
  const startRef = useRef(Date.now());

  useEffect(() => {
    startRef.current = Date.now();
  }, [poemId]);

  function getDwellSeconds() {
    return parseFloat(((Date.now() - startRef.current) / 1000).toFixed(2));
  }

  return { getDwellSeconds };
}
