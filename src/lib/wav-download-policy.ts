type HeaderSource = Record<string, string | undefined>;

function safeWavFileName(fileName: string) {
  const firstSegment = fileName.split(/[\x00-\x1f\x7f"\\/]/)[0].trim();
  const base = firstSegment || "download";
  return base.toLowerCase().endsWith(".wav") ? base : `${base}.wav`;
}

export function wavDownloadHeaders(fileName: string, upstream: HeaderSource) {
  const safeName = safeWavFileName(fileName);
  const fallback = safeName.replace(/[‘’]/g, "'").replace(/[^\x20-\x7e]/g, "_");
  const encoded = encodeURIComponent(safeName).replace(/['()*]/g, character =>
    `%${character.charCodeAt(0).toString(16).toUpperCase()}`
  );
  const disposition = `attachment; filename="${fallback}"` +
    (fallback === safeName ? "" : `; filename*=UTF-8''${encoded}`);
  return {
    "Content-Type": "audio/wav",
    "Content-Disposition": disposition,
    "Cache-Control": "private, no-store, max-age=0",
    "X-Content-Type-Options": "nosniff",
    ...(upstream["accept-ranges"] ? { "Accept-Ranges": upstream["accept-ranges"] } : {}),
    ...(upstream["content-range"] ? { "Content-Range": upstream["content-range"] } : {}),
    ...(upstream["content-length"] ? { "Content-Length": upstream["content-length"] } : {})
  };
}
