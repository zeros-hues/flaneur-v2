"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { HankoSeal } from "@/components/query/ArchivalStamps";
import { ArchivalThumbnail } from "@/components/query/ArchivalThumbnail";
import type { AtlasModel, AtlasQuartier } from "@/lib/atlas/clusters";
import { playSlipLockClick } from "@/lib/audio/hanko";
import { AtlasMapCanvas } from "./AtlasMapCanvas";

type AtlasFilter = "all" | "people" | "artifacts";

function bridgePath(from: AtlasQuartier, to: AtlasQuartier): string {
  const x1 = from.xPct * 10;
  const y1 = from.yPct * 7;
  const x2 = to.xPct * 10;
  const y2 = to.yPct * 7;
  const mx = (x1 + x2) / 2 + (y2 - y1) * 0.1;
  const my = (y1 + y2) / 2 - (x2 - x1) * 0.1;
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

/**
 * Page 03: Atlas (FL-03) — Aerial Cartographic Map & Object-First Quartier Dossier.
 * Completes the Spatial Altitude Trilogy (The Street Desk -> The Walk Folio -> Atlas Map).
 * Strictly flat Direction A: ZERO drop shadows, ZERO blue hover borders, ZERO force-directed hairball.
 */
export function AtlasView({ model }: { model: AtlasModel }) {
  const [filter, setFilter] = useState<AtlasFilter>("all");
  const [activeId, setActiveId] = useState<string | null>(() => model.quartiers[0]?.id ?? null);

  const visibleQuartiers = useMemo(() => {
    if (filter === "all") return model.quartiers;
    return model.quartiers.filter((q) =>
      filter === "people" ? q.peopleCount > 0 : q.artifactCount > 0,
    );
  }, [model.quartiers, filter]);

  const activeQuartier = useMemo(() => {
    if (activeId) {
      const found = visibleQuartiers.find((q) => q.id === activeId);
      if (found) return found;
    }
    return visibleQuartiers[0] ?? null;
  }, [visibleQuartiers, activeId]);

  const quartierById = useMemo(
    () => new Map(model.quartiers.map((q) => [q.id, q])),
    [model.quartiers],
  );

  // Keyboard scrubbing across Quartiers (↑/↓, ←/→, J/K, Esc)
  useEffect(() => {
    if (visibleQuartiers.length === 0) return;

    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
        return;
      }

      const currentIdx = Math.max(
        0,
        visibleQuartiers.findIndex((q) => q.id === activeQuartier?.id),
      );

      if (event.key === "ArrowRight" || event.key === "ArrowDown" || event.key === "j" || event.key === "J") {
        event.preventDefault();
        const next = visibleQuartiers[(currentIdx + 1) % visibleQuartiers.length];
        if (next) {
          setActiveId(next.id);
          playSlipLockClick();
        }
      } else if (event.key === "ArrowLeft" || event.key === "ArrowUp" || event.key === "k" || event.key === "K") {
        event.preventDefault();
        const prev = visibleQuartiers[(currentIdx - 1 + visibleQuartiers.length) % visibleQuartiers.length];
        if (prev) {
          setActiveId(prev.id);
          playSlipLockClick();
        }
      } else if (event.key === "Escape" && filter !== "all") {
        event.preventDefault();
        setFilter("all");
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [visibleQuartiers, activeQuartier, filter]);

  const activeItems = useMemo(() => {
    if (!activeQuartier) return [];
    if (filter === "people") return activeQuartier.items.filter((i) => i.kind === "person");
    if (filter === "artifacts") return activeQuartier.items.filter((i) => i.kind === "artifact");
    return activeQuartier.items;
  }, [activeQuartier, filter]);

  const totalDormant = model.totals.dormantPeople + model.totals.dormantArtifacts;

  return (
    <main className="atlas-page">
      {/* Top Cartographic Survey Rail */}
      <div className="atlas-rail" role="region" aria-label="Atlas survey">
        <p className="atlas-rail__meta">
          <span>{model.totals.quartiers} QUARTIERS</span>
          <span className="atlas-rail__dot" aria-hidden="true">·</span>
          <span>{model.totals.people} PEOPLE</span>
          <span className="atlas-rail__dot" aria-hidden="true">·</span>
          <span>{model.totals.artifacts} ARTIFACTS</span>
          {totalDormant > 0 && (
            <>
              <span className="atlas-rail__dot" aria-hidden="true">·</span>
              <span className="atlas-rail__substratum">
                SUBSTRATUM: {totalDormant} DORMANT (OFF MAP)
              </span>
            </>
          )}
        </p>

        <div className="atlas-rail__controls">
          <div className="atlas-rail__filters" role="tablist" aria-label="Filter map">
            {(
              [
                ["all", `ALL (${model.totals.people + model.totals.artifacts})`],
                ["people", `PEOPLE (${model.totals.people})`],
                ["artifacts", `ARTIFACTS (${model.totals.artifacts})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={filter === key}
                className={`atlas-rail__filter${filter === key ? " atlas-rail__filter--active" : ""}`}
                onClick={() => setFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>

          <Link href="/city" className="atlas-rail__directory">
            DIRECTORY →
          </Link>
        </div>
      </div>

      {model.quartiers.length === 0 ? (
        <section className="atlas-empty" aria-label="Atlas cold start">
          <div className="atlas-empty__sheet">
            <AtlasMapCanvas />
            <div className="atlas-empty__card">
              <HankoSeal code="03" size={34} className="atlas-empty__seal" />
              <h1 className="atlas-empty__headline">
                Your map of ideas and people is still taking shape.
              </h1>
              <p className="atlas-empty__copy">
                Save people and artifacts that catch your eye — thematic quartiers appear here
                automatically as your stamped trail grows.
              </p>
              <div className="atlas-empty__actions">
                <Link href="/" className="atlas-empty__link">
                  RETURN TO THE STREET →
                </Link>
                <Link href="/settings" className="atlas-empty__secondary">
                  IMPORT ARCHIVE IN SETTINGS
                </Link>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <div className="atlas-grid">
          {/* Left (~62%): Engraved Paris Cartographic Sheet with Object-First Quartier Plinths */}
          <section className="atlas-field" aria-label="Cartographic quartiers">
            <AtlasMapCanvas />

            <svg
              className="atlas-bridges"
              viewBox="0 0 1000 700"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              {model.bridges.map((bridge) => {
                const from = quartierById.get(bridge.fromId);
                const to = quartierById.get(bridge.toId);
                if (!from || !to) return null;
                const isConnected =
                  activeQuartier?.id === from.id || activeQuartier?.id === to.id;
                return (
                  <path
                    key={`${bridge.fromId}-${bridge.toId}`}
                    d={bridgePath(from, to)}
                    className={`atlas-bridge${isConnected ? " atlas-bridge--active" : ""}`}
                  />
                );
              })}
            </svg>

            <div className="atlas-plinths" role="list" aria-label="Quartier clusters">
              {visibleQuartiers.map((quartier) => {
                const isActive = activeQuartier?.id === quartier.id;
                const isNeighbor =
                  !isActive &&
                  Boolean(activeQuartier?.connectedQuartierIds.includes(quartier.id));

                return (
                  <button
                    key={quartier.id}
                    type="button"
                    role="listitem"
                    className="atlas-plinth"
                    data-active={isActive ? "" : undefined}
                    data-neighbor={isNeighbor ? "" : undefined}
                    style={{ left: `${quartier.xPct}%`, top: `${quartier.yPct}%` }}
                    onPointerEnter={(event) => {
                      if (event.pointerType !== "touch" && activeQuartier?.id !== quartier.id) {
                        setActiveId(quartier.id);
                      }
                    }}
                    onClick={() => {
                      setActiveId(quartier.id);
                      playSlipLockClick();
                    }}
                  >
                    <span className="atlas-plinth__head">
                      <span className="atlas-plinth__code">{quartier.code}</span>
                      <span className="atlas-plinth__counts">
                        {quartier.peopleCount}P · {quartier.artifactCount}A
                      </span>
                    </span>
                    <span className="atlas-plinth__name">{quartier.name}</span>
                    {isActive && (
                      <HankoSeal code="03" size={20} className="atlas-plinth__seal" />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="atlas-field__legend" aria-hidden="true">
              <span>PARIS SURVEY · 48°51&apos;24&quot;N 2°21&apos;05&quot;E</span>
              <span>USE ↑ ↓ ← → TO SCRUB QUARTIERS</span>
            </div>
          </section>

          {/* Right (~38%): Sticky QUARTIER DOSSIER Inspector */}
          <aside className="atlas-dossier" aria-label="Quartier dossier">
            {activeQuartier ? (
              <div className="atlas-dossier__inner">
                <header className="atlas-dossier__head">
                  <span className="atlas-dossier__code">
                    QUARTIER DOSSIER // {activeQuartier.code}
                  </span>
                  <span className="atlas-dossier__coord">{activeQuartier.coordinate}</span>
                </header>

                <h1 className="atlas-dossier__title">{activeQuartier.name}</h1>

                <p className="atlas-dossier__summary">
                  {activeQuartier.peopleCount}{" "}
                  {activeQuartier.peopleCount === 1 ? "person" : "people"} ·{" "}
                  {activeQuartier.artifactCount}{" "}
                  {activeQuartier.artifactCount === 1 ? "artifact" : "artifacts"} in your stamped
                  trail
                </p>

                {activeQuartier.themes.length > 0 && (
                  <ul className="atlas-dossier__themes" aria-label="Shared themes">
                    {activeQuartier.themes.map((theme) => (
                      <li key={theme} className="atlas-dossier__theme">
                        {theme}
                      </li>
                    ))}
                  </ul>
                )}

                {activeQuartier.connectedQuartierIds.length > 0 && (
                  <div className="atlas-dossier__bridges">
                    <p className="atlas-dossier__sublabel">BRIDGED QUARTIERS</p>
                    <div className="atlas-dossier__bridge-list">
                      {activeQuartier.connectedQuartierIds.map((id) => {
                        const peer = quartierById.get(id);
                        if (!peer) return null;
                        return (
                          <button
                            key={id}
                            type="button"
                            className="atlas-dossier__bridge-btn"
                            onClick={() => {
                              setActiveId(peer.id);
                              playSlipLockClick();
                            }}
                          >
                            → {peer.code} · {peer.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <ol className="atlas-dossier__items">
                  {activeItems.map((item) => (
                    <li key={item.id} className="atlas-item">
                      <Link href={item.href} className="atlas-item__link">
                        <span className="atlas-item__thumb" aria-hidden="true">
                          <ArchivalThumbnail
                            kind={item.kind}
                            src={item.thumbnailSrc ?? undefined}
                            domain={item.domain}
                            label={item.label}
                            seed={item.id}
                            variant="slip"
                          />
                        </span>

                        <span className="atlas-item__body">
                          <span className="atlas-item__label">{item.label}</span>
                          <span className="atlas-item__meta">
                            <span>{item.kind === "person" ? "PERSON" : "ARTIFACT"}</span>
                            {item.subtitle && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{item.subtitle}</span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span>{item.savedLabel}</span>
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ol>
              </div>
            ) : (
              <p className="atlas-dossier__empty">
                No {filter} inside this view.{" "}
                <button type="button" className="textlink" onClick={() => setFilter("all")}>
                  Show all
                </button>
              </p>
            )}
          </aside>
        </div>
      )}
    </main>
  );
}
