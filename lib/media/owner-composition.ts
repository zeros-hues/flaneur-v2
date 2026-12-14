import { dashboardRequestGuard } from '../session/dashboard-guard';
import { createMediaComposition } from './composition';

interface OwnerRuntime { authorize(request: Request, required: 'read' | 'write'): Promise<boolean> }
type MediaConfiguration = Omit<Parameters<typeof createMediaComposition>[0],
  'captureAuthorized' | 'ownerReadAuthorized' | 'ownerWriteAuthorized'>;

/** Unregistered/default-off composition using the same owner guard as the dashboard.
 * The supplied owner runtime must bind grants to the configured owner principal.
 * No session store, pool, private configuration or environment is created here.
 */
export function createOwnerProtectedMedia(deps: MediaConfiguration & {
  owner: OwnerRuntime; ownerOrigin: string;
  captureSecretAuthorized(secret: string | null): boolean;
}) {
  const { owner, ownerOrigin, captureSecretAuthorized, ...configuration } = deps;
  const wrongMethod = () => Response.json({ error: 'method_not_allowed' }, { status: 405,
    headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
  return createMediaComposition({ ...configuration,
    captureAuthorized: request => captureSecretAuthorized(request.headers.get('x-capture-secret')),
    ownerReadAuthorized: request => ['GET','HEAD'].includes(request.method)
      ? dashboardRequestGuard(request,owner,ownerOrigin) : Promise.resolve(wrongMethod()),
    ownerWriteAuthorized: request => ['POST','DELETE'].includes(request.method)
      ? dashboardRequestGuard(request,owner,ownerOrigin) : Promise.resolve(wrongMethod()),
  });
}
