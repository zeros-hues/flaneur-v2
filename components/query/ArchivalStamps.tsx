"use client";

import { useId } from "react";

/**
 * Carved Vermilion (#D9381E) square FL / 01 hanko seal.
 * Crisp 1.25px vector geometry with ultra-subtle dry-ink roughness.
 */
export function HankoSeal({
  pressed = false,
  size = 44,
  code = "01",
  className,
}: {
  pressed?: boolean;
  size?: number;
  code?: string;
  className?: string;
}) {
  const rawId = useId();
  const filterId = `hanko-ink-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  return (
    <span
      className={["hanko-seal", pressed ? "hanko-seal--pressed" : "", className].filter(Boolean).join(" ")}
      aria-hidden="true"
    >
      <svg viewBox="0 0 46 46" width={size} height={size} fill="none">
        <defs>
          <filter id={filterId} x="-5%" y="-5%" width="110%" height="110%">
            <feTurbulence type="fractalNoise" baseFrequency="0.95" numOctaves="2" seed="7" result="noise" />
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
          x="23.8"
          y="37.6"
          fill="currentColor"
          fontSize="11.5"
          fontWeight="500"
          fontFamily="var(--mono)"
          letterSpacing="-0.02em"
        >
          {code}
        </text>
      </svg>
    </span>
  );
}

/**
 * Octagonal dry-ink Vermilion CITY // ARCHIVE stamp matching the ground-truth Idle composition.
 */
export function ArchiveStamp({ className }: { className?: string }) {
  const rawId = useId();
  const filterId = `archive-ink-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  return (
    <span className={["archive-stamp", className].filter(Boolean).join(" ")} aria-hidden="true">
      <svg viewBox="0 0 88 52" width="82" height="48" fill="none">
        <defs>
          <filter id={filterId} x="-5%" y="-5%" width="110%" height="110%">
            <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="19" result="noise" />
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="0.55" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </defs>
        <g filter={`url(#${filterId})`}>
          <polygon
            points="14,2 74,2 86,14 86,38 74,50 14,50 2,38 2,14"
            stroke="currentColor"
            strokeWidth="1.25"
          />
          <polygon
            points="15.8,5 72.2,5 83,15.8 83,36.2 72.2,47 15.8,47 5,36.2 5,15.8"
            stroke="currentColor"
            strokeWidth="0.75"
            strokeOpacity="0.6"
          />
        </g>
        <text
          x="44"
          y="23.2"
          textAnchor="middle"
          fill="currentColor"
          fontSize="9.8"
          fontWeight="500"
          fontFamily="var(--mono)"
          letterSpacing="0.06em"
        >
          CITY //
        </text>
        <text
          x="44"
          y="35.6"
          textAnchor="middle"
          fill="currentColor"
          fontSize="9.8"
          fontWeight="500"
          fontFamily="var(--mono)"
          letterSpacing="0.06em"
        >
          ARCHIVE
        </text>
      </svg>
    </span>
  );
}
