"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { HankoSeal } from "@/components/query/ArchivalStamps";
import { ArchivalThumbnail } from "@/components/query/ArchivalThumbnail";
import { playHankoThud, playSlipLockClick } from "@/lib/audio/hanko";
import type { PersonBroadsheetModel } from "@/lib/person/view-model";
import { useReducedMotion } from "@/lib/prefs";

type PersonSectionKey = "dossier" | "synthesis" | "trail" | "relationships" | "ledger";

const SECTION_DOM_ID: Record<PersonSectionKey, string> = {
  dossier: "person-dossier",
  synthesis: "person-synthesis",
  trail: "person-trail",
  relationships: "person-relationships",
  ledger: "person-ledger",
};

function BilletFeatherIcon() {
  return (
    <svg
      className="person-billet__feather"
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
      className="person-billet__seal"
      viewBox="0 0 52 52"
      width="48"
      height="48"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <filter id={filterId} x="-6%" y="-6%" width="112%" height="112%">
          <feTurbulence type="fractalNoise" baseFrequency="0.95" numOctaves="2" seed="9" result="noise" />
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
        <rect x="2.5" y="2.5" width="47" height="47" rx="3" stroke="currentColor" strokeWidth="1.6" />
        <line x1="10" y1="42" x2="42" y2="10" stroke="currentColor" strokeWidth="1.25" strokeOpacity="0.82" />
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
 * Person Dossier — Balanced 3-Column Luminous Broadsheet & Provenance Ledger (Direction A).
 * - Left Margin (~20%): `← BACK TO STREET` + sticky scroll-synced index with 2px #FFD43B bar.
 * - Center Column (~54%): Unpadded silky-smooth monochrome portrait (NEVER dithered),
 *   Archival Cobalt `HOLISTIC SYNTHESIS · INFERRED` band (Phase 1), and hairline-divided ledger.
 * - Right Margin (~26%): Sticky borderless torn `Le Billet` pocket ticket with inline Notes.
 */
export function PersonBroadsheet({
  model,
  profileUrl,
  notesSlot,
  trailSlot,
  relationshipsSlot,
  ledgerSlot,
  archiveControlSlot,
}: {
  model: PersonBroadsheetModel;
  profileUrl: string | null;
  notesSlot: ReactNode;
  trailSlot: ReactNode;
  relationshipsSlot: ReactNode;
  ledgerSlot: ReactNode;
  archiveControlSlot: ReactNode;
}) {
  const router = useRouter();
  const reducedMotion = useReducedMotion();
  const reactId = useId();
  const filterId = `person-billet-seal-${reactId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  const [activeSection, setActiveSection] = useState<PersonSectionKey>("dossier");
  const [tier, setTier] = useState<"stamped" | "dormant">(model.attentionTier);
  const [promoting, setPromoting] = useState(false);
  const [stampPressed, setStampPressed] = useState(false);
  const [promoteError, setPromoteError] = useState<string | null>(null);
  const manualLockUntilRef = useRef<number>(0);

  const navItems = useMemo(() => {
    const items: Array<{ key: PersonSectionKey; code: string; label: string }> = [
      { key: "dossier", code: "01", label: "DOSSIER" },
    ];
    if (model.holisticSynthesis) {
      items.push({ key: "synthesis", code: "02", label: "SYNTHESIS" });
    }
    items.push(
      { key: "trail", code: model.holisticSynthesis ? "03" : "02", label: "TRAIL" },
      { key: "relationships", code: model.holisticSynthesis ? "04" : "03", label: "RELATIONSHIPS" },
      { key: "ledger", code: model.holisticSynthesis ? "05" : "04", label: "PROVENANCE" },
    );
    return items;
  }, [model.holisticSynthesis]);

  const scrollToSection = useCallback(
    (key: PersonSectionKey) => {
      const target = document.getElementById(SECTION_DOM_ID[key]);
      if (!target) return;
      playSlipLockClick();
      manualLockUntilRef.current = Date.now() + 500;
      setActiveSection(key);
      target.scrollIntoView({
        behavior: reducedMotion ? "auto" : "smooth",
        block: "start",
      });
    },
    [reducedMotion],
  );

  useEffect(() => {
    const orderedKeys = navItems.map((i) => i.key);
    let rafId: number | null = null;

    const updateActive = () => {
      rafId = null;
      if (Date.now() < manualLockUntilRef.current) return;
      const threshold = Math.round(window.innerHeight * 0.36);
      const nearBottom =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 24;

      let chosen: PersonSectionKey = orderedKeys[0] ?? "dossier";
      for (const key of orderedKeys) {
        const el = document.getElementById(SECTION_DOM_ID[key]);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.top <= threshold || (nearBottom && rect.top < window.innerHeight - 60)) {
          chosen = key;
        }
      }
      setActiveSection((prev) => (prev === chosen ? prev : chosen));
    };

    const onScroll = () => {
      if (rafId === null) rafId = window.requestAnimationFrame(updateActive);
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    updateActive();

    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [navItems]);

  async function promoteToTrail() {
    if (promoting || tier === "stamped") return;
    setPromoting(true);
    setPromoteError(null);
    try {
      const response = await fetch(`/api/memory/${encodeURIComponent(model.id)}/promote`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      });
      if (!response.ok) {
        setPromoteError(
          response.status === 401 ? "Sign in again to stamp this person." : "Could not stamp right now.",
        );
        return;
      }
      playHankoThud();
      setStampPressed(true);
      window.setTimeout(() => setStampPressed(false), 180);
      setTier("stamped");
      router.refresh();
    } catch {
      setPromoteError("Could not stamp right now.");
    } finally {
      setPromoting(false);
    }
  }

  return (
    <main className="person-sheet">
      {/* 1. Left Margin (~20% — Sticky Section Index) */}
      <aside className="person-index" aria-label="Dossier sections">
        <div className="person-index__sticky">
          <div className="person-index__back-row">
            <Link href="/" className="person-index__back">
              ← BACK TO STREET
            </Link>
          </div>

          <nav className="person-index__nav" aria-label="Jump to section">
            {navItems.map((item) => {
              const active = activeSection === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  className={`person-index__item${active ? " person-index__item--active" : ""}`}
                  aria-current={active ? "location" : undefined}
                  onClick={() => scrollToSection(item.key)}
                >
                  <span>{item.code}</span>
                  <span className="person-index__sep" aria-hidden="true">
                    ·
                  </span>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="person-index__foot">{archiveControlSlot}</div>
        </div>
      </aside>

      {/* 2. Dead-Center Main Column (~54% — Broadsheet + Holistic Synthesis + Ledger) */}
      <article className="person-center">
        <section id={SECTION_DOM_ID.dossier} className="person-broadsheet">
          <header className="person-broadsheet__head">
            <div className="person-broadsheet__eyebrow-row">
              <p className="person-broadsheet__eyebrow">
                {tier === "dormant" ? "DORMANT CONNECTION · BACKGROUND ARCHIVE" : "SAVED PERSON · FIELD DOSSIER"}
              </p>
              {tier === "dormant" && !model.archived && (
                <button
                  type="button"
                  className="person-broadsheet__stamp-btn"
                  disabled={promoting}
                  onClick={() => void promoteToTrail()}
                >
                  {promoting ? "STAMPING…" : "STAMP TO TRAIL →"}
                </button>
              )}
              {tier === "stamped" && stampPressed && <HankoSeal size={26} pressed />}
            </div>

            {promoteError && (
              <p className="person-broadsheet__error" role="alert">
                {promoteError}
              </p>
            )}

            <h1 className="person-broadsheet__name">{model.displayName}</h1>
            {model.subtitle && <p className="person-broadsheet__subtitle">{model.subtitle}</p>}

            <div className="person-broadsheet__meta-rail">
              <p className="person-broadsheet__meta">
                <span>SAVED {model.savedDateUpper}</span>
                {model.location && (
                  <>
                    <span className="person-broadsheet__dot" aria-hidden="true">
                      ·
                    </span>
                    <span>{model.location.toUpperCase()}</span>
                  </>
                )}
              </p>
              {profileUrl && (
                <a
                  href={profileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="person-broadsheet__source"
                >
                  ORIGINAL PROFILE ↗
                </a>
              )}
            </div>
          </header>

          {/* Full-Bleed Unpadded Monochrome Portrait ("Dither the World. Never the Face.") */}
          <figure className="person-portrait">
            <div className="person-portrait__frame">
              <ArchivalThumbnail
                kind="person"
                src={model.portraitSrc ?? undefined}
                label={model.displayName}
                seed={model.id}
                variant="dossier"
              />
            </div>
            <figcaption className="person-portrait__caption">{model.portraitCaption}</figcaption>
          </figure>

          {model.aboutParagraphs.length > 0 && (
            <div className="person-about">
              {model.aboutParagraphs.map((para, idx) => (
                <p key={idx} className="person-about__para">
                  {para}
                </p>
              ))}
            </div>
          )}
        </section>

        {/* Phase 1 Holistic Person Understanding — Strictly Archival Cobalt Inferred Layer */}
        {model.holisticSynthesis && (
          <section
            id={SECTION_DOM_ID.synthesis}
            className="person-synthesis"
            aria-label="Holistic synthesis"
          >
            <div className="person-synthesis__head">
              <h2 className="person-synthesis__eyebrow">HOLISTIC SYNTHESIS · INFERRED</h2>
              <span className="person-synthesis__updated">
                UPDATED {model.holisticSynthesis.updatedLabel}
              </span>
            </div>

            <p className="person-synthesis__summary">{model.holisticSynthesis.whoTheyAre}</p>

            {model.holisticSynthesis.distinctiveEdge && (
              <div className="person-synthesis__edge">
                <p className="person-synthesis__sublabel">DISTINCTIVE EDGE</p>
                <p className="person-synthesis__edge-text">
                  {model.holisticSynthesis.distinctiveEdge}
                </p>
              </div>
            )}

            {model.holisticSynthesis.trajectoryArcs.length > 0 && (
              <div className="person-synthesis__block">
                <p className="person-synthesis__sublabel">TRAJECTORY ARCS</p>
                <ol className="person-synthesis__arcs">
                  {model.holisticSynthesis.trajectoryArcs.map((arc, idx) => (
                    <li key={idx} className="person-synthesis__arc">
                      <p className="person-synthesis__arc-title">{arc.arc}</p>
                      <p className="person-synthesis__arc-rationale">{arc.rationale}</p>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {model.holisticSynthesis.capabilityClusters.length > 0 && (
              <div className="person-synthesis__block">
                <p className="person-synthesis__sublabel">CAPABILITY CLUSTERS</p>
                <ul className="person-synthesis__clusters">
                  {model.holisticSynthesis.capabilityClusters.map((item, idx) => (
                    <li key={idx} className="person-synthesis__cluster">
                      <div className="person-synthesis__cluster-head">
                        <span className="person-synthesis__cluster-name">{item.cluster}</span>
                        <span className="person-synthesis__posture">{item.posture.toUpperCase()}</span>
                      </div>
                      <p className="person-synthesis__cluster-evidence">{item.evidence}</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {model.holisticSynthesis.recurringThemes.length > 0 && (
              <div className="person-synthesis__block">
                <p className="person-synthesis__sublabel">RECURRING THEMES</p>
                <ul className="person-synthesis__themes">
                  {model.holisticSynthesis.recurringThemes.map((theme, idx) => (
                    <li key={idx} className="person-synthesis__theme">
                      {theme}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        {/* Double-Rule Archival Provenance & Inspection Ledger */}
        <div className="person-ledger-divider" aria-hidden="true" />
        <p className="person-ledger__kicker">ARCHIVAL LEDGER &amp; PROVENANCE</p>

        <section id={SECTION_DOM_ID.trail} className="person-ledger-section">
          <div className="person-ledger-cell">
            <h2 className="person-ledger-cell__head">TRAIL &amp; ENCOUNTERS</h2>
            <div className="person-ledger-cell__body">{trailSlot}</div>
          </div>
        </section>

        <section id={SECTION_DOM_ID.relationships} className="person-ledger-section">
          <div className="person-ledger-cell">
            <h2 className="person-ledger-cell__head">RELATIONSHIPS &amp; CAREER</h2>
            <div className="person-ledger-cell__body">{relationshipsSlot}</div>
          </div>
        </section>

        <section id={SECTION_DOM_ID.ledger} className="person-ledger-section">
          <div className="person-ledger-cell">
            <h2 className="person-ledger-cell__head">RECORDED ASSERTIONS &amp; IDENTITY</h2>
            <div className="person-ledger-cell__body">{ledgerSlot}</div>
          </div>
        </section>
      </article>

      {/* 3. Right Margin (~26% — Sticky Borderless Torn Le Billet Ticket + Inline Notes) */}
      <div className="person-margin">
        <aside className="person-billet" aria-label="Capture billet and personal notes">
          <span className="person-billet__scallop-top" aria-hidden="true" />

          <div className="person-billet__body">
            <span className="person-billet__grain" aria-hidden="true" />

            <div className="person-billet__inner">
              <div className="person-billet__slip-row">
                <span className="person-billet__slip-no">{model.slipNumber}</span>
              </div>

              <div className="person-billet__title-row">
                <p className="person-billet__title">FLÂNEUR · BILLET DE CAPTURE</p>
              </div>

              <div className="person-billet__meta-row">
                <p className="person-billet__meta">{model.billetMetaLine}</p>
              </div>

              <div className="person-billet__notes-wrap">
                <div className="person-billet__feather-row">
                  <BilletFeatherIcon />
                  <span className="person-billet__feather-label">WHY YOU NOTICED THEM</span>
                </div>
                {notesSlot}
              </div>
            </div>

            <div className="person-billet__seal-clip" aria-hidden="true">
              <SplitHankoStamp filterId={filterId} />
            </div>
          </div>

          <span className="person-billet__tear-bottom" aria-hidden="true" />
        </aside>
      </div>
    </main>
  );
}
