import { PrismaClient, type Prisma } from "@prisma/client";
import { get, put } from "@vercel/blob";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import Stripe from "stripe";
import { artistReleaseConfig } from "../src/lib/artist-release-config";
import { ARTIST_RELEASE_TITLE, ARTIST_TRACK_PRICE_CENTS } from "../src/lib/artist-tip";
import { streamPrivateDriveAudio } from "../src/lib/audio-storage";

const prisma = new PrismaClient();
function sha256(bytes: Buffer) { return createHash("sha256").update(bytes).digest("hex"); }
function requireEnv(key: string) {
  const value = process.env[key];
  if (!value) throw new Error("Missing " + key);
  return value;
}
function jsonObject(value: Prisma.JsonValue | null): Prisma.InputJsonObject {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Prisma.InputJsonObject : {};
}

async function verifiedBlob(pathname: string, contentType: string, localEnv: string, driveEnv: string, hashEnv: string) {
  const expected = requireEnv(hashEnv).toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(expected)) throw new Error("Invalid expected SHA-256 for " + pathname);
  let blob = await get(pathname, { access: "private", useCache: false });
  if (!blob) {
    const local = process.env[localEnv];
    const bytes = local ? await readFile(local) : Buffer.from(await (await streamPrivateDriveAudio(requireEnv(driveEnv))).arrayBuffer());
    if (sha256(bytes) !== expected) throw new Error("Source checksum mismatch: " + pathname);
    await put(pathname, bytes, { access: "private", addRandomSuffix: false, contentType });
    blob = await get(pathname, { access: "private", useCache: false });
  }
  if (!blob || blob.statusCode !== 200 || sha256(Buffer.from(await new Response(blob.stream).arrayBuffer())) !== expected) {
    throw new Error("Private Blob verification failed: " + pathname);
  }
  console.log("Verified private asset:", pathname);
}

async function main() {
  const release = artistReleaseConfig();
  if (!release.enabled || process.env.ONE_QUESTION_PREVIEW_APPROVED !== "true") {
    throw new Error("Release disabled or second-verse preview not approved.");
  }
  if (!["true", "false"].includes(process.env.ONE_QUESTION_AUTOMATIC_TAX || "")) {
    throw new Error("Confirm applicable Stripe tax configuration before activation.");
  }
  const stripe = new Stripe(requireEnv("STRIPE_SECRET_KEY"));
  const price = await stripe.prices.retrieve(release.priceId);
  const priceProductId = typeof price.product === "string" ? price.product : price.product.id;
  if (!price.active || price.type !== "one_time" || price.unit_amount !== ARTIST_TRACK_PRICE_CENTS ||
      price.currency !== "usd" || priceProductId !== release.productId) {
    throw new Error("Stripe base price is not the approved $2 USD one-time track price.");
  }
  const [trackProduct, tipProduct] = await Promise.all([stripe.products.retrieve(release.productId), stripe.products.retrieve(release.tipProductId)]);
  if (!("active" in trackProduct && trackProduct.active) || !("active" in tipProduct && tipProduct.active)) {
    throw new Error("Stripe track or tip product is inactive.");
  }
  await verifiedBlob(release.wavBlobPathname, "audio/wav", "ONE_QUESTION_WAV_LOCAL_FILE", "ONE_QUESTION_WAV_DRIVE_FILE_ID", "ONE_QUESTION_WAV_SHA256");
  await verifiedBlob(release.playerBlobPathname, "audio/mpeg", "ONE_QUESTION_PREVIEW_LOCAL_FILE", "ONE_QUESTION_PREVIEW_DRIVE_FILE_ID", "ONE_QUESTION_PREVIEW_SHA256");
  await prisma.$transaction(async tx => {
    const existing = await tx.song.findUnique({ where: { slug: release.slug } });
    const data = {
      title: ARTIST_RELEASE_TITLE,
      artist: "George Grissom",
      album: "SINGLE",
      durationSeconds: 247.96,
      previewUrl: "/api/public-audio/" + release.slug,
      audioUrl: null,
      audioPath: null,
      downloadPriceCents: ARTIST_TRACK_PRICE_CENTS,
      minTipCents: 0,
      publicShortlist: true,
      paidCatalog: false,
      isPublic: true,
      sourceLinks: {
        ...jsonObject(existing?.sourceLinks ?? null),
        catalogSeed: true,
        hostedFileName: "One Question (I’ll Allow It).mp3",
        publicPlayerSeasons: ["From the Setlist", "A Taste For Crow"],
        publicPlayerConfigVersion: 2,
        publicPlayerDefault: true,
        artworkUrl: "/images/binary-star-space.webp",
        releaseYear: 2026,
        previewMp3DriveFileId: process.env.ONE_QUESTION_PREVIEW_DRIVE_FILE_ID || "",
        fullMp3DriveFileId: process.env.ONE_QUESTION_FULL_MP3_DRIVE_FILE_ID || "",
        stripeProductId: release.productId,
        stripePriceId: release.priceId
      }
    };
    const song = await tx.song.upsert({ where: { slug: release.slug }, create: { slug: release.slug, ...data }, update: data });
    const others = await tx.song.findMany({ where: { id: { not: song.id } }, select: { id: true, sourceLinks: true } });
    for (const other of others) {
      const links = jsonObject(other.sourceLinks);
      if (links.publicPlayerDefault === true) {
        await tx.song.update({ where: { id: other.id }, data: { sourceLinks: { ...links, publicPlayerDefault: false } } });
      }
    }
  });
  console.log("Release catalog and default updated.");
}

main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
