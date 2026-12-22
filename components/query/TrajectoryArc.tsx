"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { useReducedMotion } from "@/lib/prefs";

interface ArcCoords {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function buildCubicPath({ x1, y1, x2, y2 }: ArcCoords): string {
  const dx = Math.max(40, Math.abs(x2 - x1));
  const c1x = x1 + dx * 0.56;
  const c1y = y1;
  const c2x = x2 - dx * 0.52;
  const c2y = y2;
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

/**
 * Dynamic dashed Archival Cobalt (#1B4F9C, stroke-dasharray: 4 4) cubic Bezier trajectory
 * connecting the active left slip's right-edge 5px cobalt anchor dot directly to the matching
 * 5px cobalt anchor dot at the top-left of MEMORY DOSSIER.
 * - Smoothly bends & recalculates in real time (240ms critically damped) on hover/keyboard scrub.
 * - Tracks sticky MEMORY DOSSIER scroll & resize seamlessly at 60fps.
 * - Reduced motion: snaps cleanly without spatial sweep animation.
 */
export function TrajectoryArc({
  stageRef,
  panelRef,
  activeSlipId,
}: {
  stageRef: RefObject<HTMLDivElement | null>;
  panelRef: RefObject<HTMLElement | null>;
  activeSlipId: string | null;
}) {
  const reducedMotion = useReducedMotion();
  const [coords, setCoords] = useState<ArcCoords | null>(null);
  const [drawn, setDrawn] = useState(false);
  const currentRef = useRef<ArcCoords | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const findSlipElement = (): HTMLElement | null => {
      const stage = stageRef.current;
      if (!stage || !activeSlipId) return null;
      const cards = stage.querySelectorAll<HTMLElement>("[data-slip-id]");
      for (const card of cards) {
        if (card.dataset.slipId === activeSlipId) return card;
      }
      return null;
    };

    const measureTarget = (): ArcCoords | null => {
      const stage = stageRef.current;
      const panel = panelRef.current;
      const slipElement = findSlipElement();
      if (!stage || !panel || !slipElement) return null;
      if (window.innerWidth <= 900) return null;

      const sr = stage.getBoundingClientRect();
      const lr = slipElement.getBoundingClientRect();
      const pr = panel.getBoundingClientRect();
      if (lr.width === 0 || pr.width === 0 || pr.left <= lr.right - 8) return null;

      return {
        x1: lr.right - sr.left,
        y1: lr.top - sr.top + lr.height * 0.5,
        x2: pr.left - sr.left,
        y2: pr.top - sr.top + 22,
      };
    };

    const snapOrAnimate = (target: ArcCoords | null, immediate: boolean) => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (!target) {
        currentRef.current = null;
        setCoords(null);
        return;
      }

      const prev = currentRef.current;
      if (!prev || reducedMotion || immediate) {
        currentRef.current = target;
        setCoords(target);
        setDrawn(true);
        return;
      }

      const startTime = performance.now();
      const duration = 240;
      const step = (now: number) => {
        const rawT = Math.min(1, (now - startTime) / duration);
        // Critically damped ease-out matching cubic-bezier(0.19, 1, 0.22, 1)
        const t = 1 - Math.pow(1 - rawT, 3.5);
        const next: ArcCoords = {
          x1: prev.x1 + (target.x1 - prev.x1) * t,
          y1: prev.y1 + (target.y1 - prev.y1) * t,
          x2: prev.x2 + (target.x2 - prev.x2) * t,
          y2: prev.y2 + (target.y2 - prev.y2) * t,
        };
        currentRef.current = next;
        setCoords(next);
        if (rawT < 1) {
          rafRef.current = window.requestAnimationFrame(step);
        } else {
          rafRef.current = null;
        }
      };
      rafRef.current = window.requestAnimationFrame(step);
    };

    const onSelectUpdate = () => snapOrAnimate(measureTarget(), false);
    const onScrollOrResize = () => snapOrAnimate(measureTarget(), true);

    const initTimer = window.setTimeout(onSelectUpdate, 20);

    const ro = new ResizeObserver(onScrollOrResize);
    if (stageRef.current) ro.observe(stageRef.current);
    if (panelRef.current) ro.observe(panelRef.current);
    const slipEl = findSlipElement();
    if (slipEl) ro.observe(slipEl);
    window.addEventListener("resize", onScrollOrResize, { passive: true });
    window.addEventListener("scroll", onScrollOrResize, { passive: true });

    return () => {
      window.clearTimeout(initTimer);
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
      ro.disconnect();
      window.removeEventListener("resize", onScrollOrResize);
      window.removeEventListener("scroll", onScrollOrResize);
    };
  }, [stageRef, panelRef, activeSlipId, reducedMotion]);

  if (!coords) return null;
  const d = buildCubicPath(coords);

  const safeId = (activeSlipId ?? "primary").replace(/[^a-zA-Z0-9_-]/g, "");
  const maskId = `street-arc-mask-${safeId}`;

  return (
    <svg className="street-arc" aria-hidden="true">
      <defs>
        <mask id={maskId}>
          <path
            className={`street-arc__reveal${drawn ? " street-arc__reveal--drawn" : ""}`}
            d={d}
            pathLength={100}
            fill="none"
            stroke="#ffffff"
            strokeWidth="6"
          />
        </mask>
      </defs>
      <path className="street-arc__path" d={d} mask={`url(#${maskId})`} />
      <circle className="street-arc__node" cx={coords.x1} cy={coords.y1} r="2.6" />
      <circle className="street-arc__node" cx={coords.x2} cy={coords.y2} r="2.6" />
    </svg>
  );
}
