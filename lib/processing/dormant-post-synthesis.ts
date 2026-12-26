// Resumable, RPM-paced semantic distillation worker (`synthesis:dormant_post_v1`) for Dormant Saved Posts.
// Strictly preserves Flaneur's Four Truth Layers:
//   - Persists append-only `public.observation(truth_layer='inferred', semantic_role='summary', support_status='partial')`
//   - Chains revisions via `supersedes_id` when post body changes (e.g., after PDF carousel or Vision backfill)
//   - Immediately embeds the enriched multi-faceted document (`gemini-embedding-001@768`) into `artifact.item_embedding`
//   - Supports Groq (`openai/gpt-oss-120b`) primary + Gemini (`gemini-3.5-flash-lite`) fallback so free tiers go further.
import type postgres from "postgres";
import { EMBEDDING_MODEL, LLM_MODEL } from "../enrich/config";
import { embed, isDailyQuotaError, parseRetryAfterMs, toVectorLiteral, type EmbedTask } from "../enrich/gemini";
import { GEMINI_MULTIMODAL_MODEL } from "../enrich/multimodal";
import { migrationId } from "../migration/identity";
import { createRpmPacer } from "./batch-embed";
import { inputFingerprint } from "./fingerprint";
import {
  buildDormantPostSynthesisPrompt,
  DORMANT_POST_SYNTHESIS_FIELD_KEY,
  DORMANT_POST_SYNTHESIS_PROMPT_VERSION,
  dormantPostSynthesisBodyText,
  dormantPostSynthesisEmbeddingText,
  dormantPostSynthesisSchema,
  synthesizeDormantPostWithGroq,
  type DormantPostSynthesis,
} from "./synthesis-prompts";

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

export type SynthesisProviderMode = "auto" | "groq" | "gemini";

export interface DormantPostCandidateRow {
  id: string;
  urn: string | null;
  authorHeadline: string | null;
  postType: string | null;
  bodyText: string;
  hashtags: string[] | null;
  capturedAt: string | null;
}

export interface DormantPostSynthesisOptions {
  limit?: number;
  since?: string | null;
  provider?: SynthesisProviderMode;
  requestsPerMinute?: number;
  reembed?: boolean;
  dryRun?: boolean;
  synthesizeFn?: (input: {
    authorHeadline: string | null;
    postType: string | null;
    bodyText: string;
    hashtags?: string[] | null;
  }) => Promise<{ synthesis: DormantPostSynthesis; model: string }>;
  embedFn?: (texts: string[], task: EmbedTask) => Promise<number[][]>;
  onProgress?: (event: {
    index: number;
    total: number;
    artifactId: string;
    authorHeadline: string | null;
    archetype: string;
    thesis: string;
    model: string;
  }) => void;
}

export interface DormantPostSynthesisSummary {
  stoppedReason: "completed" | "limit_reached" | "quota_exhausted" | "dry_run";
  eligibleFound: number;
  synthesizedCount: number;
  embeddedCount: number;
  failedCount: number;
  errors: Array<{ artifactId: string; reason: string }>;
}

/** Deterministic freshness fingerprint for dormant post synthesis. */
export function dormantPostFingerprint(row: Pick<DormantPostCandidateRow, "authorHeadline" | "postType" | "bodyText" | "hashtags">): string {
  return inputFingerprint(
    {
      authorHeadline: row.authorHeadline,
      postType: row.postType,
      bodyText: row.bodyText.trim(),
      hashtags: row.hashtags ?? [],
    },
    {
      prompt: DORMANT_POST_SYNTHESIS_PROMPT_VERSION,
      model: "dormant-post-v1",
    },
  );
}

/** Calls Gemini `gemini-3.5-flash-lite` to produce strict JSON matching `dormantPostSynthesisSchema`. */
export async function synthesizeDormantPostWithGemini(
  input: {
    authorHeadline: string | null;
    postType: string | null;
    bodyText: string;
    hashtags?: string[] | null;
  },
  fetchImpl: typeof fetch = fetch,
): Promise<DormantPostSynthesis> {
  const key = process.env.GEMINI_API_KEY?.trim().replace(/^"(.*)"$/, "$1");
  if (!key) throw new Error("GEMINI_API_KEY is not set");

  const prompt = `${buildDormantPostSynthesisPrompt(input)}

Return ONLY valid JSON with these exact keys:
{
  "one_line_thesis": string,
  "post_archetype": "framework_guide"|"tool_or_repo"|"case_study"|"career_story"|"design_reference"|"industry_opinion"|"research_or_hardware"|"opportunity_or_program"|"personal_update",
  "concrete_entities": { "tools_and_products": string[], "people_mentioned": string[], "organisations_mentioned": string[] },
  "concepts_and_domains": string[],
  "actionable_takeaways": string[],
  "inferred_utility": string
}`;

  for (let attempt = 0; ; attempt++) {
    const response = await fetchImpl(`${GEMINI_BASE}/${GEMINI_MULTIMODAL_MODEL}:generateContent`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-goog-api-key": key,
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0,
          responseMimeType: "application/json",
        },
      }),
      signal: AbortSignal.timeout(45_000),
    });

    if (response.ok) {
      const json = (await response.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const raw = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("\n") ?? "";
      const cleaned = raw
        .trim()
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/i, "")
        .trim();
      return dormantPostSynthesisSchema.parse(JSON.parse(cleaned));
    }

    const detail = await response.text().catch(() => "");
    if (isDailyQuotaError(detail)) {
      throw new Error(`Gemini ${GEMINI_MULTIMODAL_MODEL} PerDay quota exhausted`);
    }
    const retryable = response.status === 429 || response.status >= 500;
    if (!retryable || attempt >= 2) {
      throw new Error(`Gemini synthesis failed: HTTP ${response.status} ${detail.slice(0, 200)}`);
    }
    const waitMs = parseRetryAfterMs(response.headers.get("retry-after")) ?? 2000 * (attempt + 1);
    await new Promise((r) => setTimeout(r, waitMs));
  }
}

