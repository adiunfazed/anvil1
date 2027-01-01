/**
 * An iOS-style action sheet: a short list of choices in one rounded group,
 * with Cancel on its own below. A bottom sheet on phones, a small card on
 * computers. Built on the native <dialog>, so focus, Escape and the back
 * gesture work as expected.
 */
import { useEffect, useId, useRef, type MouseEvent, type ReactNode } from 'react';

export interface SheetAction {
  key: string;
  label: ReactNode;
  /** Plain choice, the main choice (bold), or one that removes something (red). */
  tone?: 'default' | 'bold' | 'danger';
  icon?: ReactNode;
  /** For a link, may call preventDefault() to handle the tap itself. */
  onSelect?: (e?: MouseEvent<HTMLElement>) => void;
  /** Renders a link instead (tel:, WhatsApp). The sheet closes when it's followed. */
  href?: string;
  external?: boolean;
}

interface Props {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  message?: ReactNode;
  actions: SheetAction[];
  /** The bottom button; "Cancel" unless the choice is about timing ("Later"). */
  cancelLabel?: string;
}

export function ActionSheet({ open, onClose, title, message, actions, cancelLabel = 'Cancel' }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const openedAt = useRef(0);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
      // start on the safe choice (Cancel / Later), not the first action
      cancelRef.current?.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
      openedAt.current = performance.now();
    }
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby={title ? titleId : undefined}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        // a tap on the dimmed area closes it (but not the end of the long-press that opened it)
        if (e.target === ref.current && performance.now() - openedAt.current > 350) onClose();
      }}
    >
      {open && (
        <div className="sheet__inner">
          <div className="sheet__group">
            {(title || message) && (
              <div className="sheet__head">
                {title && (
                  <p className="sheet__title" id={titleId}>
                    {title}
                  </p>
                )}
                {message && <div className="sheet__message">{message}</div>}
              </div>
            )}
            {actions.map((a) => {
              const className = `sheet__action${a.tone && a.tone !== 'default' ? ` sheet__action--${a.tone}` : ''}`;
              const body = (
                <>
                  {a.icon && <span className="sheet__icon">{a.icon}</span>}
                  <span>{a.label}</span>
                </>
              );
              return a.href ? (
                <a
                  key={a.key}
                  href={a.href}
                  className={className}
                  target={a.external ? '_blank' : undefined}
                  rel={a.external ? 'noopener noreferrer' : undefined}
                  onClick={(ev) => {
                    a.onSelect?.(ev);
                    onClose();
                  }}
                >
                  {body}
                </a>
              ) : (
                <button
                  key={a.key}
                  type="button"
                  className={className}
                  onClick={() => {
                    onClose();
                    a.onSelect?.();
                  }}
                >
                  {body}
                </button>
              );
            })}
          </div>
          <button ref={cancelRef} type="button" className="sheet__action sheet__action--cancel" onClick={onClose}>
            {cancelLabel}
          </button>
        </div>
      )}
    </dialog>
  );
}
