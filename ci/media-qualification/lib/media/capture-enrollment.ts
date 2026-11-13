import { z } from 'zod';
import { postPermalinkUrn } from '../capture/linkedin-post-id';
import type { DurableCapture } from '../capture/v2-save';
import type { CaptureSourcePlan } from '../capture/source-plan';

const source = z.url().refine(value => {
  const urn = postPermalinkUrn(value);
  return !!urn && value === `https://www.linkedin.com/feed/update/${urn}/`;
});
const windowSchema = z.strictObject({ id: z.uuid().transform(value=>value.toLowerCase()), sourceUrl: source,
  from: z.number().int().nonnegative(), until: z.number().int().nonnegative(),
}).refine(value=>value.until>value.from && value.until-value.from<=30*60_000);
export type MediaCaptureWindow = Readonly<z.infer<typeof windowSchema>>;
export function normalizeMediaCaptureWindow(raw: unknown): MediaCaptureWindow | null {
  const parsed=windowSchema.safeParse(raw);
  return parsed.success?Object.freeze(parsed.data):null;
}
/** Server configuration only. No environment loading, window creation or implicit rollout. */
export function mediaCaptureWindow(raw: unknown): MediaCaptureWindow | null {
  const config=z.strictObject({ enabled:z.literal(true),id:z.uuid(),sourceUrl:source,
    from:z.iso.datetime({offset:true}),until:z.iso.datetime({offset:true}),
  }).safeParse(raw);
  if(!config.success)return null;
  return normalizeMediaCaptureWindow({id:config.data.id,sourceUrl:config.data.sourceUrl,
    from:Date.parse(config.data.from),until:Date.parse(config.data.until)});
}
export function mediaWindowActive(window: MediaCaptureWindow | null, now: Date): boolean {
  const parsed=windowSchema.safeParse(window),time=now.getTime();
  return parsed.success && Number.isFinite(time) && time>=parsed.data.from && time<parsed.data.until;
}
/** Eligibility only. Consumption must be checked under the capture transaction's
 * graph lock and persisted solely with its new Encounter, never on a replay.
 */
export function mediaCaptureMatches(window: MediaCaptureWindow | null, capture: DurableCapture,
  plan: CaptureSourcePlan, artifactId: string | null): boolean {
  return !!window && !!artifactId && capture.body.adapterId==='linkedin' && capture.body.kind==='social_post' &&
    plan.basis==='post_urn' && plan.reason===null && capture.body.sourceUrl===window.sourceUrl && plan.sourceUrl===window.sourceUrl &&
    mediaWindowActive(window,capture.receivedAt) && mediaWindowActive(window,new Date(capture.body.clientCapturedAt));
}
