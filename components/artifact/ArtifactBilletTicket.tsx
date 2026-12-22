"use client";

import { useId } from "react";
import type { BilletNoteSegment } from "@/lib/artifact/view-model";

function BilletFeatherIcon() {
  return (
    <svg
      className="art-billet__feather"
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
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

function SplitHankoStamp({ filterId }: { filterId: string }) {
  return (
    <svg
      className="art-billet__seal"
      viewBox="0 0 52 52"
      width="48"
      height="48"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <filter id={filterId} x="-6%" y="-6%" width="112%" height="112%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.95"
            numOctaves="2"
            seed="9"
            result="noise"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="noise"
            scale="0.65"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </defs>
      <g filter={`url(#${filterId})`}>
        <rect
          x="2.5"
          y="2.5"
          width="47"
          height="47"
          rx="3"
          stroke="currentColor"
          strokeWidth="1.6"
        />
        <line
          x1="10"
          y1="42"
          x2="42"
          y2="10"
          stroke="currentColor"
          strokeWidth="1.25"
          strokeOpacity="0.82"
        />
      </g>
      <text
        x="8.5"
        y="21"
        fill="currentColor"
        fontSize="13.5"
        fontWeight="600"
        fontFamily="var(--mono)"
        letterSpacing="-0.02em"
      >
        FL
      </text>
      <text
        x="26.5"
        y="42"
        fill="currentColor"
        fontSize="13.5"
        fontWeight="600"
        fontFamily="var(--mono)"
        letterSpacing="-0.02em"
      >
        01
      </text>
    </svg>
  );
}

/**
 * Right-margin sticky torn `Le Billet` pocket ticket — closes the 1:1 physical loop with
 * Flaneur's Chrome extension popup. Borderless warm cream-ivory (#FAF7EE), zero drop shadow,
 * serrated scalloped top edge, fibrous torn bottom edge, hairline feather note, and bottom-right
 * split Vermilion FL / hanko stamp visually clipped across the tear.
 */
export function ArtifactBilletTicket({
  slipNumber,
  platform,
  author,
  dateShort,
  captureNote,
  noteSegments,
  hasMatchedPassage,
  onHighlightBoost,
}: {
  slipNumber: string;
  platform: string;
  author: string | null;
  dateShort: string;
  captureNote: string | null;
  noteSegments: BilletNoteSegment[];
  hasMatchedPassage: boolean;
  onHighlightBoost: (active: boolean) => void;
}) {
  const reactId = useId();
  const filterId = `art-billet-seal-${reactId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  const metaLine = [platform, author?.toUpperCase(), dateShort].filter(Boolean).join(" · ");

  return (
    <aside
      className="art-billet"
      aria-label="Capture billet"
      tabIndex={hasMatchedPassage ? 0 : undefined}
      onPointerEnter={(event) => {
        if (event.pointerType !== "touch" && hasMatchedPassage) onHighlightBoost(true);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType !== "touch" && hasMatchedPassage) onHighlightBoost(false);
      }}
      onFocus={() => {
        if (hasMatchedPassage) onHighlightBoost(true);
      }}
      onBlur={() => {
        if (hasMatchedPassage) onHighlightBoost(false);
      }}
    >
      <span className="art-billet__scallop-top" aria-hidden="true" />

      <div className="art-billet__body">
        <span className="art-billet__grain" aria-hidden="true" />

        <div className="art-billet__inner">
          <div className="art-billet__slip-row">
            <span className="art-billet__slip-no">{slipNumber}</span>
          </div>

          <div className="art-billet__title-row">
            <p className="art-billet__title">FLÂNEUR · BILLET DE CAPTURE</p>
          </div>

          <div className="art-billet__meta-row">
            <p className="art-billet__meta">{metaLine}</p>
          </div>

          <div className="art-billet__note-row">
            <BilletFeatherIcon />
            {captureNote ? (
              <p className="art-billet__note">
                {noteSegments.map((seg, i) =>
                  seg.highlighted ? (
                    <mark key={i} className="art-billet__hl">
                      {seg.text}
                    </mark>
                  ) : (
                    <span key={i}>{seg.text}</span>
                  ),
                )}
              </p>
            ) : (
              <p className="art-billet__note art-billet__note--empty">
                Pocketed without a note.
              </p>
            )}
          </div>
        </div>

        {/* Bottom-right tilted Vermilion FL / hanko stamp clipped across the fibrous tear */}
        <div className="art-billet__seal-clip" aria-hidden="true">
          <SplitHankoStamp filterId={filterId} />
        </div>
      </div>

      <span className="art-billet__tear-bottom" aria-hidden="true" />
    </aside>
  );
}
