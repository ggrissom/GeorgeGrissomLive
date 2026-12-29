import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/auth";

export const runtime = "nodejs";

// Direct browser -> private Vercel Blob upload token endpoint (admin only).
// Files land at player-audio/<slug>.mp3, same as existing player tracks,
// bypassing the serverless request-body size limit.
export async function POST(request: Request): Promise<NextResponse> {
  const body = (await request.json()) as HandleUploadBody;
  try {
    const jsonResponse = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        if (!(await isAdminRequest())) throw new Error("Unauthorized");
        if (!/^player-audio\/[a-z0-9][a-z0-9-]*\.mp3$/.test(pathname)) {
          throw new Error("Invalid upload path");
        }
        return {
          allowedContentTypes: ["audio/mpeg", "audio/mp3"],
          maximumSizeInBytes: 50 * 1024 * 1024,
          addRandomSuffix: false,
          allowOverwrite: true
        };
      },
      onUploadCompleted: async () => {
        // Track record is created by /api/player-upload/complete from the
        // admin UI right after the upload finishes.
      }
    });
    return NextResponse.json(jsonResponse);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Upload failed" },
      { status: 400 }
    );
  }
}
