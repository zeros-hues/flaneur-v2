"use client";
import { useState, type FormEvent } from "react";
import "./auth.css";

export function OwnerLogin() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const credential = new FormData(form).get("password");
    if (typeof credential !== "string") return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/session", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "login", credential }),
      });
      form.reset();
      if (response.ok) {
        window.location.assign("/");
        return;
      }
      setMessage(
        response.status === 401
          ? "That password didn’t match."
          : response.status === 429
            ? "Too many attempts. Please try again later."
            : "Sign-in is unavailable. Please try again later.",
      );
    } catch {
      form.reset();
      setMessage("Sign-in is unavailable. Please try again later.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(event) => void login(event)} className="login-sheet">
      <p className="login-sheet__mark">flaneur</p>
      <div className="login-sheet__field">
        <input
          className="login-sheet__input"
          type="password"
          name="password"
          placeholder="password"
          aria-label="Owner password"
          autoComplete="current-password"
          required
          maxLength={1024}
          autoFocus
          disabled={busy}
        />
      </div>
      {message && (
        <p className="login-sheet__error" role="alert">
          {message}
        </p>
      )}
      <div className="login-sheet__actions">
        <button type="submit" className="textlink login-sheet__submit" disabled={busy}>
          {busy ? "signing in…" : "enter"}
          {!busy && (
            <span className="login-sheet__arrow" aria-hidden="true">
              →
            </span>
          )}
        </button>
      </div>
    </form>
  );
}
