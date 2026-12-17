import Link from "next/link";
import type { AskSource } from "@/lib/ask";
import { formatDay } from "@/lib/views/format";
import { ms } from "./timing";

const sourceHref = (s: AskSource) => (s.artifact_id ? `/artifact/${s.artifact_id}` : `/person/${s.person_id}`);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function AnswerBlock({
  text,
  sources,
  drawnFrom,
  at,
}: {
  text: string;
  sources: AskSource[];
  drawnFrom: number;
  at: number;
}) {
  const paragraphs = text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  return (
    <section className="q-answer">
      <p className="q-answer__cue" style={ms(at)}>
        <span aria-hidden="true">◇</span>
        <span>synthesized from your trail</span>
      </p>
      <div className="q-answer__text" data-generated="true" style={ms(at)}>
        {paragraphs.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </div>
      {sources.length > 0 && (
        <ul className="q-sources" style={ms(at + 700)}>
          {sources.map((s) => (
            <li key={s.artifact_id ?? `synthesis-${s.person_id}`} className="q-source">
              <Link href={sourceHref(s)} className="q-source__who">
                {s.person_name}
              </Link>
              <span className="q-source__what">
                <span
                  className={`q-source__tag ${s.truth_layer === "inferred" ? "q-source__tag--inferred" : "q-source__tag--extracted"}`}
                >
                  {s.truth_layer === "inferred" ? "Inferred:" : "Extracted:"}
                </span>
                {s.snippet}
              </span>
              <span className="q-source__when">{formatDay(new Date(s.captured_at))}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="q-answer__foot" style={ms(at + 1350)}>
        {plural(drawnFrom, "item retrieved", "items retrieved")}; {plural(sources.length, "citation matched", "citations matched")}
      </p>
    </section>
  );
}
