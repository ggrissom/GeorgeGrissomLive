import test from "node:test";
import assert from "node:assert/strict";
import { ARTIST_RELEASE_SKU, ARTIST_RELEASE_SLUG, ARTIST_TRACK_PRICE_CENTS } from "./artist-release";

test("new single has a fixed $2 USD base price and independent SKU", () => {
  assert.equal(ARTIST_TRACK_PRICE_CENTS, 200);
  assert.equal(ARTIST_RELEASE_SKU, "track:" + ARTIST_RELEASE_SLUG);
  assert.notEqual(ARTIST_RELEASE_SLUG, "one-question");
});
