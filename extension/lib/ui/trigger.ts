import { h, uiStack } from "./host";

let activeTriggerButton: HTMLButtonElement | null = null;
let whisperTimer: number | null = null;

/** Mounts the small capture button. Returns a function that removes it. */
export function mountTrigger(label: string, onClick: () => void): () => void {
  const button = h("button", "paper-flat text trigger", label);
  button.type = "button";
  button.addEventListener("click", onClick);
  uiStack().prepend(button); // stack is column-reverse, so first child sits at the bottom
  activeTriggerButton = button;
  return () => {
    if (whisperTimer !== null) {
      window.clearTimeout(whisperTimer);
      whisperTimer = null;
    }
    if (activeTriggerButton === button) activeTriggerButton = null;
    button.remove();
  };
}

/**
 * Whisper-quiet 1.8s Archival Cobalt indicator dot on the existing Save pill when Ambient Enrichment
 * quietly updates a known connection. Zero popups, zero modals, zero focus interruption.
 */
export function pulseAmbientEnriched(): void {
  const button = activeTriggerButton;
  if (!button || !button.isConnected) return;

  let dot = button.querySelector<HTMLSpanElement>("[data-ambient-dot]");
  if (!dot) {
    dot = document.createElement("span");
    dot.setAttribute("data-ambient-dot", "true");
    dot.setAttribute("aria-hidden", "true");
    dot.style.cssText =
      "display:inline-block;width:5px;height:5px;border-radius:50%;background:#1B4F9C;margin-left:6px;vertical-align:middle;opacity:0.95;transition:opacity 240ms cubic-bezier(0.19, 1, 0.22, 1);";
    button.append(dot);
  } else {
    dot.style.opacity = "0.95";
  }

  if (whisperTimer !== null) window.clearTimeout(whisperTimer);
  whisperTimer = window.setTimeout(() => {
    if (dot && dot.isConnected) {
      dot.style.opacity = "0";
      window.setTimeout(() => dot?.remove(), 260);
    }
    whisperTimer = null;
  }, 1800);
}
