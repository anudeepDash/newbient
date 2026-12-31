import { useEffect } from 'react';

/**
 * Keeps the page still while a sheet, dialog or full-screen viewer is open.
 *
 * The page stays exactly where it is: scrolling is switched off on <html> and touches that
 * would scroll it are stopped. It used to be pinned (position: fixed) with its scroll set to
 * 0 and put back on closing, which laid the whole page out twice, un-stuck sticky bars, and
 * on iPhones showed the top of the page for a moment before jumping back to your place.
 *
 * Locks nest: a sheet opened over another shares the first lock, and the page is let go
 * when the last one closes.
 *
 * @param {boolean} isLocked - Whether scroll should be locked
 */
let locks = 0;
let saved = null;

/* Whether the page is held still right now (or about to be let go). */
export const isScrollLocked = () => Boolean(saved);

/* A new page opened from inside a sheet starts at its top, not where the old page was. */
export const forgetScrollPlace = () => { if (saved) saved.scrollY = null; };

/* Whether something between the finger and the page can take the scroll. */
const canScroll = (target) => {
  for (let el = target instanceof Element ? target : null; el && el !== document.body; el = el.parentElement) {
    if (el.matches('input[type="range"]')) return true;
    const tall = el.scrollHeight > el.clientHeight + 1;
    const wide = el.scrollWidth > el.clientWidth + 1;
    if (!tall && !wide) continue;
    const { overflowX, overflowY } = window.getComputedStyle(el);
    if ((tall && /auto|scroll/.test(overflowY)) || (wide && /auto|scroll/.test(overflowX))) return true;
  }
  return false;
};
let still = false; // this touch has nothing of its own to scroll
const onTouchStart = (e) => { still = e.touches.length === 1 && !canScroll(e.target); };
const onTouchMove = (e) => { if (still && e.touches.length === 1 && e.cancelable) e.preventDefault(); };

const lock = () => {
  const { style } = document.documentElement;
  // The scrollbar's room is kept, so a page with one doesn't shift sideways.
  const bar = window.innerWidth - document.documentElement.clientWidth;
  saved = { overflow: style.overflow, paddingRight: style.paddingRight, scrollY: window.scrollY };
  style.overflow = 'hidden';
  if (bar > 0) style.paddingRight = `${bar}px`;
  document.addEventListener('touchstart', onTouchStart, { passive: true });
  document.addEventListener('touchmove', onTouchMove, { passive: false });
};

const release = () => {
  const { style } = document.documentElement;
  style.overflow = saved.overflow;
  style.paddingRight = saved.paddingRight;
  document.removeEventListener('touchstart', onTouchStart);
  document.removeEventListener('touchmove', onTouchMove);
  // Only if something moved it meanwhile (a phone keyboard can).
  if (saved.scrollY !== null && Math.abs(window.scrollY - saved.scrollY) > 1) window.scrollTo({ top: saved.scrollY, behavior: 'instant' });
  saved = null;
};

export const useBodyScrollLock = (isLocked) => {
  useEffect(() => {
    if (!isLocked) return undefined;
    // `saved` still set with no locks: a release is waiting (below), so the page is still held.
    if (locks === 0 && !saved) lock();
    locks += 1;
    return () => {
      locks = Math.max(0, locks - 1);
      // Not straight away: one sheet swapped for another (loading, then loaded) locks again in the same moment.
      setTimeout(() => { if (locks === 0 && saved) release(); }, 0);
    };
  }, [isLocked]);
};

export default useBodyScrollLock;
