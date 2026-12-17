"use client";
import { useEffect, useRef, useState } from "react";
import type { WalkRead, WalkCardView } from "@/lib/walk/view";
import { mergeWalkView } from "@/lib/walk/view";
import type { WalkEventKind } from "@/lib/walk/sessions";
import { exposureGate } from "@/lib/walk/exposure";
import { InkLine } from "@/components/ink/InkLine";
import { ProvenanceBlock } from "@/components/provenance/ProvenanceMark";
import "./walk.css";

async function read() {
  const response = await fetch("/api/walk", { cache: "no-store" });
  if (!response.ok) throw new Error("WALK_READ_FAILED");
  return response.json() as Promise<WalkRead>;
}

function evidenceLabel(layer: string): string {
  if (layer === "user") return "Your saved words";
  if (layer === "source") return "Source text";
  if (layer === "inferred") return "Inference";
  return "Extracted text";
}

export function Walk() {
  const [view, setView] = useState<WalkRead | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [timezone, setTimezone] = useState("");
  const [context, setContext] = useState("");

  const update = (value: WalkRead) => setView((previous) => mergeWalkView(previous, value));
  const refresh = async () => {
    const value = await read();
    update(value);
    setTimezone(value.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone);
    return value;
  };

  useEffect(() => {
    let alive = true;
    read()
      .then((value) => {
        if (alive) {
          setView(value);
          setTimezone(value.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone);
        }
      })
      .catch(() => {
        if (alive) setError("Your Walk could not be loaded. Please try again.");
      });
    return () => {
      alive = false;
    };
  }, []);

  async function start() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/walk", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "start",
          timezone: view?.session?.timezone ?? timezone,
          context: view?.session?.context ?? context,
        }),
      });
      if (!response.ok) throw new Error();
      update(await response.json());
    } catch {
      setError("Your Walk could not be started. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="walk" aria-label="Your Walk">
      <header className="walk__head">
        <p className="walk__eyebrow">Daily resurfacing</p>
        <h1 className="walk__title">A short Walk</h1>
        {view?.session && (
          <p className="walk__date">
            {view.session.localDay} · {view.session.timezone}
          </p>
        )}
      </header>

      {error && (
        <p className="walk__alert" role="alert">
          {error}{" "}
          <button
            className="textlink"
            onClick={() =>
              void refresh()
                .then(() => setError(""))
                .catch(() => {})
            }
          >
            retry loading
          </button>
        </p>
      )}

      {!view && !error && (
        <p className="walk__loading" role="status">
          <span className="walk__loading-glyph" aria-hidden="true">
            ◇
          </span>{" "}
          Loading your Walk...
        </p>
      )}

      {view && !view.session && (
        <form
          className="walk__form"
          onSubmit={(event) => {
            event.preventDefault();
            void start();
          }}
        >
          <p className="walk__intro">
            Up to three discoveries from your saved trail. The session stays fixed for the day.
          </p>

          <label className="walk-field">
            <span className="walk-field__label">Timezone</span>
            <input
              className="walk-field__input"
              value={timezone}
              onChange={(event) => setTimezone(event.target.value)}
              readOnly={!!view.timezone}
              maxLength={100}
              required
            />
          </label>

          <label className="walk-field">
            <span className="walk-field__label">What are you working on? (optional)</span>
            <textarea
              className="walk-field__textarea"
              value={context}
              onChange={(event) => setContext(event.target.value)}
              placeholder="A question, project, or thread you are sitting with..."
              maxLength={2000}
            />
          </label>

          <div className="walk__form-actions">
            <button className="textlink walk__submit" type="submit" disabled={busy || !timezone}>
              {busy ? "Starting..." : "Start Walk"}
              <span className="walk__submit-arrow" aria-hidden="true">
                →
              </span>
            </button>
          </div>
        </form>
      )}

      {view?.session && (
        <>
          <InkLine weight="rule" seed={`walk-head-${view.session.id}`} tone="faint" duration={500} className="walk__rule" />

          {view.session.context && (
            <div className="walk__context">
              <p className="walk__context-label">Today&apos;s thread</p>
              <p className="observation-text walk__context-body">{view.session.context}</p>
            </div>
          )}

          {view.session.needsResume && !view.session.completed && (
            <p className="walk__notice">
              Some stops are no longer available.{" "}
              <button className="textlink" disabled={busy} onClick={() => void start()}>
                {busy ? "Resuming..." : "Resume Walk"}
              </button>
            </p>
          )}

          {view.session.completed ? (
            <div className="walk-ending">
              <span className="walk-ending__mark" aria-hidden="true" />
              <p>That is today&apos;s Walk.</p>
            </div>
          ) : (
            <ol className="walk__cards">
              {view.session.stops.map((stop, index) => (
                <li className="walk-slot" key={stop.id}>
                  <div className="walk-slot__inner">
                    {index > 0 && (
                      <InkLine
                        weight="rule"
                        seed={`walk-sep-${stop.id}`}
                        tone="faint"
                        duration={450}
                        className="walk-slot__rule"
                      />
                    )}
                    <Stop
                      stop={stop}
                      index={index}
                      sessionId={view.session!.id}
                      update={update}
                      refresh={refresh}
                    />
                  </div>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </section>
  );
}

function Stop({
  stop,
  index,
  sessionId,
  update,
  refresh,
}: {
  stop: WalkCardView;
  index: number;
  sessionId: string;
  update(value: WalkRead): void;
  refresh(): Promise<WalkRead>;
}) {
  const header = useRef<HTMLDivElement>(null);
  const pending = useRef<{ kind: WalkEventKind; eventId: string } | null>(null);
  const active = useRef(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [observed, setObserved] = useState(false);
  const sendRef = useRef<(kind: WalkEventKind) => Promise<boolean>>(async () => false);

  async function send(kind: WalkEventKind) {
    if (active.current) return false;
    if (pending.current && pending.current.kind !== kind) return false;
    pending.current ??= { kind, eventId: crypto.randomUUID() };
    active.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/walk", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "event", sessionId, stopId: stop.id, ...pending.current }),
      });
      if (!response.ok) {
        if (response.status === 409) {
          await refresh();
          pending.current = null;
        }
        throw new Error();
      }
      update(await response.json());
      pending.current = null;
      return true;
    } catch {
      setError("This action could not be saved. Retry before choosing another action.");
      return false;
    } finally {
      active.current = false;
      setBusy(false);
    }
  }
  sendRef.current = send;

  useEffect(() => {
    if (stop.shown || !header.current || typeof IntersectionObserver === "undefined") return;
    const gate = exposureGate({
      visible: () => document.visibilityState === "visible",
      schedule: (work, ms) => window.setTimeout(work, ms),
      cancel: (id) => window.clearTimeout(id as number),
      notify: () => {
        setObserved(true);
        void sendRef.current("shown");
      },
    });
    const observer = new IntersectionObserver(
      (entries) => gate.intersection(entries[0]?.intersectionRatio ?? 0),
      { threshold: [0, 0.5, 1] },
    );
    observer.observe(header.current);
    const visibility = () => gate.visibilityChanged();
    document.addEventListener("visibilitychange", visibility);
    return () => {
      gate.dispose();
      observer.disconnect();
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [stop.shown]);

  const ready = stop.shown && !busy && !pending.current;
  const ordinal = String(index + 1).padStart(2, "0");

  return (
    <article className="walk-card" tabIndex={0}>
      <div ref={header} className="walk-card__header">
        <p className="walk-card__meta">
          <span className="walk-card__ordinal">{ordinal}</span>
          <span aria-hidden="true">·</span>
          <span>{stop.kind}</span>
        </p>
        <h2 className="walk-card__title">{stop.label}</h2>
        {stop.reasons.length > 0 && (
          <p className="walk-card__reasons" data-generated="true">
            <span className="walk-card__reasons-glyph" aria-hidden="true">
              ◇
            </span>
            <span>Selected at the start: {stop.reasons.join(" · ")}</span>
          </p>
        )}
      </div>

      <div className="walk-card__evidence">
        {stop.evidence.map((item) => (
          <ProvenanceBlock
            key={item.id}
            layer={item.layer}
            label={evidenceLabel(item.layer)}
            unverified={!item.verified}
            className="walk-card__excerpt"
          >
            <p className={`observation-text ${item.layer === "user" ? "walk-card__note" : "walk-card__post"}`}>
              {item.text}
            </p>
          </ProvenanceBlock>
        ))}
      </div>

      <p className="walk-card__actions">
        {stop.href && (
          <button
            className="textlink walk-card__action--open"
            disabled={!ready}
            onClick={() =>
              void send("opened").then((ok) => {
                if (ok) window.location.assign(stop.href!);
              })
            }
          >
            open memory
          </button>
        )}
        {(["useful", "kept", "reduced", "passed"] as const).map((kind) => (
          <button
            key={kind}
            className={`textlink${kind === "kept" ? " walk-card__action--keep" : ""}`}
            disabled={!ready}
            onClick={() => void send(kind)}
          >
            {({ useful: "useful", kept: "keep", reduced: "show less", passed: "continue" })[kind]}
          </button>
        ))}
      </p>

      {!stop.shown && !error && (
        <p className="walk-card__status">
          {observed ? "Saving this appearance..." : "Actions become available when this stop has been visible."}
        </p>
      )}
      {error && (
        <p className="walk__alert" role="alert">
          {error}{" "}
          <button
            className="textlink"
            disabled={busy}
            onClick={() => {
              const kind = pending.current?.kind;
              if (kind) void send(kind);
              else void refresh();
            }}
          >
            retry
          </button>
        </p>
      )}
    </article>
  );
}
