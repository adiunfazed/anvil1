import { CircleAlert, CircleCheck, Info } from 'lucide-react';
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';

type Tone = 'success' | 'error' | 'info';
interface ToastAction {
  label: string;
  onClick: () => void;
}
interface ToastItem {
  id: number;
  tone: Tone;
  title: string;
  text?: string;
  action?: ToastAction;
}
interface ToastApi {
  show: (t: { tone?: Tone; title: string; text?: string; duration?: number; action?: ToastAction }) => void;
  /** Hide whatever is showing (e.g. an Undo that no longer applies). */
  clear: () => void;
}

const ToastContext = createContext<ToastApi | null>(null);
const ICONS = { success: CircleCheck, error: CircleAlert, info: Info };

/** Small HUD-style pills at the top of the screen. Tap to dismiss. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => setItems((list) => list.filter((t) => t.id !== id)), []);

  const show = useCallback<ToastApi['show']>(
    ({ tone = 'success', title, text, duration, action }) => {
      const id = nextId.current++;
      setItems([{ id, tone, title, text, action }]); // one at a time, newest wins
      window.setTimeout(() => dismiss(id), duration ?? (action ? 5000 : tone === 'error' ? 6000 : 2600));
    },
    [dismiss],
  );

  const api = useMemo(() => ({ show, clear: () => setItems([]) }), [show]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="toasts" aria-live="polite">
        {items.map((t) => {
          const Icon = ICONS[t.tone];
          return (
            <div key={t.id} className={`toast toast--${t.tone}${t.action ? ' toast--action' : ''}`} role={t.tone === 'error' ? 'alert' : 'status'} onClick={() => dismiss(t.id)}>
              <Icon size={20} className="toast__icon" aria-hidden="true" />
              <div className="toast__body">
                <div>{t.title}</div>
                {t.text && <div className="toast__text">{t.text}</div>}
              </div>
              {t.action && (
                <button
                  type="button"
                  className="toast__action"
                  onClick={(e) => {
                    e.stopPropagation();
                    dismiss(t.id);
                    t.action!.onClick();
                  }}
                >
                  {t.action.label}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
