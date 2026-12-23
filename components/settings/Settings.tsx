"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { OwnerLogout } from "@/components/auth/OwnerLogout";
import { HankoSeal } from "@/components/query/ArchivalStamps";
import { playHankoThud, playSlipLockClick } from "@/lib/audio/hanko";
import { setPref, usePrefs, useReducedMotion } from "@/lib/prefs";
import type { SearchHit } from "@/lib/search/types";
import { formatDay } from "@/lib/views/format";
import { ConnectionsImportPanel, type ImportHistoryRow } from "./ConnectionsImportPanel";
import { NotebookExport } from "./NotebookExport";
import "./settings.css";

export interface SavedQueryRow {
  id: string;
  text: string;
  lastRunAt: string | null;
}

type SettingsSectionKey = "sensory" | "import" | "tools" | "trails" | "session";

const SECTIONS: ReadonlyArray<{ key: SettingsSectionKey; code: string; label: string }> = [
  { key: "sensory", code: "01", label: "SENSORY" },
  { key: "import", code: "02", label: "ARCHIVE IMPORT" },
  { key: "tools", code: "03", label: "EXTENSION & EXPORT" },
  { key: "trails", code: "04", label: "SAVED TRAILS" },
  { key: "session", code: "05", label: "SESSION" },
];

type Run =
  | { kind: "idle" }
  | { kind: "running" }
  | { kind: "done"; people: SearchHit[]; isNew: boolean; at: string }
  | { kind: "failed" };

