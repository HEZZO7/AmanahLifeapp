-- Apply only to the isolated Stripe Sandbox fulfillment project.
create table public.stripe_sandbox_desert_gold_orders (
  checkout_session_id text primary key check (checkout_session_id ~ '^cs_test_[a-zA-Z0-9_]+$'),
  payment_intent_id text not null unique check (payment_intent_id ~ '^pi_[a-zA-Z0-9_]+$'),
  token uuid not null unique,
  email_payload jsonb not null,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);

alter table public.stripe_sandbox_desert_gold_orders enable row level security;
revoke all on table public.stripe_sandbox_desert_gold_orders from public, anon, authenticated;
grant select, insert, update (sent_at) on table public.stripe_sandbox_desert_gold_orders to service_role;

insert into storage.buckets (id, name, public)
values ('stripe-sandbox-fulfillment', 'stripe-sandbox-fulfillment', false);
