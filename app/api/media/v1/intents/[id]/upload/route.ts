import { getMediaHandlers, mediaUnavailableResponse } from "@/lib/media/runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    const { id } = await context.params;
    return await getMediaHandlers({ withDecoder: true }).upload(request, id);
  } catch {
    return mediaUnavailableResponse();
  }
}
