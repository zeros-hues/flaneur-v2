"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { HankoSeal } from "@/components/query/ArchivalStamps";
import { playHankoThud } from "@/lib/audio/hanko";

export interface ImportHistoryRow {
  id: string;
  sourceKind: string;
  fileName: string | null;
  status: string;
  totalRows: number;
  insertedCount: number;
  skippedCount: number;
  errorCount: number;
  startedLabel: string;
}

interface ImportApiSummary {
  batchId: string | null;
  status: "completed" | "partial" | "dry_run";
  totalRows: number;
  insertedCount: number;
  skippedCount: number;
  errorCount: number;
  duplicatesInFile: number;
  chunksProcessed: number;
  errors: Array<{ row: number; reason: string }>;
}

const MAX_CSV_BYTES = 5 * 1024 * 1024;

/**
 * Two-step calm LinkedIn Connections.csv importer wired to POST /api/import/connections.
 * 1. Selecting/dropping a CSV runs a safe dryRun preview first.
 * 2. Confirming imports in 40-row chunks strictly into the Dormant Substratum.
 */
export function ConnectionsImportPanel({
  history,
  stampedCount,
  dormantCount,
}: {
  history: ImportHistoryRow[];
  stampedCount: number;
  dormantCount: number;
}) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [dragOver, setDragOver] = useState(false);
  const [busy, setBusy] = useState<"preview" | "commit" | null>(null);
  const [pendingFile, setPendingFile] = useState<{ name: string; csv: string } | null>(null);
  const [preview, setPreview] = useState<ImportApiSummary | null>(null);
  const [committed, setCommitted] = useState<ImportApiSummary | null>(null);
  const [stampPressed, setStampPressed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function runPreview(file: File) {
    setError(null);
    setCommitted(null);
    if (file.size > MAX_CSV_BYTES) {
      setError("File exceeds the 5 MB upload cap. Use scripts/import/connections.mjs for larger archives.");
      return;
    }

    setBusy("preview");
    try {
      const csv = await file.text();
      const response = await fetch("/api/import/connections", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ csv, fileName: file.name, dryRun: true }),
      });
      if (!response.ok) {
        setError(
          response.status === 401
            ? "Sign in again to import connections."
            : response.status === 413
              ? "File exceeds the 5 MB upload cap."
              : "Could not read this CSV file. Ensure it is LinkedIn's Connections.csv export.",
        );
        return;
      }
      const summary = (await response.json()) as ImportApiSummary;
      setPendingFile({ name: file.name, csv });
      setPreview(summary);
    } catch {
      setError("Preview failed. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  async function commitImport() {
    if (!pendingFile || busy) return;
    setBusy("commit");
    setError(null);
    try {
      const response = await fetch("/api/import/connections", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          csv: pendingFile.csv,
          fileName: pendingFile.name,
          dryRun: false,
          chunkSize: 40,
        }),
      });
      if (!response.ok) {
        setError(
          response.status === 401
            ? "Sign in again to complete the import."
            : "Import could not be completed. No existing stamped memories were altered.",
        );
        return;
      }
      const summary = (await response.json()) as ImportApiSummary;
      playHankoThud();
      setStampPressed(true);
      window.setTimeout(() => setStampPressed(false), 180);
      setCommitted(summary);
      setPreview(null);
      setPendingFile(null);
      router.refresh();
    } catch {
      setError("Import could not be completed. Please try again.");
    } finally {
      setBusy(null);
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

  return (
    <div className="import-panel">
      <div className="import-panel__tiers">
        <div className="import-panel__tier">
          <span className="import-panel__tier-label">STAMPED TRAIL</span>
          <span className="import-panel__tier-count">{stampedCount}</span>
        </div>
        <div className="import-panel__tier">
          <span className="import-panel__tier-label">DORMANT SUBSTRATUM</span>
          <span className="import-panel__tier-count">{dormantCount}</span>
        </div>
      </div>

      <p className="import-panel__note">
        Imported LinkedIn connections enter the <strong>Dormant Substratum</strong> — searchable on
        demand from The Street without flooding your stamped trail, The Walk, or Atlas.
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
          accept=".csv,text/csv"
          className="import-drop__input"
          onChange={handleFileChange}
          aria-label="Choose LinkedIn Connections.csv file"
        />
        <p className="import-drop__title">
          {busy === "preview"
            ? "Inspecting Connections.csv…"
            : pendingFile
              ? pendingFile.name
              : "Drop LinkedIn Connections.csv here"}
        </p>
        <p className="import-drop__sub">
          RFC-4180 CSV · up to 5 MB · previews parsed rows before writing
        </p>
        <button
          type="button"
          className="import-drop__btn"
          disabled={busy !== null}
          onClick={() => fileInputRef.current?.click()}
        >
          SELECT CSV FILE →
        </button>
      </div>

      {error && (
        <p className="import-panel__error" role="alert">
          {error}
        </p>
      )}

      {preview && pendingFile && (
        <div className="import-preview" role="status">
          <p className="import-preview__eyebrow">DRY-RUN PREVIEW · {pendingFile.name}</p>
          <p className="import-preview__stats">
            {preview.totalRows} READY · {preview.duplicatesInFile} DUPLICATES IN FILE ·{" "}
            {preview.errorCount} SKIPPED ROWS · {preview.chunksProcessed} CHUNKS
          </p>
          <div className="import-preview__actions">
            <button
              type="button"
              className="import-preview__commit"
              disabled={busy !== null || preview.totalRows === 0}
              onClick={() => void commitImport()}
            >
              {busy === "commit" ? "IMPORTING…" : "IMPORT TO DORMANT SUBSTRATUM →"}
            </button>
            <button
              type="button"
              className="import-preview__cancel"
              disabled={busy !== null}
              onClick={() => {
                setPreview(null);
                setPendingFile(null);
              }}
            >
              CANCEL
            </button>
          </div>
        </div>
      )}

      {committed && (
        <div className="import-done" role="status" aria-live="polite">
          <div className="import-done__text">
            <p className="import-done__eyebrow">IMPORT RECORDED · DORMANT SUBSTRATUM</p>
            <p className="import-done__stats">
              {committed.insertedCount} ADDED · {committed.skippedCount} ALREADY PRESENT ·{" "}
              {committed.errorCount} WARNINGS
            </p>
          </div>
          <HankoSeal code="04" size={28} pressed={stampPressed} className="import-done__seal" />
        </div>
      )}

      {history.length > 0 && (
        <div className="import-history">
          <p className="import-history__head">RECENT IMPORT BATCHES</p>
          <ul className="import-history__list">
            {history.map((row) => (
              <li key={row.id} className="import-history__item">
                <span className="import-history__file">
                  {row.fileName ?? (row.sourceKind === "linkedin_connections_csv" ? "Connections.csv" : "Saved Posts")}
                </span>
                <span className="import-history__meta">
                  {row.insertedCount} ADDED · {row.skippedCount} SKIPPED · {row.status.toUpperCase()} ·{" "}
                  {row.startedLabel}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
