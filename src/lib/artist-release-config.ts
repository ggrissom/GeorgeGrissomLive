import { ARTIST_RELEASE_SKU, ARTIST_RELEASE_SLUG } from "./artist-tip";

export function artistReleaseConfig() {
  const productId = process.env.ONE_QUESTION_STRIPE_PRODUCT_ID || "";
  const priceId = process.env.ONE_QUESTION_STRIPE_PRICE_ID || "";
  const tipProductId = process.env.ARTIST_TIP_STRIPE_PRODUCT_ID || "";
  const wavDriveFileId = process.env.ONE_QUESTION_WAV_DRIVE_FILE_ID || "";
  return {
    sku: ARTIST_RELEASE_SKU,
    slug: ARTIST_RELEASE_SLUG,
    productId, priceId, tipProductId, wavDriveFileId,
    enabled: process.env.ONE_QUESTION_ILL_ALLOW_IT_LIVE === "true"
      && /^prod_/.test(productId) && /^price_/.test(priceId) && /^prod_/.test(tipProductId)
      && Boolean(process.env.STRIPE_SECRET_KEY),
    automaticTax: process.env.ONE_QUESTION_AUTOMATIC_TAX === "true",
    wavBlobPathname: "paid-audio/one-question-ill-allow-it.wav",
    playerBlobPathname: "player-audio/one-question-ill-allow-it.mp3"
  };
}