function isQuotaOrRateLimitError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  return /PerDay|rate_limit|quota|HTTP 429|tokens per day/i.test(msg);
}

/**
 * Persists a single `synthesis:dormant_post_v1` append-only observation (chaining `supersedes_id`)
 * and optionally updates `artifact.item_embedding` + `artifact.enrichment_prompt_version`.
 */
export async function applyDormantPostSynthesis(
  tx: postgres.TransactionSql,
  input: {
    artifactId: string;
    fingerprint: string;
    synthesis: DormantPostSynthesis;
    model: string;
    vector: number[] | null;
  },
): Promise<{ observationId: string; supersededId: string | null }> {
  const validated = dormantPostSynthesisSchema.parse(input.synthesis);
  const originKey = `${DORMANT_POST_SYNTHESIS_FIELD_KEY}:${input.artifactId}:${input.fingerprint}`;
  const observationId = migrationId(originKey);

  const [existing] = await tx<{ id: string; supersedesId: string | null }[]>`
    select id, supersedes_id as "supersedesId"
    from public.observation
    where id = ${observationId}
    limit 1
  `;

  let supersededId = existing?.supersedesId ?? null;

  if (!existing) {
    const [prior] = await tx<{ id: string }[]>`
      select o.id
      from public.observation o
      join public.object_ref r on r.id = o.id and r.archived_at is null
      where o.subject_id = ${input.artifactId}
        and o.field_key = ${DORMANT_POST_SYNTHESIS_FIELD_KEY}
        and o.id <> ${observationId}
        and not exists (select 1 from public.observation newer where newer.supersedes_id = o.id)
      order by o.recorded_at desc, o.id desc
      limit 1
    `;
    supersededId = prior?.id ?? null;

    const structuredValue = {
      ...validated,
      inputFingerprint: input.fingerprint,
      model: input.model,
      promptVersion: DORMANT_POST_SYNTHESIS_PROMPT_VERSION,
    };

    await tx`
      insert into public.observation
        (id, subject_id, truth_layer, semantic_role, body_text, structured_value,
         field_key, support_status, supersedes_id, origin_key)
      values
        (${observationId}, ${input.artifactId}, 'inferred', 'summary',
         ${dormantPostSynthesisBodyText(validated)}, ${tx.json(structuredValue)},
         ${DORMANT_POST_SYNTHESIS_FIELD_KEY}, 'partial', ${supersededId}, ${originKey})
      on conflict do nothing
    `;
  }

  if (input.vector) {
    await tx`
      update public.artifact
      set item_embedding = ${toVectorLiteral(input.vector)}::vector,
          embedding_model = ${EMBEDDING_MODEL},
          enrichment_prompt_version = ${DORMANT_POST_SYNTHESIS_PROMPT_VERSION}
      where id = ${input.artifactId}
    `;
  } else {
    await tx`
      update public.artifact
      set enrichment_prompt_version = ${DORMANT_POST_SYNTHESIS_PROMPT_VERSION}
      where id = ${input.artifactId}
    `;
  }

  return { observationId, supersededId };
}

/**
 * Runs structured semantic distillation + enriched re-embedding across dormant saved posts,
 * newest `captured_at` first, respecting RPM pacing and stopping cleanly on quota limits.
 */
