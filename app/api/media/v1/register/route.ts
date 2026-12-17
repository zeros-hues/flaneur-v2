import { getMediaHandlers, mediaUnavailableResponse } from "@/lib/media/runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  try {
    return await getMediaHandlers().register(request);
  } catch {
    return mediaUnavailableResponse();
  }
}
