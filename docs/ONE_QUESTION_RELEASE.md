# One Question (I’ll Allow It) — release activation

Status: staged only. Fixed $2 USD purchase, no extra artist support, tip prompt, donation or merch incentive. Do not publish until asset, tax, build and checkout verification are complete.

- Preserve the existing One Question track. New slug: one-question-ill-allow-it.
- New full-resolution WAV is 48 kHz stereo, 247.96 seconds; player uses a separate 30-second, 192 kbps teaser. Archive full MP3 at 320 kbps. Preserve Binary Star artwork.
- Replace the earlier draft teaser containing six spoken support prompts with a clean music-only teaser. Confirm second-verse cue; earlier 94.5-second cue was not verified.
- Single server-owned $2 USD one-time Stripe price. One click on the existing buy control opens Stripe Checkout; no additional amount or confirmation.
- Default player activation and 50% autoplay fallback remain unchanged. No paid audio bytes, credentials or private source IDs in public code.

## Configuration and activation

1. Verify the $2 USD one-time Stripe product and price and applicable tax handling. Use a sandbox to test.
2. Configure ONE_QUESTION_STRIPE_PRODUCT_ID, ONE_QUESTION_STRIPE_PRICE_ID, ONE_QUESTION_AUTOMATIC_TAX and existing server-only Stripe/DB/private Blob credentials in Vercel.
3. Configure private ONE_QUESTION_WAV_DRIVE_FILE_ID, ONE_QUESTION_PREVIEW_DRIVE_FILE_ID, ONE_QUESTION_FULL_MP3_DRIVE_FILE_ID or local source paths. Set ONE_QUESTION_WAV_SHA256 and ONE_QUESTION_PREVIEW_SHA256 to verified hashes. Activation uploads and verifies private Blob assets. Do not expose paid audio or full MP3 publicly.
4. Set ONE_QUESTION_PREVIEW_APPROVED=true only after verifying the clean teaser; enable ONE_QUESTION_ILL_ALLOW_IT_LIVE only for tested activation. Back up DB before running npx tsx prisma/activate-one-question-release.ts. No destructive reseed.
5. Test preview playback, autoplay fallback, fixed $2 subtotal and applicable tax, paid/canceled webhook, unauthorized WAV rejection, authorized WAV checksum and previous version/other tracks unchanged. Verify production deployment after checks.

## Validation

Full repository build, browser integration, Stripe sandbox, verified clean teaser and production deployment remain outstanding.
