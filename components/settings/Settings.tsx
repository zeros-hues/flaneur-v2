"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { OwnerLogout } from "@/components/auth/OwnerLogout";
import { HankoSeal } from "@/components/query/ArchivalStamps";
import { playHankoThud, playSlipLockClick } from "@/lib/audio/hanko";
import type { ImportBatchSnapshot } from "@/lib/import/job-metadata";
import type { ArchiveCounts } from "@/lib/import/job-runner";
import { setPref, usePrefs, useReducedMotion } from "@/lib/prefs";
import type { SearchHit } from "@/lib/search/types";
import { formatDay } from "@/lib/views/format";
import { ArchiveImportWorkspace } from "./ArchiveImportWorkspace";
import { NotebookExport } from "./NotebookExport";
import "./settings.css";

export interface SavedQueryRow {
  id: string;
  text: string;
  lastRunAt: string | null;
}

type SettingsTabKey = "general" | "archive";
type GeneralSectionKey = "sensory" | "tools" | "trails" | "session";

const GENERAL_SECTIONS: ReadonlyArray<{ key: GeneralSectionKey; code: string; label: string }> = [
  { key: "sensory", code: "01", label: "SENSORY" },
  { key: "tools", code: "02", label: "EXTENSION & EXPORT" },
  { key: "trails", code: "03", label: "SAVED TRAILS" },
  { key: "session", code: "04", label: "SESSION" },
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
            tracing...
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
 * Page 04: Settings (FL-04) : Luminous Archival Ledger with dedicated General Settings
 * and Archive & Import tabs (URL-synced via ?tab=archive so refreshes preserve live jobs).
 */
export function Settings({
  saved,
  initialTab = "general",
  initialActiveJobs = [],
  initialImportHistory = [],
  initialArchiveCounts = {
    stampedCount: 0,
    dormantCount: 0,
    indexedDormantCount: 0,
    unembeddedPeople: 0,
    unembeddedArtifacts: 0,
  },
}: {
  saved: SavedQueryRow[];
  initialTab?: SettingsTabKey;
  initialActiveJobs?: ImportBatchSnapshot[];
  initialImportHistory?: ImportBatchSnapshot[];
  initialArchiveCounts?: ArchiveCounts;
}) {
  const prefs = usePrefs();
  const reducedMotion = useReducedMotion();
  const [activeTab, setActiveTab] = useState<SettingsTabKey>(initialTab);
  const [activeSection, setActiveSection] = useState<GeneralSectionKey>("sensory");
  const [stampPressed, setStampPressed] = useState(false);
  const [archiveSignal, setArchiveSignal] = useState<{ running: boolean; interrupted: boolean }>({
    running: initialActiveJobs.some((j) => j.isActive),
    interrupted: initialActiveJobs.some((j) => j.isStale || j.stage === "paused_rate_limit"),
  });

  const switchTab = useCallback((next: SettingsTabKey) => {
    setActiveTab(next);
    playSlipLockClick();
    if (typeof window !== "undefined") {
      const targetUrl = next === "archive" ? "/settings?tab=archive" : "/settings";
      window.history.replaceState(null, "", targetUrl);
    }
  }, []);

  const jumpTo = useCallback(
    (key: GeneralSectionKey) => {
      setActiveSection(key);
      playSlipLockClick();
      if (activeTab !== "general") {
        setActiveTab("general");
        if (typeof window !== "undefined") {
          window.history.replaceState(null, "", "/settings");
        }
        window.setTimeout(() => {
          document
            .getElementById(`settings-${key}`)
            ?.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
        }, 40);
        return;
      }
      const target = document.getElementById(`settings-${key}`);
      if (target) {
        target.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
      }
    },
    [activeTab, reducedMotion],
  );

  function triggerTestStamp() {
    playHankoThud();
    setStampPressed(true);
    window.setTimeout(() => setStampPressed(false), 180);
  }

  return (
    <main className="settings-sheet">
      <aside className="settings-index" aria-label="Settings navigation">
        <div className="settings-index__sticky">
          <div className="settings-index__back-row">
            <Link href="/" className="settings-index__back">
              ← BACK TO STREET
            </Link>
          </div>
          <nav className="settings-index__nav" aria-label="Settings sections">
            {GENERAL_SECTIONS.map((item) => {
              const active = activeTab === "general" && activeSection === item.key;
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
            <div className="settings-index__divider" aria-hidden="true" />
            <button
              type="button"
              className={`settings-index__item${activeTab === "archive" ? " settings-index__item--active" : ""}`}
              aria-current={activeTab === "archive" ? "page" : undefined}
              onClick={() => switchTab("archive")}
            >
              <span>05</span>
              <span className="settings-index__sep" aria-hidden="true">·</span>
              <span>ARCHIVE &amp; IMPORT</span>
              {(archiveSignal.running || archiveSignal.interrupted) && (
                <span
                  className={`settings-tab-dot${archiveSignal.interrupted ? " settings-tab-dot--warn" : ""}`}
                  aria-label={archiveSignal.interrupted ? "Batch needs attention" : "Import running"}
                />
              )}
            </button>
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

        {/* Top-Level Inline Hairline View Switcher */}
        <div className="settings-view-tabs" role="tablist" aria-label="Settings views">
          <button
            type="button"
            role="tab"
            id="tab-general"
            aria-selected={activeTab === "general"}
            aria-controls="panel-general"
            className={`settings-view-tab${activeTab === "general" ? " settings-view-tab--active" : ""}`}
            onClick={() => switchTab("general")}
          >
            GENERAL SETTINGS
          </button>
          <button
            type="button"
            role="tab"
            id="tab-archive"
            aria-selected={activeTab === "archive"}
            aria-controls="panel-archive"
            className={`settings-view-tab${activeTab === "archive" ? " settings-view-tab--active" : ""}`}
            onClick={() => switchTab("archive")}
          >
            <span>ARCHIVE &amp; IMPORT</span>
            {(archiveSignal.running || archiveSignal.interrupted) && (
              <span
                className={`settings-tab-dot${archiveSignal.interrupted ? " settings-tab-dot--warn" : ""}`}
                aria-hidden="true"
              />
            )}
          </button>
        </div>

        {activeTab === "general" ? (
          <div id="panel-general" role="tabpanel" aria-labelledby="tab-general" className="settings-stack">
            {/* Calm Bridge Card to Archive & Import */}
            <div className="settings-archive-callout">
              <div>
                <p className="settings-archive-callout__eyebrow">DORMANT SUBSTRATUM</p>
                <p className="settings-archive-callout__copy">
                  {initialArchiveCounts.stampedCount.toLocaleString("en-US")} stamped ·{" "}
                  {initialArchiveCounts.dormantCount.toLocaleString("en-US")} dormant ·{" "}
                  {initialArchiveCounts.indexedDormantCount.toLocaleString("en-US")} indexed for search
                </p>
              </div>
              <button
                type="button"
                className="settings-action-link"
                onClick={() => switchTab("archive")}
              >
                OPEN ARCHIVE &amp; IMPORT →
              </button>
            </div>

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

            {/* 02 · EXTENSION & NOTEBOOK EXPORT */}
            <section id="settings-tools" className="settings-cell">
              <h2 className="settings-cell__head">02 · EXTENSION &amp; EXPORT</h2>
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

            {/* 03 · SAVED TRAILS */}
            <section id="settings-trails" className="settings-cell">
              <h2 className="settings-cell__head">03 · SAVED TRAILS</h2>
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

            {/* 04 · SESSION */}
            <section id="settings-session" className="settings-cell">
              <h2 className="settings-cell__head">04 · SESSION</h2>
              <div className="settings-cell__body">
                <OwnerLogout />
              </div>
            </section>
          </div>
        ) : (
          <div id="panel-archive" role="tabpanel" aria-labelledby="tab-archive">
            <ArchiveImportWorkspace
              initialActiveJobs={initialActiveJobs}
              initialHistory={initialImportHistory}
              initialCounts={initialArchiveCounts}
              onActiveStateChange={setArchiveSignal}
            />
          </div>
        )}
      </div>
    </main>
  );
}
