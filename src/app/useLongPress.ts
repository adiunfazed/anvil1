import { useRef, type MouseEvent, type PointerEvent } from 'react';

const HOLD_MS = 450;

/**
 * Press and hold (or right-click) to open a menu. Moving the finger, as when
 * scrolling, cancels it; the tap that ends a long press doesn't also open the link.
 */
export function useLongPress<T extends HTMLElement>(onLongPress: () => void) {
  const timer = useRef<number | undefined>(undefined);
  const start = useRef<{ x: number; y: number } | null>(null);
  const fired = useRef(false);

  const clear = () => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    start.current = null;
  };
  const fire = () => {
    clear();
    fired.current = true;
    onLongPress();
  };

  return {
    onPointerDown(e: PointerEvent<T>) {
      if (e.button !== 0) return;
      fired.current = false;
      start.current = { x: e.clientX, y: e.clientY };
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(fire, HOLD_MS);
    },
    onPointerMove(e: PointerEvent<T>) {
      const s = start.current;
      if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) > 8) clear();
    },
    onPointerUp: clear,
    onPointerCancel: clear,
    onPointerLeave: clear,
    onContextMenu(e: MouseEvent<T>) {
      e.preventDefault();
      if (!fired.current) fire();
    },
    onClick(e: MouseEvent<T>) {
      if (fired.current) {
        e.preventDefault();
        fired.current = false;
      }
    },
  };
}
