# AmanahLife Netlify fulfillment sandbox

The public storefront's five purchase buttons led to the matching Lemon Squeezy
checkouts in the December 4 audit. The public staging storefront has a purchase
guard. This directory deploys a separate, unpublished Stripe Sandbox preview.

## Deployment checkpoint

- Netlify draft deploy `6b12ef1b72ecac8bc9da0657` is ready at
  https://stripe-fulfillment--tiny-pothos-02385e.netlify.app on branch
  `stripe-fulfillment`. Netlify reported no publish timestamp. The published
  deploy IDs for both public storefronts stayed the same.
- The landing page and download interface returned 200 over HTTPS. The ZIP
  filename returned 404 on the public path. The unconfigured health and webhook
  routes returned 503. No Stripe destination was registered.
- The approved 25,104,688-byte Desert Gold archive was uploaded in six chunks to
  the test site's private Netlify Blobs store. All six were downloaded through
  authenticated CLI, matched their local source bytes and reconstructed the
  approved SHA-256 shown below. The archive remains outside Git and the publish
  directory.
- All 29 local automated tests passed. Hosted acceptance still requires Stripe
  Sandbox read access, a controlled email sender and recipient, the Sandbox
  signing secret, and a test checkout followed by opening and verifying the ZIP.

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
