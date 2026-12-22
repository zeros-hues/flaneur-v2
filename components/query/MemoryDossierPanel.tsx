"use client";

import Link from "next/link";
import { forwardRef } from "react";
import type { StreetSlip } from "@/lib/street/dossier";
import { ArchivalThumbnail } from "./ArchivalThumbnail";

export interface MemoryDossierPanelProps {
  slip: StreetSlip | null;
  displayIndex: number;
  activeThread: string | null;
  onToggleThread: (threadKey: string) => void;
  onJumpToSlip: (targetSlipId: string) => void;
}

function CrosshairGlyph() {
  return (
    <svg
      className="dossier__crosshair"
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="7" cy="7" r="4.2" stroke="currentColor" strokeWidth="1" />
      <line x1="7" y1="0.75" x2="7" y2="3.2" stroke="currentColor" strokeWidth="1" />
      <line x1="7" y1="10.8" x2="7" y2="13.25" stroke="currentColor" strokeWidth="1" />
      <line x1="0.75" y1="7" x2="3.2" y2="7" stroke="currentColor" strokeWidth="1" />
      <line x1="10.8" y1="7" x2="13.25" y2="7" stroke="currentColor" strokeWidth="1" />
    </svg>
  );
}

/**
 * Sticky Right-Column Inspector — `MEMORY DOSSIER // [INDEX]` (Luminous Edition).
 * Flat ~90% warm-ivory luminous gradient with 1px warm neutral hairline, zero drop shadows,
 * full-bleed unpadded 1-bit dithered preview (or smooth monochrome portrait for people),
 * clickable LINKED IN YOUR TRAIL jumps, interactive SHARED THREADS spotlight tags,
 * plain-English PROVENANCE, and direct full-memory / original-source footer actions.
 */
export const MemoryDossierPanel = forwardRef<HTMLElement, MemoryDossierPanelProps>(
  function MemoryDossierPanel(
    { slip, displayIndex, activeThread, onToggleThread, onJumpToSlip },
    ref,
  ) {
    if (!slip) return null;

    const ordinal = String(displayIndex + 1).padStart(2, "0");

    return (
      <aside ref={ref} className="dossier" aria-label={`Memory Dossier ${ordinal}`}>
        <header className="dossier__head">
          <h2 className="dossier__title">MEMORY DOSSIER // {ordinal}</h2>
          <CrosshairGlyph />
        </header>

        <div key={slip.id} className="dossier__content">
          <div className="dossier__media">
            <ArchivalThumbnail
              kind={slip.thumbnail.kind}
              src={slip.thumbnail.src}
              snapshotId={slip.thumbnail.snapshotId}
              domain={slip.thumbnail.domain}
              label={slip.thumbnail.label}
              seed={slip.thumbnail.seed}
              variant="dossier"
            />
          </div>

          <div className="dossier__sections">
            <section className="dossier__section">
              <p className="dossier__label">WHO</p>
              <p className="dossier__value">
                <span className="dossier__who-name">{slip.who}</span>
                {slip.whoContext && (
                  <>
                    <span className="dossier__sep" aria-hidden="true">
                      {" "}
                      ·{" "}
                    </span>
                    <span className="dossier__who-context">{slip.whoContext}</span>
                  </>
                )}
              </p>
            </section>

            <section className="dossier__section">
              <p className="dossier__label">LINKED IN YOUR TRAIL</p>
              {slip.linkedInTrail.length > 0 ? (
                <ul className="dossier__crossrefs">
                  {slip.linkedInTrail.map((refItem) => (
                    <li key={refItem.targetSlipId}>
                      <button
                        type="button"
                        className="dossier__crossref-btn"
                        onClick={() => onJumpToSlip(refItem.targetSlipId)}
                      >
                        <span aria-hidden="true">→</span> {refItem.label}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="dossier__quiet">Standalone entry in this query</p>
              )}
            </section>

            <section className="dossier__section">
              <p className="dossier__label">SHARED THREADS</p>
              {slip.sharedThreads.length > 0 ? (
                <div className="dossier__threads" role="group" aria-label="Filter by shared thread">
                  {slip.sharedThreads.map((tag) => {
                    const isSelected = activeThread === tag.key;
                    return (
                      <button
                        key={tag.key}
                        type="button"
                        className={`dossier__thread${isSelected ? " dossier__thread--active" : ""}`}
                        aria-pressed={isSelected}
                        onClick={() => onToggleThread(tag.key)}
                      >
                        {tag.label}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="dossier__quiet">No shared concept tags recorded yet</p>
              )}
            </section>

            <section className="dossier__section">
              <p className="dossier__label">PROVENANCE</p>
              <p className="dossier__value dossier__provenance">{slip.provenanceSummary}</p>
            </section>
          </div>

          <footer className="dossier__foot">
            <Link href={slip.href} className="dossier__action">
              OPEN FULL MEMORY →
            </Link>
            {slip.sourceUrl && (
              <a
                href={slip.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="dossier__action dossier__action--secondary"
              >
                ORIGINAL SOURCE ↗
              </a>
            )}
          </footer>
        </div>
      </aside>
    );
  },
);
