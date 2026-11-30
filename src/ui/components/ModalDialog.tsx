import type { ComponentChildren } from 'preact';
import { useEffect, useId, useRef, useState } from 'preact/hooks';

let cachedDisplayTransition: boolean | undefined;

function canTransitionDisplay(): boolean {
  if (cachedDisplayTransition !== undefined) return cachedDisplayTransition;
  if (typeof window === 'undefined' || !window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
    return false;
  }
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = 'none';
  cachedDisplayTransition = getComputedStyle(probe).display === 'block';
  probe.remove();
  return cachedDisplayTransition;
}

function supportsTopLayerExit(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.CSS?.supports?.('overlay', 'auto')) &&
    canTransitionDisplay()
  );
}

export interface ModalDialogProps {
  open: boolean;
  title: string;
  closedby?: 'any' | 'closerequest' | 'none';
  onClose: () => void;
  children: ComponentChildren;
}

/**
 * Accessible native <dialog> modal following modern-web-guidance:
 * - Ref-driven showModal()/close() (never JSX open prop or aria-modal)
 * - Persistent mount through exit transitions
 * - Declarative closedby + Safari pointer-bounds light-dismiss fallback
 * - Firefox/Safari data-closing + getAnimations() top-layer exit fallback
 * - returnValue reset on close
 */
export function ModalDialog({
  open,
  title,
  closedby = 'any',
  onClose,
  children,
}: ModalDialogProps) {
  const [mounted, setMounted] = useState(open);
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const closingRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const titleId = useId();

  useEffect(() => {
    if (open) {
      setMounted(true);
    }
  }, [open]);

  const animateClose = async (dialog: HTMLDialogElement) => {
    if (closingRef.current || !dialog.open) return;
    closingRef.current = true;
    try {
      if (!supportsTopLayerExit()) {
        dialog.setAttribute('data-closing', '');
        const anims = typeof dialog.getAnimations === 'function' ? dialog.getAnimations({ subtree: true }) : [];
        if (anims.length > 0) {
          await Promise.race([
            Promise.allSettled(anims.map((a) => a.finished)),
            new Promise<void>((r) => setTimeout(r, 450)),
          ]);
        }
        if (!dialog.hasAttribute('data-closing')) return;
        dialog.removeAttribute('data-closing');
      }
      if (dialog.open) dialog.close();
    } finally {
      closingRef.current = false;
    }
  };

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !mounted) return;

    if (open) {
      dialog.removeAttribute('data-closing');
      closingRef.current = false;
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      void animateClose(dialog);
    }
  }, [open, mounted]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !mounted) return;

    const handleCancel = (e: Event) => {
      e.preventDefault();
      if (closedby === 'none') return;
      onCloseRef.current();
    };

    const handleClose = () => {
      // Reset returnValue to prevent stale values across opens
      dialog.returnValue = '';
      dialog.removeAttribute('data-closing');
      closingRef.current = false;
      if (!open) {
        setMounted(false);
      } else {
        onCloseRef.current();
      }
    };

    dialog.addEventListener('cancel', handleCancel);
    dialog.addEventListener('close', handleClose);

    // Mandatory Safari light-dismiss fallback when closedby="any" is unsupported
    let removeFallback: (() => void) | null = null;
    if (closedby === 'any' && !('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (ev: PointerEvent): boolean => {
        const r = dialog.getBoundingClientRect();
        return ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom;
      };
      const onDown = (ev: PointerEvent) => {
        pressedOutside = isOutside(ev);
      };
      const onUp = (ev: PointerEvent) => {
        if (pressedOutside && isOutside(ev)) {
          onCloseRef.current();
        }
        pressedOutside = false;
      };
      dialog.addEventListener('pointerdown', onDown);
      dialog.addEventListener('pointerup', onUp);
      removeFallback = () => {
        dialog.removeEventListener('pointerdown', onDown);
        dialog.removeEventListener('pointerup', onUp);
      };
    }

    return () => {
      dialog.removeEventListener('cancel', handleCancel);
      dialog.removeEventListener('close', handleClose);
      removeFallback?.();
    };
  }, [mounted, open, closedby]);

  if (!mounted) return null;

  return (
    <dialog
      ref={dialogRef}
      class="arcade-dialog"
      aria-labelledby={titleId}
      {...({ closedby } as Record<string, unknown>)}
    >
      <div class="dialog-header">
        <h1 id={titleId} class="dialog-title">
          {title}
        </h1>
        {closedby !== 'none' && (
          <button
            type="button"
            class="dialog-close-btn"
            aria-label={`Close ${title}`}
            onClick={onClose}
          >
            ✕
          </button>
        )}
      </div>
      <div class="dialog-body">{children}</div>
    </dialog>
  );
}
