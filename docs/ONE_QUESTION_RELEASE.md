# One Question (I’ll Allow It) — release activation

Status: staged only; do not merge/publish until Stripe tax policy, preview cue, private storage and end-to-end test are confirmed.

- Preserve the existing One Question track; new slug: one-question-ill-allow-it.
- New full-resolution WAV is 48 kHz stereo, 247.96 seconds; public player uses the separate 30-second, 192 kbps teaser. Archive full MP3 at 320 kbps. Reuse existing /images/binary-star-space.webp on the music section.
- Draft teaser has six spoken "Do you support this artist?" prompts, five seconds apart. Draft cue is 94.5 seconds; lyric transcription returned no words and the cue is not verified. Confirm before release.
- Track is $2 USD plus an explicitly confirmed voluntary artist tip. $0 is valid and defaulted but requires confirmation. Stripe Checkout uses the server-owned price and an optional additional tip line item. The webhook verifies payment before granting the protected WAV.
- Default player is set by the activation script; existing other default flags are cleared, allowing later changes through Admin. On load attempt playback at 0.5 volume, with an explicit Play button if browser autoplay is blocked.
- No paid audio bytes, credentials, or private Drive IDs belong in this public repository.

## Configuration and activation

1. Confirm tax policy for the digital download and voluntary tip, create a $2 USD one-time Stripe product/price and a separate reusable artist-tip product, and configure the appropriate tax handling. Use a sandbox for checkout tests before live activation.
2. In Vercel, set server-side ONE_QUESTION_STRIPE_PRODUCT_ID, ONE_QUESTION_STRIPE_PRICE_ID, ARTIST_TIP_STRIPE_PRODUCT_ID, ONE_QUESTION_AUTOMATIC_TAX (true/false as confirmed), and existing Stripe/DB/private Blob credentials. Do not enable the release until these are verified.
3. Set private ONE_QUESTION_WAV_DRIVE_FILE_ID, ONE_QUESTION_PREVIEW_DRIVE_FILE_ID, ONE_QUESTION_FULL_MP3_DRIVE_FILE_ID or local file paths for the CLI. Grant only the existing service account the necessary private source access if needed. Set ONE_QUESTION_WAV_SHA256 and ONE_QUESTION_PREVIEW_SHA256 to verified source hashes; the draft preview is not approved. The activation script uploads missing WAV and teaser to private Vercel Blob and verifies their SHA-256. Never publish the paid WAV or full MP3 via a public URL.
4. Verify the preview starts at verse two and then set ONE_QUESTION_PREVIEW_APPROVED=true. Set ONE_QUESTION_ILL_ALLOW_IT_LIVE=true for activation only after testing. Back up the database before running `npx tsx prisma/activate-one-question-release.ts` in the approved environment; the script writes the catalog and default only after validating the Stripe price and both Blob assets. No destructive reseed.
5. Verify on deployed preview/staging: play/pause, blocked autoplay fallback, 50% volume where supported, zero and positive tip flows, $2 minimum server-side, correct Stripe total/metadata, canceled and paid webhook outcomes, unauthorized WAV access rejected, authorized download exact checksum, previous version and other songs unchanged. Then verify production deployment and URL.
6. Merch promotion copy includes an availability/details caveat; define actual merch eligibility and fulfillment before promising a bonus.

## Validation so far

Local RED/GREEN tests of the isolated tip parser and validator passed all four cases after implementation. Full repository build, browser integration, Stripe sandbox and production verification remain outstanding. The Vercel connector returned 404 on project lookup and 403 on deployment listing; no production access or deployment confirmed.
