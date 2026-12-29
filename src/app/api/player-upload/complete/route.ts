import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { isAdminRequest } from "@/lib/auth";

export const runtime = "nodejs";

const SEASONS = ["From the Setlist", "A Taste For Crow"] as const;

// Create/update the track record after its MP3 is in private Blob storage
// at player-audio/<slug>.mp3. Playback streams via /api/public-audio/<id>.
export async function POST(request: Request) {
  if (!(await isAdminRequest())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await request.json().catch(() => ({}));
  const title = String(body.title || "").trim();
  const slug = String(body.slug || "").trim();
  if (!title || !/^[a-z0-9][a-z0-9-]*$/.test(slug)) {
    return NextResponse.json({ error: "Title and a valid slug are required." }, { status: 400 });
  }
  const seasons = (Array.isArray(body.seasons) ? body.seasons.map(String) : [])
    .filter((s: string) => (SEASONS as readonly string[]).includes(s));
  const visible = Boolean(body.publicShortlist);
  if (visible && seasons.length === 0) {
    return NextResponse.json(
      { error: "Choose From the Setlist and/or A Taste For Crow before making the song visible." },
      { status: 400 }
    );
  }
  const existing = await prisma.song.findUnique({ where: { slug } });
  const oldLinks =
    existing?.sourceLinks && typeof existing.sourceLinks === "object" && !Array.isArray(existing.sourceLinks)
      ? (existing.sourceLinks as Record<string, unknown>)
      : {};
  const sourceLinks = {
    ...oldLinks,
    publicPlayerSeasons: seasons,
    publicPlayerDefault: oldLinks.publicPlayerDefault === true,
    playerAudioBlob: true,
    uploadedFileName: String(body.fileName || "") || null
  };
  const data = {
    title,
    artist: String(body.artist || "George Grissom").trim() || "George Grissom",
    album: seasons.includes("A Taste For Crow") ? "A Taste For Crow" : seasons[0] || "Unsorted",
    audioUrl: null,
    isPublic: true,
    publicShortlist: visible,
    paidCatalog: false,
    requestable: false,
    sourceLinks
  };
  const song = await prisma.song.upsert({
    where: { slug },
    create: { slug, ...data },
    update: data
  });
  return NextResponse.json(song);
}
