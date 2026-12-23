"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";
import { playSlipLockClick } from "@/lib/audio/hanko";
import type { Block, DormantMatchItem } from "@/lib/query/blocks";
import type { EmptyReason } from "@/lib/search/types";
import {
  buildStreetDossier,
  highlightQuerySegments,
  type StreetFilterKind,
  type StreetSlip,
} from "@/lib/street/dossier";
import { AnswerBlock } from "./AnswerBlock";
import { HankoSeal } from "./ArchivalStamps";
import { ArchivalThumbnail } from "./ArchivalThumbnail";
import { CyanotypeMapBloom } from "./CyanotypeMapBloom";
import { DormantWhisperBand } from "./DormantWhisperBand";
import { MemoryDossierPanel } from "./MemoryDossierPanel";
import { SaveSearch, type SaveTarget } from "./PeopleBlock";
import { TrajectoryArc } from "./TrajectoryArc";
import { ms } from "./timing";

export const EMPTY_TEXT: Record<EmptyReason | "error", string> = {
  insufficient_data: "Not enough in your saved trail yet to answer this.",
  no_match: "Nothing in your saved trail matches this yet.",
  parse_error: "Try asking that a different way.",
  error: "Something went wrong. Try again.",
};

export function EmptyText({ reason, at = 0 }: { reason: EmptyReason | "error"; at?: number }) {
  return (
    <p className="q-empty" style={ms(at)}>
      {EMPTY_TEXT[reason]}
    </p>
  );
}

