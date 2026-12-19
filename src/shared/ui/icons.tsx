// AZart icons (pure SVG, stroke = currentColor).
// Extracted from App.tsx: this file contains no logic or state, only rendering.
export function IcoPalette() {
  return (
    <svg
      width="34"
      height="34"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 3a9 9 0 1 0 0 18c1.4 0 2.4-.9 2.4-2.1 0-1.3-1.1-1.7-1.1-2.7 0-.8.7-1.4 1.6-1.4H16a4.6 4.6 0 0 0 4.6-4.6C20.6 6.1 16.8 3 12 3z" />
      <circle cx="7.6" cy="10.6" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="11" cy="7.4" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="15.2" cy="9" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="8" cy="15.2" r="1.1" fill="currentColor" stroke="none" />
    </svg>
  );
}

// Footer social icons (inline SVG, stroke = currentColor) - as in the demo footer.
export function IcoYT() {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="2.5" y="5.5" width="19" height="13" rx="3.5" />
      <path d="M10.5 9.5l4.5 2.5-4.5 2.5z" fill="currentColor" stroke="none" />
    </svg>
  );
}
export function IcoFB() {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="9" />
      <path
        d="M13.5 20.5v-6.7h2.2l.35-2.6h-2.55V9.4c0-.75.25-1.3 1.35-1.3h1.45V5.8c-.25-.03-1.1-.1-2.1-.1-2.1 0-3.55 1.28-3.55 3.65v2.85H8v2.6h2.35v6.7z"
        fill="currentColor"
        stroke="none"
      />
    </svg>
  );
}
export function IcoTG() {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M21 3.5L10.5 13.5" />
      <path d="M21 3.5l-6.5 17-3.5-6.5L3.5 10z" />
      <path d="M10.5 13.5L14 20" />
    </svg>
  );
}
export function IcoMail() {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="M3.5 7l8.5 6 8.5-6" />
    </svg>
  );
}

export function IcoShare() {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <path d="M8.6 13.5l6.8 4" />
      <path d="M15.4 6.5l-6.8 4" />
    </svg>
  );
}

export function IcoCheck() {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 13l4 4L19 7" />
    </svg>
  );
}

export function IcoZoomIn() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.8-3.8" />
      <path d="M11 8v6" />
      <path d="M8 11h6" />
    </svg>
  );
}

export function IcoRoom() {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="6" y="3.5" width="12" height="8" rx="1.2" />
      <path d="M4 16.5v-1.2a2.3 2.3 0 0 1 2.3-2.3h11.4a2.3 2.3 0 0 1 2.3 2.3v1.2" />
      <path d="M2.5 16.5h19v3a1 1 0 0 1-1 1h-17a1 1 0 0 1-1-1v-3z" />
      <path d="M5 20.5v1" />
      <path d="M19 20.5v1" />
    </svg>
  );
}

export function IcoHeart({ filled = false }: { filled?: boolean }) {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 20.5s-7.5-4.7-9.2-9.2C1.6 8 3.6 4.5 7 4.5c2 0 3.6 1.1 5 2.7 1.4-1.6 3-2.7 5-2.7 3.4 0 5.4 3.5 4.2 6.8-1.7 4.5-9.2 9.2-9.2 9.2z" />
    </svg>
  );
}

export function IcoSliders() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 7h10" />
      <path d="M18 7h2" />
      <circle cx="16" cy="7" r="2" />
      <path d="M4 17h4" />
      <path d="M12 17h8" />
      <circle cx="10" cy="17" r="2" />
    </svg>
  );
}

export function IcoSearch() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}
