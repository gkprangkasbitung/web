-- Stage 14f (brief §17.5): account security for the Portal Jemaat.
--
-- 1. private.auth_throttle_limits (0034, 0039) gains the buckets of this
--    stage. The earlier buckets are unchanged.
--      password_fail_akun:  5 wrong current passwords per 15 minutes per
--                           account (Ganti Password, Email Pemulihan)
--      email_verif_kirim:   1 code per minute and 5 per hour per account
--      lupa_password_id:    1 per minute and 3 per hour per identifier
--      lupa_password_ip:    10 per hour per IP
-- 2. public.email_verifikasi: one pending email-pemulihan code per account.
--    Only a SHA-256 digest of the code is stored (computed by the server,
--    salted with the account id and the email), never the code. RLS on, no
--    policy, and no privilege for anon, authenticated, or service_role: the
--    table is reached only through the three functions below, which are
--    executable by service_role only (the server's verification step, brief
--    §3). A signed-in jemaat can't create a row with a code of their own
--    choosing, so a code proves the mailbox.
-- 3. public.cari_akun_portal(username, email): the server's lookup of an
--    account's current auth email (username login, Lupa Password) and its
--    username (so both login tabs share one throttle subject). service_role
--    only; the email never reaches the browser.
-- 4. public.selesai_reset_password(): after a password reset through the
--    emailed link, clears wajib_ganti_password and the expiry. Only for a
--    session that came from an email link in the last hour (JWT amr method
--    "otp", which GoTrue uses for recovery links), so a jemaat can't use it
--    to skip the forced change after a temporary password.

-- ---------------------------------------------------------------------------
-- 1. Throttle buckets
-- ---------------------------------------------------------------------------

create or replace function private.auth_throttle_limits(p_bucket text)
returns table (max_hits int, window_seconds int)
language sql
immutable
set search_path = ''
as $$
  select l.max_hits, l.window_seconds
  from (values
    ('otp_send_email', 1, 60),
    ('otp_send_email', 5, 3600),
    ('otp_send_ip', 20, 3600),
    ('otp_fail_email', 5, 900),
    ('otp_fail_ip', 30, 900),
    ('login_fail_akun', 5, 900),
    ('login_fail_ip', 30, 900),
    ('password_fail_akun', 5, 900),
    ('email_verif_kirim', 1, 60),
    ('email_verif_kirim', 5, 3600),
    ('lupa_password_id', 1, 60),
    ('lupa_password_id', 3, 3600),
    ('lupa_password_ip', 10, 3600)
  ) as l (bucket, max_hits, window_seconds)
  where l.bucket = p_bucket;
$$;

revoke all on function private.auth_throttle_limits(text) from public;

-- ---------------------------------------------------------------------------
-- 2. email_verifikasi
-- ---------------------------------------------------------------------------

create table public.email_verifikasi (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null
    constraint email_verifikasi_email_check check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 254),
  kode_hash text not null constraint email_verifikasi_kode_hash_check check (kode_hash ~ '^[0-9a-f]{64}$'),
  kedaluwarsa timestamptz not null,
  percobaan int not null default 0 constraint email_verifikasi_percobaan_check check (percobaan between 0 and 5),
  dibuat_pada timestamptz not null default now()
);

comment on table public.email_verifikasi is
  'Pending Email Pemulihan codes (brief §17.5). Only a digest of the code. No policy, no API privilege: service_role functions only.';

alter table public.email_verifikasi enable row level security;
revoke all on public.email_verifikasi from public, anon, authenticated, service_role;

-- Stores a new code for the account (replacing an older one), valid for 15
-- minutes with 5 attempts. The resend limits live in auth_throttle
-- (email_verif_kirim), checked by the server before this is called.
create or replace function public.email_verifikasi_simpan(p_user_id uuid, p_email text, p_kode_hash text)
returns timestamptz
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_kedaluwarsa timestamptz := now() + interval '15 minutes';
begin
  insert into public.email_verifikasi (user_id, email, kode_hash, kedaluwarsa, percobaan, dibuat_pada)
  values (p_user_id, p_email, p_kode_hash, v_kedaluwarsa, 0, now())
  on conflict (user_id) do update
    set email = excluded.email,
        kode_hash = excluded.kode_hash,
        kedaluwarsa = excluded.kedaluwarsa,
        percobaan = 0,
        dibuat_pada = excluded.dibuat_pada;
  return v_kedaluwarsa;
end;
$$;

