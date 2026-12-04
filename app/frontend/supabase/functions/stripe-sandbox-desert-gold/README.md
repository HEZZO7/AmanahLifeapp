# Desert Gold fulfillment in Stripe Sandbox

The webhook is pinned to Sandbox catalog product `amanahlife_rc074_gold` and price
`price_1Ud7rTJXZRnsRgvRaFfiSoBC`, verified against the connected AmanahLife Sandbox.
It fulfills one full-price Desert Gold item for a configured test buyer. Stripe's
paid Checkout Session verifies the payment, and the USD catalog price verifies
the amount. Tax and Adaptive Pricing may change what the buyer sees at Checkout.

The existing billing webhooks grant app subscriptions. The digital-download
implementation uses private Supabase Storage and Resend's API idempotency.
A durable order record stores one link per Checkout Session and PaymentIntent.
The email link is valid for seven days from reservation and resolves to a 60-second
Storage URL. A completed delivery is skipped when Stripe retries. Resend deduplicates
overlapping sends and retries after an uncertain response. A pending delivery older
than 23 hours is held for manual reconciliation before any additional send.

## Local verification

Run from the repository root using Node.js 24.

```bash
node --test app/frontend/supabase/functions/stripe-sandbox-desert-gold/handler.test.ts
```

The tests use synthetic signatures and a simulated Stripe API, database, Storage,
and mail provider. They do not make outbound requests.

## Hosted acceptance for an isolated project

1. Use an authorized, isolated Supabase test project. Apply only
   `sandbox-schema.sql` there as a database administrator. Upload the verified
   Desert Gold customer ZIP to the private bucket `stripe-sandbox-fulfillment`
   at `AmanahLife-Desert-Gold.zip`. The M00138 release record gives the expected
   SHA-256 as `532d64970a5f7c4fc5d0af9304426084f7fe48f2f861642b604be811352c14ee`.
   Verify the local archive against that reference before upload and confirm
   the bucket grants no public or unauthenticated read access.
2. Use the project's secure environment settings to configure
   `STRIPE_SANDBOX_FULFILLMENT_ENABLED=true`,
   `STRIPE_SANDBOX_SUPABASE_ORIGIN` (its HTTPS API base URL),
   `STRIPE_SANDBOX_API_KEY` (Sandbox Checkout Sessions read permission),
   `STRIPE_SANDBOX_RESEND_API_KEY` (send-only),
   `STRIPE_SANDBOX_FROM_EMAIL` (verified test sender),
   and `STRIPE_SANDBOX_RECIPIENT` (one controlled test mailbox).
   Disable click tracking for the test sender's domain to preserve the private
   link. Use a temporary random `whsec_` value for the pre-registration probe.
   Supabase supplies its URL and service-role key at runtime.
3. Deploy `index.ts` and `handler.ts` as `stripe-sandbox-desert-gold`. Disable
   gateway JWT verification for this function so Stripe can use its own
   signature. The download route uses an opaque token.
4. Over HTTPS with normal certificate validation, verify
   `GET /functions/v1/stripe-sandbox-desert-gold/healthz` returns 200 and
   an unsigned `POST /functions/v1/stripe-sandbox-desert-gold` returns 400.
   Verify a random download token returns 404. This verifies the route, TLS,
   and unsigned request rejection.
5. After the probes pass, register the POST URL as a **Sandbox** destination
   for snapshot events `checkout.session.completed` and
   `checkout.session.async_payment_succeeded` from this account. Replace the
   temporary secret with the destination signing secret in the secure settings.
   Any key or secret rotation should preserve the provider account and
   existing outbox records.
6. Verify that a signed Sandbox event for an eligible paid Checkout reaches the
   endpoint. Confirm the configured inbox receives one email, the link downloads
   the expected archive, and redelivery leaves one database row and one email.
   Confirm that no file can be downloaded through the public Storage URL.
