"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CyanotypeMapBloom } from "@/components/query/CyanotypeMapBloom";
import { playHankoThud } from "@/lib/audio/hanko";
import { useReducedMotion } from "@/lib/prefs";
import { exposureGate } from "@/lib/walk/exposure";
import {
  buildWalkFolios,
  formatWalkPacingRail,
  highlightSynthesisForChip,
  type WalkFolioStop,
  type WalkTrailChip,
} from "@/lib/walk/folio";
import type { WalkEventKind } from "@/lib/walk/sessions";
import { mergeWalkView, type WalkCardView, type WalkRead } from "@/lib/walk/view";
import { WalkMediaPlate } from "./WalkMediaPlate";
import { WalkFeatherIcon, WalkHankoSeal } from "./WalkStamps";
import "./walk.css";

interface JottedThought {
  id: string;
  body: string;
  persisted: "dossier" | "walk";
}

type JotsByStop = Record<string, JottedThought[]>;

async function fetchWalk(): Promise<WalkRead> {
  const response = await fetch("/api/walk", { cache: "no-store" });
  if (!response.ok) throw new Error("WALK_READ_FAILED");
  return response.json() as Promise<WalkRead>;
}

function loadWalkJots(sessionId: string): JotsByStop {
  try {
    const raw = window.localStorage.getItem(`flaneur:walk-jots:${sessionId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as JotsByStop;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveWalkJots(sessionId: string, jots: JotsByStop): void {
  try {
    window.localStorage.setItem(`flaneur:walk-jots:${sessionId}`, JSON.stringify(jots));
  } catch {
    // Ignore storage quota / privacy mode failures
  }
}

/**
 * Page 02: The Walk — A calm, finite, three-stop editorial resurfacing ritual (Luminous Edition).
 * - Full-width Finite-Walk Pacing Rail (`01 --- 02 --- 03 --- ◆`) directly below top nav.
 * - Asymmetric ~42% / ~58% folio spread with full-bleed unpadded media, feather capture notes,
 *   pale-cobalt WHY THIS RESURFACED TODAY band + atmospheric Paris cyanotype watermark,
 *   dashed cobalt connector into CONNECTED IN YOUR TRAIL micro-thumbnail chips, and clean ivory action rail.
 * - 28px far-right peeking edge of the next folio on Stops 01 and 02 (desktop).
 * - Inline JOT A NEW THOUGHT editor (no modals) + FL / 02 dry-ink press + Finite Close (`◆`).
 */
export function Walk() {
  const reducedMotion = useReducedMotion();

  const [view, setView] = useState<WalkRead | null>(null);
  const [deckStops, setDeckStops] = useState<WalkCardView[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [timezone, setTimezone] = useState("");
  const [context, setContext] = useState("");

  // Finite folio navigation state
  const [activeIndex, setActiveIndex] = useState(0);
  const [maxVisited, setMaxVisited] = useState(0);
  const [finished, setFinished] = useState(false);
  const [turnDir, setTurnDir] = useState<"forward" | "back">("forward");
  const [stampPressed, setStampPressed] = useState(false);

  // Trail chip hover phrase illumination
  const [hoveredChipId, setHoveredChipId] = useState<string | null>(null);

  // Inline JOT A NEW THOUGHT editor state (zero modals)
  const [jotOpen, setJotOpen] = useState(false);
  const [jotDraft, setJotDraft] = useState("");
  const [jotBusy, setJotBusy] = useState(false);
  const [jotError, setJotError] = useState("");
  const [jotsByStop, setJotsByStop] = useState<JotsByStop>({});
  const [keptFlash, setKeptFlash] = useState(false);

  const jotInputRef = useRef<HTMLInputElement>(null);
  const jotRequestIdRef = useRef<string | null>(null);
  const stampTimerRef = useRef<number | null>(null);
  const keptTimerRef = useRef<number | null>(null);
  const folioHeaderRef = useRef<HTMLDivElement>(null);
  const shownSentRef = useRef<Set<string>>(new Set());

  const sessionId = view?.session?.id ?? null;

  useEffect(() => {
    return () => {
      if (stampTimerRef.current !== null) window.clearTimeout(stampTimerRef.current);
      if (keptTimerRef.current !== null) window.clearTimeout(keptTimerRef.current);
    };
  }, []);

  const syncDeckFromRead = useCallback((next: WalkRead) => {
    setView((prev) => mergeWalkView(prev, next));
    if (next.session) {
      if (next.session.completed) {
        setFinished(true);
      }
      setDeckStops((prevDeck) => {
        if (prevDeck.length === 0 || prevDeck[0]?.id !== next.session!.stops[0]?.id && prevDeck.every((d) => !next.session!.stops.some((s) => s.id === d.id))) {
          return next.session!.stops.slice(0, 3);
        }
        // Keep visited stops in the finite deck while syncing `shown` status from server
        const nextMap = new Map(next.session!.stops.map((s) => [s.id, s]));
        return prevDeck.map((s) => {
          const updated = nextMap.get(s.id);
          return updated ? { ...s, shown: s.shown || updated.shown } : s;
        });
      });
    } else {
      setDeckStops([]);
      setFinished(false);
    }
  }, []);

  const refresh = useCallback(async () => {
    const value = await fetchWalk();
    syncDeckFromRead(value);
    setTimezone(value.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone);
    return value;
  }, [syncDeckFromRead]);

  useEffect(() => {
    let alive = true;
    fetchWalk()
      .then((value) => {
        if (!alive) return;
        syncDeckFromRead(value);
        setTimezone(value.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone);
      })
      .catch(() => {
        if (alive) setError("Your Walk could not be loaded. Please try again.");
      });
    return () => {
      alive = false;
    };
  }, [syncDeckFromRead]);

  // Restore today's session jots once sessionId is known
  useEffect(() => {
    if (!sessionId) return;
    setJotsByStop(loadWalkJots(sessionId));
  }, [sessionId]);

  const folios = useMemo(
    () => buildWalkFolios(deckStops, view?.session?.context ?? null),
    [deckStops, view?.session?.context],
  );

  const safeIndex = folios.length > 0 ? Math.min(activeIndex, folios.length - 1) : 0;
  const activeFolio: WalkFolioStop | null = !finished ? folios[safeIndex] ?? null : null;
  const nextFolio: WalkFolioStop | null =
    !finished && safeIndex + 1 < folios.length ? folios[safeIndex + 1] ?? null : null;

  const hoveredChip: WalkTrailChip | null = useMemo(() => {
    if (!activeFolio || !hoveredChipId) return null;
    return activeFolio.connectedTrail.find((c) => c.id === hoveredChipId) ?? null;
  }, [activeFolio, hoveredChipId]);

  const synthesisSegments = useMemo(() => {
    if (!activeFolio) return [];
    return highlightSynthesisForChip(activeFolio.resurfaceReason, hoveredChip);
  }, [activeFolio, hoveredChip]);

  // Fire optional /api/walk event helper (fire-and-forget safe for shown / finish persistence)
  const recordEvent = useCallback(
    async (stopId: string, kind: WalkEventKind): Promise<boolean> => {
      if (!sessionId) return false;
      try {
        const res = await fetch("/api/walk", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            action: "event",
            sessionId,
            stopId,
            eventId: crypto.randomUUID(),
            kind,
          }),
        });
        if (!res.ok) return false;
        const updated = (await res.json()) as WalkRead;
        setView((prev) => mergeWalkView(prev, updated));
        setDeckStops((prev) =>
          prev.map((s) => (s.id === stopId && kind === "shown" ? { ...s, shown: true } : s)),
        );
        return true;
      } catch {
        return false;
      }
    },
    [sessionId],
  );

  // Preserve the exact 1-second visible exposureGate for each active folio stop
  useEffect(() => {
    if (!activeFolio || !sessionId || activeFolio.shown || shownSentRef.current.has(activeFolio.id)) return;
    if (!folioHeaderRef.current || typeof IntersectionObserver === "undefined") return;

    const targetStopId = activeFolio.id;
    const gate = exposureGate({
      visible: () => document.visibilityState === "visible",
      schedule: (work, ms) => window.setTimeout(work, ms),
      cancel: (id) => window.clearTimeout(id as number),
      notify: () => {
        if (shownSentRef.current.has(targetStopId)) return;
        shownSentRef.current.add(targetStopId);
        void recordEvent(targetStopId, "shown");
      },
    });
    const observer = new IntersectionObserver(
      (entries) => gate.intersection(entries[0]?.intersectionRatio ?? 0),
      { threshold: [0, 0.5, 1] },
    );
    observer.observe(folioHeaderRef.current);
    const onVis = () => gate.visibilityChanged();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      gate.dispose();
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [activeFolio, sessionId, recordEvent]);

  // Auto-focus inline reflection input when opened
  useEffect(() => {
    if (jotOpen) {
      window.requestAnimationFrame(() => jotInputRef.current?.focus());
    }
  }, [jotOpen]);

  const triggerStampPress = useCallback(() => {
    playHankoThud();
    setStampPressed(true);
    if (stampTimerRef.current !== null) window.clearTimeout(stampTimerRef.current);
    stampTimerRef.current = window.setTimeout(() => setStampPressed(false), 160);
  }, []);

  const jumpToStop = useCallback(
    (targetIndex: number) => {
      if (targetIndex < 0 || targetIndex >= folios.length) return;
      setTurnDir(targetIndex >= safeIndex ? "forward" : "back");
      setFinished(false);
      setActiveIndex(targetIndex);
      setMaxVisited((m) => Math.max(m, targetIndex));
      setHoveredChipId(null);
      setJotOpen(false);
      setJotDraft("");
      setJotError("");
    },
    [folios.length, safeIndex],
  );

  const finishWalk = useCallback(() => {
    triggerStampPress();
    setTurnDir("forward");
    setFinished(true);
    setHoveredChipId(null);
    setJotOpen(false);

    // Persist completion cleanly to /api/walk in the background (ensuring shown before passed)
    if (sessionId && deckStops.length > 0) {
      void (async () => {
        for (const s of deckStops) {
          if (!s.shown && !shownSentRef.current.has(s.id)) {
            shownSentRef.current.add(s.id);
            await recordEvent(s.id, "shown");
          }
          await recordEvent(s.id, "passed");
        }
      })();
    }
  }, [triggerStampPress, sessionId, deckStops, recordEvent]);

  const advanceStop = useCallback(() => {
    if (finished || folios.length === 0) return;
    triggerStampPress();
    if (safeIndex + 1 < folios.length) {
      const nextIdx = safeIndex + 1;
      setTurnDir("forward");
      setActiveIndex(nextIdx);
      setMaxVisited((m) => Math.max(m, nextIdx));
      setHoveredChipId(null);
      setJotOpen(false);
      setJotDraft("");
      setJotError("");
    } else {
      finishWalk();
    }
  }, [finished, folios.length, safeIndex, triggerStampPress, finishWalk]);

  const retreatStop = useCallback(() => {
    if (folios.length === 0) return;
    if (finished) {
      setTurnDir("back");
      setFinished(false);
      setActiveIndex(folios.length - 1);
      return;
    }
    if (safeIndex > 0) {
      jumpToStop(safeIndex - 1);
    }
  }, [folios.length, finished, safeIndex, jumpToStop]);

  // Keyboard folio turning (→ / ←, Esc for inline editor)
  useEffect(() => {
    if (!view?.session || folios.length === 0) return;

    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);

      if (event.key === "Escape" && jotOpen) {
        event.preventDefault();
        setJotOpen(false);
        setJotDraft("");
        setJotError("");
        jotRequestIdRef.current = null;
        return;
      }

      if (inEditable || event.metaKey || event.ctrlKey || event.altKey) return;

      if (event.key === "ArrowRight") {
        event.preventDefault();
        advanceStop();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        retreatStop();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [view?.session, folios.length, jotOpen, advanceStop, retreatStop]);

  async function startWalk() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/walk", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "start",
          timezone: view?.session?.timezone ?? timezone,
          context: view?.session?.context ?? context,
        }),
      });
      if (!response.ok) throw new Error();
      const next = (await response.json()) as WalkRead;
      setDeckStops(next.session?.stops.slice(0, 3) ?? []);
      setActiveIndex(0);
      setMaxVisited(0);
      setFinished(Boolean(next.session?.completed));
      setView(next);
    } catch {
      setError("Your Walk could not be started. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function saveInlineJot() {
    if (!activeFolio || !sessionId || jotBusy) return;
    const body = jotDraft.trim();
    if (!body) return;

    setJotBusy(true);
    setJotError("");
    jotRequestIdRef.current ??= crypto.randomUUID();

    try {
      let persisted: "dossier" | "walk" = "walk";

      // Person stops persist directly to PostgreSQL via existing POST /api/notes
      if (activeFolio.kind === "person") {
        const res = await fetch("/api/notes", {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            requestId: jotRequestIdRef.current,
            personId: activeFolio.objectId,
            body,
          }),
        });
        if (!res.ok) {
          setJotError(
            res.status === 401
              ? "Sign in again before saving."
              : "Could not save right now. Press Enter to retry.",
          );
          return;
        }
        persisted = "dossier";
      }

      const entry: JottedThought = {
        id: jotRequestIdRef.current,
        body,
        persisted,
      };
      setJotsByStop((prev) => {
        const next: JotsByStop = {
          ...prev,
          [activeFolio.id]: [...(prev[activeFolio.id] ?? []), entry],
        };
        saveWalkJots(sessionId, next);
        return next;
      });

      jotRequestIdRef.current = null;
      setJotDraft("");
      setJotOpen(false);
      setKeptFlash(true);
      if (keptTimerRef.current !== null) window.clearTimeout(keptTimerRef.current);
      keptTimerRef.current = window.setTimeout(() => setKeptFlash(false), 1400);
    } catch {
      setJotError("Could not save right now. Press Enter to retry.");
    } finally {
      setJotBusy(false);
    }
  }

  const totalJotsCount = useMemo(
    () => Object.values(jotsByStop).reduce((sum, list) => sum + list.length, 0),
    [jotsByStop],
  );

  const activeJots = activeFolio ? jotsByStop[activeFolio.id] ?? [] : [];
  const pacingLabel = formatWalkPacingRail(view?.session?.localDay, folios.length || 3);
  const stopSteps = folios.length > 0 ? folios.map((_, idx) => idx) : [0, 1, 2];

  return (
    <div className="walk-shell" data-reduced-motion={reducedMotion ? "" : undefined}>
      {/* 1. Finite-Walk Pacing Rail (Directly below top nav) */}
      <div className="walk-rail" role="region" aria-label="Walk pacing">
        <div className="walk-rail__inner">
          <p className="walk-rail__date">{pacingLabel}</p>

          <nav className="walk-rail__steps" aria-label="Walk stops">
            {stopSteps.map((stepIdx) => {
              const ord = String(stepIdx + 1).padStart(2, "0");
              const isCurrent = Boolean(view?.session) && !finished && safeIndex === stepIdx;
              const isVisited = Boolean(view?.session) && (stepIdx <= maxVisited || finished) && stepIdx < folios.length;

              return (
                <span key={stepIdx} className="walk-rail__segment">
                  {stepIdx > 0 && <span className="walk-rail__dash" aria-hidden="true" />}
                  {isVisited && !isCurrent ? (
                    <button
                      type="button"
                      className="walk-rail__step walk-rail__step--visited"
                      onClick={() => jumpToStop(stepIdx)}
                      aria-label={`Jump to stop ${ord}`}
                    >
                      {ord}
                    </button>
                  ) : (
                    <span
                      className={`walk-rail__step${isCurrent ? " walk-rail__step--active" : ""}`}
                      aria-current={isCurrent ? "step" : undefined}
                    >
                      {ord}
                    </span>
                  )}
                </span>
              );
            })}

            <span className="walk-rail__segment">
              <span className="walk-rail__dash" aria-hidden="true" />
              <span
                className={`walk-rail__close-mark${finished ? " walk-rail__close-mark--active" : ""}`}
                aria-label="Walk close"
                aria-current={finished ? "step" : undefined}
              >
                ◆
              </span>
            </span>
          </nav>
        </div>
      </div>

      {/* Main Folio Stage */}
      <div className="walk-stage">
        {error && (
          <div className="walk-status-wrap">
            <p className="walk__alert" role="alert">
              {error}{" "}
              <button
                type="button"
                className="textlink"
                onClick={() =>
                  void refresh()
                    .then(() => setError(""))
                    .catch(() => {})
                }
              >
                retry loading
              </button>
            </p>
          </div>
        )}

        {!view && !error && (
          <div className="walk-status-wrap">
            <p className="walk__loading" role="status">
              <span className="walk__loading-glyph" aria-hidden="true">
                ◇
              </span>{" "}
              Opening today&apos;s walk…
            </p>
          </div>
        )}

        {/* Start Walk Spread (when no session started today yet) */}
        {view && !view.session && (
          <section className="walk-start" aria-label="Begin today's walk">
            <p className="walk-start__eyebrow">FL-02 · DAILY RESURFACING RITUAL</p>
            <h1 className="walk-start__title">A finite walk of three stops.</h1>
            <p className="walk-start__intro">
              Three quiet echoes drawn from your saved trail—never an infinite feed. Once opened,
              today&apos;s walk stays fixed so you can sit with what resurfaces.
            </p>

            <form
              className="walk-start__form"
              onSubmit={(event) => {
                event.preventDefault();
                void startWalk();
              }}
            >
              <label className="walk-start__field">
                <span className="walk-start__label">WHAT ARE YOU SITTING WITH TODAY? (OPTIONAL)</span>
                <textarea
                  className="walk-start__textarea"
                  value={context}
                  onChange={(event) => setContext(event.target.value)}
                  placeholder="A project, person, or thread you're thinking through…"
                  maxLength={2000}
                  rows={2}
                />
              </label>

              <label className="walk-start__field walk-start__field--tz">
                <span className="walk-start__label">TIMEZONE</span>
                <input
                  className="walk-start__input"
                  value={timezone}
                  onChange={(event) => setTimezone(event.target.value)}
                  readOnly={!!view.timezone}
                  maxLength={100}
                  required
                />
              </label>

              <div className="walk-start__actions">
                <button
                  type="submit"
                  className="walk-next-btn"
                  disabled={busy || !timezone}
                >
                  <WalkHankoSeal pressed={busy} size={34} />
                  <span>{busy ? "OPENING WALK…" : "BEGIN TODAY'S WALK →"}</span>
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Active Session: Resume Notice if needed */}
        {view?.session?.needsResume && !finished && (
          <div className="walk-status-wrap">
            <p className="walk__notice">
              Some stops are no longer available.{" "}
              <button type="button" className="textlink" disabled={busy} onClick={() => void startWalk()}>
                {busy ? "Resuming…" : "Resume Walk"}
              </button>
            </p>
          </div>
        )}

        {/* 2. Asymmetric Editorial Folio Spread (~42% / ~58%) */}
        {view?.session && !finished && activeFolio && (
          <article
            key={activeFolio.id}
            className={`walk-folio walk-folio--${turnDir}`}
            aria-label={`Stop ${activeFolio.ordinal}: ${activeFolio.headline}`}
          >
            {/* Left Column (~42%): Full-Bleed Unpadded Media + Quiet Monospace Caption */}
            <figure className="walk-folio__media-col">
              <WalkMediaPlate
                kind={activeFolio.kind}
                snapshotId={activeFolio.snapshotId}
                label={activeFolio.headline}
                seed={`${activeFolio.kind}:${activeFolio.objectId}`}
                variant="folio"
              />
              <figcaption className="walk-folio__caption">{activeFolio.mediaCaption}</figcaption>
            </figure>

            {/* Right Column (~58%): Memory, Inline Notes, Synthesis Band, Connected Trail, Action Rail */}
            <div className="walk-folio__body-col">
              <header ref={folioHeaderRef} className="walk-folio__head">
                <p className="walk-folio__eyebrow">{activeFolio.eyebrow}</p>
                <h1 className="walk-folio__headline">{activeFolio.headline}</h1>
                <p className="walk-folio__subtitle">{activeFolio.subtitle}</p>
              </header>

              {/* Original Capture Note (`reason_for_noticing`) with Feather Icon */}
              {activeFolio.captureNote && (
                <p className="walk-folio__note">
                  <WalkFeatherIcon size={14} className="walk-folio__note-icon" />
                  <span className="walk-folio__note-text">
                    {activeFolio.captureNoteSegments.map((seg, i) =>
                      seg.highlighted ? (
                        <mark key={i} className="walk-folio__hl">
                          {seg.text}
                        </mark>
                      ) : (
                        <span key={i}>{seg.text}</span>
                      ),
                    )}
                  </span>
                </p>
              )}

              {/* Newly jotted thoughts rendered cleanly inline beneath original note */}
              {activeJots.length > 0 && (
                <ul className="walk-jots" aria-label="Thoughts jotted during this walk">
                  {activeJots.map((jot) => (
                    <li key={jot.id} className="walk-jots__item">
                      <WalkFeatherIcon size={13} className="walk-folio__note-icon" decorative />
                      <span className="walk-jots__text">{jot.body}</span>
                      <span className="walk-jots__meta">
                        {jot.persisted === "dossier" ? "saved" : "kept"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              {/* Inline Reflection Editor (NO modal — flat borderless warm-ivory ink line) */}
              {jotOpen && (
                <form
                  className="walk-jot-editor"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void saveInlineJot();
                  }}
                >
                  <WalkFeatherIcon size={14} className="walk-jot-editor__icon" decorative />
                  <input
                    ref={jotInputRef}
                    type="text"
                    className="walk-jot-editor__input"
                    value={jotDraft}
                    onChange={(event) => setJotDraft(event.target.value)}
                    placeholder="Jot a fresh thought — Enter to save, Esc to cancel…"
                    maxLength={1000}
                    disabled={jotBusy}
                    aria-label="Jot a new thought"
                  />
                  <div className="walk-jot-editor__hints">
                    <button
                      type="submit"
                      className="walk-jot-editor__save"
                      disabled={jotBusy || !jotDraft.trim()}
                    >
                      {jotBusy ? "saving…" : "save ↵"}
                    </button>
                    <button
                      type="button"
                      className="walk-jot-editor__cancel"
                      disabled={jotBusy}
                      onClick={() => {
                        setJotOpen(false);
                        setJotDraft("");
                        setJotError("");
                        jotRequestIdRef.current = null;
                      }}
                    >
                      esc
                    </button>
                  </div>
                  {jotError && (
                    <p className="walk-jot-editor__error" role="alert">
                      {jotError}
                    </p>
                  )}
                </form>
              )}

              {keptFlash && !jotOpen && (
                <p className="walk-kept-flash" role="status" aria-live="polite">
                  Thought settled into your trail.
                </p>
              )}

              <hr className="walk-folio__rule" />

              {/* System Synthesis Band + Atmospheric Paris Cyanotype Watermark + Connected Trail */}
              <div className="walk-synthesis-zone">
                <div className="walk-synthesis-watermark" aria-hidden="true">
                  <CyanotypeMapBloom variant="results" />
                </div>

                <section className="walk-synthesis" aria-label="Why this resurfaced today">
                  <h2 className="walk-synthesis__title">WHY THIS RESURFACED TODAY</h2>
                  <p className="walk-synthesis__copy">
                    {synthesisSegments.map((seg, i) =>
                      seg.highlighted ? (
                        <mark key={i} className="walk-synthesis__illum">
                          {seg.text}
                        </mark>
                      ) : (
                        <span key={i}>{seg.text}</span>
                      ),
                    )}
                  </p>
                </section>

                {/* Delicate dashed Archival Cobalt SVG connector dropping from synthesis into trail chips */}
                {activeFolio.connectedTrail.length > 0 && (
                  <div className="walk-trail">
                    <svg
                      className="walk-trail__connector"
                      viewBox="0 0 420 26"
                      preserveAspectRatio="none"
                      aria-hidden="true"
                    >
                      <path
                        className="walk-trail__path"
                        d="M 210 0 L 210 13 M 98 13 L 322 13 M 98 13 L 98 25 M 322 13 L 322 25"
                        pathLength={100}
                      />
                      <circle className="walk-trail__dot" cx="210" cy="2" r="2.2" />
                    </svg>

                    <div className="walk-trail__row">
                      <span className="walk-trail__label">
                        CONNECTED IN
                        <br />
                        YOUR TRAIL
                      </span>

                      <div className="walk-trail__chips" role="list" aria-label="Connected items in your trail">
                        {activeFolio.connectedTrail.map((chip) => {
                          const content = (
                            <>
                              <WalkMediaPlate
                                kind={chip.kind}
                                snapshotId={chip.snapshotId}
                                label={chip.title}
                                seed={chip.seed}
                                variant="micro"
                              />
                              <span className="walk-chip__title">{chip.title}</span>
                              <span className="walk-chip__sep" aria-hidden="true">
                                ·
                              </span>
                              <span className="walk-chip__meta">{chip.meta}</span>
                            </>
                          );

                          const hoverProps = {
                            onPointerEnter: (e: React.PointerEvent) => {
                              if (e.pointerType !== "touch") setHoveredChipId(chip.id);
                            },
                            onPointerLeave: (e: React.PointerEvent) => {
                              if (e.pointerType !== "touch") {
                                setHoveredChipId((c) => (c === chip.id ? null : c));
                              }
                            },
                            onFocus: () => setHoveredChipId(chip.id),
                            onBlur: () => setHoveredChipId((c) => (c === chip.id ? null : c)),
                          };

                          if (chip.targetStopIndex !== null) {
                            return (
                              <button
                                key={chip.id}
                                type="button"
                                role="listitem"
                                className="walk-chip"
                                onClick={() => jumpToStop(chip.targetStopIndex!)}
                                {...hoverProps}
                              >
                                {content}
                              </button>
                            );
                          }

                          if (chip.href) {
                            return (
                              <Link
                                key={chip.id}
                                href={chip.href}
                                role="listitem"
                                className="walk-chip"
                                {...hoverProps}
                              >
                                {content}
                              </Link>
                            );
                          }

                          return (
                            <span
                              key={chip.id}
                              role="listitem"
                              tabIndex={0}
                              className="walk-chip"
                              {...hoverProps}
                            >
                              {content}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Bottom Action Rail on Pure Clean Bright Ivory */}
              <footer className="walk-actions">
                <div className="walk-actions__left">
                  <button
                    type="button"
                    className={`walk-action-link${jotOpen ? " walk-action-link--active" : ""}`}
                    onClick={() => setJotOpen((open) => !open)}
                  >
                    <WalkFeatherIcon size={13} decorative />
                    <span>JOT A NEW THOUGHT</span>
                  </button>

                  {activeFolio.href && (
                    <Link
                      href={activeFolio.href}
                      className="walk-action-link"
                      onClick={() => {
                        if (activeFolio.shown) void recordEvent(activeFolio.id, "opened");
                      }}
                    >
                      <span>OPEN FULL DOSSIER →</span>
                    </Link>
                  )}
                </div>

                <div className="walk-actions__right">
                  <button
                    type="button"
                    className="walk-next-btn"
                    onClick={advanceStop}
                  >
                    <WalkHankoSeal pressed={stampPressed} size={34} />
                    <span>
                      {nextFolio
                        ? `NEXT STOP (${nextFolio.ordinal}/${String(folios.length).padStart(2, "0")}) →`
                        : "FINISH WALK ◆"}
                    </span>
                  </button>
                </div>
              </footer>
            </div>
          </article>
        )}

        {/* Active session but zero stops available (edge case) */}
        {view?.session && !finished && folios.length === 0 && (
          <section className="walk-close" aria-label="Walk complete">
            <WalkHankoSeal size={44} />
            <h1 className="walk-close__title">That&apos;s today&apos;s walk.</h1>
            <p className="walk-close__summary">
              YOUR SAVED TRAIL HAS NO ELIGIBLE STOPS TO RESURFACE RIGHT NOW.
            </p>
            <div className="walk-close__exits">
              <Link href="/" className="walk-action-link">
                RETURN TO THE STREET
              </Link>
              <Link href="/atlas" className="walk-action-link">
                OPEN ATLAS
              </Link>
            </div>
          </section>
        )}

        {/* 3. Finite Close State (◆ — After Stop 03, NEVER loads additional items) */}
        {view?.session && finished && (
          <section className="walk-close" aria-label="Walk complete">
            <WalkHankoSeal pressed={stampPressed} size={44} />
            <h1 className="walk-close__title">That&apos;s today&apos;s walk.</h1>

            <p className="walk-close__summary">
              {folios.length > 0
                ? `${folios.length} ${folios.length === 1 ? "STOP" : "STOPS"} REVISITED`
                : "TODAY'S FINITE WALK IS COMPLETE"}
              {totalJotsCount > 0
                ? ` · ${totalJotsCount} NEW ${totalJotsCount === 1 ? "THOUGHT" : "THOUGHTS"} JOTTED`
                : ""}
            </p>

            {folios.length > 0 && (
              <ol className="walk-close__stops">
                {folios.map((stop) => (
                  <li key={stop.id} className="walk-close__stop">
                    <button
                      type="button"
                      className="walk-close__stop-btn"
                      onClick={() => jumpToStop(stop.index)}
                    >
                      <span className="walk-close__ord">{stop.ordinal}</span>
                      <span className="walk-close__name">{stop.headline}</span>
                    </button>
                  </li>
                ))}
              </ol>
            )}

            <div className="walk-close__exits">
              <Link href="/" className="walk-action-link">
                RETURN TO THE STREET
              </Link>
              <Link href="/atlas" className="walk-action-link">
                OPEN ATLAS
              </Link>
            </div>
          </section>
        )}
      </div>

      {/* Whisper-Thin Peeking Edge of Next Folio (28px far-right desktop viewport edge on Stops 01 & 02) */}
      {view?.session && !finished && nextFolio && (
        <button
          type="button"
          className="walk-peek"
          onClick={advanceStop}
          aria-label={`Turn to next stop: ${nextFolio.peekLabel}`}
        >
          <span className="walk-peek__label">{nextFolio.peekLabel}</span>
        </button>
      )}
    </div>
  );
}
