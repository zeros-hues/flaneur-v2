import { handleSnapshotMediaInspection, mediaUnavailableResponse } from "@/lib/media/runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ snapshotId: string }> },
): Promise<Response> {
  try {
    const { snapshotId } = await context.params;
    return await handleSnapshotMediaInspection(request, snapshotId);
  } catch {
    return mediaUnavailableResponse();
  }
}
