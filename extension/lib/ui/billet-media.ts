// Unpadded 16:10 specimen media renderer for Le Billet (320px Parisian Café Ticket).
// Strictly enforces Flaneur's Media Law: "Dither the World. Never the Face."
// - Artifact / Post: crisp 1-bit charcoal Bayer 4x4 dither (240ms coarse-to-crisp develop)
//   with a deterministic 1-bit typographic/domain specimen fallback when image === null.
// - Person: silky-smooth, high-contrast untouched monochrome portrait (NEVER dithered).

const BAYER_4X4 = [
  [0 / 16, 8 / 16, 2 / 16, 10 / 16],
  [12 / 16, 4 / 16, 14 / 16, 6 / 16],
  [3 / 16, 11 / 16, 1 / 16, 9 / 16],
  [15 / 16, 7 / 16, 13 / 16, 5 / 16],
] as const;

const WIDTH = 280;
const HEIGHT = 175; // Exact 16:10 aspect ratio fitting 320px ticket with 20px left/right margins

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

  try {
    const pixels = sctx.getImageData(0, 0, WIDTH, HEIGHT).data;
    tctx.fillStyle = "#F5F2E9";
    tctx.fillRect(0, 0, WIDTH, HEIGHT);
    tctx.fillStyle = "#1A1A1A";

    const step = Math.max(1, Math.round(cellSize));
    for (let y = 0; y < HEIGHT; y += step) {
      const row = BAYER_4X4[Math.floor(y / step) & 3]!;
      for (let x = 0; x < WIDTH; x += step) {
        const idx = (y * WIDTH + x) * 4;
        const luma =
          (0.299 * (pixels[idx] ?? 240) + 0.587 * (pixels[idx + 1] ?? 237) + 0.114 * (pixels[idx + 2] ?? 228)) / 255;
        const contrasted = Math.max(0, Math.min(1, (luma - 0.5) * 1.24 + 0.5));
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

/** Deterministic grayscale architectural/editorial specimen for text-only posts (`image: null`). */
function paintTextOnlySpecimen(off: HTMLCanvasElement, seed: string, title: string, domain: string): void {
  const ctx = off.getContext("2d");
  if (!ctx) return;
  const hash = hashSeed(`${seed}:${title}`);
  const motif = hash % 3;

  const bg = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
  bg.addColorStop(0, "#1D1D1C");
  bg.addColorStop(1, "#353430");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  ctx.save();
  if (motif === 0) {
    // Parisian canal / street perspective architectural etching study
    ctx.strokeStyle = "#8C8980";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      ctx.beginPath();
      ctx.moveTo(WIDTH * 0.5, HEIGHT * 0.44);
      ctx.lineTo(t * WIDTH, HEIGHT);
      ctx.stroke();
    }
    // Left & right stepped facades
    const leftWidths = [34, 28, 22, 18];
    let lx = 0;
    for (let i = 0; i < leftWidths.length; i++) {
      const bw = leftWidths[i]!;
      const bh = HEIGHT * (0.86 - i * 0.11);
      ctx.fillStyle = i % 2 === 0 ? "#EAE7DE" : "#A6A298";
      ctx.fillRect(lx, HEIGHT - bh, bw - 2, bh);
      lx += bw;
    }
    let rx = WIDTH;
    for (let i = 0; i < leftWidths.length; i++) {
      const bw = leftWidths[i]!;
      const bh = HEIGHT * (0.82 - i * 0.11);
      rx -= bw;
      ctx.fillStyle = i % 2 === 0 ? "#EAE7DE" : "#969288";
      ctx.fillRect(rx + 2, HEIGHT - bh, bw - 2, bh);
    }
    // Horizon arch bridge
    ctx.fillStyle = "#F4F1E8";
    ctx.fillRect(WIDTH * 0.34, HEIGHT * 0.58, WIDTH * 0.32, 10);
  } else if (motif === 1) {
    // Isometric sculptural volume study
    const cx = WIDTH * 0.5;
    const cy = HEIGHT * 0.54;
    const u = 26;
    const blocks = [
      { ox: -1.1, oy: 0.35, bh: 1.45 },
      { ox: 0, oy: -0.2, bh: 2.15 },
      { ox: 1.1, oy: 0.25, bh: 1.3 },
    ];
    for (const b of blocks) {
      const bx = cx + b.ox * u * 1.15;
      const by = cy + b.oy * u * 0.65;
      const bh = b.bh * u;
      ctx.fillStyle = "#F2EFE8";
      ctx.beginPath();
      ctx.moveTo(bx, by - bh);
      ctx.lineTo(bx + u, by - bh + u * 0.45);
      ctx.lineTo(bx, by - bh + u * 0.9);
      ctx.lineTo(bx - u, by - bh + u * 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#8C8980";
      ctx.beginPath();
      ctx.moveTo(bx - u, by - bh + u * 0.45);
      ctx.lineTo(bx, by - bh + u * 0.9);
      ctx.lineTo(bx, by + u * 0.9);
      ctx.lineTo(bx - u, by + u * 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#484641";
      ctx.beginPath();
      ctx.moveTo(bx, by - bh + u * 0.9);
      ctx.lineTo(bx + u, by - bh + u * 0.45);
      ctx.lineTo(bx + u, by + u * 0.45);
      ctx.lineTo(bx, by + u * 0.9);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    // Orbital kinetic arcs + shaded sphere
    ctx.strokeStyle = "#8E8B82";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(WIDTH * 0.5, HEIGHT * 0.54, WIDTH * 0.36, HEIGHT * 0.24, -0.28, 0, Math.PI * 2);
    ctx.stroke();
    const r = 42;
    const grad = ctx.createRadialGradient(WIDTH * 0.44, HEIGHT * 0.42, 4, WIDTH * 0.5, HEIGHT * 0.5, r);
    grad.addColorStop(0, "#FAF8F2");
    grad.addColorStop(0.55, "#8A877E");
    grad.addColorStop(1, "#161615");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(WIDTH * 0.5, HEIGHT * 0.5, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle typographic specimen plate band at bottom-left
  ctx.fillStyle = "rgba(26, 26, 26, 0.72)";
  ctx.fillRect(0, HEIGHT - 24, WIDTH, 24);
  ctx.fillStyle = "#F5F2E9";
  ctx.font = "500 10px ui-monospace, Menlo, Consolas, monospace";
  ctx.textBaseline = "middle";
  const label = (domain || title || "FIELD SPECIMEN").toUpperCase().slice(0, 34);
  ctx.fillText(label, 10, HEIGHT - 12);
  ctx.restore();
}

export interface SpecimenController {
  element: HTMLElement;
  update(opts: { kind: "artifact" | "person"; src: string | null; label: string; domain: string; seed: string }): void;
  dispose(): void;
}

/**
 * Mounts an unpadded 16:10 specimen plate inside Le Billet's Shadow DOM.
 * Supports live updates when the user toggles Artifact <-> Person or when async compression resolves.
 */
export function createBilletSpecimen(reducedMotion: boolean): SpecimenController {
  const frame = document.createElement("div");
  frame.className = "billet__media";
  frame.setAttribute("aria-hidden", "true");

  let timers: number[] = [];
  let renderToken = 0;

  const clearTimers = () => {
    for (const id of timers) window.clearTimeout(id);
    timers = [];
  };

  const update: SpecimenController["update"] = ({ kind, src, label, domain, seed }) => {
    clearTimers();
    const token = ++renderToken;
    frame.innerHTML = "";
    frame.dataset.kind = kind;

    // PERSON: NEVER dither a human face — silky-smooth untouched high-contrast monochrome!
    if (kind === "person") {
      if (src) {
        const img = document.createElement("img");
        img.className = "billet__portrait";
        img.alt = "";
        img.onload = () => {
          if (token === renderToken) img.classList.add("billet__portrait--loaded");
        };
        img.onerror = () => {
          if (token === renderToken) {
            frame.innerHTML = "";
            const mono = document.createElement("div");
            mono.className = "billet__monogram";
            mono.textContent = initialsFromLabel(label);
            frame.append(mono);
          }
        };
        img.src = src;
        frame.append(img);
        return;
      }

      const mono = document.createElement("div");
      mono.className = "billet__monogram";
      mono.textContent = initialsFromLabel(label);
      frame.append(mono);
      return;
    }

    // ARTIFACT: crisp 1-bit charcoal Bayer dither with 240ms coarse-to-crisp darkroom develop
    const canvas = document.createElement("canvas");
    canvas.className = "billet__dither";
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    frame.append(canvas);

    const off = document.createElement("canvas");
    off.width = WIDTH;
    off.height = HEIGHT;

    const develop = () => {
      if (token !== renderToken) return;
      if (reducedMotion) {
        applyBayerDither(off, canvas, 1);
        return;
      }
      applyBayerDither(off, canvas, 4);
      timers.push(window.setTimeout(() => token === renderToken && applyBayerDither(off, canvas, 2), 95));
      timers.push(window.setTimeout(() => token === renderToken && applyBayerDither(off, canvas, 1), 240));
    };

    const drawFallback = () => {
      paintTextOnlySpecimen(off, seed, label, domain);
      develop();
    };

    if (src) {
      const img = new Image();
      if (!src.startsWith("data:")) img.crossOrigin = "anonymous";
      img.onload = () => {
        if (token !== renderToken) return;
        const octx = off.getContext("2d");
        if (!octx) {
          drawFallback();
          return;
        }
        try {
          const scale = Math.max(WIDTH / img.naturalWidth, HEIGHT / img.naturalHeight);
          const dw = img.naturalWidth * scale;
          const dh = img.naturalHeight * scale;
          octx.fillStyle = "#F5F2E9";
          octx.fillRect(0, 0, WIDTH, HEIGHT);
          octx.drawImage(img, (WIDTH - dw) / 2, (HEIGHT - dh) / 2, dw, dh);
          octx.getImageData(0, 0, 1, 1);
          develop();
        } catch {
          // If cross-origin image cannot be read by canvas, show crisp high-contrast monochrome fallback
          // rather than discarding the real captured visual!
          frame.innerHTML = "";
          const fallbackImg = document.createElement("img");
          fallbackImg.className = "billet__artifact-img";
          fallbackImg.alt = "";
          fallbackImg.src = src;
          frame.append(fallbackImg);
        }
      };
      img.onerror = () => {
        if (token === renderToken) drawFallback();
      };
      img.src = src;
    } else {
      drawFallback();
    }
  };

  return {
    element: frame,
    update,
    dispose: clearTimers,
  };
}
