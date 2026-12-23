"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { playHankoThud } from "@/lib/audio/hanko";
import { useReducedMotion } from "@/lib/prefs";
import type { QueryResponse } from "@/lib/query/blocks";
import { ArchiveStamp, HankoSeal } from "./ArchivalStamps";
import { BlockRenderer, EmptyText } from "./BlockRenderer";
import { CyanotypeMapBloom } from "./CyanotypeMapBloom";
import "./query.css";

type State =
  | { phase: "idle" }
  | { phase: "thinking"; text: string }
  | { phase: "done"; text: string; response: QueryResponse }
  | { phase: "failed"; text: string };

export function QuerySurface() {
  const [query, setQuery] = useState("");
  const [state, setState] = useState<State>({ phase: "idle" });
  const [run, setRun] = useState(0);
  const [focused, setFocused] = useState(false);
  const [stampPressed, setStampPressed] = useState(false);
  const [headlineLeaving, setHeadlineLeaving] = useState(false);

  const latest = useRef(0);
  const stageRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const flipFromTop = useRef<number | null>(null);
  const stampTimer = useRef<number | null>(null);
  const submitTimer = useRef<number | null>(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    return () => {
      if (stampTimer.current !== null) window.clearTimeout(stampTimer.current);
      if (submitTimer.current !== null) window.clearTimeout(submitTimer.current);
    };
  }, []);

  const isIdle = state.phase === "idle";

  // Shared-element FLIP transform glide (380ms) from centered Idle into top Query Register.
  useLayoutEffect(() => {
    const el = formRef.current;
    const prevTop = flipFromTop.current;
    if (!el || prevTop === null || isIdle) return;
    flipFromTop.current = null;

    if (reducedMotion) return;

    const nextTop = el.getBoundingClientRect().top;
    const deltaY = prevTop - nextTop;
    if (Math.abs(deltaY) < 4) return;

    el.style.transition = "none";
    el.style.transform = `translateY(${deltaY}px)`;
    void el.offsetHeight;
    el.style.transition = "transform 380ms cubic-bezier(0.19, 1, 0.22, 1)";
    el.style.transform = "translateY(0)";

    const clearTimer = window.setTimeout(() => {
      if (formRef.current) {
        formRef.current.style.transition = "";
        formRef.current.style.transform = "";
      }
    }, 420);

    return () => window.clearTimeout(clearTimer);
  }, [isIdle, run, reducedMotion]);

  async function executeQuery(text: string, id: number) {
    try {
      const response = await fetch("/api/query", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ query: text }),
      });
      if (!response.ok) throw new Error(String(response.status));
      const body = (await response.json()) as QueryResponse;
      if (id === latest.current) {
        setState({ phase: "done", text, response: body });
        // Release focus from query input once results arrive so ↑/↓ and J/K scrub immediately
        fieldRef.current?.blur();
      }
    } catch {
      if (id === latest.current) {
        setState({ phase: "failed", text });
      }
    }
  }

  function submitText(raw: string) {
    const text = raw.trim();
    if (!text) return;
    if (query !== text) setQuery(text);

    const id = ++latest.current;
    setRun(id);

    // Tactile FL / 01 hanko stamp press (140ms) + optional 180Hz dry-ink Web Audio thud.
    playHankoThud();
    setStampPressed(true);
    if (stampTimer.current !== null) window.clearTimeout(stampTimer.current);
    stampTimer.current = window.setTimeout(() => setStampPressed(false), 160);

    if (isIdle && !reducedMotion) {
      setHeadlineLeaving(true);
      if (submitTimer.current !== null) window.clearTimeout(submitTimer.current);
      submitTimer.current = window.setTimeout(() => {
        if (id !== latest.current) return;
        if (formRef.current) {
          flipFromTop.current = formRef.current.getBoundingClientRect().top;
        }
        setHeadlineLeaving(false);
        setState({ phase: "thinking", text });
        void executeQuery(text, id);
      }, 150);
    } else {
      setHeadlineLeaving(false);
      setState({ phase: "thinking", text });
      void executeQuery(text, id);
    }
  }

  function submit(event?: FormEvent) {
    event?.preventDefault();
    submitText(query);
  }

  function clearToIdle() {
    latest.current++;
    if (submitTimer.current !== null) window.clearTimeout(submitTimer.current);
    setHeadlineLeaving(false);
    setQuery("");
    setState({ phase: "idle" });
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submitText(query);
    }
    if (event.key === "Escape") {
      clearToIdle();
    }
  }

  const typingIntensity = isIdle ? Math.min(1, query.trim().length / 24) : 0;
  const routed = state.phase === "done" ? state.response.routed_json : null;

  return (
    <main
      className="street"
      data-phase={state.phase}
      data-idle={isIdle ? "" : undefined}
      data-focused={focused ? "" : undefined}
    >
      <div ref={stageRef} className={isIdle ? "street-idle-wrap" : "street-active-stage"}>
        <section className="street-inquiry" aria-label="Inquiry">
          {isIdle && <CyanotypeMapBloom typingIntensity={typingIntensity} />}

          {isIdle && (
            <h1 className={`street-headline${headlineLeaving ? " street-headline--leaving" : ""}`}>
              What are you trying to place?
            </h1>
          )}

          <form
            ref={formRef}
            className={`street-search${isIdle ? " street-search--idle" : " street-search--active"}`}
            role="search"
            onSubmit={submit}
          >
            <div className="street-search__box">
              {isIdle && query === "" && !focused && (
                <span className="street-search__idle-caret" aria-hidden="true" />
              )}

              <textarea
                ref={fieldRef}
                className="street-search__field"
                rows={1}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                onKeyDown={onKeyDown}
                placeholder={
                  isIdle
                    ? 'Ask your saved trail — e.g. "who was that mechanical engineer who moved into AI?"'
                    : "Ask your saved trail…"
                }
                aria-label="Ask your saved trail"
                aria-busy={state.phase === "thinking"}
                spellCheck={false}
                autoComplete="off"
              />

              {!isIdle && (
                <div className="street-search__controls">
                  <button
                    type="button"
                    className="street-search__clear"
                    onClick={clearToIdle}
                    aria-label="Clear query"
                  >
                    esc
                  </button>
                  <button
                    type="submit"
                    className={`street-search__submit${query.trim().length > 0 ? " street-search__submit--ready" : ""}`}
                    disabled={!query.trim()}
                    aria-label="Submit inquiry"
                  >
                    <span>↵</span>
                  </button>
                </div>
              )}
            </div>

            <div
              className={`street-search__rule${!isIdle || focused || query.length > 0 ? " street-search__rule--full" : ""}`}
              aria-hidden="true"
            />

            {state.phase === "thinking" && (
              <p className="street-thinking" role="status" aria-live="polite">
                tracing your trail…
              </p>
            )}
          </form>

          {isIdle && (
            <div className="street-stamps" aria-hidden="true">
              <HankoSeal pressed={stampPressed} size={44} className="street-stamps__hanko" />
              <ArchiveStamp className="street-stamps__archive" />
            </div>
          )}
        </section>

        {!isIdle && (
          <div aria-live="polite" className="street-live">
            {state.phase === "failed" && (
              <div className="street-left">
                <div className="street-empty-wrap">
                  <EmptyText reason="error" />
                </div>
              </div>
            )}
            {state.phase === "done" && (
              <BlockRenderer
                key={run}
                query={state.text}
                blocks={state.response.blocks}
                dormantMatches={state.response.dormant_matches ?? []}
                stageRef={stageRef}
                onClearToIdle={clearToIdle}
                save={
                  routed && state.response.blocks.some((b) => b.type === "people")
                    ? { text: state.text, routed }
                    : null
                }
              />
            )}
          </div>
        )}
      </div>
    </main>
  );
}
