"use client";

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "@/lib/prefs";

const BAYER_4X4 = [
  [0 / 16, 8 / 16, 2 / 16, 10 / 16],
  [12 / 16, 4 / 16, 14 / 16, 6 / 16],
  [3 / 16, 11 / 16, 1 / 16, 9 / 16],
  [15 / 16, 7 / 16, 13 / 16, 5 / 16],
] as const;

// Module-level cache of snapshotId -> preserved originalPath (or null if none/unavailable).
const snapshotMediaCache = new Map<string, string | null>();
const snapshotMediaInflight = new Map<string, Promise<string | null>>();

function fetchSnapshotMediaUrl(snapshotId: string): Promise<string | null> {
  if (snapshotMediaCache.has(snapshotId)) {
    return Promise.resolve(snapshotMediaCache.get(snapshotId) ?? null);
  }
  const existing = snapshotMediaInflight.get(snapshotId);
  if (existing) return existing;

  const p = fetch(`/api/media/v1/snapshots/${encodeURIComponent(snapshotId)}`, {
    credentials: "same-origin",
    cache: "no-store",
  })
    .then(async (res) => {
      if (!res.ok) return null;
      const payload = (await res.json()) as {
        items?: Array<{ originalPath?: string | null; state?: string }>;
      };
      const viewable = payload.items?.find(
        (item) => typeof item.originalPath === "string" && item.originalPath.length > 0 && item.state !== "erased",
      );
      return viewable?.originalPath ?? null;
    })
    .catch(() => null)
    .then((url) => {
      snapshotMediaCache.set(snapshotId, url);
      snapshotMediaInflight.delete(snapshotId);
      return url;
    });

  snapshotMediaInflight.set(snapshotId, p);
  return p;
}

