/**
 * iOS-style title bar: when a page's big title scrolls up under the top of the
 * screen, a slim translucent bar fades in with the title in small type (and
 * Back or Cancel, if the page has one). Purely visual: screen readers and
 * keyboards keep using the page's own title and buttons.
 */
import { ChevronLeft } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';

interface State {
  on: boolean;
  title: string;
  left: { label: string; back: boolean } | null;
}

const OFF: State = { on: false, title: '', left: null };

export function CompactTitle() {
  const { pathname } = useLocation();
  const bar = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<State>(OFF);

  useEffect(() => {
    let frame = 0;
    const check = () => {
      frame = 0;
      const el = bar.current;
      const main = document.getElementById('main');
      if (!el || !main) return;
      // sit under the offline banner when it's showing
      const banner = document.querySelector<HTMLElement>('.banner--offline');
      const top = banner ? Math.max(0, banner.getBoundingClientRect().bottom) : 0;
      el.style.top = `${top}px`;
      const edge = top + el.offsetHeight;
      const title = main.querySelector<HTMLElement>('.large-title, .hero__name');
      if (!title) return setState((s) => (s.on ? OFF : s));
      const on = title.getBoundingClientRect().bottom < edge;
      const leftEl = main.querySelector<HTMLElement>('.back, [data-compact-left]');
      const left = leftEl && leftEl.getBoundingClientRect().bottom < edge ? { label: leftEl.textContent?.trim() || 'Back', back: leftEl.classList.contains('back') } : null;
      const text = title.textContent?.trim() ?? '';
      setState((s) => (s.on === on && s.title === text && s.left?.label === left?.label && s.left?.back === left?.back ? s : { on, title: text, left }));
    };
    const soon = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    soon();
    window.addEventListener('scroll', soon, { passive: true });
    window.addEventListener('resize', soon);
    // the title can appear after loading, or change (renaming the shop)
    const main = document.getElementById('main');
    const mo = new MutationObserver(soon);
    if (main) mo.observe(main, { childList: true, subtree: true, characterData: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', soon);
      window.removeEventListener('resize', soon);
      mo.disconnect();
    };
  }, [pathname]);

  function goLeft() {
    document.getElementById('main')?.querySelector<HTMLElement>('.back, [data-compact-left]')?.click();
  }

  return (
    <div ref={bar} className={`compact-bar${state.on ? ' is-on' : ''}`} aria-hidden="true">
      {state.left && (
        <button type="button" className="compact-bar__left" tabIndex={-1} onClick={goLeft}>
          {state.left.back && <ChevronLeft size={22} strokeWidth={2.4} />}
          {state.left.label}
        </button>
      )}
      <span className="compact-bar__title">{state.title}</span>
    </div>
  );
}
