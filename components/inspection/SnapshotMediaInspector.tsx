"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { InkLine } from "@/components/ink/InkLine";
import type { SnapshotMediaSummary } from "@/lib/media/inspection";
import {
  buildMediaColophon,
  describeMediaState,
  formatIsoTimestamp,
  mediaActionErrorCopy,
  mediaActionFlags,
} from "@/lib/media/inspection-view";

interface InspectionPayload {
  snapshotId: string;
  items: SnapshotMediaSummary[];
}

function MediaPlate({
  item,
  onChanged,
}: {
  item: SnapshotMediaSummary;
  onChanged: () => Promise<void>;
}) {
  const story = describeMediaState(item.state);
  const actions = mediaActionFlags(item);
  const colophon = buildMediaColophon(item);

  const [loaded, setLoaded] = useState(false);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [previewAttempt, setPreviewAttempt] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [confirmingErase, setConfirmingErase] = useState(false);
  const [busyAction, setBusyAction] = useState<"withdraw" | "cancel" | "erase" | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const plateButtonRef = useRef<HTMLButtonElement>(null);
  const lightboxCloseRef = useRef<HTMLButtonElement>(null);
  const eraseButtonRef = useRef<HTMLButtonElement>(null);
  const keepEraseRef = useRef<HTMLButtonElement>(null);

  // Focus management and keyboard ergonomics for the archival lightbox.
  useEffect(() => {
    if (!lightboxOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    lightboxCloseRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setLightboxOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKey);
      plateButtonRef.current?.focus();
    };
  }, [lightboxOpen]);

  // Focus the safe "keep" control on inline erase confirmation so an accidental Enter cannot erase.
  useEffect(() => {
    if (!confirmingErase) return;
    keepEraseRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setConfirmingErase(false);
        eraseButtonRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirmingErase]);

  async function runAction(action: "withdraw" | "cancel" | "erase") {
    if (busyAction) return;
    setBusyAction(action);
    setFeedback(null);
    const url =
      action === "erase"
        ? `/api/media/v1/intents/${item.intentId}`
        : `/api/media/v1/intents/${item.intentId}/${action}`;
    const method = action === "erase" ? "DELETE" : "POST";
    try {
      const response = await fetch(url, { method, credentials: "same-origin", cache: "no-store" });
      if (!response.ok) {
        setFeedback(mediaActionErrorCopy(response.status, action));
        if (response.status === 409 || response.status === 410) await onChanged();
        return;
      }
      setConfirmingErase(false);
      setLightboxOpen(false);
      await onChanged();
    } catch {
      setFeedback(mediaActionErrorCopy(0, action));
    } finally {
      setBusyAction(null);
    }
  }

  const previewUrl = item.originalPath
    ? previewAttempt > 0
      ? `${item.originalPath}?attempt=${previewAttempt}`
      : item.originalPath
    : null;

  return (
    <figure className={`media-plate media-plate--${story.visualTone}`} aria-busy={busyAction !== null}>
      {actions.canViewPrint && previewUrl ? (
        <div className="media-plate__frame">
          {!previewFailed ? (
            <button
              ref={plateButtonRef}
              type="button"
              className="media-plate__trigger"
              onClick={() => setLightboxOpen(true)}
              aria-label={`Inspect full preserved print (${story.label})`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- Private session-authenticated binary route, never public CDN or image optimizer. */}
              <img
                key={previewUrl}
                src={previewUrl}
                alt={`Preserved visual context (${story.label})`}
                width={item.receipt?.width}
                height={item.receipt?.height}
                style={colophon.aspectRatio ? { aspectRatio: colophon.aspectRatio } : undefined}
                className={`media-plate__image${loaded ? " media-plate__image--loaded" : ""}`}
                onLoad={() => setLoaded(true)}
                onError={() => setPreviewFailed(true)}
              />
              <span className="media-plate__zoom-cue" aria-hidden="true">
                inspect full print
              </span>
            </button>
          ) : (
            <div className="media-plate__recess" role="status">
              <p className="media-plate__tombstone-title">Original print could not be rendered right now.</p>
              <button
                type="button"
                className="textlink small"
                onClick={() => {
                  setPreviewFailed(false);
                  setLoaded(false);
                  setPreviewAttempt((n) => n + 1);
                }}
              >
                retry preview
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="media-plate__recess" role="status">
          <p className="media-plate__tombstone-title">{story.headline}</p>
          <p className="media-plate__tombstone-copy">{story.narrative}</p>
        </div>
      )}

      <InkLine
        weight="rule"
        tone="faint"
        seed={`media-plate-${item.intentId}-${item.generation}`}
        duration={540}
        className="media-plate__rule"
      />

      <figcaption className="media-plate__colophon">
        <div className="media-plate__heading">
          <span className="media-plate__state">{story.headline}</span>
          <span className="media-plate__gen">gen {item.generation}</span>
        </div>

        {actions.canViewPrint && <p className="media-plate__narrative">{story.narrative}</p>}

        {colophon.summaryLine && <p className="media-plate__meta">{colophon.summaryLine}</p>}

        <div className="media-plate__actions">
          {actions.canDownloadOriginal && item.originalPath && (
            <a href={item.originalPath} download className="textlink small">
              download original
            </a>
          )}
          {actions.canWithdraw && (
            <button
              type="button"
              className="textlink small"
              disabled={busyAction !== null}
              onClick={() => void runAction("withdraw")}
            >
              {busyAction === "withdraw" ? "withdrawing…" : "withdraw"}
            </button>
          )}
          {actions.canCancel && (
            <button
              type="button"
              className="textlink small"
              disabled={busyAction !== null}
              onClick={() => void runAction("cancel")}
            >
              {busyAction === "cancel" ? "cancelling…" : "cancel"}
            </button>
          )}
          {actions.canErase && !confirmingErase && (
            <button
              ref={eraseButtonRef}
              type="button"
              className="textlink small media-plate__erase-link"
              disabled={busyAction !== null}
              onClick={() => {
                setFeedback(null);
                setConfirmingErase(true);
              }}
            >
              erase original
            </button>
          )}
        </div>

        {confirmingErase && (
          <div className="media-plate__confirm" role="region" aria-label="Confirm permanent erasure">
            <p className="media-plate__confirm-copy">
              Permanently erase original bytes and private selection details? A minimal tombstone stays in the ledger.
            </p>
            <div className="media-plate__confirm-actions">
              <button
                ref={keepEraseRef}
                type="button"
                className="textlink small"
                disabled={busyAction !== null}
                onClick={() => {
                  setConfirmingErase(false);
                  eraseButtonRef.current?.focus();
                }}
              >
                keep
              </button>
              <button
                type="button"
                className="textlink small media-plate__confirm-destructive"
                disabled={busyAction !== null}
                onClick={() => void runAction("erase")}
              >
                {busyAction === "erase" ? "erasing…" : "confirm permanent erasure"}
              </button>
            </div>
          </div>
        )}

        {feedback && (
          <p className="media-plate__feedback" role="status" aria-live="polite">
            {feedback}
          </p>
        )}

        <details className="media-plate__ledger">
          <summary>recorded ledger &amp; timestamps</summary>
          <dl className="media-plate__dl">
            <div>
              <dt>Selected</dt>
              <dd>{formatIsoTimestamp(item.selectedAt)}</dd>
            </div>
            <div>
              <dt>Registered</dt>
              <dd>{formatIsoTimestamp(item.registeredAt)}</dd>
            </div>
            {item.receipt && (
              <>
                <div>
                  <dt>Acquired</dt>
                  <dd>{formatIsoTimestamp(item.receipt.acquiredAt)}</dd>
                </div>
                <div>
                  <dt>Stored</dt>
                  <dd>{formatIsoTimestamp(item.receipt.storedAt)}</dd>
                </div>
                <div>
                  <dt>Method</dt>
                  <dd>{item.receipt.method}</dd>
                </div>
                <div>
                  <dt>Validation</dt>
                  <dd>{item.receipt.validation}</dd>
                </div>
                <div>
                  <dt>Byte SHA-256</dt>
                  <dd className="media-plate__mono">{item.receipt.byteHash}</dd>
                </div>
                <div>
                  <dt>Receipt SHA-256</dt>
                  <dd className="media-plate__mono">{item.receipt.receiptHash}</dd>
                </div>
              </>
            )}
            <div>
              <dt>Intent ID</dt>
              <dd className="media-plate__mono">{item.intentId}</dd>
            </div>
          </dl>
        </details>
      </figcaption>

      {lightboxOpen && previewUrl && (
        <div
          className="media-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="Full preserved visual print"
          onClick={(event) => {
            if (event.target === event.currentTarget) setLightboxOpen(false);
          }}
        >
          <div className="media-lightbox__sheet">
            <div className="media-lightbox__plate">
              {/* eslint-disable-next-line @next/next/no-img-element -- Authenticated full-scale archival view. */}
              <img src={previewUrl} alt={`Full preserved visual context (${story.label})`} className="media-lightbox__image" />
            </div>
            <div className="media-lightbox__bar">
              <p className="media-lightbox__meta">
                {story.headline}
                {colophon.summaryLine ? ` · ${colophon.summaryLine}` : ""}
              </p>
              <div className="media-lightbox__controls">
                {item.originalPath && (
                  <a href={item.originalPath} download className="textlink small">
                    download original
                  </a>
                )}
                <button
                  ref={lightboxCloseRef}
                  type="button"
                  className="textlink small"
                  onClick={() => setLightboxOpen(false)}
                >
                  close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </figure>
  );
}

/** Private owner-session Snapshot media inspector. Renders nothing while media is disabled or absent. */
export function SnapshotMediaInspector({ snapshotId }: { snapshotId: string }) {
  const [items, setItems] = useState<SnapshotMediaSummary[] | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await fetch(`/api/media/v1/snapshots/${encodeURIComponent(snapshotId)}`, {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!response.ok) {
        setItems(null);
        return;
      }
      const payload = (await response.json()) as InspectionPayload;
      setItems(Array.isArray(payload.items) ? payload.items : []);
    } catch {
      setItems(null);
    }
  }, [snapshotId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!items || items.length === 0) return null;

  return (
    <section className="media-inspector" aria-label="Preserved visual context">
      <h2>Preserved visual context</h2>
      <div className="media-inspector__stack">
        {items.map((item) => (
          <MediaPlate key={item.intentId} item={item} onChanged={load} />
        ))}
      </div>
    </section>
  );
}
