"use client";

import { getPrefs } from "@/lib/prefs";

let audioCtx: AudioContext | null = null;

/**
 * Optional 180Hz dry-ink hanko thud synthesized via Web Audio API.
 * Strictly silent unless the user explicitly enabled `sound` in Settings (`flaneur:sound`).
 */
export function playHankoThud(): void {
  if (typeof window === "undefined") return;
  if (!getPrefs().sound) return;

  try {
    const Ctx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;

    audioCtx ??= new Ctx();
    if (audioCtx.state === "suspended") {
      void audioCtx.resume();
    }

    const now = audioCtx.currentTime;

    // 180Hz damped wooden/ink body resonance
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(76, now + 0.085);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  } catch {
    // Audio playback is purely optional; fail silently if blocked by browser policy.
  }
}

/**
 * Subtle 180Hz dry-ink click triggered on slip lock / keyboard scrub.
 * Strictly silent unless `getPrefs().sound` is enabled.
 */
export function playSlipLockClick(): void {
  if (typeof window === "undefined") return;
  if (!getPrefs().sound) return;

  try {
    const Ctx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;

    audioCtx ??= new Ctx();
    if (audioCtx.state === "suspended") {
      void audioCtx.resume();
    }

    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.045);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.06, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  } catch {
    // Fail silently if audio playback is blocked.
  }
}