-- Checks one attempt, atomically (the row is locked):
--   tidak_ada  no pending code
--   kedaluwarsa  past its 15 minutes (the row is deleted)
--   habis      5 wrong attempts used (a new code is needed)
--   salah      wrong; sisa = attempts left (the 5th wrong one answers habis)
--   cocok      right; the row is deleted and the email returned
create or replace function public.email_verifikasi_cek(p_user_id uuid, p_kode_hash text)
returns table (status text, email text, sisa int)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_row public.email_verifikasi%rowtype;
begin
  select * into v_row from public.email_verifikasi ev where ev.user_id = p_user_id for update;
  if not found then
    return query select 'tidak_ada'::text, null::text, 0;
    return;
  end if;
  if v_row.kedaluwarsa <= now() then
    delete from public.email_verifikasi ev where ev.user_id = p_user_id;
    return query select 'kedaluwarsa'::text, null::text, 0;
    return;
  end if;
  if v_row.percobaan >= 5 then
    return query select 'habis'::text, null::text, 0;
    return;
  end if;
  if v_row.kode_hash = p_kode_hash then
    delete from public.email_verifikasi ev where ev.user_id = p_user_id;
    return query select 'cocok'::text, v_row.email, 5 - v_row.percobaan;
    return;
  end if;
  update public.email_verifikasi ev set percobaan = ev.percobaan + 1 where ev.user_id = p_user_id;
  if v_row.percobaan + 1 >= 5 then
    return query select 'habis'::text, null::text, 0;
  else
    return query select 'salah'::text, null::text, 5 - (v_row.percobaan + 1);
  end if;
end;
$$;

-- Drops the account's pending code (a failed send, a changed mind).
create or replace function public.email_verifikasi_hapus(p_user_id uuid)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  delete from public.email_verifikasi ev where ev.user_id = p_user_id;
$$;

-- The pending code's email and expiry, for the page (never the digest).
create or replace function public.email_verifikasi_status(p_user_id uuid)
returns table (email text, kedaluwarsa timestamptz, sisa int)
language sql
stable
security definer
set search_path = ''
as $$
  select ev.email, ev.kedaluwarsa, 5 - ev.percobaan
  from public.email_verifikasi ev
  where ev.user_id = p_user_id and ev.kedaluwarsa > now() and ev.percobaan < 5;
$$;

revoke all on function public.email_verifikasi_simpan(uuid, text, text) from public, anon, authenticated;
revoke all on function public.email_verifikasi_cek(uuid, text) from public, anon, authenticated;
revoke all on function public.email_verifikasi_hapus(uuid) from public, anon, authenticated;
revoke all on function public.email_verifikasi_status(uuid) from public, anon, authenticated;
grant execute on function public.email_verifikasi_simpan(uuid, text, text) to service_role;
grant execute on function public.email_verifikasi_cek(uuid, text) to service_role;
grant execute on function public.email_verifikasi_hapus(uuid) to service_role;
grant execute on function public.email_verifikasi_status(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 3. cari_akun_portal
-- ---------------------------------------------------------------------------

-- At most one row: the account with this username, or else with this email
-- (case-insensitive). terhubung_jemaat: the account is linked to a jemaat.
create or replace function public.cari_akun_portal(p_username text default null, p_email text default null)
returns table (user_id uuid, email text, username text, terhubung_jemaat boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.email, p.username::text, p.jemaat_id is not null
  from public.profiles p
  -- Usernames are stored lowercase only (0039's CHECK), so a text compare is exact.
  where (p_username is not null and p.username::text = lower(p_username))
     or (p_username is null and p_email is not null and lower(p.email) = lower(p_email))
  limit 1;
$$;

revoke all on function public.cari_akun_portal(text, text) from public, anon, authenticated;
grant execute on function public.cari_akun_portal(text, text) to service_role;

-- ---------------------------------------------------------------------------
-- 4. selesai_reset_password
-- ---------------------------------------------------------------------------

create or replace function public.selesai_reset_password()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_amr jsonb := coalesce(auth.jwt() -> 'amr', '[]'::jsonb);
begin
  if auth.uid() is null then
    raise exception using errcode = '42501', message = 'Kamu tidak punya akses untuk tindakan ini.';
  end if;
  if not exists (
    select 1
    from jsonb_array_elements(case when jsonb_typeof(v_amr) = 'array' then v_amr else '[]'::jsonb end) as a (entry)
    where a.entry ->> 'method' in ('otp', 'recovery')
      and (a.entry ->> 'timestamp') ~ '^[0-9]+$'
      and (a.entry ->> 'timestamp')::bigint >= extract(epoch from now())::bigint - 3600
  ) then
    raise exception using errcode = '42501', message = 'Tautan reset password sudah tidak berlaku. Minta tautan baru.';
  end if;
  update public.profiles
  set wajib_ganti_password = false, password_sementara_berlaku_sampai = null
  where id = auth.uid();
end;
$$;

revoke all on function public.selesai_reset_password() from public, anon, service_role;
grant execute on function public.selesai_reset_password() to authenticated;
