export const ARTIST_RELEASE_SLUG = "one-question-ill-allow-it";
export const ARTIST_RELEASE_SKU = "track:one-question-ill-allow-it";
export const ARTIST_RELEASE_TITLE = "One Question (I’ll Allow It)";
export const ARTIST_TRACK_PRICE_CENTS = 200;
// Stripe USD payment amounts have at most eight digits in minor units.
export const MAX_ARTIST_TIP_CENTS = 99_999_999 - ARTIST_TRACK_PRICE_CENTS;

export function parseArtistTipAmount(value: string): number | null {
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(cents) && cents >= 0 && cents <= MAX_ARTIST_TIP_CENTS ? cents : null;
}

export function validateArtistTip(cents: unknown, confirmed: unknown): number | null {
  return confirmed === true && typeof cents === "number" && Number.isSafeInteger(cents) && cents >= 0 && cents <= MAX_ARTIST_TIP_CENTS ? cents : null;
}
