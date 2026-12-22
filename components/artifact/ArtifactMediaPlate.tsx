"use client";

import { useEffect, useRef, useState } from "react";
import { playSlipLockClick } from "@/lib/audio/hanko";
import { useReducedMotion } from "@/lib/prefs";

const BAYER_4X4 = [
  [0 / 16, 8 / 16, 2 / 16, 10 / 16],
  [12 / 16, 4 / 16, 14 / 16, 6 / 16],
  [3 / 16, 11 / 16, 1 / 16, 9 / 16],
  [15 / 16, 7 / 16, 13 / 16, 5 / 16],
] as const;

interface ResolvedMedia {
  url: string;
  label: string;
}

const artifactMediaCache = new Map<string, ResolvedMedia | null>();

async function resolveFirstSnapshotMedia(snapshotIds: string[]): Promise<ResolvedMedia | null> {
  const key = snapshotIds.join(",");
  if (!key) return null;
  if (artifactMediaCache.has(key)) return artifactMediaCache.get(key) ?? null;

  for (const snapshotId of snapshotIds.slice(0, 4)) {
    try {
      const response = await fetch(`/api/media/v1/snapshots/${encodeURIComponent(snapshotId)}`, {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!response.ok) continue;
      const payload = (await response.json()) as {
        items?: Array<{ originalPath?: string | null; state?: string; mediaType?: string | null }>;
      };
      const item = payload.items?.find(
        (entry) =>
          typeof entry.originalPath === "string" &&
          entry.originalPath.length > 0 &&
          entry.state !== "erased",
      );
      if (item?.originalPath) {
        const result: ResolvedMedia = {
          url: item.originalPath,
          label: "CAPTURED POST VISUAL",
        };
        artifactMediaCache.set(key, result);
        return result;
      }
    } catch {
      // Ignore individual snapshot fetch failure and check next
    }
  }

  artifactMediaCache.set(key, null);
  return null;
}

function applyBayerDither(source: HTMLCanvasElement, target: HTMLCanvasElement, cellSize: number): boolean {
  const sctx = source.getContext("2d", { willReadFrequently: true });
  const tctx = target.getContext("2d");
  if (!sctx || !tctx) return false;
  const w = target.width;
  const h = target.height;

  try {
    const pixels = sctx.getImageData(0, 0, w, h).data;
    tctx.fillStyle = "#F5F2EA";
    tctx.fillRect(0, 0, w, h);
    tctx.fillStyle = "#1A1A1A";

    const step = Math.max(1, Math.round(cellSize));
    for (let y = 0; y < h; y += step) {
      const row = BAYER_4X4[Math.floor(y / step) & 3]!;
      for (let x = 0; x < w; x += step) {
        const idx = (y * w + x) * 4;
        const luma =
          (0.299 * (pixels[idx] ?? 240) + 0.587 * (pixels[idx + 1] ?? 237) + 0.114 * (pixels[idx + 2] ?? 228)) /
          255;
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

/**
 * Full-bleed unpadded 1-bit charcoal specimen visual plate with Loupe Inspection.
 * - Resolves preserved media via GET /api/media/v1/snapshots/:id; omits cleanly when text-only.
 * - Develops coarse-to-crisp 1-bit Bayer dither over 240ms (instant under reduced motion).
 * - Hovering (fine pointer) or clicking smoothly cross-fades to original full-color capture (240ms).
 */
export function ArtifactMediaPlate({
  snapshotIds,
  alt,
}: {
  snapshotIds: string[];
  alt: string;
}) {
  const reducedMotion = useReducedMotion();
  const [media, setMedia] = useState<ResolvedMedia | null>(null);
  const [ditherReady, setDitherReady] = useState(false);
  const [loupeHover, setLoupeHover] = useState(false);
  const [loupeLocked, setLoupeLocked] = useState(false);
  const [dimensions, setDimensions] = useState<{ w: number; h: number }>({ w: 720, h: 380 });
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const idsKey = snapshotIds.join(",");

  useEffect(() => {
    let alive = true;
    setMedia(null);
    setDitherReady(false);
    setLoupeLocked(false);
    setLoupeHover(false);

    if (!idsKey) return;
    void resolveFirstSnapshotMedia(idsKey.split(",")).then((resolved) => {
      if (alive) setMedia(resolved);
    });
    return () => {
      alive = false;
    };
  }, [idsKey]);

  useEffect(() => {
    if (!media?.url) return;
    let cancelled = false;
    const timers: number[] = [];

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (cancelled) return;
      const canvas = canvasRef.current;
      if (!canvas) return;

      const naturalW = img.naturalWidth || 720;
      const naturalH = img.naturalHeight || 380;
      const targetW = Math.min(720, Math.max(420, naturalW));
      const aspect = Math.max(0.42, Math.min(0.72, naturalH / naturalW));
      const targetH = Math.round(targetW * aspect);

      setDimensions({ w: targetW, h: targetH });
      canvas.width = targetW;
      canvas.height = targetH;

      const off = document.createElement("canvas");
      off.width = targetW;
      off.height = targetH;
      const octx = off.getContext("2d");
      if (!octx) return;

      try {
        const scale = Math.max(targetW / naturalW, targetH / naturalH);
        const dw = naturalW * scale;
        const dh = naturalH * scale;
        octx.fillStyle = "#F5F2EA";
        octx.fillRect(0, 0, targetW, targetH);
        octx.drawImage(img, (targetW - dw) / 2, (targetH - dh) / 2, dw, dh);
        octx.getImageData(0, 0, 1, 1);

        if (reducedMotion) {
          applyBayerDither(off, canvas, 1);
          setDitherReady(true);
          return;
        }

        applyBayerDither(off, canvas, 4);
        setDitherReady(true);
        timers.push(window.setTimeout(() => !cancelled && applyBayerDither(off, canvas, 2), 95));
        timers.push(window.setTimeout(() => !cancelled && applyBayerDither(off, canvas, 1), 240));
      } catch {
        setDitherReady(false);
      }
    };
    img.src = media.url;

    return () => {
      cancelled = true;
      for (const id of timers) window.clearTimeout(id);
    };
  }, [media?.url, reducedMotion]);

  if (!media) return null;

  const loupeActive = loupeLocked || loupeHover;

  return (
    <figure className="artifact-plate" data-loupe={loupeActive ? "color" : "dither"}>
      <button
        type="button"
        className="artifact-plate__stage"
        aria-pressed={loupeLocked}
        aria-label={
          loupeActive
            ? "Return captured post visual to 1-bit archival ink"
            : "Inspect captured post visual in full color"
        }
        onClick={() => {
          playSlipLockClick();
          setLoupeLocked((prev) => !prev);
        }}
        onPointerEnter={(event) => {
          if (event.pointerType !== "touch") setLoupeHover(true);
        }}
        onPointerLeave={(event) => {
          if (event.pointerType !== "touch") setLoupeHover(false);
        }}
      >
        {/* Full-color original capture revealed smoothly beneath the 1-bit Bayer ink canvas */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={media.url}
          alt={alt}
          width={dimensions.w}
          height={dimensions.h}
          className="artifact-plate__color"
        />
        <canvas
          ref={canvasRef}
          width={dimensions.w}
          height={dimensions.h}
          className={`artifact-plate__dither${ditherReady ? " artifact-plate__dither--ready" : ""}`}
          aria-hidden="true"
        />
      </button>

      <figcaption className="artifact-plate__caption">
        <span>FIG. 01 · {media.label}</span>
        <span className="artifact-plate__loupe-hint">
          {loupeActive ? "LOUPE · ORIGINAL COLOR" : "LOUPE · 1-BIT INK"}
        </span>
      </figcaption>
    </figure>
  );
}
