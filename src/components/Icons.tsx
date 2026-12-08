import React from "react";

export function TwigAccent({ className = "" }: { className?: string }) {
  return (
    <svg
      className={className}
      width="110"
      height="34"
      viewBox="0 0 110 34"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M4 18 C32 20, 66 25, 104 30"
        stroke="#7b6548"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d="M28 20 C22 10, 12 8, 8 11 C13 18, 22 20, 28 20 Z"
        fill="#6b9362"
        stroke="#496a42"
        strokeWidth="1.2"
      />
      <path
        d="M46 22 C44 10, 52 4, 59 7 C57 15, 51 20, 46 22 Z"
        fill="#7ba36f"
        stroke="#496a42"
        strokeWidth="1.2"
      />
      <path
        d="M36 22 C33 28, 26 32, 21 30 C25 24, 31 22, 36 22 Z"
        fill="#5e8655"
        stroke="#43633c"
        strokeWidth="1.1"
      />
    </svg>
  );
}

export function SketchCheckbox({ checked }: { checked: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M3.5 4.2 C6.5 3.4, 13.5 3.6, 16.2 4.3 C16.9 7.8, 16.7 13.4, 16.1 16.1 C12.4 16.8, 6.7 16.6, 3.8 16.0 C3.2 12.6, 3.1 7.2, 3.5 4.2 Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill={checked ? "currentColor" : "none"}
        fillOpacity={checked ? 0.14 : 0}
      />
      {checked && (
        <path
          d="M6.2 10.3 L9.1 13.1 L14.4 6.9"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

export function SketchDivider() {
  return (
    <svg
      width="100%"
      height="14"
      viewBox="0 0 400 14"
      preserveAspectRatio="none"
      fill="none"
      aria-hidden="true"
      style={{ display: "block", margin: "8px 0", opacity: 0.55 }}
    >
      <path
        d="M4 7 Q 45 4, 90 7 T 180 7 T 270 7 T 360 7 Q 380 8, 396 6"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeDasharray="6 5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function MenuIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path d="M3 5.5H17M3 10H14M3 14.5H17" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function PlusIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path d="M10 4V16M4 10H16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function SearchIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <circle cx="9" cy="9" r="5.5" stroke="currentColor" strokeWidth="1.7" />
      <path d="M13.5 13.5L17 17" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function PinIcon({ filled = false }: { filled?: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M7 3.5H13L12.2 8.5L14.5 11V12.5H10.7V17L10 18L9.3 17V12.5H5.5V11L7.8 8.5L7 3.5Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
        fill={filled ? "currentColor" : "none"}
      />
    </svg>
  );
}

export function TrashIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M4.5 5.5H15.5M7.5 5.5V3.8H12.5V5.5M6 5.5L6.7 16.2H13.3L14 5.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function DownloadIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M10 3.5V12.5M10 12.5L6.5 9M10 12.5L13.5 9M4 15.5H16"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function SunMoonIcon({ dark }: { dark: boolean }) {
  return dark ? (
    <svg width="15" height="15" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <circle cx="10" cy="10" r="3.8" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M10 2.5V4.2M10 15.8V17.5M2.5 10H4.2M15.8 10H17.5M4.7 4.7L5.9 5.9M14.1 14.1L15.3 15.3M15.3 4.7L14.1 5.9M5.9 14.1L4.7 15.3"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  ) : (
    <svg width="15" height="15" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M15.5 12.6A6 6 0 0 1 7.4 4.5a6.2 6.2 0 1 0 8.1 8.1Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function BirdBadgeIcon({ active }: { active: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true" style={{ opacity: active ? 1 : 0.45 }}>
      <path
        d="M6 15C4.5 11.5 7.5 7 12.5 8C16 8.6 18 11.5 16.5 15.5C14.8 18.5 8.5 18.5 6 15Z"
        fill="currentColor"
      />
      <path d="M16.5 10L21 9L17 12.2Z" fill="currentColor" />
      <path d="M6 13.5L2 9.5L4.3 15Z" fill="currentColor" />
    </svg>
  );
}
