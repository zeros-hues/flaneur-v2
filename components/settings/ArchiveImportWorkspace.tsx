"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { HankoSeal } from "@/components/query/ArchivalStamps";
import { playHankoThud, playSlipLockClick } from "@/lib/audio/hanko";
import type { ImportBatchSnapshot, ImportJobStage } from "@/lib/import/job-metadata";
import type { ArchiveCounts, ImportPreviewSummary } from "@/lib/import/job-runner";

type UploadFormat = "connections_csv" | "saved_posts_json" | "saved_items_csv";

interface PendingUpload {
  subKind: UploadFormat;
  fileName: string;
  rawText: string;
  preview: ImportPreviewSummary;
}

const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;
const POLL_INTERVAL_MS = 2500;

const STAGE_STEPS: ReadonlyArray<{
  key: "uploading" | "writing_dormant" | "hydrating_and_embedding" | "complete";
  code: string;
  label: string;
}> = [
  { key: "uploading", code: "01", label: "UPLOADING" },
  { key: "writing_dormant", code: "02", label: "WRITING DORMANT" },
  { key: "hydrating_and_embedding", code: "03", label: "HYDRATING & EMBEDDING" },
  { key: "complete", code: "04", label: "COMPLETE" },
];

function stageRank(stage: ImportJobStage): number {
  if (stage === "uploading") return 0;
  if (stage === "writing_dormant") return 1;
  if (stage === "hydrating_and_embedding") return 2;
  if (stage === "complete") return 3;
  return 1;
}

function humanizePreviewApiError(code: string | undefined, format: UploadFormat): string {
  if (code === "file_too_large") return "This file exceeds the 12 MB browser upload limit.";
  if (code === "invalid_saved_posts_format") {
    return "This file does not look like a Saved Posts JSON or JSONL export.";
  }
  if (format === "connections_csv") {
    return "Could not read this CSV file. Make sure you selected LinkedIn's Connections.csv export.";
  }
  if (format === "saved_items_csv") {
    return "Could not read this CSV file. Make sure you selected LinkedIn's Saved_Items.csv export.";
  }
  return "Could not read this file. Export a JSON or JSONL file from Flaneur and try again.";
}

function formatShortNumber(value: number): string {
  return value.toLocaleString("en-US");
}

