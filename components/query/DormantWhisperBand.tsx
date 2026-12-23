"use client";

import Link from "next/link";
import { useState, type KeyboardEvent } from "react";
import { playHankoThud } from "@/lib/audio/hanko";
import type { DormantMatchItem } from "@/lib/query/blocks";
import { HankoSeal } from "./ArchivalStamps";

function WhisperFeatherIcon() {
  return (
    <svg
      className="dormant-band__feather"
      width="13"
      height="13"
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

/**
 * Strictly secondary, opt-in whisper band surfacing dormant bulk-imported records
 * below the Stamped Trail without polluting primary discovery counts or TRAIL SYNTHESIS.
 * Supports inline feather-note promotion via POST /api/memory/[id]/promote (ZERO modals).
 */
export function DormantWhisperBand({
  matches,
  hasStampedResults,
}: {
  matches: DormantMatchItem[];
  hasStampedResults: boolean;
}) {
  const [expanded, setExpanded] = useState(!hasStampedResults);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [stampedIds, setStampedIds] = useState<Record<string, boolean>>({});
  const [pressedId, setPressedId] = useState<string | null>(null);
  const [errorById, setErrorById] = useState<Record<string, string>>({});

  if (matches.length === 0) return null;

  async function promoteItem(item: DormantMatchItem) {
    if (busyId) return;
    setBusyId(item.id);
    setErrorById((prev) => ({ ...prev, [item.id]: "" }));

    try {
      const trimmedNote = noteDraft.trim();
      const response = await fetch(`/api/memory/${encodeURIComponent(item.id)}/promote`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(trimmedNote ? { reasonForNoticing: trimmedNote } : {}),
      });
      if (!response.ok) {
        setErrorById((prev) => ({
          ...prev,
          [item.id]: response.status === 401 ? "Sign in again to stamp this record." : "Could not stamp right now.",
        }));
        return;
      }

      playHankoThud();
      setPressedId(item.id);
      window.setTimeout(() => {
        setPressedId((current) => (current === item.id ? null : current));
      }, 180);

      setStampedIds((prev) => ({ ...prev, [item.id]: true }));
      setEditingId(null);
      setNoteDraft("");
    } catch {
      setErrorById((prev) => ({ ...prev, [item.id]: "Could not stamp right now." }));
    } finally {
      setBusyId(null);
    }
  }

  function onNoteKeyDown(event: KeyboardEvent<HTMLInputElement>, item: DormantMatchItem) {
    if (event.key === "Enter") {
      event.preventDefault();
      void promoteItem(item);
    } else if (event.key === "Escape") {
      event.preventDefault();
      setEditingId(null);
      setNoteDraft("");
    }
  }

  return (
    <section className="dormant-band" aria-label="Dormant archive matches">
      <div className="dormant-band__head">
        <div className="dormant-band__title-group">
          <h2 className="dormant-band__eyebrow">
            FROM YOUR DORMANT ARCHIVE ({matches.length})
          </h2>
          <p className="dormant-band__hint">
            Imported background records — outside your stamped trail until you stamp one.
          </p>
        </div>
        <button
          type="button"
          className="dormant-band__toggle"
          aria-expanded={expanded}
          onClick={() => setExpanded((prev) => !prev)}
        >
          {expanded ? "HIDE" : "SHOW"}
        </button>
      </div>

      {expanded && (
        <ol className="dormant-band__list">
          {matches.map((item, idx) => {
            const isStamped = Boolean(stampedIds[item.id]);
            const isEditing = editingId === item.id;
            const isBusy = busyId === item.id;
            const itemError = errorById[item.id];
            const ordinal = `D${idx + 1}`;

            return (
              <li
                key={item.id}
                className="dormant-slip"
                data-stamped={isStamped ? "" : undefined}
              >
                <span className="dormant-slip__index" aria-hidden="true">
                  {ordinal}
                </span>

                <div className="dormant-slip__body">
                  <div className="dormant-slip__top">
                    <Link href={item.href} className="dormant-slip__headline">
                      {item.label}
                    </Link>
                    {isStamped && (
                      <HankoSeal
                        size={24}
                        pressed={pressedId === item.id}
                        className="dormant-slip__seal"
                      />
                    )}
                  </div>

                  <p className="dormant-slip__meta">
                    <span>{item.kind === "person" ? "DORMANT CONNECTION" : "SAVED POST"}</span>
                    {item.subtitle && (
                      <>
                        <span className="dormant-slip__dot" aria-hidden="true">
                          ·
                        </span>
                        <span>{item.subtitle}</span>
                      </>
                    )}
                  </p>

                  {isEditing && !isStamped && (
                    <div className="dormant-slip__inline-form">
                      <label className="dormant-slip__note-wrap">
                        <WhisperFeatherIcon />
                        <input
                          type="text"
                          className="dormant-slip__note-input"
                          value={noteDraft}
                          onChange={(e) => setNoteDraft(e.target.value)}
                          onKeyDown={(e) => onNoteKeyDown(e, item)}
                          placeholder="Optional — why does this matter now?"
                          aria-label={`Optional note for ${item.label}`}
                          maxLength={4000}
                          autoFocus
                          disabled={isBusy}
                        />
                      </label>
                      <div className="dormant-slip__inline-actions">
                        <button
                          type="button"
                          className="dormant-slip__confirm"
                          disabled={isBusy}
                          onClick={() => void promoteItem(item)}
                        >
                          {isBusy ? "STAMPING…" : "STAMP & KEEP →"}
                        </button>
                        <button
                          type="button"
                          className="dormant-slip__cancel"
                          disabled={isBusy}
                          onClick={() => {
                            setEditingId(null);
                            setNoteDraft("");
                          }}
                        >
                          ESC
                        </button>
                      </div>
                    </div>
                  )}

                  {itemError && (
                    <p className="dormant-slip__error" role="alert">
                      {itemError}
                    </p>
                  )}

                  {!isEditing && (
                    <div className="dormant-slip__actions">
                      {isStamped ? (
                        <Link href={item.href} className="dormant-slip__stamped-link">
                          STAMPED · OPEN DOSSIER →
                        </Link>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="dormant-slip__stamp-btn"
                            onClick={() => {
                              setEditingId(item.id);
                              setNoteDraft("");
                            }}
                          >
                            STAMP TO TRAIL →
                          </button>
                          <Link href={item.href} className="dormant-slip__inspect-link">
                            INSPECT ↗
                          </Link>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
