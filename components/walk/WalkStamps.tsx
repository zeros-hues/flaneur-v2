"use client";

import { useId } from "react";

/**
 * Carved Vermilion (#D9381E) square FL / 02 dry-ink hanko seal for Page 02: The Walk.
 * 1.25px vector geometry with subtle organic dry-ink paper roughness and 140ms tactile press.
 */
export function WalkHankoSeal({
  pressed = false,
  size = 34,
  className,
}: {
  pressed?: boolean;
  size?: number;
  className?: string;
}) {
  const rawId = useId();
  const filterId = `walk-hanko-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  return (
    <span
      className={["walk-hanko", pressed ? "walk-hanko--pressed" : "", className].filter(Boolean).join(" ")}
      aria-hidden="true"
    >
      <svg viewBox="0 0 46 46" width={size} height={size} fill="none">
        <defs>
          <filter id={filterId} x="-5%" y="-5%" width="110%" height="110%">
            <feTurbulence type="fractalNoise" baseFrequency="0.95" numOctaves="2" seed="11" result="noise" />
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="0.55" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </defs>
        <g filter={`url(#${filterId})`}>
          <rect x="2" y="2" width="42" height="42" rx="3" stroke="currentColor" strokeWidth="1.25" />
          <line x1="8" y1="38" x2="38" y2="8" stroke="currentColor" strokeWidth="1.05" strokeOpacity="0.72" />
        </g>
        <text
          x="7.8"
          y="18"
          fill="currentColor"
          fontSize="11.5"
          fontWeight="500"
          fontFamily="var(--mono)"
          letterSpacing="-0.02em"
        >
          FL
        </text>
        <text
          x="23.4"
          y="37.6"
          fill="currentColor"
          fontSize="11.5"
          fontWeight="500"
          fontFamily="var(--mono)"
          letterSpacing="-0.02em"
        >
          02
        </text>
      </svg>
    </span>
  );
}

/** Minimalist hairline feather / quill icon (14px) — replaces "Your note:" text across The Walk. */
export function WalkFeatherIcon({
  size = 14,
  className,
  decorative = false,
}: {
  size?: number;
  className?: string;
  decorative?: boolean;
}) {
  return (
    <svg
      className={["walk-feather", className].filter(Boolean).join(" ")}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      role={decorative ? undefined : "img"}
      aria-hidden={decorative ? "true" : undefined}
      aria-label={decorative ? undefined : "Your note"}
    >
      <path
        d="M13.5 2.5C10.4 2.7 7.6 4.4 5.8 6.8C4.6 8.4 3.9 10.2 3.5 12.2L2.5 13.5M13.5 2.5C13.1 5.6 11.4 8.3 8.9 9.9C7.4 10.9 5.6 11.4 3.8 11.7M13.5 2.5L5.2 10.8"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
