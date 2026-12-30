import { useEffect } from 'react';

/**
 * Hook to lock body scroll when a modal/drawer is open
 * Prevents scroll chaining (rubber-banding) on iOS Safari
 * and scroll propagation on desktop browsers
 *
 * Locks nest: a sheet opened over another sheet shares the first lock, and the
 * page is restored (with its scroll position) only when the last one closes.
 *
 * @param {boolean} isLocked - Whether scroll should be locked
 */
let locks = 0;
let saved = null;

export const useBodyScrollLock = (isLocked) => {
  useEffect(() => {
    if (!isLocked) return;

    // `saved` still set with no locks: a release is waiting (below), so the page is still locked as it was.
    if (locks === 0 && !saved) {
      const { style } = document.body;
      saved = { overflow: style.overflow, position: style.position, width: style.width, top: style.top, scrollY: window.scrollY };
      style.overflow = 'hidden';
      style.position = 'fixed';
      style.width = '100%';
      style.top = `-${saved.scrollY}px`;
    }
    locks += 1;

    return () => {
      locks = Math.max(0, locks - 1);
      if (locks > 0 || !saved) return;
      // Not straight away: when one sheet is swapped for another (a loading
      // sheet for the loaded one) the new one locks again in the same moment.
      // Unlocking in between laid the whole page out twice and jumped its
      // scroll while the sheet was still sliding, which showed as a stutter.
      setTimeout(() => {
        if (locks > 0 || !saved) return;
        const { style } = document.body;
        style.overflow = saved.overflow;
        style.position = saved.position;
        style.width = saved.width;
        style.top = saved.top;
        window.scrollTo(0, saved.scrollY);
        saved = null;
      }, 0);
    };
  }, [isLocked]);
};

export default useBodyScrollLock;
