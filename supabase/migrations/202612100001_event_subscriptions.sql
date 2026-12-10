begin;
create table if not exists public.trix_event_subscriptions (
  id uuid primary key,
  email text not null check (email = lower(btrim(email)) and length(email) <= 254),
  event_id text not null,
  event_name text not null,
  status text not null check (status in ('pending','active','notified')),
  created_at timestamptz not null,
  confirmed_at timestamptz,
  notified_at timestamptz,
  expires_at timestamptz not null,
  confirmation_hash text not null unique check (confirmation_hash ~ '^[0-9a-f]{64}$'),
  confirmation_expires_at timestamptz not null,
  unsubscribe_hash text not null unique check (unsubscribe_hash ~ '^[0-9a-f]{64}$'),
  unsubscribe_token text not null,
  email_event_hash text not null unique check (email_event_hash ~ '^[0-9a-f]{64}$'),
  consent_version text not null default 'events-v1',
  source text not null default 'website',
  preferences jsonb not null default '{}'::jsonb check (jsonb_typeof(preferences) = 'object'),
  unique (email, event_id)
);
create index if not exists trix_event_subscriptions_active on public.trix_event_subscriptions(id) where status = 'active';
create index if not exists trix_event_subscriptions_expiry on public.trix_event_subscriptions(expires_at);
alter table public.trix_event_subscriptions enable row level security;
-- Only the server credential may access personal data. No browser role gets a
-- read/write policy or table grant, including signed-in visitors/organisers.
revoke all on table public.trix_event_subscriptions from public, anon, authenticated;
grant select, insert, update, delete on table public.trix_event_subscriptions to service_role;
comment on table public.trix_event_subscriptions is 'Private 3C Trix subscriptions. Newsletter event_id is __newsletter; other IDs are one-off date alerts. Not a public event catalogue.';
comment on column public.trix_event_subscriptions.confirmed_at is 'NULL for imported legacy records where exact confirmation time was not recorded. Do not invent a timestamp.';
comment on column public.trix_event_subscriptions.unsubscribe_token is 'Server-only bearer token retained so existing individual unsubscribe links remain valid.';
create table if not exists public.trix_subscription_migrations (
  id text primary key,
  source_digest text not null check (source_digest ~ '^[0-9a-f]{64}$'),
  records integer not null check (records >= 0),
  started_at timestamptz not null default now(),
  completed_at timestamptz
);
alter table public.trix_subscription_migrations enable row level security;
revoke all on table public.trix_subscription_migrations from public, anon, authenticated;
grant select, insert, update on table public.trix_subscription_migrations to service_role;
comment on table public.trix_subscription_migrations is 'One-shot migration guard. Never replay a completed KV snapshot: it could restore people who subsequently unsubscribed.';
commit;
