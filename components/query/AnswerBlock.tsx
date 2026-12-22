import Link from "next/link";
import type { AskSource } from "@/lib/ask";
import { formatMonthYear } from "@/lib/street/dossier";
import { ms } from "./timing";

const sourceHref = (s: AskSource) => (s.artifact_id ? `/artifact/${s.artifact_id}` : `/person/${s.person_id}`);

export function AnswerBlock({
  text,
  sources,
  drawnFrom,
  at,
  compact = false,
}: {
  text: string;
  sources: AskSource[];
  drawnFrom: number;
  at: number;
  compact?: boolean;
}) {
  const paragraphs = text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  return (
    <section className={`q-answer${compact ? " q-answer--compact" : ""}`}>
      <p className="q-answer__cue" style={ms(at)}>
        <span>Synthesized from your trail</span>
      </p>
      <div className="q-answer__text" data-generated="true" style={ms(at)}>
        {paragraphs.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </div>
      {!compact && sources.length > 0 && (
        <ul className="q-sources" style={ms(at + 220)}>
          {sources.map((s) => (
            <li key={s.artifact_id ?? `synthesis-${s.person_id}`} className="q-source">
              <Link href={sourceHref(s)} className="q-source__who">
                {s.person_name}
              </Link>
              <span className="q-source__what">{s.snippet}</span>
              <span className="q-source__when">{formatMonthYear(s.captured_at) ?? ""}</span>
            </li>
          ))}
        </ul>
      )}
      {!compact && drawnFrom > 0 && (
        <p className="q-answer__foot" style={ms(at + 320)}>
          {drawnFrom} {drawnFrom === 1 ? "saved item" : "saved items"} consulted
        </p>
      )}
    </section>
  );
}
