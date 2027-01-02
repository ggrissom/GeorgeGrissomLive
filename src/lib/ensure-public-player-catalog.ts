import { prisma } from "@/lib/db";
import { PUBLIC_TRACKS } from "@/lib/public-track-catalog";

const CONFIG_VERSION = 3;

function normalizeSourceLinks(value: unknown) {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return { ...(value as Record<string, unknown>) };
  }
  if (Array.isArray(value)) return { references: value };
  return {};
}

function primaryAlbum(seasons: string[]) {
  if (seasons.includes("A Taste For Crow")) return "A Taste For Crow";
  return seasons[0] || "Unsorted";
}

async function hideLegacyDuplicateRows(seed: (typeof PUBLIC_TRACKS)[number], keepId: string, duplicateIds: string[]) {
  if (!duplicateIds.length) return;
  await prisma.song.updateMany({
    where: {
      id: { in: duplicateIds, not: keepId },
      slug: null,
      title: { in: [seed.title, ...(seed.aliases || [])] },
      publicShortlist: true
    },
    data: { publicShortlist: false }
  });
}

export async function ensurePublicPlayerCatalog() {
  // Read all catalog candidates once instead of querying each track on every page load.
  const rows = await prisma.song.findMany({ where: { OR: [
    { slug: { in: PUBLIC_TRACKS.map(seed => seed.slug) } },
    { title: { in: PUBLIC_TRACKS.flatMap(seed => [seed.title, ...(seed.aliases || [])]) } }
  ] }, orderBy: { id: "asc" } });
  for (const seed of PUBLIC_TRACKS) {
    const titles = [seed.title, ...(seed.aliases || [])];
    const bySlug = rows.find(row => row.slug === seed.slug);
    const byTitle = bySlug ? null : rows.find(row => row.slug === null && titles.includes(row.title));
    const duplicateIds = rows.filter(row => row.slug === null && row.publicShortlist && titles.includes(row.title)).map(row => row.id);

    const existing = bySlug || byTitle;
    const sourceLinks = normalizeSourceLinks(existing?.sourceLinks);
    const configuredVersion = Number(sourceLinks.publicPlayerConfigVersion || 0);
    const hasHostedFileName = Object.prototype.hasOwnProperty.call(sourceLinks, "hostedFileName");
    const hasPlayerSeasons = Array.isArray(sourceLinks.publicPlayerSeasons);
    const nextSourceLinks = {
      ...sourceLinks,
      // Seed missing delivery data, but never overwrite choices made in Admin.
      fullMp3DriveFileId: sourceLinks.fullMp3DriveFileId || seed.fileId,
      hostedFileName: configuredVersion < CONFIG_VERSION
        ? (seed.hostedFileName || null)
        : hasHostedFileName
          ? sourceLinks.hostedFileName
          : (seed.hostedFileName || null),
      publicPlayerSeasons: hasPlayerSeasons
        ? sourceLinks.publicPlayerSeasons
        : seed.seasons,
      publicPlayerConfigVersion: CONFIG_VERSION,
      // George hid One Question from the player Dec 29, 2026 while he redoes it.
      ...(seed.slug === "one-question" && !sourceLinks.oneQuestionPlayerHidden20261229
        ? { oneQuestionPlayerHidden20261229: true }
        : {}),
      // Default track for the public player.
      publicPlayerDefault: seed.slug === "nose-to-the-grindstone"
    };

    if (!existing) {
      const created = await prisma.song.create({
        data: {
          slug: seed.slug,
          title: seed.title,
          artist: seed.artist || "George Grissom",
          album: primaryAlbum(seed.seasons),
          sourceLinks: nextSourceLinks,
          requestable: true,
          publicShortlist: seed.defaultPublic,
          paidCatalog: false,
          isPublic: true
        }
      });
      await hideLegacyDuplicateRows(seed, created.id, duplicateIds);
      continue;
    }

    const needsSourceUpdate =
      sourceLinks.fullMp3DriveFileId !== nextSourceLinks.fullMp3DriveFileId ||
      sourceLinks.hostedFileName !== nextSourceLinks.hostedFileName ||
      JSON.stringify(sourceLinks.publicPlayerSeasons) !== JSON.stringify(nextSourceLinks.publicPlayerSeasons) ||
      sourceLinks.publicPlayerDefault !== nextSourceLinks.publicPlayerDefault ||
      sourceLinks.oneQuestionPlayerHidden20261229 !== nextSourceLinks.oneQuestionPlayerHidden20261229 ||
      configuredVersion < CONFIG_VERSION;

    if (configuredVersion >= CONFIG_VERSION && !needsSourceUpdate) {
      await hideLegacyDuplicateRows(seed, existing.id, duplicateIds);
      continue;
    }

    const data: any = {
      sourceLinks: nextSourceLinks
    };

    if (!existing.slug) data.slug = seed.slug;

    if (seed.slug === "one-question" && !sourceLinks.oneQuestionPlayerHidden20261229) {
      // One-time hide; Admin can re-shortlist it later without a code change.
      data.publicShortlist = false;
    }

    if (configuredVersion < CONFIG_VERSION) {
      data.title = seed.title;
      data.artist = seed.artist || existing.artist || "George Grissom";
      data.album = primaryAlbum(seed.seasons);
      data.publicShortlist = seed.defaultPublic;
      data.isPublic = true;
      data.paidCatalog = false;
    }

    await prisma.song.update({
      where: { id: existing.id },
      data
    });
    await hideLegacyDuplicateRows(seed, existing.id, duplicateIds);
  }
}
