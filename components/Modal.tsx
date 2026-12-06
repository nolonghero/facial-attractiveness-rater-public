import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

interface ModalProps {
  children: React.ReactNode;
  overlayClassName: string;
  labelledBy: string;
  describedBy?: string;
  onDismiss: () => void;
  dismissOnBackdrop?: boolean;
}

/** Native modal semantics keep keyboard focus and pointer interaction in the top layer. */
export function Modal({ children, overlayClassName, labelledBy, describedBy, onDismiss, dismissOnBackdrop = true }: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pointerStartedOnBackdrop = useRef(false);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow;
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);

  const content = <dialog ref={dialogRef} className="native-modal" aria-labelledby={labelledBy} aria-describedby={describedBy}
    onCancel={(event) => { event.preventDefault(); onDismiss(); }}>
    <div className={overlayClassName}
      onPointerDown={(event) => { pointerStartedOnBackdrop.current = event.target === event.currentTarget; }}
      onClick={(event) => {
        if (dismissOnBackdrop && pointerStartedOnBackdrop.current && event.target === event.currentTarget) onDismiss();
        pointerStartedOnBackdrop.current = false;
      }}>
      {children}
    </div>
  </dialog>;
  return typeof document === 'undefined' ? content : createPortal(content, document.body);
}
