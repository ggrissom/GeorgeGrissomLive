// Resolve the Stripe secret key, preferring a valid live key.
//
// The live key was saved in Vercel as `Stripe_Secret_Key` (mixed case,
// production only) while the legacy all-caps `STRIPE_SECRET_KEY` still holds
// an invalid test key, and sensitive env vars cannot be renamed. Prefer a
// live key from either name; otherwise fall back to whatever is configured
// (test-mode/local behavior unchanged). Never log the returned value.
export function stripeSecretKey(): string | undefined {
  const mixedCase = process.env.Stripe_Secret_Key;
  if (mixedCase && mixedCase.startsWith("sk_live_")) return mixedCase;
  const allCaps = process.env.STRIPE_SECRET_KEY;
  if (allCaps && allCaps.startsWith("sk_live_")) return allCaps;
  return allCaps || mixedCase || undefined;
}
