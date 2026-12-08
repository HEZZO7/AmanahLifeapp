# AmanahLife Netlify fulfillment sandbox

## Five-planner staging

The existing Gold webhook, order store and download routes stay compatible
with previously issued links. The new handler selects each planner by its
Payment Link, then verifies the exact Stripe product, price, base USD amount
and quantity. The original Gold-only Sandbox remains the default.

For the separate migration Sandbox branch, set `STRIPE_SANDBOX_CATALOG=migration`
and add `STRIPE_SANDBOX_<PLANNER>_PAYMENT_LINK_ID`. Use the migration account
`acct_1UiTgUPUjypCRR07` for the restricted API key and webhook, with an approved
test recipient. The `<PLANNER>` suffixes are `DESERT_GOLD`, `ROYAL_GREEN`,
`ROYAL_NAVY`, `CLEAN_WHITE` and `COMPLETE_COLLECTION`. Keep this branch's origin
and credentials separate from the existing Gold Sandbox deployment.

Live enrollment uses `STRIPE_LIVE_<PLANNER>_PAYMENT_LINK_ID`. Configure a link
only with its matching existing price in Stripe Managed Payments. Put each
verified M00138 archive into the matching environment's existing private
archive store under `<archiveSha256>/<zero-based index>`. Neither the ZIP
nor any chunks belong in the publish directory or repository.
`planner-archives.mjs` contains the exact binary sizes and SHA-256 checksums.
`?product=royal-green` (or another planner slug) on the existing `/healthz`
route checks enrollment and the presence of its private chunks. The ZIP route
checks the actual chunk contents against their checksum on each fetch.

Before switching any public link, verify a Sandbox checkout for each offer,
that its email links to the correct ZIP, and that a Stripe redelivery does not
send another message. Test Complete Collection on actual iOS Safari and Android
Chrome. Keep app subscriptions, historic Lemon Squeezy orders and old purchase
entitlements on their current paths.

The public storefront's five purchase buttons led to the matching Lemon Squeezy
checkouts in the December 4 audit. The public staging storefront has a purchase
guard. This directory deploys a separate, unpublished Stripe Sandbox preview.

## Deployment checkpoint

- Netlify draft `6b13d00a38399fcd0303ec17` is ready on branch
  `stripe-fulfillment` with no publish timestamp. Public storefront deploys
  stayed the same.
- Stripe Sandbox destination `we_1UjEdWJXZRnsRgvRmqWFO6s5` is enabled. HTTPS
  health returned 200, unsigned POST returned 400, and an unknown download
  returned 404. A correctly signed probe for an expired, unpaid Desert Gold
  session returned 200 with `Ignored`.
- All 29 local tests passed. The 25,104,688-byte archive was reconstructed from
  six private Netlify Blobs chunks and matched the approved SHA-256.
- A successful Sandbox checkout, one delivery email, and opening the downloaded
  ZIP still need verification. See [Master-Handover.md](Master-Handover.md).

## Local verification

From the repository root, run `npm ci --prefix netlify-sandbox` and
`npm test --prefix netlify-sandbox` with Node 22 or later. The automated tests use
simulated Stripe, email and storage.

## Hosted acceptance

1. Link Netlify CLI to the existing `tiny-pothos-02385e` test site. Confirm the
   target site ID is `dd6dac5b-eeec-4328-ae65-0e806fcb5d32`. Never link or deploy
   the site's public production counterpart. The function refuses published
   deploys, other sites, and live Stripe keys.
2. In this directory, use
   `node prepare-archive.mjs <approved-zip-path> <new-private-output-directory>`.
   It verifies the exact archive SHA-256
   `532d64970a5f7c4fc5d0af9304426084f7fe48f2f861642b604be811352c14ee`
   and writes six files named `0` through `5`. From the linked test site, upload
   each via `netlify blobs:set amanahlife-desert-gold-sandbox-archive <sha256>/<index> --input <chunk-file>`.
   Use the default Blobs region for the upload and the function. Never include
   the paid archive or its chunks in a public deploy.
3. Set the following Functions runtime values in Netlify's private configuration
   scoped to `branch:stripe-fulfillment`. Use a verified sending domain with link
   tracking disabled for the test and one controlled recipient.
   - `STRIPE_SANDBOX_FULFILLMENT_ENABLED=true`
   - `STRIPE_SANDBOX_NETLIFY_ORIGIN=https://stripe-fulfillment--tiny-pothos-02385e.netlify.app`
   - `STRIPE_SANDBOX_API_KEY` with Sandbox Checkout Sessions read permission
   - `STRIPE_SANDBOX_WEBHOOK_SECRET` (a temporary random `whsec_` for the first
     probe, replaced by the Sandbox destination signing secret after registration)
   - `STRIPE_SANDBOX_RESEND_API_KEY`, `STRIPE_SANDBOX_FROM_EMAIL`,
     `STRIPE_SANDBOX_RECIPIENT`
4. Deploy from this directory using
   `netlify deploy --alias stripe-fulfillment --dir public --functions functions`.
   Verify HTTPS health returns 200, unsigned POST returns 400 and a random
   download token returns 404. Only then register the POST endpoint in Stripe
   Sandbox for `checkout.session.completed` and
   `checkout.session.async_payment_succeeded`. Set the real destination signing
   secret in the same secure context and redeploy the same alias.
5. Pay only with a Sandbox payment method and the existing Desert Gold test
   price. Verify one email to the test inbox, no duplicate on event replay,
   and that clicking the email link gives a single ZIP with the approved digest.
   The link is valid for seven days. Its download page assembles six 4 MiB-or-
   smaller responses, each authorized independently and integrity-checked.