function SavedQuery({ query }: { query: SavedQueryRow }) {
  const [run, setRun] = useState<Run>({ kind: "idle" });

  async function go() {
    setRun({ kind: "running" });
    const response = await fetch(`/api/search/saved/${query.id}/run`, { method: "POST" }).catch(() => null);
    if (!response?.ok) return setRun({ kind: "failed" });
    const body = (await response.json()) as { results: SearchHit[]; new_results: boolean };
    setRun({ kind: "done", people: body.results, isNew: body.new_results, at: new Date().toISOString() });
  }

  const lastRun = run.kind === "done" ? run.at : query.lastRunAt;
  return (
    <li className="settings-query">
      <p className="settings-query__text" data-new={run.kind === "done" && run.isNew ? "" : undefined}>
        {query.text}
        {run.kind === "done" && run.isNew && (
          <span className="settings-query__badge" aria-label="New results">
            · new results
          </span>
        )}
      </p>
      <p className="settings-query__meta">
        <span>{lastRun ? `last run ${formatDay(new Date(lastRun))}` : "not run yet"}</span>
        {run.kind === "running" ? (
          <span className="settings-thinking" role="status">
            tracing…
          </span>
        ) : (
          <button type="button" className="settings-action-link" onClick={() => void go()}>
            RUN →
          </button>
        )}
      </p>
      {run.kind === "failed" && (
        <p className="settings-query__meta settings-query__error" role="alert">
          That didn&apos;t run. Try again.
        </p>
      )}
      {run.kind === "done" &&
        (run.people.length ? (
          <ul className="settings-query__people">
            {run.people.map((p) => (
              <li key={p.person_id}>
                <Link href={`/person/${p.person_id}`}>{p.name}</Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="settings-query__meta">Nothing in your trail matches this yet.</p>
        ))}
    </li>
  );
}

/**
 * Page 04: Settings (FL-04) — Balanced 2-Column Luminous Archival Ledger.
 * Includes sensory/motion preferences with live FL / 04 test stamp, two-step Connections.csv
 * Dormant Substratum importer, Chrome extension package, notebook export, and saved trails.
 */
export function Settings({
  saved,
  importHistory = [],
  stampedCount = 0,
  dormantCount = 0,
}: {
  saved: SavedQueryRow[];
  importHistory?: ImportHistoryRow[];
  stampedCount?: number;
  dormantCount?: number;
}) {
  const prefs = usePrefs();
  const reducedMotion = useReducedMotion();
  const [activeSection, setActiveSection] = useState<SettingsSectionKey>("sensory");
  const [stampPressed, setStampPressed] = useState(false);

  const jumpTo = useCallback(
    (key: SettingsSectionKey) => {
      setActiveSection(key);
      playSlipLockClick();
      const target = document.getElementById(`settings-${key}`);
      if (target) {
        target.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
      }
    },
    [reducedMotion],
  );

  function triggerTestStamp() {
    playHankoThud();
    setStampPressed(true);
    window.setTimeout(() => setStampPressed(false), 180);
  }

  return (
    <main className="settings-sheet">
      <aside className="settings-index" aria-label="Settings sections">
        <div className="settings-index__sticky">
          <div className="settings-index__back-row">
            <Link href="/" className="settings-index__back">
              ← BACK TO STREET
            </Link>
          </div>
          <nav className="settings-index__nav" aria-label="Jump to section">
            {SECTIONS.map((item) => {
              const active = activeSection === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  className={`settings-index__item${active ? " settings-index__item--active" : ""}`}
                  aria-current={active ? "location" : undefined}
                  onClick={() => jumpTo(item.key)}
                >
                  <span>{item.code}</span>
                  <span className="settings-index__sep" aria-hidden="true">·</span>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </aside>

      <div className="settings-main">
        <header className="settings-head">
          <div>
            <p className="settings-head__eyebrow">FL-04 · PERSONAL ARCHIVE LEDGER</p>
            <h1 className="settings-head__title">Settings &amp; Archive</h1>
          </div>
          <HankoSeal code="04" size={34} pressed={stampPressed} className="settings-head__seal" />
        </header>

        {/* 01 · SENSORY & MOTION */}
        <section id="settings-sensory" className="settings-cell">
          <h2 className="settings-cell__head">01 · SENSORY &amp; MOTION</h2>
          <div className="settings-cell__body">
            <div className="settings-row">
              <div>
                <p className="settings-row__title">Dry-Ink Stamp Audio</p>
                <p className="settings-row__desc">
                  Quiet 180 Hz tactile impression thud when stamping notes, slips, or walk turns.
                </p>
              </div>
              <div className="settings-row__controls">
                <button
                  type="button"
                  className="settings-toggle"
                  aria-pressed={prefs.sound}
                  onClick={() => setPref("sound", !prefs.sound)}
                >
                  {prefs.sound ? "ON" : "OFF"}
                </button>
                <button
                  type="button"
                  className="settings-action-link"
                  onClick={triggerTestStamp}
                >
                  TEST STAMP
                </button>
              </div>
            </div>

            <div className="settings-row">
              <div>
                <p className="settings-row__title">Motion Physics</p>
                <p className="settings-row__desc">
                  Critically damped paper glides, or collapsed 120 ms opacity cross-fades.
                </p>
              </div>
              <button
                type="button"
                className="settings-toggle"
                aria-pressed={prefs.reduceMotion}
                onClick={() => setPref("reduceMotion", !prefs.reduceMotion)}
              >
                {prefs.reduceMotion ? "ALWAYS REDUCED" : "SYSTEM DEFAULT"}
              </button>
            </div>
          </div>
        </section>

        {/* 02 · ARCHIVE IMPORT (DORMANT SUBSTRATUM) */}
        <section id="settings-import" className="settings-cell">
          <h2 className="settings-cell__head">02 · ARCHIVE IMPORT (DORMANT SUBSTRATUM)</h2>
          <div className="settings-cell__body">
            <ConnectionsImportPanel
              history={importHistory}
              stampedCount={stampedCount}
              dormantCount={dormantCount}
            />
          </div>
        </section>

        {/* 03 · EXTENSION & NOTEBOOK EXPORT */}
        <section id="settings-tools" className="settings-cell">
          <h2 className="settings-cell__head">03 · EXTENSION &amp; EXPORT</h2>
          <div className="settings-cell__body">
            <div className="settings-row">
              <div>
                <p className="settings-row__title">Le Billet Chrome Extension</p>
                <p className="settings-row__desc">
                  Borderless pocket ticket for capturing LinkedIn posts and profiles mid-stride.
                </p>
              </div>
              <a href="/flaneur-extension.zip" download className="settings-action-link">
                DOWNLOAD ZIP ↓
              </a>
            </div>
            <div className="settings-export-wrap">
              <NotebookExport />
            </div>
          </div>
        </section>

        {/* 04 · SAVED TRAILS */}
        <section id="settings-trails" className="settings-cell">
          <h2 className="settings-cell__head">04 · SAVED TRAILS</h2>
          <div className="settings-cell__body">
            {saved.length ? (
              <ol className="settings-queries">
                {saved.map((q) => (
                  <SavedQuery key={q.id} query={q} />
                ))}
              </ol>
            ) : (
              <p className="settings-query__meta">None saved yet.</p>
            )}
          </div>
        </section>

        {/* 05 · SESSION */}
        <section id="settings-session" className="settings-cell">
          <h2 className="settings-cell__head">05 · SESSION</h2>
          <div className="settings-cell__body">
            <OwnerLogout />
          </div>
        </section>
      </div>
    </main>
  );
}