function formatSampleDate(raw: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const parsed = new Date(`${raw}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return raw;
  const months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  return `${months[parsed.getUTCMonth()]} ${parsed.getUTCDate()}, ${parsed.getUTCFullYear()}`;
}

export function ArchiveImportWorkspace({
  initialActiveJobs,
  initialHistory,
  initialCounts,
  onActiveStateChange,
}: {
  initialActiveJobs: ImportBatchSnapshot[];
  initialHistory: ImportBatchSnapshot[];
  initialCounts: ArchiveCounts;
  onActiveStateChange?: (state: { running: boolean; interrupted: boolean }) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [format, setFormat] = useState<UploadFormat>("connections_csv");
  const [dragOver, setDragOver] = useState(false);
  const [busy, setBusy] = useState<"preview" | "start" | "action" | null>(null);
  const [pending, setPending] = useState<PendingUpload | null>(null);
  const [sittingCap, setSittingCap] = useState<number>(250);
  const [enableVision, setEnableVision] = useState<boolean>(true);

  const [activeJobs, setActiveJobs] = useState<ImportBatchSnapshot[]>(initialActiveJobs);
  const [history, setHistory] = useState<ImportBatchSnapshot[]>(initialHistory);
  const [counts, setCounts] = useState<ArchiveCounts>(initialCounts);
  const [expandedBatchId, setExpandedBatchId] = useState<string | null>(null);
  const [justCompletedJob, setJustCompletedJob] = useState<ImportBatchSnapshot | null>(null);
  const [stampPressed, setStampPressed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  const prevRunningIdsRef = useRef<Set<string>>(
    new Set(initialActiveJobs.filter((j) => j.isActive).map((j) => j.id)),
  );

  const hasLivePollingJob = activeJobs.some((j) => j.isActive || j.stage === "paused_rate_limit");
  const primaryActiveJob = activeJobs.find((j) => j.isActive) ?? activeJobs[0] ?? null;
  const staleOrPausedJobs = activeJobs.filter((j) => !j.isActive);
  const unindexedCount = counts.unembeddedPeople + counts.unembeddedArtifacts;

  useEffect(() => {
    onActiveStateChange?.({
      running: activeJobs.some((j) => j.isActive),
      interrupted: activeJobs.some((j) => j.isStale || j.stage === "paused_rate_limit"),
    });
  }, [activeJobs, onActiveStateChange]);

  const fetchStatus = useCallback(async () => {
    try {
      const response = await fetch("/api/import/jobs", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!response.ok) return;
      const data = (await response.json()) as {
        activeJobs: ImportBatchSnapshot[];
        history: ImportBatchSnapshot[];
        counts: ArchiveCounts;
      };

      // Detect newly completed job to play dry-ink confirmation stamp once
      const nextRunningIds = new Set(data.activeJobs.filter((j) => j.isActive).map((j) => j.id));
      for (const prevId of prevRunningIdsRef.current) {
        if (!nextRunningIds.has(prevId)) {
          const finished = data.history.find((h) => h.id === prevId && h.dbStatus !== "running");
          if (finished) {
            setJustCompletedJob(finished);
            playHankoThud();
            setStampPressed(true);
            window.setTimeout(() => setStampPressed(false), 180);
          }
        }
      }
      prevRunningIdsRef.current = nextRunningIds;

      setActiveJobs(data.activeJobs);
      setHistory(data.history);
      setCounts(data.counts);
    } catch {
      // Transient network hiccup; next poll will recover cleanly
    }
  }, []);

  // Poll cleanly only while a background job is active or waiting on a rate-limit timer
  useEffect(() => {
    if (!hasLivePollingJob) return;
    let cancelled = false;
    let timerId: number | null = null;

    const schedule = () => {
      if (cancelled) return;
      timerId = window.setTimeout(async () => {
        if (!document.hidden && !cancelled) {
          await fetchStatus();
        }
        schedule();
      }, POLL_INTERVAL_MS);
    };

    const onVisibility = () => {
      if (!document.hidden && !cancelled) {
        void fetchStatus();
      }
    };

    document.addEventListener("visibilitychange", onVisibility);
    schedule();
    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [hasLivePollingJob, fetchStatus]);

  function switchFormat(next: UploadFormat) {
    if (busy) return;
    playSlipLockClick();
    setFormat(next);
    setPending(null);
    setError(null);
  }

  async function runPreview(file: File) {
    setError(null);
    setJustCompletedJob(null);

    if (file.size === 0) {
      setError("This file is empty. Please select a valid LinkedIn export file.");
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setError("File exceeds the 12 MB browser upload limit.");
      return;
    }

    setBusy("preview");
    try {
      const rawText = await file.text();
      const response = await fetch("/api/import/preview", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          subKind: format,
          fileName: file.name,
          rawText,
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as ImportPreviewSummary & { error?: string };
      if (!response.ok) {
        setError(
          response.status === 401
            ? "Your session expired. Sign in again to preview this archive."
            : humanizePreviewApiError(payload.error, format),
        );
        return;
      }

      setPending({
        subKind: format,
        fileName: file.name,
        rawText,
        preview: payload,
      });
    } catch {
      setError("Could not read this file. Please try selecting it again.");
    } finally {
      setBusy(null);
    }
  }

  async function startImportJob() {
    if (!pending || busy) return;
    setBusy("start");
    setError(null);
    setJustCompletedJob(null);

    try {
      const response = await fetch("/api/import/jobs", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          subKind: pending.subKind,
          fileName: pending.fileName,
          rawText: pending.rawText,
          ...(pending.subKind === "saved_items_csv" ? { sittingCap, enableVision } : {}),
        }),
      });

      const data = (await response.json().catch(() => ({}))) as { job?: ImportBatchSnapshot; error?: string };
      if (!response.ok || !data.job) {
        setError(
          response.status === 401
            ? "Your session expired. Sign in again to start the import."
            : "Could not start the import job. Your existing memories were not altered.",
        );
        return;
      }

      playHankoThud();
      prevRunningIdsRef.current.add(data.job.id);
      setActiveJobs((prev) => [data.job!, ...prev.filter((j) => j.id !== data.job!.id)]);
      setHistory((prev) => [data.job!, ...prev.filter((j) => j.id !== data.job!.id)]);
      setPending(null);
      window.setTimeout(() => void fetchStatus(), 900);
    } catch {
      setError("Could not reach the server to start this import. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  async function startIndexRemaining() {
    if (busy || unindexedCount === 0) return;
    setBusy("start");
    setError(null);
    setJustCompletedJob(null);
    try {
      const response = await fetch("/api/import/jobs", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ subKind: "embed_remaining", target: "both" }),
      });
      const data = (await response.json().catch(() => ({}))) as { job?: ImportBatchSnapshot };
      if (!response.ok || !data.job) {
        setError("Could not start search indexing right now. Please try again.");
        return;
      }
      playSlipLockClick();
      prevRunningIdsRef.current.add(data.job.id);
      setActiveJobs((prev) => [data.job!, ...prev.filter((j) => j.id !== data.job!.id)]);
      setHistory((prev) => [data.job!, ...prev.filter((j) => j.id !== data.job!.id)]);
      window.setTimeout(() => void fetchStatus(), 900);
    } catch {
      setError("Could not reach the server to start search indexing.");
    } finally {
      setBusy(null);
    }
  }

  async function runBatchAction(
    batchId: string,
    action: "resume" | "retry_failed" | "pause" | "dismiss_stale",
  ) {
    if (actionBusyId) return;
    setActionBusyId(batchId);
    setError(null);
    try {
      const response = await fetch(`/api/import/jobs/${batchId}/action`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setError(
          data.error === "staged_payload_unavailable"
            ? "The temporary staged file for this older batch is no longer on disk. Drop the file again to safely continue (existing entries are skipped)."
            : "Could not apply that action. Please refresh and try again.",
        );
        return;
      }
      if (action === "resume" || action === "retry_failed") {
        prevRunningIdsRef.current.add(batchId);
      }
      await fetchStatus();
    } catch {
      setError("Could not reach the server for this batch action.");
    } finally {
      setActionBusyId(null);
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) void runPreview(file);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragOver(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void runPreview(file);
  }

  const acceptAttr =
    format === "connections_csv" || format === "saved_items_csv"
      ? ".csv,text/csv"
      : ".json,.jsonl,application/json,text/plain";

  return (
    <div className="archive-workspace">
      {/* 1. Archive Balance Strip */}
      <div className="archive-balance" role="region" aria-label="Archive balance">
        <div className="archive-balance__cell">
          <span className="archive-balance__label">STAMPED TRAIL</span>
          <span className="archive-balance__value">{formatShortNumber(counts.stampedCount)}</span>
          <span className="archive-balance__sub">Active desk, Walk &amp; Atlas</span>
        </div>
        <div className="archive-balance__cell">
          <span className="archive-balance__label">DORMANT SUBSTRATUM</span>
          <span className="archive-balance__value">{formatShortNumber(counts.dormantCount)}</span>
          <span className="archive-balance__sub">Searchable on demand</span>
        </div>
        <div className="archive-balance__cell">
          <span className="archive-balance__label">INDEXED FOR SEARCH</span>
          <span className="archive-balance__value">
            {formatShortNumber(counts.indexedDormantCount)}
            <span className="archive-balance__denom"> / {formatShortNumber(counts.dormantCount)}</span>
          </span>
          {unindexedCount > 0 && !primaryActiveJob?.isActive ? (
            <button
              type="button"
              className="settings-action-link archive-balance__action"
              disabled={busy !== null}
              onClick={() => void startIndexRemaining()}
            >
              INDEX {formatShortNumber(unindexedCount)} REMAINING →
            </button>
          ) : (
            <span className="archive-balance__sub">
              {unindexedCount === 0 ? "All dormant entries indexed" : "Indexing in progress"}
            </span>
          )}
        </div>
      </div>

      {/* 2. Live Active Pipeline Card (Refresh-Safe) */}
      {primaryActiveJob && primaryActiveJob.isActive && (
        <section
          className="pipeline-card"
          role="status"
          aria-live="polite"
          aria-label="Active import pipeline"
        >
          <div className="pipeline-card__head">
            <div>
              <p className="pipeline-card__eyebrow">
                ACTIVE PIPELINE · {primaryActiveJob.sourceLabel.toUpperCase()}
              </p>
              <h2 className="pipeline-card__title">{primaryActiveJob.fileName}</h2>
            </div>
            <div className="pipeline-card__head-actions">
              <span className="pipeline-card__badge pipeline-card__badge--running">
                {primaryActiveJob.displayStatus}
              </span>
              {primaryActiveJob.canPause && (
                <button
                  type="button"
                  className="archive-quiet-btn"
                  disabled={actionBusyId === primaryActiveJob.id}
                  onClick={() => void runBatchAction(primaryActiveJob.id, "pause")}
                >
                  PAUSE
                </button>
              )}
            </div>
          </div>

          {/* 4-Stage Archival Rail */}
          <ol className="pipeline-rail" aria-label="Import stages">
            {STAGE_STEPS.map((step, idx) => {
              const currentIdx = stageRank(primaryActiveJob.stage);
              const isCurrent = idx === currentIdx;
              const isDone = idx < currentIdx;
              return (
                <li
                  key={step.key}
                  className={`pipeline-rail__step${isCurrent ? " pipeline-rail__step--active" : ""}${isDone ? " pipeline-rail__step--done" : ""}`}
                >
                  <span className="pipeline-rail__code">{step.code}</span>
                  <span className="pipeline-rail__label">{step.label}</span>
                </li>
              );
            })}
          </ol>

          {/* Flat Hairline Ink Progress Rule (Zero rounded SaaS bars or spinners) */}
          <div className="pipeline-rule" aria-hidden="true">
            <div
              className="pipeline-rule__fill"
              style={{ width: `${Math.max(4, primaryActiveJob.progressPercent)}%` }}
            />
          </div>

          <p className="pipeline-card__task">{primaryActiveJob.currentTask}</p>

          <div className="pipeline-metrics">
            <span>
              {formatShortNumber(primaryActiveJob.processedRows)} / {formatShortNumber(primaryActiveJob.totalRows)}{" "}
              PROCESSED
            </span>
            <span>{formatShortNumber(primaryActiveJob.insertedCount)} ADDED</span>
            <span>{formatShortNumber(primaryActiveJob.skippedCount)} SKIPPED</span>
            {primaryActiveJob.embeddedCount > 0 && (
              <span>{formatShortNumber(primaryActiveJob.embeddedCount)} INDEXED</span>
            )}
            {primaryActiveJob.errorCount > 0 && (
              <span className="pipeline-metrics__warn">
                {formatShortNumber(primaryActiveJob.errorCount)} WARNINGS
              </span>
            )}
          </div>

          <p className="pipeline-card__reassurance">
            Processing runs on the server. You can close or refresh this page safely and return here anytime.
          </p>
        </section>
      )}

      {/* 3. Interrupted / Paused / Rate-Limited Recovery Banners */}
      {staleOrPausedJobs.map((job) => {
        const isRateLimited = job.stage === "paused_rate_limit";
        return (
          <section
            key={job.id}
            className={`recovery-card${isRateLimited ? " recovery-card--rate" : " recovery-card--interrupted"}`}
            role="status"
          >
            <div className="recovery-card__head">
              <div>
                <p className="recovery-card__eyebrow">
                  {job.displayStatus} · {job.fileName} · {job.startedLabel}
                </p>
                <p className="recovery-card__copy">{job.currentTask}</p>
              </div>
            </div>
            <div className="recovery-card__stats">
              <span>{formatShortNumber(job.insertedCount)} ADDED</span>
              <span>{formatShortNumber(job.skippedCount)} SKIPPED</span>
              <span>
                CURSOR {formatShortNumber(job.lastCursor)} / {formatShortNumber(job.totalRows)}
              </span>
            </div>
            <div className="recovery-card__actions">
              {job.canResume && (
                <button
                  type="button"
                  className="import-preview__commit"
                  disabled={actionBusyId === job.id}
                  onClick={() => void runBatchAction(job.id, "resume")}
                >
                  {actionBusyId === job.id ? "RESUMING..." : "RESUME BATCH →"}
                </button>
              )}
              {job.canDismissStale && (
                <button
                  type="button"
                  className="archive-quiet-btn"
                  disabled={actionBusyId === job.id}
                  onClick={() => void runBatchAction(job.id, "dismiss_stale")}
                >
                  {job.canResume ? "CLOSE BATCH" : "CLEAR STALE STATUS"}
                </button>
              )}
            </div>
            {!job.canResume && (
              <p className="recovery-card__hint">
                This earlier batch predates server staging. Clear its status and re-drop the file to finish safely;
                already imported entries are skipped automatically.
              </p>
            )}
          </section>
        );
      })}

      {/* 4. Just Completed Confirmation Banner */}
      {justCompletedJob && (
        <div className="import-done" role="status" aria-live="polite">
          <div className="import-done__text">
            <p className="import-done__eyebrow">
              {justCompletedJob.displayStatus} · {justCompletedJob.fileName}
            </p>
            <p className="import-done__stats">
              {formatShortNumber(justCompletedJob.insertedCount)} ADDED ·{" "}
              {formatShortNumber(justCompletedJob.skippedCount)} ALREADY PRESENT ·{" "}
              {formatShortNumber(justCompletedJob.embeddedCount)} INDEXED
              {justCompletedJob.errorCount > 0 ? ` · ${justCompletedJob.errorCount} WARNINGS` : ""}
            </p>
          </div>
          <HankoSeal code="04" size={28} pressed={stampPressed} className="import-done__seal" />
        </div>
      )}

      {/* 5. Upload & Preview Section */}
      <section className="settings-cell" aria-label="Import archive file">
        <h2 className="settings-cell__head">UPLOAD &amp; STAGE ARCHIVE</h2>
        <div className="settings-cell__body">
          <div className="import-panel__tabs" role="tablist" aria-label="Archive format">
            <button
              type="button"
              role="tab"
              aria-selected={format === "connections_csv"}
              className={`import-panel__tab${format === "connections_csv" ? " import-panel__tab--active" : ""}`}
              onClick={() => switchFormat("connections_csv")}
            >
              CONNECTIONS.CSV
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={format === "saved_posts_json"}
              className={`import-panel__tab${format === "saved_posts_json" ? " import-panel__tab--active" : ""}`}
              onClick={() => switchFormat("saved_posts_json")}
            >
              SAVED POSTS (JSON / JSONL)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={format === "saved_items_csv"}
              className={`import-panel__tab${format === "saved_items_csv" ? " import-panel__tab--active" : ""}`}
              onClick={() => switchFormat("saved_items_csv")}
            >
              SAVED_ITEMS.CSV
            </button>
          </div>

          <p className="import-panel__note">
            {format === "connections_csv" ? (
              <>
                Export <strong>Connections.csv</strong> from LinkedIn Data Privacy. Contacts enter the{" "}
                <strong>Dormant Substratum</strong> and are indexed automatically in the background so they stay
                searchable from The Street without crowding your stamped trail.
              </>
            ) : format === "saved_posts_json" ? (
              <>
                Upload a <strong>JSON</strong> or <strong>JSONL</strong> archive from the Flaneur Saved Posts Collector
                or hydrator. Posts are deduplicated against existing captures and indexed for search automatically.
              </>
            ) : (
              <>
                Upload LinkedIn&apos;s raw <strong>Saved_Items.csv</strong> list of post URLs. Flaneur fetches public
                post content, carousel PDF slides, and visual summaries completely signed-out (zero LinkedIn account
                usage) in polite background batches.
              </>
            )}
          </p>

          <div
            className={`import-drop${dragOver ? " import-drop--active" : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept={acceptAttr}
              className="import-drop__input"
              onChange={handleFileChange}
              aria-label={`Choose ${format.replace(/_/g, " ")} file`}
            />
            <p className="import-drop__title">
              {busy === "preview"
                ? "Inspecting archive file..."
                : pending
                  ? pending.fileName
                  : format === "connections_csv"
                    ? "Drop LinkedIn Connections.csv here"
                    : format === "saved_posts_json"
                      ? "Drop Saved Posts JSON or JSONL here"
                      : "Drop LinkedIn Saved_Items.csv here"}
            </p>
            <p className="import-drop__sub">
              {format === "connections_csv"
                ? "RFC-4180 CSV · up to 12 MB · previews sample rows before writing"
                : format === "saved_posts_json"
                  ? "JSON array or JSONL · up to 12 MB · previews valid posts before writing"
                  : "LinkedIn Saved_Items.csv · up to 12 MB · signed-out public hydration"}
            </p>
            <button
              type="button"
              className="import-drop__btn"
              disabled={busy !== null}
              onClick={() => fileInputRef.current?.click()}
            >
              {format === "saved_posts_json" ? "SELECT JSON / JSONL FILE →" : "SELECT CSV FILE →"}
            </button>
          </div>

          {error && (
            <div className="archive-alert" role="alert">
              <p className="archive-alert__text">{error}</p>
              <button type="button" className="archive-quiet-btn" onClick={() => setError(null)}>
                DISMISS
              </button>
            </div>
          )}

          {/* Client-Side Preview & Validation Panel */}
          {pending && (
            <div className="import-preview" role="status">
              <div className="import-preview__top">
                <p className="import-preview__eyebrow">PREVIEW &amp; VALIDATION · {pending.fileName}</p>
                <p className="import-preview__stats">
                  {formatShortNumber(pending.preview.totalReady)} READY ·{" "}
                  {formatShortNumber(pending.preview.duplicatesInFile)} DUPLICATES IN FILE ·{" "}
                  {formatShortNumber(pending.preview.invalidCount)} SKIPPED ROWS
                </p>
              </div>

              {pending.preview.byYear && Object.keys(pending.preview.byYear).length > 0 && (
                <div className="preview-years">
                  {Object.entries(pending.preview.byYear)
                    .sort(([a], [b]) => b.localeCompare(a))
                    .map(([year, count]) => (
                      <span key={year} className="preview-years__chip">
                        {year}: {formatShortNumber(count)}
                      </span>
                    ))}
                </div>
              )}

              {pending.preview.sampleRows.length > 0 && (
                <div className="preview-sample">
                  <p className="preview-sample__head">SAMPLE PARSED ENTRIES</p>
                  <ul className="preview-sample__list">
                    {pending.preview.sampleRows.map((row, idx) => (
                      <li key={idx} className="preview-sample__row">
                        <span className="preview-sample__primary">{row.primary}</span>
                        <span className="preview-sample__secondary">{row.secondary}</span>
                        <span className="preview-sample__detail">{formatSampleDate(row.detail)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {pending.preview.warningGroups.length > 0 && (
                <div className="preview-warnings">
                  <p className="preview-warnings__head">ROWS THAT WILL BE SKIPPED</p>
                  <ul className="preview-warnings__list">
                    {pending.preview.warningGroups.map((group) => (
                      <li key={group.reason}>
                        {formatShortNumber(group.count)} rows: {group.label}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {pending.subKind === "saved_items_csv" && (
                <div className="preview-options">
                  <label className="preview-options__field">
                    <span>SITTING CAP (NEWEST FIRST)</span>
                    <select
                      className="preview-options__select"
                      value={sittingCap}
                      onChange={(e) => setSittingCap(Number(e.target.value))}
                    >
                      <option value={100}>100 posts (about 6 min)</option>
                      <option value={250}>250 posts (about 15 min)</option>
                      <option value={500}>500 posts (about 30 min)</option>
                    </select>
                  </label>
                  <label className="preview-options__check">
                    <input
                      type="checkbox"
                      checked={enableVision}
                      onChange={(e) => setEnableVision(e.target.checked)}
                    />
                    <span>Include visual summary for infographics &amp; image-only carousels</span>
                  </label>
                </div>
              )}

              <div className="import-preview__actions">
                <button
                  type="button"
                  className="import-preview__commit"
                  disabled={busy !== null || pending.preview.totalReady === 0}
                  onClick={() => void startImportJob()}
                >
                  {busy === "start"
                    ? "STARTING..."
                    : pending.subKind === "saved_items_csv"
                      ? `START HYDRATION (${Math.min(sittingCap, pending.preview.totalReady)} POSTS) →`
                      : "START IMPORT & INDEXING →"}
                </button>
                <button
                  type="button"
                  className="import-preview__cancel"
                  disabled={busy !== null}
                  onClick={() => setPending(null)}
                >
                  CANCEL
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 6. Completed & Historical Batch Ledger */}
      <section className="settings-cell" aria-label="Import ledger history">
        <h2 className="settings-cell__head">IMPORT LEDGER</h2>
        <div className="settings-cell__body">
          {history.length === 0 ? (
            <p className="import-panel__note">No archive imports recorded yet.</p>
          ) : (
            <ul className="ledger-list">
              {history.map((row) => {
                const expanded = expandedBatchId === row.id;
                const statusTone =
                  row.displayStatus === "COMPLETE"
                    ? "complete"
                    : row.displayStatus === "RUNNING"
                      ? "running"
                      : row.displayStatus === "FAILED" || row.displayStatus === "INTERRUPTED"
                        ? "warn"
                        : "partial";

                return (
                  <li key={row.id} className="ledger-row">
                    <div className="ledger-row__main">
                      <div className="ledger-row__identity">
                        <span className="ledger-row__file">{row.fileName}</span>
                        <span className="ledger-row__kind">{row.sourceLabel}</span>
                      </div>
                      <div className="ledger-row__meta">
                        <span>{formatShortNumber(row.insertedCount)} ADDED</span>
                        <span>{formatShortNumber(row.skippedCount)} SKIPPED</span>
                        {row.embeddedCount > 0 && (
                          <span>{formatShortNumber(row.embeddedCount)} INDEXED</span>
                        )}
                        <span className={`ledger-status ledger-status--${statusTone}`}>
                          {row.displayStatus}
                        </span>
                        <span>{row.startedLabel}</span>
                      </div>
                    </div>

                    <div className="ledger-row__controls">
                      {row.errors.length > 0 && (
                        <button
                          type="button"
                          className="archive-quiet-btn"
                          aria-expanded={expanded}
                          onClick={() => setExpandedBatchId(expanded ? null : row.id)}
                        >
                          {expanded ? "HIDE DETAILS" : `INSPECT ${row.errorCount} WARNINGS`}
                        </button>
                      )}
                      {row.errors.length > 0 && (
                        <a
                          href={`/api/import/jobs/${row.id}/errors`}
                          download
                          className="settings-action-link"
                        >
                          DOWNLOAD REPORT ↓
                        </a>
                      )}
                      {row.canResume && (
                        <button
                          type="button"
                          className="settings-action-link"
                          disabled={actionBusyId === row.id}
                          onClick={() => void runBatchAction(row.id, "resume")}
                        >
                          RESUME →
                        </button>
                      )}
                      {row.canRetryFailed && (
                        <button
                          type="button"
                          className="settings-action-link"
                          disabled={actionBusyId === row.id}
                          onClick={() => void runBatchAction(row.id, "retry_failed")}
                        >
                          RETRY FAILED →
                        </button>
                      )}
                      {row.canDismissStale && (
                        <button
                          type="button"
                          className="archive-quiet-btn"
                          disabled={actionBusyId === row.id}
                          onClick={() => void runBatchAction(row.id, "dismiss_stale")}
                        >
                          CLEAR STALE
                        </button>
                      )}
                    </div>

                    {expanded && (
                      <div className="ledger-detail">
                        {row.failureReason && (
                          <p className="ledger-detail__reason">{row.failureReason}</p>
                        )}
                        <ul className="ledger-detail__errors">
                          {row.errors.slice(0, 12).map((err, idx) => (
                            <li key={`${row.id}-${idx}`}>
                              {err.row > 0 ? `Row ${err.row}: ` : ""}
                              {err.label}
                              {err.detail ? ` (${err.detail})` : ""}
                            </li>
                          ))}
                        </ul>
                        {row.errorCount > 12 && (
                          <p className="ledger-detail__more">
                            Showing first 12 of {formatShortNumber(row.errorCount)} warnings. Download the CSV report for
                            the full list.
                          </p>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