function useResolvedMediaSrc(src: string | undefined, snapshotId: string | undefined): string | null {
  const [resolved, setResolved] = useState<string | null>(() => {
    if (src) return src;
    if (snapshotId && snapshotMediaCache.has(snapshotId)) {
      return snapshotMediaCache.get(snapshotId) ?? null;
    }
    return null;
  });

  useEffect(() => {
    if (src) {
      setResolved(src);
      return;
    }
    if (!snapshotId) {
      setResolved(null);
      return;
    }
    let cancelled = false;
    void fetchSnapshotMediaUrl(snapshotId).then((url) => {
      if (!cancelled) setResolved(url);
    });
    return () => {
      cancelled = true;
    };
  }, [src, snapshotId]);

  return resolved;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function initialsFromLabel(label: string): string {
  const words = label
    .trim()
    .split(/\s+/)
    .filter((w) => /[a-zA-Z0-9]/.test(w));
  if (!words.length) return "FL";
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase();
  return `${words[0]![0] ?? ""}${words[words.length - 1]![0] ?? ""}`.toUpperCase();
}

/**
 * Applies a crisp 1-bit charcoal Bayer 4x4 dither (#1A1A1A ink on warm #F3F0E7 paper)
 * from any offscreen grayscale source canvas onto the target canvas at `cellSize` px.
 */
function applyBayerDither(source: HTMLCanvasElement, target: HTMLCanvasElement, cellSize: number): boolean {
  const sctx = source.getContext("2d", { willReadFrequently: true });
  const tctx = target.getContext("2d");
  if (!sctx || !tctx) return false;
  const w = target.width;
  const h = target.height;

  try {
    const pixels = sctx.getImageData(0, 0, w, h).data;
    tctx.fillStyle = "#F3F0E7";
    tctx.fillRect(0, 0, w, h);
    tctx.fillStyle = "#1A1A1A";

    const step = Math.max(1, Math.round(cellSize));
    for (let y = 0; y < h; y += step) {
      const row = BAYER_4X4[Math.floor(y / step) & 3]!;
      for (let x = 0; x < w; x += step) {
        const idx = (y * w + x) * 4;
        const luma =
          (0.299 * (pixels[idx] ?? 240) + 0.587 * (pixels[idx + 1] ?? 237) + 0.114 * (pixels[idx + 2] ?? 228)) / 255;
        // Slight editorial S-curve contrast lift for punchy print blacks & crisp highlights
        const contrasted = Math.max(0, Math.min(1, (luma - 0.5) * 1.18 + 0.5));
        if (contrasted < (row[Math.floor(x / step) & 3] ?? 0.5)) {
          tctx.fillRect(x, y, step, step);
        }
      }
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Renders a deterministic grayscale architectural/typographic specimen composition onto an
 * offscreen canvas, which is then processed through the exact same 1-bit charcoal Bayer dither
 * & 240ms darkroom develop as real captured artifact images.
 */
function paintSpecimenSource(
  off: HTMLCanvasElement,
  seed: string,
  label: string,
  domain: string | null | undefined,
) {
  const ctx = off.getContext("2d");
  if (!ctx) return;
  const w = off.width;
  const h = off.height;
  const hash = hashSeed(seed || label);
  const motif = hash % 4;
  const darkGround = (hash >>> 3) % 2 === 0;

  // Tonal backdrop gradient
  const bg = ctx.createLinearGradient(0, 0, w, h);
  if (darkGround) {
    bg.addColorStop(0, "#1D1D1C");
    bg.addColorStop(1, "#33322F");
  } else {
    bg.addColorStop(0, "#EBE7DD");
    bg.addColorStop(1, "#D2CEC3");
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const inkBright = darkGround ? "#F2EFE8" : "#181817";
  const inkMid = darkGround ? "#8E8B82" : "#6F6C64";
  const inkSoft = darkGround ? "#474540" : "#B8B3A7";

  ctx.save();
  if (motif === 0) {
    // Isometric architectural block cluster (editorial print feel)
    const cx = w * 0.52;
    const cy = h * 0.54;
    const unit = Math.min(w, h) * 0.16;
    const blocks = [
      { ox: -1.1, oy: 0.35, bw: 1.0, bh: 1.55 },
      { ox: 0.0, oy: -0.25, bw: 1.15, bh: 2.2 },
      { ox: 1.1, oy: 0.25, bw: 0.95, bh: 1.35 },
      { ox: -0.45, oy: 1.0, bw: 0.9, bh: 1.05 },
    ];
    for (const b of blocks) {
      const bx = cx + b.ox * unit * 1.15;
      const by = cy + b.oy * unit * 0.65;
      const bw = b.bw * unit;
      const bh = b.bh * unit;
      // Top diamond
      ctx.fillStyle = inkBright;
      ctx.beginPath();
      ctx.moveTo(bx, by - bh);
      ctx.lineTo(bx + bw, by - bh + bw * 0.45);
      ctx.lineTo(bx, by - bh + bw * 0.9);
      ctx.lineTo(bx - bw, by - bh + bw * 0.45);
      ctx.closePath();
      ctx.fill();
      // Left shaded face
      ctx.fillStyle = inkMid;
      ctx.beginPath();
      ctx.moveTo(bx - bw, by - bh + bw * 0.45);
      ctx.lineTo(bx, by - bh + bw * 0.9);
      ctx.lineTo(bx, by + bw * 0.9);
      ctx.lineTo(bx - bw, by + bw * 0.45);
      ctx.closePath();
      ctx.fill();
      // Right deeper face
      ctx.fillStyle = inkSoft;
      ctx.beginPath();
      ctx.moveTo(bx, by - bh + bw * 0.9);
      ctx.lineTo(bx + bw, by - bh + bw * 0.45);
      ctx.lineTo(bx + bw, by + bw * 0.45);
      ctx.lineTo(bx, by + bw * 0.9);
      ctx.closePath();
      ctx.fill();
    }
  } else if (motif === 1) {
    // Orbital / kinetic motion spheres & trajectory arcs
    ctx.strokeStyle = inkMid;
    ctx.lineWidth = Math.max(1.2, w * 0.008);
    ctx.beginPath();
    ctx.ellipse(w * 0.48, h * 0.56, w * 0.44, h * 0.24, -0.32, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(w * 0.54, h * 0.5, w * 0.3, h * 0.42, 0.45, 0, Math.PI * 2);
    ctx.stroke();

    const spheres = [
      { x: w * 0.46, y: h * 0.52, r: Math.min(w, h) * 0.26 },
      { x: w * 0.72, y: h * 0.34, r: Math.min(w, h) * 0.13 },
      { x: w * 0.26, y: h * 0.72, r: Math.min(w, h) * 0.1 },
    ];
    for (const sp of spheres) {
      const grad = ctx.createRadialGradient(
        sp.x - sp.r * 0.35,
        sp.y - sp.r * 0.35,
        sp.r * 0.08,
        sp.x,
        sp.y,
        sp.r,
      );
      grad.addColorStop(0, "#FAF8F2");
      grad.addColorStop(0.55, "#8C8980");
      grad.addColorStop(1, "#161615");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (motif === 2) {
    // Precision archival gauge / cluster dial + baseline grid
    ctx.strokeStyle = inkSoft;
    ctx.lineWidth = 1;
    for (let x = w * 0.12; x < w; x += w * 0.16) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    const r = Math.min(w, h) * 0.33;
    ctx.strokeStyle = inkBright;
    ctx.lineWidth = Math.max(2, w * 0.015);
    ctx.beginPath();
    ctx.arc(w * 0.36, h * 0.54, r, Math.PI * 0.8, Math.PI * 2.15);
    ctx.stroke();
    ctx.strokeStyle = inkMid;
    ctx.beginPath();
    ctx.arc(w * 0.68, h * 0.54, r * 0.78, Math.PI * 0.85, Math.PI * 2.1);
    ctx.stroke();
    // Crisp needle
    ctx.strokeStyle = inkBright;
    ctx.lineWidth = Math.max(1.5, w * 0.01);
    ctx.beginPath();
    ctx.moveTo(w * 0.36, h * 0.54);
    ctx.lineTo(w * 0.36 + r * 0.72, h * 0.54 - r * 0.5);
    ctx.stroke();
  } else {
    // Layered modernist architectural relief / kinetic planes (rich 1-bit darkroom contrast)
    const cx = w * 0.5;
    const cy = h * 0.52;
    const layers = 5;
    for (let i = 0; i < layers; i++) {
      const t = i / (layers - 1);
      const rw = w * (0.78 - t * 0.44);
      const rh = h * (0.72 - t * 0.42);
      const offsetX = (t - 0.5) * w * 0.14;
      const offsetY = (0.5 - t) * h * 0.12;
      ctx.fillStyle = i % 2 === 0 ? inkBright : inkMid;
      ctx.save();
      ctx.translate(cx + offsetX, cy + offsetY);
      ctx.rotate(-0.18 + t * 0.08);
      ctx.fillRect(-rw / 2, -rh / 2, rw, rh);
      ctx.restore();
    }
    ctx.strokeStyle = inkSoft;
    ctx.lineWidth = Math.max(1, w * 0.006);
    ctx.beginPath();
    ctx.moveTo(w * 0.08, h * 0.84);
    ctx.lineTo(w * 0.92, h * 0.18);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Full-bleed archival media renderer (zero padded mats or frames):
 * - Artifacts / Posts: crisp 1-bit charcoal Bayer dithering with 240ms coarse-to-crisp
 *   darkroom develop (from real preserved snapshot image or deterministic 1-bit specimen plate).
 * - People: smooth, untouched high-contrast monochrome portrait (or smooth tonal monogram — NEVER dithered).
 */
export function ArchivalThumbnail({
  kind,
  src,
  snapshotId,
  domain,
  label,
  seed,
  variant = "slip",
  staggerMs = 0,
}: {
  kind: "artifact" | "person";
  src?: string;
  snapshotId?: string;
  domain?: string | null;
  label: string;
  seed?: string;
  variant?: "slip" | "dossier";
  staggerMs?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reducedMotion = useReducedMotion();
  const resolvedSrc = useResolvedMediaSrc(src, snapshotId);
  const [imgLoaded, setImgLoaded] = useState(false);

  const width = variant === "dossier" ? 360 : 112;
  const height = variant === "dossier" ? 176 : 84;

  useEffect(() => {
    if (kind !== "artifact") return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    let cancelled = false;
    const timers: number[] = [];

    const off = document.createElement("canvas");
    off.width = width;
    off.height = height;

    const runDarkroomDevelop = () => {
      if (cancelled) return;
      if (reducedMotion) {
        applyBayerDither(off, canvas, 1);
        return;
      }
      applyBayerDither(off, canvas, 4);
      timers.push(window.setTimeout(() => !cancelled && applyBayerDither(off, canvas, 2), Math.min(180, staggerMs * 0.4) + 95));
      timers.push(window.setTimeout(() => !cancelled && applyBayerDither(off, canvas, 1), Math.min(220, staggerMs * 0.4) + 240));
    };

    const fallbackSpecimen = () => {
      paintSpecimenSource(off, seed ?? label, label, domain);
      runDarkroomDevelop();
    };

    if (resolvedSrc) {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        if (cancelled) return;
        const octx = off.getContext("2d");
        if (!octx) {
          fallbackSpecimen();
          return;
        }
        try {
          const scale = Math.max(width / img.naturalWidth, height / img.naturalHeight);
          const dw = img.naturalWidth * scale;
          const dh = img.naturalHeight * scale;
          octx.fillStyle = "#F0ECE2";
          octx.fillRect(0, 0, width, height);
          octx.drawImage(img, (width - dw) / 2, (height - dh) / 2, dw, dh);
          // Verify non-tainted pixel read before committing
          octx.getImageData(0, 0, 1, 1);
          runDarkroomDevelop();
        } catch {
          fallbackSpecimen();
        }
      };
      img.onerror = () => {
        if (!cancelled) fallbackSpecimen();
      };
      img.src = resolvedSrc;
    } else {
      fallbackSpecimen();
    }

    return () => {
      cancelled = true;
      for (const id of timers) window.clearTimeout(id);
    };
  }, [kind, resolvedSrc, seed, label, domain, width, height, reducedMotion, staggerMs]);

  const cls = `street-media street-media--${variant} street-media--${kind}`;

  if (kind === "person") {
    if (resolvedSrc) {
      return (
        <div className={cls} aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={resolvedSrc}
            alt=""
            className={`street-media__portrait${imgLoaded ? " street-media__portrait--loaded" : ""}`}
            onLoad={() => setImgLoaded(true)}
          />
        </div>
      );
    }

    return (
      <div className={`${cls} street-media--monogram`} aria-hidden="true">
        <span className="street-media__initials">{initialsFromLabel(label)}</span>
      </div>
    );
  }

  return (
    <div className={cls} aria-hidden="true">
      <canvas ref={canvasRef} width={width} height={height} className="street-media__dither" />
    </div>
  );
}
