"use client";

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "@/lib/prefs";
import {
  fetchOpenFreeMapParis,
  type ParisVectorTileData,
  type RoadTier,
} from "./paris-mvt";

const W = 560;
const H = 460;

// Archival Cobalt (#1B4F9C), Deep Prussian Cobalt (#103474)
const COBALT_R = 27;
const COBALT_G = 79;
const COBALT_B = 156;
const DEEP_R = 16;
const DEEP_G = 52;
const DEEP_B = 116;

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic per-pixel noise in [0, 1) for authentic risograph paper/stipple grain. */
function pixelNoise(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth 2D value noise for organic hand-coated cyanotype exposure edges. */
function smoothNoise(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const n00 = pixelNoise(xi, yi);
  const n10 = pixelNoise(xi + 1, yi);
  const n01 = pixelNoise(xi, yi + 1);
  const n11 = pixelNoise(xi + 1, yi + 1);
  return (n00 * (1 - u) + n10 * u) * (1 - v) + (n01 * (1 - u) + n11 * u) * v;
}

function fbm(x: number, y: number): number {
  return (
    smoothNoise(x, y) * 0.56 +
    smoothNoise(x * 2.03 + 11.7, y * 2.03 + 5.3) * 0.28 +
    smoothNoise(x * 4.1 + 27.1, y * 4.1 + 19.4) * 0.16
  );
}

function rotatedEllipticalField(
  x: number,
  y: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  cos: number,
  sin: number,
): number {
  const dx = x - cx;
  const dy = y - cy;
  const lx = (dx * cos + dy * sin) / rx;
  const ly = (-dx * sin + dy * cos) / ry;
  const d2 = lx * lx + ly * ly;
  if (d2 >= 1) return 0;
  const t = 1 - d2;
  return t * t;
}

// Sculpted organic S-curve cyanotype exposure lobes in 560x460 space
// (Search bar right corner sits at ~(324, 187); stamps sit cleanly in lower-left at x:102..228, y:285..365)
const LOBES = [
  // Dense velvety street-map core straddling the right third & right corner of the search bar
  { cx: 286, cy: 230, rx: 148, ry: 98, cos: Math.cos(-0.34), sin: Math.sin(-0.34), weight: 1.0 },
  // Upper-right shoulder peeking above & behind the search bar's right edge
  { cx: 350, cy: 188, rx: 112, ry: 88, cos: Math.cos(-0.5), sin: Math.sin(-0.5), weight: 0.84 },
  // Rising graceful crescent mist plume arching upward toward coordinates
  { cx: 364, cy: 118, rx: 66, ry: 96, cos: Math.cos(-0.26), sin: Math.sin(-0.26), weight: 0.46 },
  // Soft top crescent hook curling gently left at the crown
  { cx: 318, cy: 66, rx: 68, ry: 42, cos: Math.cos(0.32), sin: Math.sin(0.32), weight: 0.3 },
  // Lower-right feathery stipple tail following the beaded ink trail
  { cx: 344, cy: 296, rx: 98, ry: 60, cos: Math.cos(0.46), sin: Math.sin(0.46), weight: 0.46 },
  // Subtle under-bar breath reaching left under the search bar (never crossing stamps)
  { cx: 214, cy: 214, rx: 82, ry: 46, cos: Math.cos(-0.14), sin: Math.sin(-0.14), weight: 0.42 },
];

/**
 * Evaluates the sculpted organic cyanotype exposure [0..1] at logical pixel (x, y).
 * Fades cleanly to 0 well inside canvas bounds and preserves a clean ivory clearing
 * for FL / 01 and CITY // ARCHIVE in the lower-left.
 */
function sampleExposure(x: number, y: number): number {
  const n = fbm(x * 0.022, y * 0.022) - 0.5;
  const wx = x + n * 26;
  const wy = y + (fbm(x * 0.022 + 31.4, y * 0.022 + 17.2) - 0.5) * 24;

  let field = 0;
  for (let i = 0; i < LOBES.length; i++) {
    const l = LOBES[i]!;
    const v = rotatedEllipticalField(wx, wy, l.cx, l.cy, l.rx, l.ry, l.cos, l.sin) * l.weight;
    field = field + v - field * v * 0.65;
  }

  const edgeX = Math.min(x / 36, (W - x) / 36, 1);
  const edgeY = Math.min(y / 28, (H - y) / 34, 1);
  const edgeMask = Math.max(0, Math.min(edgeX, edgeY));
  field *= edgeMask;

  // Preserve crisp ivory clearing around FL / 01 & CITY // ARCHIVE
  const stampDist = Math.hypot((x - 158) / 108, (y - 324) / 76);
  if (stampDist < 1) {
    const carve = stampDist * stampDist;
    field *= carve * carve;
  }

  return Math.max(0, Math.min(1, field));
}

/** Hand-crafted graduated ink beads along the lower-right surveyor trail. */
function buildSurveyorBeads() {
  const rand = mulberry32(185306);
  const specs: Array<[number, number, number]> = [
    [0.03, 1.45, 0.72],
    [0.08, 2.1, 0.88],
    [0.13, 1.15, 0.65],
    [0.18, 1.75, 0.82],
    [0.23, 2.25, 0.9],
    [0.29, 1.35, 0.72],
    [0.35, 1.9, 0.84],
    [0.41, 1.05, 0.62],
    [0.48, 1.55, 0.76],
    [0.56, 1.1, 0.6],
    [0.64, 1.45, 0.7],
    [0.73, 0.95, 0.56],
    [0.82, 1.2, 0.64],
    [0.91, 0.9, 0.52],
  ];
  return specs.map(([t, r, opacity]) => {
    const mt = 1 - t;
    const x = mt * mt * 304 + 2 * mt * t * 382 + t * t * 448 + (rand() - 0.5) * 2.2;
    const y = mt * mt * 244 + 2 * mt * t * 286 + t * t * 368 + (rand() - 0.5) * 2.2;
    return { x, y, r, opacity };
  });
}

const SURVEYOR_BEADS = buildSurveyorBeads();

interface BakedCyanotype {
  /** Velvety Archival Cobalt cyanotype exposure + stochastic risograph stipple + Seine & Paris courtyards. */
  cobaltBase: HTMLCanvasElement;
  /** Pure Retina vector real-Paris streets in inverted Bright Ivory, strictly masked inside the cobalt cloud. */
  streetsBase: HTMLCanvasElement;
  /** Crisper street layer for Cursor Lantern illumination & Typing Focus sharpening. */
  streetsSharp: HTMLCanvasElement;
  roadCount: number;
  buildingCount: number;
  waterCount: number;
}

function rasterizePolygons(
  polys: Array<Array<[number, number]>>,
  pw: number,
  ph: number,
  dpr: number,
): Uint8ClampedArray {
  const canvas = document.createElement("canvas");
  canvas.width = pw;
  canvas.height = ph;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (polys.length > 0) {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    for (const poly of polys) {
      ctx.moveTo(poly[0]![0], poly[0]![1]);
      for (let i = 1; i < poly.length; i++) {
        ctx.lineTo(poly[i]![0], poly[i]![1]);
      }
      ctx.closePath();
    }
    ctx.fill();
  }
  return ctx.getImageData(0, 0, pw, ph).data;
}

/**
 * Bakes real OpenFreeMap Paris MVT vector geometry into:
 * 1) `cobaltBase`: Velvety Archival Cobalt cyanotype cloud + stochastic risograph stipple grain
 *    + real Parisian courtyard footprints & Seine riverbanks shaded in deeper Prussian Cobalt.
 * 2) `streetsBase` & `streetsSharp`: Pure 2x Retina inverted Bright Ivory street hairlines,
 *    100% label-free, strictly alpha-masked inside the cobalt cloud so zero lines escape onto paper.
 */
function bakeVectorParisCyanotype(data: ParisVectorTileData | null, dpr: number): BakedCyanotype {
  const pw = Math.round(W * dpr);
  const ph = Math.round(H * dpr);

  const waterData = data ? rasterizePolygons(data.water, pw, ph, dpr) : null;
  const bldgData = data ? rasterizePolygons(data.buildings, pw, ph, dpr) : null;

  const cobaltBase = document.createElement("canvas");
  cobaltBase.width = pw;
  cobaltBase.height = ph;
  const cctx = cobaltBase.getContext("2d")!;
  const cobaltImg = cctx.createImageData(pw, ph);
  const cOut = cobaltImg.data;

  // Smooth alpha mask canvas so vector streets fade seamlessly to 0% inside the cloud
  const maskCanvas = document.createElement("canvas");
  maskCanvas.width = pw;
  maskCanvas.height = ph;
  const mctx = maskCanvas.getContext("2d")!;
  const maskImg = mctx.createImageData(pw, ph);
  const mOut = maskImg.data;

  for (let py = 0; py < ph; py++) {
    const ly = py / dpr;
    for (let px = 0; px < pw; px++) {
      const lx = px / dpr;
      const exp = sampleExposure(lx, ly);
      const o = (py * pw + px) * 4;

      if (exp <= 0.008) continue;

      const grain = pixelNoise(px, py);
      const waterHit = waterData ? waterData[o + 3]! / 255 : 0;
      const bldgHit = bldgData ? bldgData[o + 3]! / 255 : 0;

      // Velvety Archival Cobalt wash + delicate stochastic risograph stipple feathering
      const washAlpha = Math.pow(exp, 1.32) * 0.6;
      const stippleHit = grain < Math.pow(exp, 0.88) * 0.86 ? 1 : 0;
      const stippleAlpha = stippleHit * (0.14 + Math.pow(exp, 0.76) * 0.45);
      // Real Parisian courtyard buildings & Seine riverbanks add subtle architectural depth in Prussian Cobalt
      const bldgInk = bldgHit * Math.min(1, exp * 1.45) * (grain < 0.76 ? 0.2 : 0.07);
      const waterInk = waterHit * Math.min(1, exp * 1.4) * 0.16;
      const alpha = Math.min(0.9, washAlpha + stippleAlpha * 0.56 + bldgInk + waterInk);

      const deepMix = Math.min(1, exp * 0.46 + bldgHit * 0.28 + waterHit * 0.36);
      cOut[o] = Math.round(COBALT_R + (DEEP_R - COBALT_R) * deepMix);
      cOut[o + 1] = Math.round(COBALT_G + (DEEP_G - COBALT_G) * deepMix);
      cOut[o + 2] = Math.round(COBALT_B + (DEEP_B - COBALT_B) * deepMix);
      cOut[o + 3] = Math.round(alpha * 255);

      // Street reveal mask: vivid in the dense heart, dissolving organically into stippled mist at crown/edges
      const coreGate = Math.max(0, (exp - 0.12) / 0.88);
      const streetAlpha = Math.min(1, Math.pow(coreGate, 0.6) * 1.2);
      mOut[o] = 255;
      mOut[o + 1] = 255;
      mOut[o + 2] = 255;
      mOut[o + 3] = Math.round(streetAlpha * 255);
    }
  }
  cctx.putImageData(cobaltImg, 0, 0);
  mctx.putImageData(maskImg, 0, 0);

  // Render pure Retina vector Parisian streets in Bright Ivory (#FAF9F5), clipped by maskCanvas
  const renderStreetsLayer = (weightBoost: number, opacityBoost: number) => {
    const layer = document.createElement("canvas");
    layer.width = pw;
    layer.height = ph;
    const ctx = layer.getContext("2d")!;
    if (!data || data.roads.length === 0) return layer;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const tiers: Array<{ tier: RoadTier; width: number; alpha: number }> = [
      { tier: "alley", width: 0.46 + weightBoost * 0.14, alpha: Math.min(1, 0.44 * opacityBoost) },
      { tier: "street", width: 0.8 + weightBoost * 0.18, alpha: Math.min(1, 0.78 * opacityBoost) },
      { tier: "avenue", width: 1.12 + weightBoost * 0.22, alpha: Math.min(1, 0.9 * opacityBoost) },
      { tier: "major", width: 1.52 + weightBoost * 0.26, alpha: Math.min(1, 0.98 * opacityBoost) },
    ];

    for (const cfg of tiers) {
      ctx.strokeStyle = `rgba(250, 249, 245, ${cfg.alpha.toFixed(3)})`;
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

    // Clip vector streets strictly inside the sculpted cobalt cloud mask (zero escape onto blank paper)
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(maskCanvas, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    return layer;
  };

  const streetsBase = renderStreetsLayer(0, 1.0);
  const streetsSharp = renderStreetsLayer(1, 1.28);

  return {
    cobaltBase,
    streetsBase,
    streetsSharp,
    roadCount: data?.roads.length ?? 0,
    buildingCount: data?.buildings.length ?? 0,
    waterCount: data?.water.length ?? 0,
  };
}

export interface CyanotypeMapBloomProps {
  /** 0..1 contraction & street-line sharpening intensity while typing. */
  typingIntensity?: number;
  /** "idle" = full interactive centerpiece; "results" = faint atmospheric right-margin watermark. */
  variant?: "idle" | "results";
}

/**
 * Localized Real-Paris Pure-Vector Cyanotype Map Reveal strictly masked inside the organic
 * Archival Cobalt stipple cloud.
 * - `variant="idle"`: full interactive centerpiece behind the right third of the search bar.
 * - `variant="results"`: subtle atmospheric cobalt stipple & inverted Paris cyanotype watermark
 *   in the upper-right negative space of Active Results, maintaining continuous world craft.
 */
export function CyanotypeMapBloom({
  typingIntensity = 0,
  variant = "idle",
}: CyanotypeMapBloomProps) {
  const isResults = variant === "results";
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reducedMotion = useReducedMotion();

  const [coords, setCoords] = useState<{ lat: string; lon: string }>({
    lat: `48°51'24"N`,
    lon: `2°21'05"E`,
  });
  const [mapSource, setMapSource] = useState<"loading" | "openfreemap-paris" | "fallback">("loading");

  const liveRef = useRef({
    typingIntensity,
    reducedMotion,
    targetLanternX: 292,
    targetLanternY: 224,
    currentLanternX: 292,
    currentLanternY: 224,
    pointerNear: false,
    lanternBoost: 0,
    contractCurrent: 0,
    lastFlickerMs: 0,
  });

  liveRef.current.typingIntensity = typingIntensity;
  liveRef.current.reducedMotion = reducedMotion;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Offscreen scratch buffer for GPU-accelerated Cursor Lantern radial masking
    const lanternBuf = document.createElement("canvas");
    lanternBuf.width = Math.round(W * dpr);
    lanternBuf.height = Math.round(H * dpr);
    const lctx = lanternBuf.getContext("2d");

    let cancelled = false;
    let baked: BakedCyanotype = bakeVectorParisCyanotype(null, dpr);
    let dirtyStatic = true;

    fetchOpenFreeMapParis()
      .then((vectorData) => {
        if (cancelled) return;
        baked = bakeVectorParisCyanotype(vectorData, dpr);
        dirtyStatic = true;
        setMapSource("openfreemap-paris");
        if (containerRef.current) {
          containerRef.current.dataset.roadCount = String(baked.roadCount);
          containerRef.current.dataset.buildingCount = String(baked.buildingCount);
          containerRef.current.dataset.waterCount = String(baked.waterCount);
        }
        if (liveRef.current.reducedMotion || isResults) {
          renderFrame(performance.now(), true);
        }
      })
      .catch(() => {
        if (cancelled) return;
        setMapSource("fallback");
      });

    const startMs = performance.now();
    let rafId: number | null = null;

    const renderFrame = (nowMs: number, staticOnly: boolean) => {
      const s = liveRef.current;
      const elapsedSec = staticOnly ? 0 : (nowMs - startMs) / 1000;

      // Critically-damped smooth contraction toward the search bar while typing
      s.contractCurrent = staticOnly
        ? 0
        : s.contractCurrent + (s.typingIntensity - s.contractCurrent) * 0.11;

      // Critically-damped cursor lantern inertia (cubic-bezier(0.19, 1, 0.22, 1)-like settle)
      if (!staticOnly) {
        const tx = s.pointerNear ? s.targetLanternX : 292;
        const ty = s.pointerNear ? s.targetLanternY : 224;
        s.currentLanternX += (tx - s.currentLanternX) * 0.12;
        s.currentLanternY += (ty - s.currentLanternY) * 0.12;
        const targetBoost = s.pointerNear ? 1 : 0;
        s.lanternBoost += (targetBoost - s.lanternBoost) * 0.1;
      } else {
        s.currentLanternX = 292;
        s.currentLanternY = 224;
        s.lanternBoost = 0;
      }

      if (containerRef.current) {
        containerRef.current.dataset.lanternX = s.currentLanternX.toFixed(1);
        containerRef.current.dataset.lanternY = s.currentLanternY.toFixed(1);
        containerRef.current.dataset.streetClarity = (0.35 + s.contractCurrent * 0.2).toFixed(3);
      }

      ctx.clearRect(0, 0, W, H);

      const shiftX = staticOnly ? 0 : -s.contractCurrent * 16;
      const shiftY = staticOnly ? 0 : -s.contractCurrent * 5;
      const breath = staticOnly ? 0 : Math.sin(elapsedSec * 0.08 * Math.PI * 2);
      const scale = staticOnly ? 1 : 1 + breath * 0.014 - s.contractCurrent * 0.055;

      ctx.save();
      ctx.translate(292 + shiftX, 224 + shiftY);
      ctx.scale(scale, scale);
      ctx.translate(-292, -224);

      // 1. Velvety Archival Cobalt cyanotype cloud + stochastic risograph stipple + Seine & courtyards
      ctx.drawImage(baked.cobaltBase, 0, 0, W, H);

      // 2. Pure-vector inverted Bright Ivory Paris streets strictly masked inside the cloud
      ctx.save();
      ctx.globalAlpha = 0.88;
      ctx.drawImage(baked.streetsBase, 0, 0, W, H);
      ctx.restore();

      if (!staticOnly && s.contractCurrent > 0.01) {
        ctx.save();
        ctx.globalAlpha = Math.min(0.68, s.contractCurrent * 0.62);
        ctx.drawImage(baked.streetsSharp, 0, 0, W, H);
        ctx.restore();
      }

      // 3. Interactive Cursor Lantern: illuminates real Parisian street intersections beneath pointer
      if (!staticOnly && lctx && s.lanternBoost > 0.015) {
        lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        lctx.clearRect(0, 0, W, H);
        lctx.globalCompositeOperation = "source-over";
        lctx.drawImage(baked.streetsSharp, 0, 0, W, H);

        lctx.globalCompositeOperation = "destination-in";
        const rad = 112;
        const grad = lctx.createRadialGradient(
          s.currentLanternX,
          s.currentLanternY,
          0,
          s.currentLanternX,
          s.currentLanternY,
          rad,
        );
        grad.addColorStop(0, "rgba(255, 255, 255, 1)");
        grad.addColorStop(0.52, "rgba(255, 255, 255, 0.48)");
        grad.addColorStop(1, "rgba(255, 255, 255, 0)");
        lctx.fillStyle = grad;
        lctx.fillRect(0, 0, W, H);
        lctx.globalCompositeOperation = "source-over";

        ctx.save();
        ctx.globalAlpha = s.lanternBoost * 0.8;
        ctx.drawImage(lanternBuf, 0, 0, W, H);
        ctx.restore();
      }

      ctx.restore();
      dirtyStatic = false;
    };

    const tick = (nowMs: number) => {
      if (liveRef.current.reducedMotion) {
        if (dirtyStatic) renderFrame(nowMs, true);
        rafId = null;
        return;
      }
      renderFrame(nowMs, false);
      rafId = window.requestAnimationFrame(tick);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (isResults || e.pointerType === "touch" || liveRef.current.reducedMotion) return;
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const px = ((e.clientX - rect.left) / Math.max(1, rect.width)) * W;
      const py = ((e.clientY - rect.top) / Math.max(1, rect.height)) * H;
      const near = px >= 70 && px <= W - 10 && py >= 16 && py <= H - 20;
      const wasNear = liveRef.current.pointerNear;
      liveRef.current.pointerNear = near;
      if (near) {
        liveRef.current.targetLanternX = Math.max(175, Math.min(415, px));
        liveRef.current.targetLanternY = Math.max(100, Math.min(330, py));

        if (performance.now() - liveRef.current.lastFlickerMs > 90) {
          liveRef.current.lastFlickerMs = performance.now();
          const latSec = 20 + (Math.floor((px / W) * 9) % 9);
          const lonSec = 1 + (Math.floor((py / H) * 9) % 9);
          setCoords({
            lat: `48°51'${String(latSec).padStart(2, "0")}"N`,
            lon: `2°21'${String(lonSec).padStart(2, "0")}"E`,
          });
        }
      } else if (wasNear) {
        setCoords({ lat: `48°51'24"N`, lon: `2°21'05"E` });
      }
    };

    const onPointerLeave = () => {
      liveRef.current.pointerNear = false;
      setCoords({ lat: `48°51'24"N`, lon: `2°21'05"E` });
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("pointerleave", onPointerLeave);

    if (liveRef.current.reducedMotion || isResults) {
      renderFrame(performance.now(), true);
    } else {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      cancelled = true;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerleave", onPointerLeave);
    };
  }, [reducedMotion, isResults]);

  const trailTransform = reducedMotion || isResults
    ? undefined
    : `translate(${(-typingIntensity * 14).toFixed(1)}px, ${(-typingIntensity * 4).toFixed(1)}px) scale(${(1 - typingIntensity * 0.045).toFixed(4)})`;

  return (
    <div
      ref={containerRef}
      className={isResults ? "cyanotype cyanotype--results" : "cyanotype"}
      data-map-source={mapSource}
      aria-hidden="true"
    >
      <canvas ref={canvasRef} className="cyanotype__canvas" />

      {!isResults && (
        <>
          {/* Crisp surveyor dashed cobalt arc & hand-crafted graduated ink beads */}
          <svg
            className="cyanotype__map"
            viewBox="0 0 560 460"
            width="560"
            height="460"
            fill="none"
            style={{ transform: trailTransform }}
          >
            <path
              d="M 74 282 C 138 248, 224 252, 294 234 C 350 218, 376 154, 412 104 C 430 82, 444 68, 456 50"
              stroke="#1B4F9C"
              strokeWidth="1.05"
              strokeOpacity="0.54"
              strokeDasharray="3 4.5"
            />
            <g>
              {SURVEYOR_BEADS.map((b, idx) => (
                <circle
                  key={`bead-${idx}`}
                  cx={b.x.toFixed(1)}
                  cy={b.y.toFixed(1)}
                  r={b.r}
                  fill={idx < 5 ? "#163F7E" : "#1A1A1A"}
                  fillOpacity={b.opacity}
                />
              ))}
            </g>
            <circle cx="456" cy="50" r="2.2" fill="#1A1A1A" fillOpacity="0.72" />
            <circle cx="448" cy="368" r="2.3" fill="#1B4F9C" fillOpacity="0.86" />
          </svg>

          <div className="cyanotype__coords">
            <span>{coords.lat}</span>
            <span>{coords.lon}</span>
          </div>
        </>
      )}
    </div>
  );
}
