"use client";

import { useEffect, useRef, useState } from "react";
import {
  fetchOpenFreeMapParis,
  type ParisVectorTileData,
  type RoadTier,
} from "@/components/query/paris-mvt";

const LOGICAL_W = 880;
const LOGICAL_H = 680;
const SRC_W = 560;
const SRC_H = 460;

/**
 * Full-sheet engraved aerial Paris cartography (FL-03 Atlas).
 * Reuses the exact keyless OpenFreeMap Paris pure-vector geometry from The Street
 * (`paris-mvt.ts`), expanding it into a whisper-quiet Archival Cobalt engraving
 * over bright luminous ivory cotton paper. Zero external widgets, zero labels, zero shadows.
 */
export function AtlasMapCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [source, setSource] = useState<"loading" | "openfreemap-paris" | "fallback">("loading");

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(LOGICAL_W * dpr);
    canvas.height = Math.round(LOGICAL_H * dpr);

    let cancelled = false;

    const drawEngraving = (data: ParisVectorTileData | null) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);

      // Subtle architectural survey compass crosshairs in corners
      ctx.strokeStyle = "rgba(27, 79, 156, 0.14)";
      ctx.lineWidth = 0.75;
      for (const [cx, cy] of [
        [36, 36],
        [LOGICAL_W - 36, 36],
        [36, LOGICAL_H - 36],
        [LOGICAL_W - 36, LOGICAL_H - 36],
      ] as const) {
        ctx.beginPath();
        ctx.moveTo(cx - 8, cy);
        ctx.lineTo(cx + 8, cy);
        ctx.moveTo(cx, cy - 8);
        ctx.lineTo(cx, cy + 8);
        ctx.stroke();
      }

      if (!data || data.roads.length === 0) {
        // Quiet radial Paris Haussmann engraving fallback if offline
        ctx.strokeStyle = "rgba(27, 79, 156, 0.11)";
        ctx.lineWidth = 0.9;
        for (let r = 90; r <= 340; r += 80) {
          ctx.beginPath();
          ctx.ellipse(LOGICAL_W * 0.5, LOGICAL_H * 0.52, r * 1.15, r * 0.78, -0.12, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.strokeStyle = "rgba(27, 79, 156, 0.16)";
        ctx.lineWidth = 1.15;
        ctx.beginPath();
        ctx.moveTo(40, LOGICAL_H * 0.62);
        ctx.bezierCurveTo(
          LOGICAL_W * 0.28,
          LOGICAL_H * 0.42,
          LOGICAL_W * 0.62,
          LOGICAL_H * 0.68,
          LOGICAL_W - 40,
          LOGICAL_H * 0.48,
        );
        ctx.stroke();
        return;
      }

      // Scale 560x460 Paris MVT coordinates smoothly to cover the 880x680 aerial sheet
      const scale = Math.max(LOGICAL_W / SRC_W, LOGICAL_H / SRC_H);
      const offsetX = (LOGICAL_W - SRC_W * scale) / 2;
      const offsetY = (LOGICAL_H - SRC_H * scale) / 2;

      ctx.save();
      ctx.translate(offsetX, offsetY);
      ctx.scale(scale, scale);

      // 1. Seine riverbanks in whisper-soft pale Archival Cobalt wash
      if (data.water.length > 0) {
        ctx.fillStyle = "rgba(27, 79, 156, 0.065)";
        ctx.beginPath();
        for (const poly of data.water) {
          ctx.moveTo(poly[0]![0], poly[0]![1]);
          for (let i = 1; i < poly.length; i++) {
            ctx.lineTo(poly[i]![0], poly[i]![1]);
          }
          ctx.closePath();
        }
        ctx.fill();
      }

      // 2. Parisian courtyard footprints in ultra-subtle engraved tint
      if (data.buildings.length > 0) {
        ctx.fillStyle = "rgba(27, 79, 156, 0.042)";
        ctx.beginPath();
        for (const poly of data.buildings) {
          ctx.moveTo(poly[0]![0], poly[0]![1]);
          for (let i = 1; i < poly.length; i++) {
            ctx.lineTo(poly[i]![0], poly[i]![1]);
          }
          ctx.closePath();
        }
        ctx.fill();
      }

      // 3. Pure-vector Parisian street network in graduated Archival Cobalt engraving lines
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      const tiers: Array<{ tier: RoadTier; width: number; alpha: number }> = [
        { tier: "alley", width: 0.32, alpha: 0.085 },
        { tier: "street", width: 0.56, alpha: 0.145 },
        { tier: "avenue", width: 0.84, alpha: 0.21 },
        { tier: "major", width: 1.12, alpha: 0.27 },
      ];

      for (const cfg of tiers) {
        ctx.strokeStyle = `rgba(27, 79, 156, ${cfg.alpha})`;
        ctx.lineWidth = cfg.width;
        ctx.beginPath();
        for (const road of data.roads) {
          if (road.tier !== cfg.tier) continue;
          const pts = road.pts;
          ctx.moveTo(pts[0]![0], pts[0]![1]);
          for (let i = 1; i < pts.length; i++) {
            ctx.lineTo(pts[i]![0], pts[i]![1]);
          }
        }
        ctx.stroke();
      }

      ctx.restore();

      // Soft paper-edge feathering so engraved streets dissolve into the cotton paper border
      ctx.globalCompositeOperation = "destination-in";
      const radial = ctx.createRadialGradient(
        LOGICAL_W * 0.5,
        LOGICAL_H * 0.5,
        Math.min(LOGICAL_W, LOGICAL_H) * 0.24,
        LOGICAL_W * 0.5,
        LOGICAL_H * 0.5,
        Math.max(LOGICAL_W, LOGICAL_H) * 0.62,
      );
      radial.addColorStop(0, "rgba(255, 255, 255, 1)");
      radial.addColorStop(0.78, "rgba(255, 255, 255, 0.88)");
      radial.addColorStop(1, "rgba(255, 255, 255, 0.12)");
      ctx.fillStyle = radial;
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      ctx.globalCompositeOperation = "source-over";
    };

    drawEngraving(null);

    fetchOpenFreeMapParis()
      .then((data) => {
        if (cancelled) return;
        drawEngraving(data);
        setSource("openfreemap-paris");
      })
      .catch(() => {
        if (cancelled) return;
        setSource("fallback");
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="atlas-map-substrate" data-map-source={source} aria-hidden="true">
      <canvas ref={canvasRef} className="atlas-map-substrate__canvas" />
    </div>
  );
}
