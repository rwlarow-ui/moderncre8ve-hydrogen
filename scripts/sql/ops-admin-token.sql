-- Ops app Admin API token: Shopify expiring offline access token + rotating
-- refresh token (ADR-0011, docs/ops-hub-setup.md "Expiring ops Admin token").
--
-- One row (id = 'ops'). `secret` is an A256GCM JWE of
-- {"access_token","refresh_token"} sealed with OPS_CONNECTION_ENCRYPTION_KEY,
-- so the database alone never holds a usable token. Everything else is
-- non-secret metadata the /ops/status page may show.
--
-- Refreshes are serialised with a short lease keyed on the SHA-256 of the
-- refresh token being rotated: only the caller that wins
-- ops_admin_token_claim talks to Shopify, and ops_admin_token_save only lands
-- if the stored refresh token is still the one it rotated. PostgREST calls are
-- separate transactions, so a Postgres advisory lock can't span the Shopify
-- round trip; the lease can, and it expires on its own if a worker dies.
--
-- Additive and safe to reapply. Run it in the Ops Supabase SQL editor before
-- deploying the app change (the app falls back to OPS_ADMIN_API_TOKEN until a
-- row is seeded, so running it early changes nothing).
begin;

create table if not exists public.ops_admin_tokens (
  id text primary key check (id = 'ops'),
  secret text not null,
  refresh_token_hash text not null check (refresh_token_hash ~ '^[0-9a-f]{64}$'),
  scope text not null default '',
  expires_at timestamptz not null,
  refresh_expires_at timestamptz,
  refresh_lock_id uuid,
  refresh_lock_until timestamptz,
  last_refresh_at timestamptz,
  last_error text check (last_error in ('rejected','unavailable','failed','not_configured')),
  last_error_at timestamptz,
  seeded_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- The sealed token and its metadata, or null when nothing is seeded.
create or replace function public.ops_admin_token_read() returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object(
    'secret', secret, 'refresh_token_hash', refresh_token_hash,
    'expires_at', expires_at, 'refresh_expires_at', refresh_expires_at)
  from ops_admin_tokens where id = 'ops';
$$;

-- Status for /ops/status: dates and an error code, never the sealed secret.
create or replace function public.ops_admin_token_status() returns jsonb
language sql stable set search_path = public as $$
  select coalesce((
    select jsonb_build_object(
      'stored', true, 'scope', scope, 'expires_at', expires_at,
      'refresh_expires_at', refresh_expires_at, 'last_refresh_at', last_refresh_at,
      'last_error', last_error, 'last_error_at', last_error_at, 'seeded_at', seeded_at)
    from ops_admin_tokens where id = 'ops'), jsonb_build_object('stored', false));
$$;

-- Seeding (scripts/get-admin-token.mjs --ops) replaces the row outright: a new
-- authorization code grant retires every older refresh token for the app.
create or replace function public.ops_admin_token_seed(
  p_secret text, p_refresh_hash text, p_scope text,
  p_expires_at timestamptz, p_refresh_expires_at timestamptz) returns void
language plpgsql set search_path = public as $$
begin
  insert into ops_admin_tokens(id, secret, refresh_token_hash, scope, expires_at, refresh_expires_at, seeded_at, updated_at)
    values ('ops', p_secret, p_refresh_hash, coalesce(p_scope, ''), p_expires_at, p_refresh_expires_at, now(), now())
  on conflict (id) do update set
    secret = excluded.secret, refresh_token_hash = excluded.refresh_token_hash,
    scope = excluded.scope, expires_at = excluded.expires_at,
    refresh_expires_at = excluded.refresh_expires_at,
    refresh_lock_id = null, refresh_lock_until = null,
    last_error = null, last_error_at = null,
    seeded_at = now(), updated_at = now();
end $$;

-- Take the refresh lease. True only for the one caller that holds the current
-- refresh token while no other lease is live.
create or replace function public.ops_admin_token_claim(
  p_refresh_hash text, p_lock_id uuid, p_lease_seconds integer) returns boolean
language plpgsql set search_path = public as $$
begin
  update ops_admin_tokens
    set refresh_lock_id = p_lock_id,
        refresh_lock_until = clock_timestamp() + make_interval(secs => least(greatest(coalesce(p_lease_seconds, 30), 5), 120))
    where id = 'ops' and refresh_token_hash = p_refresh_hash
      and (refresh_lock_until is null or refresh_lock_until < clock_timestamp());
  return found;
end $$;

-- Store the rotated pair. Lands only if the stored refresh token is still the
-- one that was rotated, so a stale writer can never overwrite a newer pair.
create or replace function public.ops_admin_token_save(
  p_old_hash text, p_secret text, p_refresh_hash text, p_scope text,
  p_expires_at timestamptz, p_refresh_expires_at timestamptz) returns boolean
language plpgsql set search_path = public as $$
begin
  update ops_admin_tokens
    set secret = p_secret, refresh_token_hash = p_refresh_hash,
        scope = coalesce(nullif(p_scope, ''), scope),
        expires_at = p_expires_at,
        refresh_expires_at = coalesce(p_refresh_expires_at, refresh_expires_at),
        refresh_lock_id = null, refresh_lock_until = null,
        last_refresh_at = now(), last_error = null, last_error_at = null,
        updated_at = now()
    where id = 'ops' and refresh_token_hash = p_old_hash;
  return found;
end $$;

-- Record a failed refresh and give up the lease if this caller holds it.
create or replace function public.ops_admin_token_release(
  p_refresh_hash text, p_lock_id uuid, p_error text) returns void
language plpgsql set search_path = public as $$
begin
  update ops_admin_tokens
    set last_error = p_error, last_error_at = now(),
        refresh_lock_until = case when refresh_lock_id = p_lock_id then null else refresh_lock_until end,
        refresh_lock_id = case when refresh_lock_id = p_lock_id then null else refresh_lock_id end,
        updated_at = now()
    where id = 'ops' and refresh_token_hash = p_refresh_hash;
end $$;

-- Only the server-side secret/service role may use this table and these functions.
do $$ declare f record; begin
  execute 'alter table public.ops_admin_tokens enable row level security';
  execute 'revoke all on public.ops_admin_tokens from anon, authenticated';
  execute 'grant all on public.ops_admin_tokens to service_role';
  for f in select oid::regprocedure as signature from pg_proc
    where pronamespace = 'public'::regnamespace and proname like 'ops\_admin\_token\_%' escape '\' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.signature);
    execute format('grant execute on function %s to service_role', f.signature);
  end loop;
end $$;

commit;
