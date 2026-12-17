import { getMediaHandlers, mediaUnavailableResponse } from "@/lib/media/runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    const { id } = await context.params;
    return await getMediaHandlers().withdraw(request, id);
  } catch {
    return mediaUnavailableResponse();
  }
}
