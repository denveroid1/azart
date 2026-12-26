import { useEffect, useRef, useState } from 'react';
import { subscribeNotifications } from '@/shared/core/errors.ts';

interface ToastItem {
  id: number;
  message: string;
}

const TOAST_AUTO_DISMISS_MS = 6000;

export default function ToastHost({ closeLabel }: { closeLabel: string }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);
  const timers = useRef<Map<number, number>>(new Map());

  useEffect(() => {
    const activeTimers = timers.current;
    const unsubscribe = subscribeNotifications((message) => {
      const id = nextId.current++;
      setItems((prev) => [...prev.slice(-2), { id, message }]);
      const timerId = window.setTimeout(() => {
        setItems((prev) => prev.filter((item) => item.id !== id));
        activeTimers.delete(id);
      }, TOAST_AUTO_DISMISS_MS);
      activeTimers.set(id, timerId);
    });
    return () => {
      unsubscribe();
      for (const timerId of activeTimers.values()) window.clearTimeout(timerId);
      activeTimers.clear();
    };
  }, []);

  if (items.length === 0) return null;

  const dismiss = (id: number) => {
    const timerId = timers.current.get(id);
    if (timerId !== undefined) {
      window.clearTimeout(timerId);
      timers.current.delete(id);
    }
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  return (
    <div className="toastHost" aria-live="polite" aria-atomic="false">
      {items.map((item) => (
        <div key={item.id} className="toastItem" role="alert">
          <span className="toastText">{item.message}</span>
          <button
            type="button"
            className="toastClose"
            aria-label={closeLabel}
            onClick={() => dismiss(item.id)}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
