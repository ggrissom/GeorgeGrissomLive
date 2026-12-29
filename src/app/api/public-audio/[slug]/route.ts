import { NextResponse } from "next/server";
import { request as httpsRequest } from "node:https";
import { Readable } from "node:stream";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/db";
import { hostedTrackUrl, publicTrackForSlug } from "@/lib/public-track-catalog";
import { isGoogleDriveAudioConfigured, readAudioFile } from "@/lib/audio-storage";
import { streamPlayerAudio } from "@/lib/player-audio-storage";

export const runtime = "nodejs";

const NAMECHEAP_HOST = "georgegrissom.com";
const NAMECHEAP_ORIGIN_IPS = process.env.NAMECHEAP_AUDIO_ORIGIN_IP
  ? [process.env.NAMECHEAP_AUDIO_ORIGIN_IP]
  : ["198.54.116.169", "198.54.114.169"];

function sourceLinksObject(value: unknown) {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function namecheapOriginResponse(
  ip: string,
  fileName: string,
  range: string | null
): Promise<Response | null> {
  return new Promise((resolve) => {
    const path = `/mp3/${encodeURIComponent(fileName)}`;

    const req = httpsRequest(
      {
        hostname: ip,
        port: 443,
        method: "GET",
        path,
        servername: NAMECHEAP_HOST,
        headers: {
          Host: NAMECHEAP_HOST,
          ...(range ? { Range: range } : {})
        },
        timeout: 6000
      },
      (res) => {
        const status = res.statusCode || 502;

        if (status !== 200 && status !== 206) {
          res.resume();
          resolve(null);
          return;
        }

        const headers = new Headers({
          "Content-Type": String(res.headers["content-type"] || "audio/mpeg"),
          "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
          "Accept-Ranges": String(res.headers["accept-ranges"] || "bytes"),
          "X-Content-Type-Options": "nosniff"
        });

        for (const name of ["content-length", "content-range", "etag", "last-modified"]) {
          const value = res.headers[name];
          if (typeof value === "string") headers.set(name, value);
        }

        resolve(
          new Response(Readable.toWeb(res) as ReadableStream, {
            status,
            headers
          })
        );
      }
    );

    req.on("timeout", () => req.destroy(new Error("Namecheap audio origin timeout")));
    req.on("error", () => resolve(null));
    req.end();
  });
}

async function readNamecheapHostedFile(fileName: string, range: string | null) {
  for (const ip of NAMECHEAP_ORIGIN_IPS) {
    const response = await namecheapOriginResponse(ip, fileName, range);
    if (response) return response;
  }
  return null;
}


const chunkCache = new Map<string, Buffer>();

async function readChunkedAudio(slug: string, range: string | null): Promise<Response | null> {
  try {
    const cached = chunkCache.get(slug);
    if (cached) {
      const headers = new Headers({
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
        "Accept-Ranges": "bytes",
        "X-Content-Type-Options": "nosniff"
      });
      const match = range ? /bytes=(\d+)-(\d*)/.exec(range) : null;
      if (match) {
        const start = Number(match[1]);
        const end = match[2] ? Math.min(Number(match[2]), cached.length - 1) : cached.length - 1;
        if (start >= cached.length) return new Response(null, { status: 416, headers });
        const slice = cached.subarray(start, end + 1);
        headers.set("Content-Range", `bytes ${start}-${end}/${cached.length}`);
        headers.set("Content-Length", String(slice.length));
        return new Response(slice, { status: 206, headers });
      }
      headers.set("Content-Length", String(cached.length));
      return new Response(cached, { status: 200, headers });
    }
    const parts: string[] = [];
    for (let i = 0; i < 16; i += 1) {
      const file = path.join(process.cwd(), "private", "audio", "chunks", slug, `part-${String(i).padStart(2, "0")}.txt`);
      try {
        parts.push(await readFile(file, "utf8"));
      } catch {
        break;
      }
    }
    if (!parts.length) return null;
    const body = Buffer.from(parts.join(""), "base64");
    chunkCache.set(slug, body);
    const match = range ? /bytes=(\d+)-(\d*)/.exec(range) : null;
    const headers = new Headers({
      "Content-Type": "audio/mpeg",
      "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
      "Accept-Ranges": "bytes",
      "X-Content-Type-Options": "nosniff"
    });
    if (match) {
      const start = Number(match[1]);
      const end = match[2] ? Math.min(Number(match[2]), body.length - 1) : body.length - 1;
      if (start >= body.length) return new Response(null, { status: 416, headers });
      const slice = body.subarray(start, end + 1);
      headers.set("Content-Range", `bytes ${start}-${end}/${body.length}`);
      headers.set("Content-Length", String(slice.length));
      return new Response(slice, { status: 206, headers });
    }
    headers.set("Content-Length", String(body.length));
    return new Response(body, { status: 200, headers });
  } catch (error) {
    console.error("Chunked player audio failed", { slug, error });
    return null;
  }
}

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug: key } = await params;

  const song = await prisma.song.findFirst({
    where: {
      isPublic: true,
      publicShortlist: true,
      OR: [
        { id: key },
        { slug: key },
        { slug: key === "and-another-thing" ? "and-another-thing-screams" : key }
      ]
    }
  });

  if (!song) return NextResponse.json({ error: "Track not found" }, { status: 404 });

  const links = sourceLinksObject(song.sourceLinks);
  const seeded = song.slug ? publicTrackForSlug(song.slug) : null;


  const hostedFileName =
    (typeof links.hostedFileName === "string" && links.hostedFileName) ||
    seeded?.hostedFileName ||
    null;

  // The admin catalog displays a full hosted URL for convenience. That derived
  // URL must not bypass the working server-side MP3 proxy. Only truly custom
  // direct URLs should redirect away from this route.
  if (song.audioUrl) {
    try {
      const directUrl = new URL(song.audioUrl, request.url);
      const derivedHostedUrl = hostedFileName ? hostedTrackUrl(hostedFileName) : null;
      const isDerivedHostedUrl = derivedHostedUrl
        ? directUrl.toString() === new URL(derivedHostedUrl, request.url).toString()
        : false;
      const isKnownHostedAudio =
        directUrl.hostname === "assets.georgegrissom.com" ||
        (directUrl.hostname === "georgegrissom.com" && directUrl.pathname.startsWith("/mp3/"));

      if (
        (directUrl.protocol === "http:" || directUrl.protocol === "https:") &&
        !isDerivedHostedUrl &&
        !isKnownHostedAudio
      ) {
        return Response.redirect(directUrl, 307);
      }
    } catch {
      // Fall through to hosted filename / Drive sources.
    }
  }

  const blobSlug =
    seeded?.hostedFileName ? seeded.slug
    : links.playerAudioBlob === true && song.slug ? song.slug
    : null;
  if (blobSlug) {
    if (seeded?.hostedFileName) {
      const chunked = await readChunkedAudio(seeded.slug, request.headers.get("range"));
      if (chunked) return chunked;
    }
    try {
      const blobAudio = await streamPlayerAudio(blobSlug, request.headers.get("range"));
      if (blobAudio.status === 200 || blobAudio.status === 206) return blobAudio;
    } catch (error) {
      console.error("Vercel player audio failed", { slug: blobSlug, error });
    }
  }

  if (hostedFileName) {
    const hosted = await readNamecheapHostedFile(
      hostedFileName,
      request.headers.get("range")
    );
    if (hosted) return hosted;
  }

  const driveFileId =
    (typeof links.fullMp3DriveFileId === "string" && links.fullMp3DriveFileId) ||
    (typeof links.driveFileId === "string" && links.driveFileId) ||
    seeded?.fileId ||
    null;

  try {
    if (driveFileId && !isGoogleDriveAudioConfigured()) {
      const direct = new URL("https://drive.usercontent.google.com/download");
      direct.searchParams.set("id", driveFileId);
      direct.searchParams.set("export", "download");
      direct.searchParams.set("confirm", "t");
      return Response.redirect(direct, 307);
    }

    if (driveFileId || song.audioPath) {
      const file = await readAudioFile(
        {
          driveFileId,
          localPath: song.audioPath
        },
        request.headers.get("range")
      );

      return new Response(file.body, {
        status: file.status,
        headers: {
          ...file.headers,
          "Content-Type": "audio/mpeg",
          "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
          "X-Content-Type-Options": "nosniff"
        }
      });
    }


    return NextResponse.json({ error: "Audio source not configured" }, { status: 404 });
  } catch (error) {
    console.error("Public audio stream failed", { key, songId: song.id, error });
    return NextResponse.json({ error: "Audio temporarily unavailable" }, { status: 503 });
  }
}
