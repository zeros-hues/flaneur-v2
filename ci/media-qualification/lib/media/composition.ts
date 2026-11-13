import { mediaHandlers } from './handler';
import { mediaOriginalDownload } from './download';
import { createPackagedMediaDecoder } from './decoder-package';
import { mediaFail } from './contracts';
import type { MediaStore } from './service';

/** Prepared composition only. No routes, environment reads, connection creation,
 * enrollment writer or acquisition. Callers supply distinct owner read/write guards.
 * Store/enrollment configuration and package paths must never come from a request.
 */
export function createMediaComposition(deps: {
  store: MediaStore; origins: readonly string[];
  captureAuthorized(request: Request): boolean | Promise<boolean>;
  ownerReadAuthorized(request: Request): Promise<Response | null>;
  ownerWriteAuthorized(request: Request): Promise<Response | null>;
  enabled?: () => boolean;
  ownerEnabled?: () => boolean;
  decoderPackage?: { root: URL; manifestHash: string; timeoutMs?: number; rssLimitBytes?: number };
}) {
  const origins = Object.freeze([...deps.origins]);
  for (const origin of origins) {
    const url = new URL(origin);
    if (url.protocol !== 'https:' || url.origin !== origin) throw new Error('MEDIA_ORIGIN_CONFIG_INVALID');
  }
  const config = deps.decoderPackage ? { ...deps.decoderPackage, root: new URL(deps.decoderPackage.root.href) } : null;
  const enabled = () => { try { return deps.enabled?.() === true; } catch { return false; } };
  const ownerEnabled = () => { try { return deps.ownerEnabled?.() === true; } catch { return false; } };
  let decoder: ReturnType<typeof createPackagedMediaDecoder> | undefined;
  const handlers = mediaHandlers({ store: deps.store, origins, enabled, ownerEnabled,
    captureAuthorized: deps.captureAuthorized, ownerAuthorized: deps.ownerWriteAuthorized,
    async decode(bytes, mime) {
      if (!enabled()) mediaFail('media_disabled',503);
      if (!config) mediaFail('media_unavailable',503);
      // Lazy initialization preserves auth/preflight/body limits before disk/native work.
      // Failed initialization can recover on a later request without caching failure forever.
      decoder ??= createPackagedMediaDecoder(config.root, config.manifestHash,
        { timeoutMs: config.timeoutMs, rssLimitBytes: config.rssLimitBytes }).catch(error => {
          decoder = undefined; throw error;
        });
      const decode = await decoder;
      if (!enabled()) mediaFail('media_disabled',503);
      const report = await decode(bytes,mime);
      if (!enabled()) mediaFail('media_disabled',503);
      return report.decoded;
    },
  });
  return { ...handlers, original: mediaOriginalDownload({ store: deps.store, enabled: ownerEnabled, authorize: deps.ownerReadAuthorized }) };
}
