import { useEffect, useRef } from 'react';

interface ModalProps {
  open: boolean;
  label: string;
  className?: string; // extra classes for the overlay, e.g. 'formModal'
  boxClassName?: string; // extra classes for the box, e.g. 'workFormBox'
  onOverlayClick?: () => void;
  onEscape?: () => void; // optional: AdminPanel manages its own Escape order
  // (detail first, then panel), so it does not pass this
  children: React.ReactNode;
}

const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

// Open-modal counter: only the first modal stores the original overflow value,
// and only the last one to close restores it. Otherwise, closing the outer modal
// before the inner one would restore hidden, leaving the page permanently unscrollable.
let openModalCount = 0;
let savedBodyOverflow: string | null = null;

// Shared modal: focus trap (Tab stays inside) + focus returns to the opener.
// Escape is handled here only when onEscape is passed — on window in the capture phase:
// this catches it when focus is on body (for example, after clicking an empty area in a form),
// and before AdminPanel/App bubble handlers, so the form does not close the admin panel.
export default function Modal(props: ModalProps) {
  const { open, label, className, boxClassName, onOverlayClick, onEscape, children } = props;
  const boxRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<Element | null>(null);
  const escapeRef = useRef(onEscape);
  escapeRef.current = onEscape;
  // Store the opener on the first render of the open modal.
  // By the time useEffect runs, React has already applied autoFocus inside the modal (the "×" button),
  // so document.activeElement is that button, not the opener; focus restoration would target body.
  // During render, the commit has not happened yet, so activeElement is still the opener.
  if (open && openerRef.current === null) openerRef.current = document.activeElement;
  useEffect(() => {
    if (!open) return;
    const box = boxRef.current;
    if (!box) return;
    if (openModalCount === 0) {
      savedBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    openModalCount++;
    const t = window.setTimeout(() => {
      // Focus with preventScroll only; otherwise the browser scrolls the page
      // to the focused element (causing jumps when entering or leaving the admin panel).
      const el = box.querySelector<HTMLElement>(FOCUSABLE);
      if (el) el.focus({ preventScroll: true });
      else {
        box.tabIndex = -1;
        box.focus({ preventScroll: true });
      }
    }, 0);
    // Handle Escape on window in capture phase: catch it both inside the modal and when body has focus.
    // stopPropagation prevents the event from reaching AdminPanel/App bubble handlers.
    const onEscapeKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !escapeRef.current) return;
      e.stopPropagation();
      escapeRef.current();
    };
    window.addEventListener('keydown', onEscapeKey, true);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      e.stopPropagation(); // nested modal traps first; outer box must not re-trap
      const items = Array.from(box.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => !el.hasAttribute('disabled') && el.offsetParent !== null,
      );
      if (!items.length) {
        e.preventDefault();
        return;
      }
      const first = items[0],
        last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus({ preventScroll: true });
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus({ preventScroll: true });
      }
    };
    box.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(t);
      box.removeEventListener('keydown', onKey);
      window.removeEventListener('keydown', onEscapeKey, true);
      const opener = openerRef.current;
      openerRef.current = null; // чтобы следующее открытие запомнило нового opener
      if (opener instanceof HTMLElement && document.contains(opener))
        opener.focus({ preventScroll: true });
      openModalCount = Math.max(0, openModalCount - 1);
      if (openModalCount === 0) {
        document.body.style.overflow = savedBodyOverflow ?? '';
        savedBodyOverflow = null;
      }
    };
  }, [open]);
  if (!open) return null;
  return (
    <div className={`modal${className ? ' ' + className : ''}`} onClick={onOverlayClick}>
      <div
        ref={boxRef}
        className={`modalBox${boxClassName ? ' ' + boxClassName : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}
