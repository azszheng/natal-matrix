-- Cosmic Callout: temporary multiplayer rooms.
--
-- One row per room. `state` holds the whole room, including private ballots
-- for the open card and the shuffled deck order, so only the server may touch
-- this table: RLS is on with no policies, and the public roles get no grants.
-- The Next.js API reaches it with SUPABASE_SERVICE_ROLE_KEY (server-only env).
--
-- Rooms expire 24 hours after their last activity. Expired rows are ignored by
-- every read and deleted opportunistically when new rooms are created, so no
-- scheduled job is needed.

create table if not exists public.cosmic_callout_rooms (
  code        text primary key check (code ~ '^[A-HJKMNP-Z2-9]{6}$'),
  state       jsonb not null,
  version     integer not null default 1 check (version >= 1),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  expires_at  timestamptz not null
);

create index if not exists cosmic_callout_rooms_expires_at_idx
  on public.cosmic_callout_rooms (expires_at);

alter table public.cosmic_callout_rooms enable row level security;
revoke all on public.cosmic_callout_rooms from anon, authenticated;

comment on table public.cosmic_callout_rooms is
  'Cosmic Callout game rooms. Server-only (service role). Contains private ballots; never expose to clients.';
