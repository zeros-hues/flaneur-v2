import "server-only";
import { sql } from "@/lib/db";
import { generateJsonObject } from "@/lib/enrich/groq";
import { buildFallbackResurfacePlan, parsePlan } from "../retrieval/planner";
import { postgresRetrievalReader } from "../retrieval/postgres-reader";
import { searchDormantArchive } from "../retrieval/postgres-semantic";
import type { DormantMatchItem } from "./blocks";
import { memoryQuery } from "./memory";
import { memoryLabelsInTransaction } from "./postgres-labels";

function sanitizeDormantCopy(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw
    .replace(/^\(\d+\)\s+/, "")
    .replace(/\s*\|\s*LinkedIn\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Planner receives query/reference only. Stored evidence is displayed locally, not sent for synthesis. */
export async function runMemoryQuery(question: string) {
  const block = await memoryQuery(question, new Date().toISOString(), {
    planner: {
      async plan(instructions, input) {
        try {
          const reply = await generateJsonObject(instructions, input);
          const check = parsePlan(reply, question);
          if (check.state !== "invalid") return reply;
        } catch {
          // Fall back cleanly to deterministic local resurface plan when Groq is unavailable.
        }
        return JSON.stringify(buildFallbackResurfacePlan(question));
      },
    },
    reader: postgresRetrievalReader(sql),
    async labels(ids) {
      if (!ids.length) return [];
      const result = await sql.begin("isolation level read committed read only", async (tx) => {
        await tx`set local statement_timeout = '10s'`;
        return { rows: await memoryLabelsInTransaction(tx, ids) };
      });
      return result.rows;
    },
  });

  let dormant_matches: DormantMatchItem[] = [];
  if (question.trim().length >= 2) {
    try {
      const hits = await sql.begin("isolation level read committed read only", async (tx) => {
        await tx`set local statement_timeout = '5s'`;
        return searchDormantArchive(tx, question, { limit: 6 });
      });
      dormant_matches = hits
        .map((hit) => {
          const label = sanitizeDormantCopy(hit.label);
          const subtitle = sanitizeDormantCopy(hit.subtitle) || null;
          return {
            id: hit.id,
            kind: hit.kind,
            label: label || (hit.kind === "person" ? "Saved connection" : "Saved post"),
            subtitle,
            sourceUrl: hit.sourceUrl,
            href: hit.kind === "person" ? `/person/${hit.id}` : `/artifact/${hit.id}`,
          };
        })
        .filter((item) => item.label.length > 0);
    } catch {
      dormant_matches = [];
    }
  }

  return { blocks: [block], routed_json: null, dormant_matches };
}
