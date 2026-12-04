# AmanahLife Netlify fulfillment sandbox

The storefront audit on December 4 found matching Lemon Squeezy checkout pages
for all five buy buttons. The public test storefront showed a purchase guard.
This package adds an unpublished fulfillment deployment to that test site.

## Deployment checkpoint — 2026-12-04

- Netlify draft deploy `6b1290462f44b2437044ecef` is ready at
  https://stripe-fulfillment--tiny-pothos-02385e.netlify.app under the
  `branch:stripe-fulfillment` configuration context.
- HTTPS landing page returned 200. Webhook health and POST returned the
  disabled 503 response. The webhook destination has not been registered.
- The published deploy IDs for the main store and test storefront were
  unchanged in the post-deploy comparison.
- The exact archived asset, `AmanahLife-Desert-Gold-CUSTOMER-ONLY-M00138.zip`
  (25,104,688 bytes), was recovered and passed the SHA-256 and ZIP integrity
  checks. It has not been transferred into R2.

## Local verification

From the repository root, run `npm ci --prefix netlify-sandbox` and
`npm test --prefix netlify-sandbox` with Node 22 or later. Stripe, email and
storage calls are simulated by the tests.

## Hosted acceptance

1. Use the separate `tiny-pothos-02385e` Netlify site and an unpublished deploy.
   Link the Netlify CLI to that site and run from `netlify-sandbox` with
   `netlify deploy --alias stripe-fulfillment --dir public --functions functions`.
   Verify the resulting deploy URL and use its origin in the runtime config.
   The function refuses the site's published deploy, other sites, and Live
   Stripe keys. The deployment only serves a test marker and webhook routes.
2. Put the approved Desert Gold archive in a **private R2 test bucket** as
   `AmanahLife-Desert-Gold.zip`. Before upload, compare the file's SHA-256 with
   `532d64970a5f7c4fc5d0af9304426084f7fe48f2f861642b604be811352c14ee`.
   Set that digest in the object's `sha256` custom metadata and set
   `Content-Type: application/zip` and
   `Content-Disposition: attachment; filename="AmanahLife-Desert-Gold.zip"`.
   Use a bucket-scoped read-only credential at runtime.
3. Set these values as Functions runtime variables for the unpublished
   branch context `branch:stripe-fulfillment` through the provider's secure settings. Keep the sender's
   email domain verified, disable link tracking for this mailbox test, and
   use one controlled test inbox.
   - `STRIPE_SANDBOX_FULFILLMENT_ENABLED=true`
   - `STRIPE_SANDBOX_NETLIFY_ORIGIN`
   - `STRIPE_SANDBOX_API_KEY` (Sandbox Checkout Sessions read permission)
   - `STRIPE_SANDBOX_WEBHOOK_SECRET` (temporary random `whsec_` value for the
     probe, replaced with the Sandbox destination signing secret after registration)
   - `STRIPE_SANDBOX_RESEND_API_KEY`, `STRIPE_SANDBOX_FROM_EMAIL`,
     `STRIPE_SANDBOX_RECIPIENT`
   - `R2_SANDBOX_ACCOUNT_ID`, `R2_SANDBOX_BUCKET`,
     `R2_SANDBOX_ACCESS_KEY_ID`, `R2_SANDBOX_SECRET_ACCESS_KEY`
4. Over HTTPS, verify `GET /stripe-sandbox-desert-gold/healthz` returns 200,
   unsigned POSTs return 400, and an unknown download token returns 404.
   Then register the POST URL in Stripe Sandbox only for the snapshot events
   `checkout.session.completed` and `checkout.session.async_payment_succeeded`.
   Put the signing secret into secure settings and redeploy the same alias.
5. Use a sandbox payment method and the existing Desert Gold purchase price.
   Confirm Stripe reaches the webhook, the controlled mailbox gets one email,
   the private link opens the approved ZIP, and repeating the event sends
   no second email. The email link lasts seven days and the underlying signed
   file URL lasts 60 seconds. See the shared fulfillment README for the
   unresolved send retry cutoff and manual reconciliation rule.
