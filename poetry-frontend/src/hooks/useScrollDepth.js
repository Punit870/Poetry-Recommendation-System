// ============================================================
// Tracks the maximum scroll depth reached within a poem card.
// Returns a ref to attach to the poem content element and
// a function to read the current max depth (0.0 – 1.0).
// ============================================================
import { useRef, useEffect } from 'react';

export function useScrollDepth(poemId) {
  const contentRef = useRef(null);
  const maxDepthRef = useRef(0);

  useEffect(() => {
    // Reset when poem changes
    maxDepthRef.current = 0;
    const el = contentRef.current;
    if (!el) return;

    function onScroll() {
      const scrolled = el.scrollTop + el.clientHeight;
      const total = el.scrollHeight;
      if (total > 0) {
        const depth = Math.min(1, scrolled / total);
        if (depth > maxDepthRef.current) maxDepthRef.current = depth;
      }
    }

    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [poemId]);

  function getScrollDepth() {
    return parseFloat(maxDepthRef.current.toFixed(2));
  }

  return { contentRef, getScrollDepth };
}
