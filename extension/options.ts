import { clearAmbientLog, readAmbientState, setAmbientEnabled } from "./lib/ambient-settings";
import { readSecret, writeSecret } from "./lib/secret";
import type { QueueStatus } from "./lib/capture-queue";
import type { MediaJournalSummary } from "./lib/media-journal";
import { describeMediaQueueItem } from "./lib/media-options";
import type { MediaMessageResult } from "./lib/messages";

const form = document.querySelector<HTMLFormElement>("form");
const input = document.querySelector<HTMLInputElement>("#secret");
const status = document.querySelector<HTMLParagraphElement>("#status");
const list = document.querySelector<HTMLDivElement>("#queue");
const mediaSection = document.querySelector<HTMLElement>("#media-section");
const mediaList = document.querySelector<HTMLDivElement>("#media-queue");
const ambientToggle = document.querySelector<HTMLButtonElement>("#ambient-toggle");
const ambientLog = document.querySelector<HTMLDivElement>("#ambient-log");

async function refreshAmbient() {
  if (!ambientToggle || !ambientLog) return;
  const state = await readAmbientState();
  ambientToggle.textContent = state.enabled ? "on" : "off";
  ambientToggle.setAttribute("aria-pressed", String(state.enabled));
  ambientLog.replaceChildren();
  if (!state.recent.length) return;
  for (const item of state.recent) {
    const row = document.createElement("div");
    row.className = "queue-row";
    const title = document.createElement("p");
    title.className = "queue-title";
    title.textContent = item.name;
    const detail = document.createElement("p");
    detail.className = "quiet";
    const date = new Date(item.at);
    const when = Number.isNaN(date.getTime())
      ? "recently"
      : date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
    detail.textContent = `Quietly enriched · ${when}`;
    row.append(title, detail);
    ambientLog.append(row);
  }
  const clearBtn = document.createElement("button");
  clearBtn.type = "button";
  clearBtn.className = "textlink";
  clearBtn.textContent = "clear enrichment log";
  clearBtn.addEventListener("click", () => {
    void clearAmbientLog().then(() => refreshAmbient());
  });
  ambientLog.append(clearBtn);
}

ambientToggle?.addEventListener("click", () => {
  ambientToggle.disabled = true;
  void readAmbientState()
    .then((state) => setAmbientEnabled(!state.enabled))
    .then(() => refreshAmbient())
    .finally(() => {
      ambientToggle.disabled = false;
    });
});

async function refreshMedia() {
  if (!mediaSection || !mediaList) return;
  try {
    const response = (await chrome.runtime.sendMessage({ kind: "media-list" })) as MediaMessageResult | undefined;
    if (!response || !response.ok || !("items" in response) || !response.items.length) {
      mediaSection.hidden = true;
      mediaList.replaceChildren();
      return;
    }
    mediaList.replaceChildren();
    for (const item of response.items as MediaJournalSummary[]) {
      const copy = describeMediaQueueItem(item);
      const row = document.createElement("div");
      row.className = "queue-row";
      row.dataset.intentId = item.id;
      const title = document.createElement("p");
      title.className = "queue-title";
      title.textContent = copy.label;
      const detail = document.createElement("p");
      detail.className = "quiet";
      detail.textContent = copy.detail;
      row.append(title, detail);
      if (copy.canCancel) {
        const cancel = document.createElement("button");
        cancel.type = "button";
        cancel.className = "textlink";
        cancel.textContent = "cancel local upload";
        cancel.addEventListener("click", () => {
          cancel.disabled = true;
          void chrome.runtime
            .sendMessage({ kind: "media-cancel", intentId: item.id })
            .then(() => refreshMedia(), () => { cancel.disabled = false; });
        });
        row.append(cancel);
      }
      mediaList.append(row);
    }
    mediaSection.hidden = false;
  } catch {
    mediaSection.hidden = true;
    mediaList.replaceChildren();
  }
}

async function refresh() {
  if (!list) return;
  try {
    const response = await chrome.runtime.sendMessage({ kind: "capture-list" });
    if (!response?.ok) throw new Error("UNAVAILABLE");
    list.replaceChildren();
    const items = response.items as QueueStatus[];
    if (!items.length) {
      const empty = document.createElement("p");
      empty.className = "quiet";
      empty.textContent = "No captures are waiting on this device.";
      list.append(empty);
    } else {
      for (const item of items) {
        const row = document.createElement("div");
        row.className = "queue-row";
        row.dataset.requestId = item.requestId;
        const label = document.createElement("p");
        label.textContent =
          item.state === "blocked"
            ? "Capture kept here. Access needs attention."
            : item.state === "failed"
              ? "Capture kept here. The server rejected it; save again from the source after checking access and size."
              : item.state === "saved"
                ? "Saved to Flaneur; local cleanup is pending."
                : "Capture queued here. Flaneur has not confirmed saving yet.";
        row.append(label);
        if (item.state === "queued" || item.state === "blocked") {
          const retry = document.createElement("button");
          retry.textContent = "retry this capture";
          retry.type = "button";
          retry.className = "textlink";
          retry.addEventListener("click", () => {
            retry.disabled = true;
            void chrome.runtime
              .sendMessage({ kind: "capture-resume", requestId: item.requestId })
              .then(() => refresh(), () => { retry.disabled = false; });
          });
          row.append(retry);
        }
        list.append(row);
      }
    }
  } catch {
    list.textContent = "Captures could not be read. They have not been removed; try refreshing this page.";
  }
  await refreshMedia();
  await refreshAmbient();
}

if (form && input && status) {
  void readSecret().then(
    (secret) => {
      status.textContent = secret
        ? "Access is configured. Retry waiting captures below after changing it."
        : "Enter your capture secret to send queued captures.";
    },
    () => {
      status.textContent = "Settings could not be read on this device.";
    },
  );
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const secret = input.value.trim();
    if (!secret) return;
    void writeSecret(secret).then(
      () => {
        input.value = "";
        status.textContent = "Access saved. Use retry below to resume captures that were blocked.";
      },
      () => {
        status.textContent = "Access could not be saved on this device.";
      },
    );
  });
}

document.querySelector("#refresh")?.addEventListener("click", () => void refresh());
void refresh();