/** Minimalist 13px hairline feather / quill icon replacing "Your note:" text. */
function FeatherIcon() {
  return (
    <svg
      className="street-slip__feather"
      width="13"
      height="13"
      viewBox="0 0 16 16"
      fill="none"
      role="img"
      aria-label="Your note"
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

function ArchivalSlipCard({
  slip,
  index,
  query,
  isActive,
  isDimmed,
  isPulsing,
  onHover,
  onSelect,
}: {
  slip: StreetSlip;
  index: number;
  query: string;
  isActive: boolean;
  isDimmed: boolean;
  isPulsing: boolean;
  onHover: () => void;
  onSelect: () => void;
}) {
  const staggerMs = index * 55;
  const ordinal = String(index + 1).padStart(2, "0");
  const noteSegments = useMemo(
    () => (slip.reason ? highlightQuerySegments(slip.reason, query) : []),
    [slip.reason, query],
  );

  return (
    <article
      className="street-slip"
      role="listitem"
      data-slip-id={slip.id}
      data-active={isActive ? "" : undefined}
      data-dimmed={isDimmed ? "" : undefined}
      data-pulsing={isPulsing ? "" : undefined}
      style={{ "--stagger": `${staggerMs}ms` } as CSSProperties}
      onPointerEnter={(event) => {
        if (event.pointerType !== "touch") onHover();
      }}
      onClick={(event) => {
        // Clicking the card body locks selection; anchor clicks still navigate normally.
        if ((event.target as HTMLElement).closest("a")) return;
        onSelect();
      }}
      onFocus={onHover}
    >
      <span className="street-slip__index" aria-hidden="true">
        {ordinal}
      </span>

      <Link
        href={slip.href}
        className="street-slip__thumb-link"
        tabIndex={-1}
        aria-hidden="true"
      >
        <ArchivalThumbnail
          kind={slip.thumbnail.kind}
          src={slip.thumbnail.src}
          snapshotId={slip.thumbnail.snapshotId}
          domain={slip.thumbnail.domain}
          label={slip.thumbnail.label}
          seed={slip.thumbnail.seed}
          variant="slip"
          staggerMs={staggerMs}
        />
      </Link>

      <div className="street-slip__body">
        <div className="street-slip__head-row">
          <h3 className="street-slip__headline">
            <Link href={slip.href} className="street-slip__headline-link">
              {slip.headline}
            </Link>
          </h3>
          {isActive && <HankoSeal size={28} className="street-slip__seal" />}
        </div>

        <p className="street-slip__attribution">
          {slip.metaParts.map((part, i) => (
            <span key={i} className="street-slip__attr-part">
              {i > 0 && (
                <span className="street-slip__attr-dot" aria-hidden="true">
                  ·
                </span>
              )}
              <span>{part}</span>
            </span>
          ))}
        </p>

        {slip.reason ? (
          <p className="street-slip__note">
            <FeatherIcon />
            <span className="street-slip__note-sweep">
              {noteSegments.map((seg, i) =>
                seg.match ? (
                  <mark key={i} className="street-slip__note-hl">
                    {seg.text}
                  </mark>
                ) : (
                  <span key={i}>{seg.text}</span>
                ),
              )}
            </span>
          </p>
        ) : slip.excerpt ? (
          <p className="street-slip__excerpt">{slip.excerpt}</p>
        ) : null}
      </div>
    </article>
  );
}

/**
 * State B — Active Results (Luminous Edition 3:5 Asymmetric Field Dossier).
 * - Column 1 (~58%): Inline editorial filter rail (no boxy pills) + staggered memory slips
 *   with 112x84 full-bleed 1-bit dithered media, sanitized serif Post Headings, attribution
 *   rail, and feather-icon capture notes with Sunlit Yellow query highlights.
 * - Column 2 (~42%): Atmospheric Paris cyanotype watermark + flat pale-cobalt TRAIL SYNTHESIS
 *   aligned flush with the top Query Register + sticky MEMORY DOSSIER inspector.
 * - Live dashed Archival Cobalt cubic Bezier SVG trajectory connecting active slip -> dossier.
 */
export function BlockRenderer({
  query,
  blocks,
  dormantMatches = [],
  save,
  stageRef,
  onClearToIdle,
}: {
  query: string;
  blocks: Block[];
  dormantMatches?: DormantMatchItem[];
  save: SaveTarget | null;
  stageRef: RefObject<HTMLDivElement | null>;
  onClearToIdle?: () => void;
}) {
  const router = useRouter();
  const dossier = useMemo(() => buildStreetDossier(query, blocks), [query, blocks]);

  const [filter, setFilter] = useState<StreetFilterKind>("all");
  const [activeSlipId, setActiveSlipId] = useState<string | null>(() => dossier.slips[0]?.id ?? null);
  const [spotlightThread, setSpotlightThread] = useState<string | null>(null);
  const [pulsingSlipId, setPulsingSlipId] = useState<string | null>(null);

  const panelRef = useRef<HTMLElement>(null);
  const pulseTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current);
    };
  }, []);

  const visibleSlips = useMemo(() => {
    if (filter === "people") return dossier.slips.filter((s) => s.kind === "person");
    if (filter === "artifacts") return dossier.slips.filter((s) => s.kind !== "person");
    return dossier.slips;
  }, [dossier.slips, filter]);

  const resolvedActiveId = useMemo(() => {
    if (activeSlipId && visibleSlips.some((s) => s.id === activeSlipId)) {
      return activeSlipId;
    }
    return visibleSlips[0]?.id ?? null;
  }, [activeSlipId, visibleSlips]);

  const activeSlip = useMemo(
    () => visibleSlips.find((s) => s.id === resolvedActiveId) ?? visibleSlips[0] ?? null,
    [visibleSlips, resolvedActiveId],
  );

  // Use the slip's canonical 0-based index in the full trail so MEMORY DOSSIER // 02 matches slip 02
  const activeFullIndex = useMemo(() => {
    if (!activeSlip) return 0;
    const idx = dossier.slips.findIndex((s) => s.id === activeSlip.id);
    return idx >= 0 ? idx : 0;
  }, [dossier.slips, activeSlip]);

  const scrollSlipIntoView = useCallback(
    (slipId: string) => {
      const stage = stageRef.current;
      if (!stage) return;
      const nodes = stage.querySelectorAll<HTMLElement>("[data-slip-id]");
      for (const node of nodes) {
        if (node.dataset.slipId === slipId) {
          node.scrollIntoView({ behavior: "smooth", block: "nearest" });
          break;
        }
      }
    },
    [stageRef],
  );

  const lockSlip = useCallback((slipId: string, withClickSound = false) => {
    setActiveSlipId((prev) => {
      if (prev !== slipId && withClickSound) {
        playSlipLockClick();
      }
      return slipId;
    });
  }, []);

  // Cross-Trail Thread Pull: clicking a LINKED IN YOUR TRAIL item scrolls, locks, & pulses index
  const handleJumpToSlip = useCallback(
    (targetSlipId: string) => {
      const existsInVisible = visibleSlips.some((s) => s.id === targetSlipId);
      if (!existsInVisible) {
        setFilter("all");
      }
      setSpotlightThread(null);
      setActiveSlipId(targetSlipId);
      playSlipLockClick();
      setPulsingSlipId(targetSlipId);
      if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current);
      pulseTimerRef.current = window.setTimeout(() => setPulsingSlipId(null), 900);
      window.requestAnimationFrame(() => scrollSlipIntoView(targetSlipId));
    },
    [visibleSlips, scrollSlipIntoView],
  );

  const handleToggleThread = useCallback((threadKey: string) => {
    setSpotlightThread((curr) => (curr === threadKey ? null : threadKey));
  }, []);

  // Global keyboard scrubbing (↑ / ↓, J / K, Enter, Esc) when query input is not focused
  useEffect(() => {
    if (visibleSlips.length === 0) return;

    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === "TEXTAREA" ||
          target.tagName === "INPUT" ||
          target.isContentEditable);

      if (event.key === "Escape") {
        if (spotlightThread) {
          event.preventDefault();
          setSpotlightThread(null);
          return;
        }
        if (!inEditable && onClearToIdle) {
          event.preventDefault();
          onClearToIdle();
        }
        return;
      }

      if (inEditable || event.metaKey || event.ctrlKey || event.altKey) return;

      const idx = visibleSlips.findIndex((s) => s.id === resolvedActiveId);
      const currentIdx = idx >= 0 ? idx : 0;

      if (event.key === "ArrowDown" || event.key === "j" || event.key === "J") {
        event.preventDefault();
        const next = visibleSlips[Math.min(visibleSlips.length - 1, currentIdx + 1)];
        if (next) {
          lockSlip(next.id, true);
          scrollSlipIntoView(next.id);
        }
      } else if (event.key === "ArrowUp" || event.key === "k" || event.key === "K") {
        event.preventDefault();
        const prev = visibleSlips[Math.max(0, currentIdx - 1)];
        if (prev) {
          lockSlip(prev.id, true);
          scrollSlipIntoView(prev.id);
        }
      } else if (event.key === "Enter" && activeSlip) {
        if (target?.tagName === "BUTTON" || target?.tagName === "A") return;
        event.preventDefault();
        router.push(activeSlip.href);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    visibleSlips,
    resolvedActiveId,
    activeSlip,
    spotlightThread,
    lockSlip,
    scrollSlipIntoView,
    onClearToIdle,
    router,
  ]);

  const hasResults = dossier.slips.length > 0 || dossier.patterns.length > 0 || dossier.answer !== null;

  if (!hasResults) {
    return (
      <div className="street-left">
        {dossier.clarificationQuestions.length > 0 && (
          <div className="street-empty-wrap">
            <ul className="q-evidence-stack">
              {dossier.clarificationQuestions.map((q, i) => (
                <li key={i} className="q-empty">
                  {q}
                </li>
              ))}
            </ul>
          </div>
        )}
        {dossier.emptyMessage && (
          <div className="street-empty-wrap">
            <p className="q-empty">{dossier.emptyMessage}</p>
          </div>
        )}
        <DormantWhisperBand matches={dormantMatches} hasStampedResults={false} />
      </div>
    );
  }

  return (
    <>
      <div className="street-left">
        {/* Editorial Filter Rail (No Boxy Pills) */}
        <div className="street-rail" role="region" aria-label="Result filters">
          <p className="street-rail__meta" role="status">
            <span className="street-summary__text">{dossier.railMeta}</span>
          </p>

          {dossier.slips.length > 0 && (
            <div className="street-rail__filters" role="tablist" aria-label="Filter discoveries">
              <button
                type="button"
                role="tab"
                aria-selected={filter === "all"}
                className={`street-rail__filter${filter === "all" ? " street-rail__filter--active" : ""}`}
                onClick={() => setFilter("all")}
              >
                ALL ({dossier.counts.all})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={filter === "people"}
                className={`street-rail__filter${filter === "people" ? " street-rail__filter--active" : ""}`}
                onClick={() => setFilter("people")}
              >
                PEOPLE ({dossier.counts.people})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={filter === "artifacts"}
                className={`street-rail__filter${filter === "artifacts" ? " street-rail__filter--active" : ""}`}
                onClick={() => setFilter("artifacts")}
              >
                ARTIFACTS ({dossier.counts.artifacts})
              </button>
            </div>
          )}
        </div>

        {spotlightThread && (
          <div className="street-spotlight-bar" role="status">
            <span>
              Spotlighting thread <strong>{spotlightThread}</strong>
            </span>
            <button
              type="button"
              className="street-spotlight-bar__clear"
              onClick={() => setSpotlightThread(null)}
            >
              clear (esc)
            </button>
          </div>
        )}

        {dossier.answer && dossier.slips.length === 0 && (
          <AnswerBlock
            text={dossier.answer.text}
            sources={dossier.answer.sources}
            drawnFrom={dossier.answer.drawnFrom}
            at={0}
          />
        )}

        {dossier.patterns.length > 0 && (
          <div className="q-reflect-patterns">
            {dossier.patterns.map((pattern) => (
              <article key={pattern.id} className="q-pattern">
                <header className="q-pattern__head">
                  <p className="q-pattern__kicker">Shared pattern</p>
                  <h3 className="q-pattern__title" data-generated="true">
                    {pattern.observationCopy}
                  </h3>
                  <p className="q-pattern__count">
                    {pattern.supportingPeopleCount} of {pattern.totalPopulation} people
                  </p>
                </header>
                <ol className="q-people__list">
                  {pattern.supportingPeople.map((person) => (
                    <li key={person.personId} className="q-person">
                      <div className="q-person__id">
                        <Link href={`/person/${person.personId}`} className="q-person__name">
                          {person.personName}
                        </Link>
                        {person.headline && <p className="q-person__headline">{person.headline}</p>}
                      </div>
                      <ul className="q-pattern__signals">
                        {person.signals.map((sig, idx) => (
                          <li
                            key={idx}
                            className={`q-pattern__signal${sig.supportKind === "owner_authored_note" ? " q-pattern__signal--user" : ""}`}
                          >
                            {sig.supportKind === "owner_authored_note" ? (
                              <span className="street-slip__note-sweep">
                                <FeatherIcon /> {sig.value}
                              </span>
                            ) : sig.supportKind === "structured_fact" ? (
                              <span>
                                Structured {sig.label.toLowerCase()}: {sig.value}
                              </span>
                            ) : sig.supportKind === "reviewed_fact" ? (
                              <span>Reviewed fact: {sig.value}</span>
                            ) : (
                              <span>
                                {sig.label}: {sig.value}
                              </span>
                            )}
                            {sig.detail && <p className="quiet small">{sig.detail}</p>}
                            {sig.provenance?.legacyStatus === "legacy_unverified" && (
                              <p className="quiet small">
                                Earlier saved role text; domain classification is inferred, not reviewed proof.
                              </p>
                            )}
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ol>
              </article>
            ))}
          </div>
        )}

        {visibleSlips.length > 0 ? (
          <div className="street-slips" role="list" aria-label="Discoveries">
            {visibleSlips.map((slip) => {
              const fullIndex = dossier.slips.findIndex((s) => s.id === slip.id);
              const isDimmed =
                spotlightThread !== null &&
                !slip.sharedThreads.some((t) => t.key === spotlightThread);
              return (
                <ArchivalSlipCard
                  key={slip.id}
                  slip={slip}
                  index={fullIndex >= 0 ? fullIndex : 0}
                  query={query}
                  isActive={resolvedActiveId === slip.id}
                  isDimmed={isDimmed}
                  isPulsing={pulsingSlipId === slip.id}
                  onHover={() => lockSlip(slip.id, false)}
                  onSelect={() => lockSlip(slip.id, true)}
                />
              );
            })}
          </div>
        ) : dossier.slips.length > 0 ? (
          <p className="street-filter-empty">
            No {filter === "people" ? "people" : "artifacts"} in this trail result.{" "}
            <button type="button" className="textlink" onClick={() => setFilter("all")}>
              Show all ({dossier.counts.all})
            </button>
          </p>
        ) : null}

        {save && (
          <div className="street-save-foot">
            <SaveSearch {...save} />
          </div>
        )}

        <DormantWhisperBand
          matches={dormantMatches}
          hasStampedResults={dossier.slips.length > 0 || dossier.patterns.length > 0}
        />
      </div>

      <div className="street-right">
        {/* Continuous atmospheric cobalt stipple & inverted Paris cyanotype watermark */}
        <CyanotypeMapBloom variant="results" />

        {dossier.trailSynthesis && (
          <section className="synthesis" aria-label="Trail synthesis">
            <h2 className="synthesis__title">TRAIL SYNTHESIS</h2>
            <p className="synthesis__copy">{dossier.trailSynthesis}</p>
          </section>
        )}

        <div className="street-right__panel-wrap">
          <MemoryDossierPanel
            ref={panelRef}
            slip={activeSlip}
            displayIndex={activeFullIndex}
            activeThread={spotlightThread}
            onToggleThread={handleToggleThread}
            onJumpToSlip={handleJumpToSlip}
          />
        </div>
      </div>

      <TrajectoryArc
        stageRef={stageRef}
        panelRef={panelRef}
        activeSlipId={resolvedActiveId}
      />
    </>
  );
}
