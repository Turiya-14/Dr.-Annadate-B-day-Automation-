// Modal.jsx — iPhone-style pop-ups:
//   <Sheet>  slides up from the bottom, with Cancel / title / Save at the top (for forms)
//   <Alert>  small centred box with two buttons (for "Are you sure?")
import { useEffect, useRef } from 'react';

function useModalBehaviour(onClose, panelRef, focusSelector) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Runs once when it opens (not on every re-render, so typing isn't interrupted).
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onCloseRef.current();
    document.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden'; // stop the page behind from scrolling
    if (focusSelector) panelRef.current?.querySelector(focusSelector)?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}

export function Sheet({ title, onClose, doneLabel = 'Done', onDone, doneDisabled, cancelLabel = 'Cancel', children }) {
  const panelRef = useRef(null);
  useModalBehaviour(onClose, panelRef, null);

  return (
    <div className="sheet-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} ref={panelRef}>
        <div className="sheet-grabber" aria-hidden="true" />
        <div className="sheet-nav">
          <button type="button" className="nav-btn" onClick={onClose}>
            {cancelLabel}
          </button>
          <span className="sheet-title">{title}</span>
          {onDone ? (
            <button type="button" className="nav-btn" onClick={onDone} disabled={doneDisabled}>
              {doneLabel}
            </button>
          ) : (
            <span />
          )}
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}

export function Alert({ title, message, confirmLabel = 'OK', cancelLabel = 'Cancel', destructive = false, busy = false, onConfirm, onCancel, children, confirmDisabled }) {
  const panelRef = useRef(null);
  useModalBehaviour(onCancel, panelRef, '.alert-content input, .alert-buttons button');

  return (
    <div className="alert-backdrop">
      <div className="alert" role="alertdialog" aria-modal="true" aria-label={title} ref={panelRef}>
        <div className="alert-content">
          <div className="alert-title">{title}</div>
          {message && <div className="alert-message">{message}</div>}
          {children}
        </div>
        <div className="alert-buttons">
          <button type="button" onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </button>
          <button type="button" className={destructive ? 'destructive' : ''} onClick={onConfirm} disabled={busy || confirmDisabled}>
            {busy ? 'Please wait…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
