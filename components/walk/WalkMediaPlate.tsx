"use client";

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "@/lib/prefs";

const BAYER_4X4 = [
  [0 / 16, 8 / 16, 2 / 16, 10 / 16],
  [12 / 16, 4 / 16, 14 / 16, 6 / 16],
  [3 / 16, 11 / 16, 1 / 16, 9 / 16],
  [15 / 16, 7 / 16, 13 / 16, 5 / 16],
] as const;

const walkMediaCache = new Map<string, string | null>();
const walkMediaInflight = new Map<string, Promise<string | null>>();

function fetchSnapshotImage(snapshotId: string): Promise<string | null> {
  if (walkMediaCache.has(snapshotId)) {
    return Promise.resolve(walkMediaCache.get(snapshotId) ?? null);
  }
  const existing = walkMediaInflight.get(snapshotId);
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
      const hit = payload.items?.find(
        (item) => typeof item.originalPath === "string" && item.originalPath.length > 0 && item.state !== "erased",
      );
      return hit?.originalPath ?? null;
    })
    .catch(() => null)
    .then((url) => {
      walkMediaCache.set(snapshotId, url);
      walkMediaInflight.delete(snapshotId);
      return url;
    });

  walkMediaInflight.set(snapshotId, p);
  return p;
}

function useSnapshotMedia(snapshotId: string | undefined): string | null {
  const [url, setUrl] = useState<string | null>(() =>
    snapshotId && walkMediaCache.has(snapshotId) ? walkMediaCache.get(snapshotId) ?? null : null,
  );

  useEffect(() => {
    if (!snapshotId) {
      setUrl(null);
      return;
    }
    let alive = true;
    void fetchSnapshotImage(snapshotId).then((found) => {
      if (alive) setUrl(found);
    });
    return () => {
      alive = false;
    };
  }, [snapshotId]);

  return url;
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
        const contrasted = Math.max(0, Math.min(1, (luma - 0.5) * 1.2 + 0.5));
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

/** Deterministic grayscale architectural specimen plate processed through 1-bit Bayer dither. */
function paintArtifactSpecimen(off: HTMLCanvasElement, seed: string) {
  const ctx = off.getContext("2d");
  if (!ctx) return;
  const w = off.width;
  const h = off.height;
  const hash = hashSeed(seed);
  const motif = hash % 4;
  const darkGround = (hash >>> 2) % 2 === 0;

  const bg = ctx.createLinearGradient(0, 0, w, h);
  if (darkGround) {
    bg.addColorStop(0, "#191918");
    bg.addColorStop(1, "#31302D");
  } else {
    bg.addColorStop(0, "#ECE8DE");
    bg.addColorStop(1, "#D0CBC0");
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const inkBright = darkGround ? "#F4F1EA" : "#171716";
  const inkMid = darkGround ? "#8E8B82" : "#6A6760";
  const inkSoft = darkGround ? "#44423D" : "#B5B0A4";

  ctx.save();
  if (motif === 0) {
    // Isometric urban architectural monoliths
    const cx = w * 0.5;
    const cy = h * 0.56;
    const u = Math.min(w, h) * 0.145;
    const blocks = [
      { ox: -1.15, oy: 0.4, bw: 1.0, bh: 1.6 },
      { ox: 0.0, oy: -0.25, bw: 1.18, bh: 2.35 },
      { ox: 1.15, oy: 0.3, bw: 0.95, bh: 1.4 },
      { ox: -0.4, oy: 1.05, bw: 0.95, bh: 1.15 },
    ];
    for (const b of blocks) {
      const bx = cx + b.ox * u * 1.15;
      const by = cy + b.oy * u * 0.65;
      const bw = b.bw * u;
      const bh = b.bh * u;
      ctx.fillStyle = inkBright;
      ctx.beginPath();
      ctx.moveTo(bx, by - bh);
      ctx.lineTo(bx + bw, by - bh + bw * 0.45);
      ctx.lineTo(bx, by - bh + bw * 0.9);
      ctx.lineTo(bx - bw, by - bh + bw * 0.45);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = inkMid;
      ctx.beginPath();
      ctx.moveTo(bx - bw, by - bh + bw * 0.45);
      ctx.lineTo(bx, by - bh + bw * 0.9);
      ctx.lineTo(bx, by + bw * 0.9);
      ctx.lineTo(bx - bw, by + bw * 0.45);
      ctx.closePath();
      ctx.fill();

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
    // Spatial kinetic orbit & shaded spheres
    ctx.strokeStyle = inkMid;
    ctx.lineWidth = Math.max(1, w * 0.006);
    ctx.beginPath();
    ctx.ellipse(w * 0.48, h * 0.54, w * 0.42, h * 0.22, -0.34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(w * 0.54, h * 0.48, w * 0.28, h * 0.4, 0.42, 0, Math.PI * 2);
    ctx.stroke();

    const spheres = [
      { x: w * 0.46, y: h * 0.5, r: Math.min(w, h) * 0.24 },
      { x: w * 0.72, y: h * 0.34, r: Math.min(w, h) * 0.12 },
      { x: w * 0.26, y: h * 0.7, r: Math.min(w, h) * 0.09 },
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
      grad.addColorStop(0.55, "#8A877E");
      grad.addColorStop(1, "#151514");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (motif === 2) {
    // Precision archival cartographic arcs & meridian lines
    ctx.strokeStyle = inkSoft;
    ctx.lineWidth = 1;
    for (let x = w * 0.15; x < w; x += w * 0.18) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    const r = Math.min(w, h) * 0.34;
    ctx.strokeStyle = inkBright;
    ctx.lineWidth = Math.max(1.8, w * 0.012);
    ctx.beginPath();
    ctx.arc(w * 0.42, h * 0.52, r, Math.PI * 0.75, Math.PI * 2.15);
    ctx.stroke();
    ctx.strokeStyle = inkMid;
    ctx.beginPath();
    ctx.arc(w * 0.64, h * 0.52, r * 0.72, Math.PI * 0.85, Math.PI * 2.1);
    ctx.stroke();
  } else {
    // Layered modernist relief planes
    const cx = w * 0.5;
    const cy = h * 0.52;
    for (let i = 0; i < 5; i++) {
      const t = i / 4;
      const rw = w * (0.76 - t * 0.42);
      const rh = h * (0.7 - t * 0.4);
      ctx.fillStyle = i % 2 === 0 ? inkBright : inkMid;
      ctx.save();
      ctx.translate(cx + (t - 0.5) * w * 0.12, cy + (0.5 - t) * h * 0.1);
      ctx.rotate(-0.18 + t * 0.08);
      ctx.fillRect(-rw / 2, -rh / 2, rw, rh);
      ctx.restore();
    }
  }
  ctx.restore();
}

/**
 * Full-bleed unpadded media plate enforcing Flaneur's Media Law:
 * "Dither the World. Never the Face."
 * - Person stops: silky-smooth untouched high-contrast monochrome (NEVER dithered).
 * - Artifact stops: crisp 1-bit charcoal Bayer dither resolving coarse-to-crisp over 240ms.
 */
export function WalkMediaPlate({
  kind,
  snapshotId,
  label,
  seed,
  variant = "folio",
}: {
  kind: "person" | "artifact";
  snapshotId?: string;
  label: string;
  seed: string;
  variant?: "folio" | "micro";
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reducedMotion = useReducedMotion();
  const resolvedSrc = useSnapshotMedia(snapshotId);
  const [imgLoaded, setImgLoaded] = useState(false);

  const width = variant === "micro" ? 24 : 380;
  const height = variant === "micro" ? 24 : 418;

  useEffect(() => {
    if (kind !== "artifact") return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    let cancelled = false;
    const timers: number[] = [];

    const off = document.createElement("canvas");
    off.width = width;
    off.height = height;

    const develop = () => {
      if (cancelled) return;
      if (reducedMotion || variant === "micro") {
        applyBayerDither(off, canvas, 1);
        return;
      }
      applyBayerDither(off, canvas, 4);
      timers.push(window.setTimeout(() => !cancelled && applyBayerDither(off, canvas, 2), 95));
      timers.push(window.setTimeout(() => !cancelled && applyBayerDither(off, canvas, 1), 240));
    };

    const drawSpecimen = () => {
      paintArtifactSpecimen(off, seed || label);
      develop();
    };

    if (resolvedSrc) {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        if (cancelled) return;
        const octx = off.getContext("2d");
        if (!octx) {
          drawSpecimen();
          return;
        }
        try {
          const scale = Math.max(width / img.naturalWidth, height / img.naturalHeight);
          const dw = img.naturalWidth * scale;
          const dh = img.naturalHeight * scale;
          octx.fillStyle = "#F0ECE2";
          octx.fillRect(0, 0, width, height);
          octx.drawImage(img, (width - dw) / 2, (height - dh) / 2, dw, dh);
          octx.getImageData(0, 0, 1, 1);
          develop();
        } catch {
          drawSpecimen();
        }
      };
      img.onerror = () => {
        if (!cancelled) drawSpecimen();
      };
      img.src = resolvedSrc;
    } else {
      drawSpecimen();
    }

    return () => {
      cancelled = true;
      for (const id of timers) window.clearTimeout(id);
    };
  }, [kind, resolvedSrc, seed, label, width, height, variant, reducedMotion]);

  const cls = `walk-media walk-media--${variant} walk-media--${kind}`;

  if (kind === "person") {
    if (resolvedSrc) {
      return (
        <div className={cls} aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={resolvedSrc}
            alt=""
            className={`walk-media__portrait${imgLoaded ? " walk-media__portrait--loaded" : ""}`}
            onLoad={() => setImgLoaded(true)}
          />
        </div>
      );
    }

    // Smooth editorial monochrome studio portrait fallback (NEVER dithered)
    return (
      <div className={`${cls} walk-media--portrait-plate`} aria-hidden="true">
        <span className="walk-media__portrait-glow" />
        <span className="walk-media__initials">{initialsFromLabel(label)}</span>
      </div>
    );
  }

  return (
    <div className={cls} aria-hidden="true">
      <canvas ref={canvasRef} width={width} height={height} className="walk-media__dither" />
    </div>
  );
}
