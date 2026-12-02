/**
 * Hardware back button. Every layer (sheet, modal, runner, builder) pushes a history entry and
 * closes on back. ALL closes go through history.back(), so the history stack and the layer stack
 * never drift apart. At the root, back → Train tab → "press back again to exit".
 */
import { useEffect, useRef } from 'react';
import { isNative } from '../store/native';

interface Layer {
  key: string;
  close: () => void;
}

const stack: Layer[] = [];
let pendingBacks = 0;
const queue: (() => void)[] = [];
let rootHandler: (() => 'handled' | 'exit') | null = null;
let installed = false;
let n = 0;

let skipPops = 0;
const cancelled = new Set<string>();
const busy = () => pendingBacks > 0 || skipPops > 0;

function flush() {
  while (!busy() && queue.length) queue.shift()!();
}

function onPop() {
  if (skipPops > 0) {
    skipPops--;
    flush();
    return;
  }
  if (pendingBacks > 0) pendingBacks--;
  const top = stack.pop();
  if (top) {
    top.close();
    flush();
    return;
  }
  // no layers: we just popped the guard entry
  const r = rootHandler?.() ?? 'handled';
  if (r === 'exit') {
    if (isNative) {
      void import('@capacitor/app').then(({ App }) => App.exitApp());
      history.pushState({ anvil: 'guard' }, '');
      return;
    }
    history.back(); // leave the app
    return;
  }
  history.pushState({ anvil: 'guard' }, '');
  flush();
}

export function installBack(handler: () => 'handled' | 'exit') {
  rootHandler = handler;
  if (installed) return;
  installed = true;
  history.replaceState({ anvil: 'root' }, '');
  history.pushState({ anvil: 'guard' }, '');
  window.addEventListener('popstate', onPop);
}

export function openLayer(close: () => void): string {
  const key = 'L' + ++n;
  const doPush = () => {
    if (cancelled.delete(key)) return;
    history.pushState({ anvil: 'layer', key }, '');
    stack.push({ key, close });
  };
  if (busy()) queue.push(doPush);
  else doPush();
  return key;
}

/** Close a layer from the UI (X button, Done, backdrop). */
export function closeLayer(key: string) {
  const doClose = () => {
    const i = stack.findIndex((l) => l.key === key);
    if (i === -1) return;
    if (i !== stack.length - 1) {
      // closing something under the top: close everything above it too, in order
      for (let j = stack.length - 1; j > i; j--) {
        pendingBacks++;
        history.back();
      }
    }
    pendingBacks++;
    history.back();
  };
  if (busy()) queue.push(doClose);
  else doClose();
}

/**
 * Close the top layer (same as pressing the hardware back button). Safe to follow with openLayer.
 * The top is looked up when the back actually runs, so `back(); back();` closes two layers.
 */
export function back() {
  const doBack = () => {
    if (!stack.length) return;
    pendingBacks++;
    history.back();
  };
  if (busy()) queue.push(doBack);
  else doBack();
}

/** Drop every layer without running their close handlers (e.g. leaving onboarding). */
export function resetLayers() {
  const n = stack.length;
  if (!n) return;
  stack.length = 0;
  skipPops++;
  history.go(-n);
}

export function layerDepth(): number {
  return stack.length;
}

/**
 * Bind a boolean "open" state to the back stack. Returns `close()` which UI must use instead of
 * setOpen(false), so the back button and the X button do the same thing.
 */
export function useLayer(open: boolean, setOpen: (v: boolean) => void): () => void {
  const keyRef = useRef<string | null>(null);
  const setRef = useRef(setOpen);
  setRef.current = setOpen;
  const drop = () => {
    // closed from outside (state changed, parent unmounted): remove our history entry silently
    const k = keyRef.current;
    if (!k) return;
    keyRef.current = null;
    const l = stack.find((x) => x.key === k);
    if (l) {
      l.close = () => {};
      closeLayer(k);
    } else cancelled.add(k); // still queued: never push it
  };
  useEffect(() => {
    if (open && !keyRef.current) {
      keyRef.current = openLayer(() => {
        keyRef.current = null;
        setRef.current(false);
      });
    } else if (!open && keyRef.current) drop();
  }, [open]);
  useEffect(() => drop, []);
  return () => {
    if (keyRef.current) closeLayer(keyRef.current);
    else setRef.current(false);
  };
}