export async function runDormantPostSynthesisBatch(
  connection: ReturnType<typeof postgres>,
  options: DormantPostSynthesisOptions = {},
): Promise<DormantPostSynthesisSummary> {
  const limit = Math.max(1, options.limit ?? 100);
  const providerMode: SynthesisProviderMode = options.provider ?? "auto";
  const reembed = options.reembed ?? true;
  const embedFn = options.embedFn ?? embed;
  const pacer = createRpmPacer(options.requestsPerMinute ?? 15);
  const sinceDate = options.since?.trim() || null;

  const candidates = await connection<DormantPostCandidateRow[]>`
    select a.id, a.urn, a.author_headline_snapshot as "authorHeadline",
           a.post_type as "postType", a.body_text as "bodyText",
           a.hashtags, a.captured_at::text as "capturedAt"
    from public.artifact a
    join public.object_ref r on r.id = a.id
      and r.kind = 'artifact'
      and r.archived_at is null
      and r.attention_tier = 'dormant'
    where a.body_text is not null
      and length(trim(a.body_text)) >= 20
      and (${sinceDate}::timestamptz is null or a.captured_at >= ${sinceDate}::timestamptz)
      and not exists (select 1 from public.object_alias al where al.former_object_id = a.id)
      and (
        a.enrichment_prompt_version is distinct from ${DORMANT_POST_SYNTHESIS_PROMPT_VERSION}
        or not exists (
          select 1 from public.observation o
          join public.object_ref orf on orf.id = o.id and orf.archived_at is null
          where o.subject_id = a.id
            and o.field_key = ${DORMANT_POST_SYNTHESIS_FIELD_KEY}
            and o.truth_layer = 'inferred'
            and not exists (select 1 from public.observation newer where newer.supersedes_id = o.id)
        )
      )
    order by a.captured_at desc, a.id desc
    limit ${limit}
  `;

  if (options.dryRun) {
    return {
      stoppedReason: "dry_run",
      eligibleFound: candidates.length,
      synthesizedCount: 0,
      embeddedCount: 0,
      failedCount: 0,
      errors: [],
    };
  }

  let groqExhausted = providerMode === "gemini";
  let geminiExhausted = providerMode === "groq";

  const defaultSynthesize = async (input: {
    authorHeadline: string | null;
    postType: string | null;
    bodyText: string;
    hashtags?: string[] | null;
  }): Promise<{ synthesis: DormantPostSynthesis; model: string }> => {
    if (!groqExhausted && (providerMode === "auto" || providerMode === "groq")) {
      try {
        const synthesis = await synthesizeDormantPostWithGroq(input);
        return { synthesis, model: LLM_MODEL };
      } catch (err) {
        if (providerMode === "auto" && isQuotaOrRateLimitError(err)) {
          groqExhausted = true;
        } else if (providerMode === "groq") {
          throw err;
        } else {
          // Fall back to Gemini on transient Groq schema/provider failure in auto mode
        }
      }
    }
    if (!geminiExhausted && (providerMode === "auto" || providerMode === "gemini")) {
      try {
        const synthesis = await synthesizeDormantPostWithGemini(input);
        return { synthesis, model: GEMINI_MULTIMODAL_MODEL };
      } catch (err) {
        if (isQuotaOrRateLimitError(err)) {
          geminiExhausted = true;
        }
        throw err;
      }
    }
    throw new Error("PerDay quota exhausted for all configured synthesis providers");
  };

  const synthFn = options.synthesizeFn ?? defaultSynthesize;

  let synthesizedCount = 0;
  let embeddedCount = 0;
  let failedCount = 0;
  const errors: Array<{ artifactId: string; reason: string }> = [];

  for (let i = 0; i < candidates.length; i++) {
    const row = candidates[i]!;
    await pacer.waitTurn();

    let result: { synthesis: DormantPostSynthesis; model: string };
    try {
      result = await synthFn({
        authorHeadline: row.authorHeadline,
        postType: row.postType,
        bodyText: row.bodyText,
        hashtags: row.hashtags,
      });
    } catch (err) {
      if (isQuotaOrRateLimitError(err)) {
        return {
          stoppedReason: "quota_exhausted",
          eligibleFound: candidates.length,
          synthesizedCount,
          embeddedCount,
          failedCount,
          errors: errors.slice(0, 30),
        };
      }
      failedCount++;
      errors.push({
        artifactId: row.id,
        reason: err instanceof Error ? err.message.slice(0, 180) : "synthesis_failed",
      });
      continue;
    }

    let vector: number[] | null = null;
    if (reembed) {
      try {
        const embedDoc = dormantPostSynthesisEmbeddingText({
          authorHeadline: row.authorHeadline,
          bodyText: row.bodyText,
          hashtags: row.hashtags,
          synthesis: result.synthesis,
        });
        const [vec] = await embedFn([embedDoc], "RETRIEVAL_DOCUMENT");
        if (vec && vec.length > 0) {
          vector = vec;
          embeddedCount++;
        }
      } catch (err) {
        if (isDailyQuotaError(err)) {
          // Still persist the synthesis observation; embedding can be completed later by embed-dormant.mjs
          vector = null;
        } else {
          vector = null;
        }
      }
    }

    const fingerprint = dormantPostFingerprint(row);
    await connection.begin(async (tx) => {
      await applyDormantPostSynthesis(tx, {
        artifactId: row.id,
        fingerprint,
        synthesis: result.synthesis,
        model: result.model,
        vector,
      });
    });

    synthesizedCount++;
    options.onProgress?.({
      index: i + 1,
      total: candidates.length,
      artifactId: row.id,
      authorHeadline: row.authorHeadline,
      archetype: result.synthesis.post_archetype,
      thesis: result.synthesis.one_line_thesis,
      model: result.model,
    });
  }

  return {
    stoppedReason: candidates.length === limit ? "limit_reached" : "completed",
    eligibleFound: candidates.length,
    synthesizedCount,
    embeddedCount,
    failedCount,
    errors: errors.slice(0, 30),
  };
}
