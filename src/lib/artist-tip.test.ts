import test from "node:test";
import assert from "node:assert/strict";
import { parseArtistTipAmount, validateArtistTip, ARTIST_TRACK_PRICE_CENTS } from "./artist-tip";

test("zero and positive optional tips are parsed exactly in cents", () => {
  assert.equal(parseArtistTipAmount("0.00"), 0);
  assert.equal(parseArtistTipAmount("3.25"), 325);
  assert.equal(parseArtistTipAmount("1"), 100);
});
test("invalid and out-of-range tips cannot be submitted", () => {
  for (const x of ["", "-1", "0.001", "1e3", "Infinity", "9999999", " 1 "]) assert.equal(parseArtistTipAmount(x), null);
});
test("default zero must be explicitly confirmed, and minimum remains $2", () => {
  assert.equal(validateArtistTip(0, false), null);
  assert.equal(validateArtistTip(undefined, true), null);
  assert.equal(validateArtistTip(0, true), 0);
  assert.equal(ARTIST_TRACK_PRICE_CENTS + (validateArtistTip(350, true) ?? 0), 550);
});
test("server rejects fractional cents, strings, negatives, and oversized tips", () => {
  for (const x of [0.5, "0", -1, 99999999, Infinity, NaN]) assert.equal(validateArtistTip(x, true), null);
});
