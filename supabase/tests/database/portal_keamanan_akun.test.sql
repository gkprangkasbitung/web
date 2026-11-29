-- Stage 14f (migration 0042): Portal Jemaat account security (brief §17.5).
-- email_verifikasi and its service_role functions, cari_akun_portal,
-- selesai_reset_password, and the new throttle buckets.
begin;
create extension if not exists pgtap with schema extensions;

select plan(51);

-- ---------------------------------------------------------------------------
-- Fixtures (as postgres). Rolled back at the end.
-- ---------------------------------------------------------------------------
insert into public.jemaat (id, nama) values ('4f000000-0000-4000-8000-0000000000a1', 'Uji Keamanan Akun');

insert into auth.users (id, email) values
  ('4f000000-0000-4000-8000-000000000001', 'uji.keamanan@masuk.gkp.test'),
  ('4f000000-0000-4000-8000-000000000002', 'uji-staff-keamanan@test.local');

update public.profiles
set jemaat_id = '4f000000-0000-4000-8000-0000000000a1', username = 'uji.keamanan',
    wajib_ganti_password = true, password_sementara_berlaku_sampai = now() - interval '1 day'
where id = '4f000000-0000-4000-8000-000000000001';

-- ---------------------------------------------------------------------------
-- Catalog
-- ---------------------------------------------------------------------------
select has_table('public', 'email_verifikasi', 'email_verifikasi exists');
select ok((select relrowsecurity from pg_class where oid = 'public.email_verifikasi'::regclass), 'RLS is on');
select is((select count(*)::int from pg_policies where schemaname = 'public' and tablename = 'email_verifikasi'), 0, 'no policy');
select ok(
  not exists (
    select 1 from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'email_verifikasi' and grantee in ('anon', 'authenticated', 'service_role')
  ),
  'no table privilege for anon, authenticated, or service_role'
);
select is(
  (select array_agg(column_name::text order by ordinal_position) from information_schema.columns
   where table_schema = 'public' and table_name = 'email_verifikasi'),
  array['user_id', 'email', 'kode_hash', 'kedaluwarsa', 'percobaan', 'dibuat_pada'],
  'columns: a digest of the code, never the code'
);
select throws_ok(
  $$ insert into public.email_verifikasi (user_id, email, kode_hash, kedaluwarsa) values ('4f000000-0000-4000-8000-000000000001', 'a@b.co', '123456', now()) $$,
  '23514', null, 'kode_hash must be a SHA-256 hex digest (a plain 6-digit code is refused)'
);
select throws_ok(
  $$ insert into public.email_verifikasi (user_id, email, kode_hash, kedaluwarsa) values ('4f000000-0000-4000-8000-000000000001', 'A@B.co', repeat('a', 64), now()) $$,
  '23514', null, 'the email is stored lowercase'
);

select is(
  (select array_agg(p.proname::text order by p.proname)
   from pg_proc p
   where p.oid in (
     'public.email_verifikasi_simpan(uuid, text, text)'::regprocedure,
     'public.email_verifikasi_cek(uuid, text)'::regprocedure,
     'public.email_verifikasi_hapus(uuid)'::regprocedure,
     'public.email_verifikasi_status(uuid)'::regprocedure,
     'public.cari_akun_portal(text, text)'::regprocedure,
     'public.selesai_reset_password()'::regprocedure
   ) and p.prosecdef and p.proconfig = array['search_path=""']),
  array['cari_akun_portal', 'email_verifikasi_cek', 'email_verifikasi_hapus', 'email_verifikasi_simpan', 'email_verifikasi_status', 'selesai_reset_password'],
  'every new function is security definer with an empty search_path'
);
select ok(
  has_function_privilege('service_role', 'public.email_verifikasi_simpan(uuid, text, text)', 'execute')
  and has_function_privilege('service_role', 'public.email_verifikasi_cek(uuid, text)', 'execute')
  and has_function_privilege('service_role', 'public.email_verifikasi_hapus(uuid)', 'execute')
  and has_function_privilege('service_role', 'public.email_verifikasi_status(uuid)', 'execute')
  and has_function_privilege('service_role', 'public.cari_akun_portal(text, text)', 'execute'),
  'the server (service_role) may run the verification functions and the lookup'
);
select ok(
  not has_function_privilege('authenticated', 'public.email_verifikasi_simpan(uuid, text, text)', 'execute')
  and not has_function_privilege('authenticated', 'public.email_verifikasi_cek(uuid, text)', 'execute')
  and not has_function_privilege('authenticated', 'public.email_verifikasi_hapus(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.email_verifikasi_status(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.cari_akun_portal(text, text)', 'execute')
  and not has_function_privilege('anon', 'public.email_verifikasi_simpan(uuid, text, text)', 'execute')
  and not has_function_privilege('anon', 'public.email_verifikasi_cek(uuid, text)', 'execute')
  and not has_function_privilege('anon', 'public.cari_akun_portal(text, text)', 'execute'),
  'a jemaat (or anyone) can''t store their own code or look up an account''s email'
);
select ok(
  has_function_privilege('authenticated', 'public.selesai_reset_password()', 'execute')
  and not has_function_privilege('anon', 'public.selesai_reset_password()', 'execute')
  and not has_function_privilege('service_role', 'public.selesai_reset_password()', 'execute'),
  'selesai_reset_password: authenticated only'
);

-- A signed-in jemaat can't reach the table or the functions over REST.
set local request.jwt.claims = '{"sub":"4f000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local role authenticated;
select throws_ok($$ select * from public.email_verifikasi $$, '42501', null, 'authenticated can''t read email_verifikasi');
select throws_ok(
  $$ select public.email_verifikasi_simpan('4f000000-0000-4000-8000-000000000001', 'x@contoh.id', repeat('a', 64)) $$,
  '42501', null, 'authenticated can''t store a code of their own'
);
select throws_ok($$ select * from public.cari_akun_portal('uji.keamanan') $$, '42501', null, 'authenticated can''t look up an account''s email');
reset role;

-- ---------------------------------------------------------------------------
-- The code: store, attempts, expiry
-- ---------------------------------------------------------------------------
set local role service_role;
select cmp_ok(
  public.email_verifikasi_simpan('4f000000-0000-4000-8000-000000000001', 'pemulihan@contoh.id', repeat('a', 64)),
  '>', now() + interval '14 minutes', 'a code is valid for 15 minutes'
);
select is(
  (select row(email, sisa)::text from public.email_verifikasi_status('4f000000-0000-4000-8000-000000000001')),
  row('pemulihan@contoh.id', 5)::text, 'status: the email and 5 attempts, never the digest'
);
select is(
  (select row(status, email, sisa)::text from public.email_verifikasi_cek('4f000000-0000-4000-8000-000000000001', repeat('b', 64))),
  row('salah', null::text, 4)::text, 'a wrong code: 4 attempts left'
);
select is(
  (select status from public.email_verifikasi_cek('4f000000-0000-4000-8000-000000000001', repeat('b', 64))),
  'salah', 'wrong code 2'
);
select is(
  (select status from public.email_verifikasi_cek('4f000000-0000-4000-8000-000000000001', repeat('b', 64))),
  'salah', 'wrong code 3'
);
select is(
  (select row(status, sisa)::text from public.email_verifikasi_cek('4f000000-0000-4000-8000-000000000001', repeat('b', 64))),
  row('salah', 1)::text, 'wrong code 4: 1 attempt left'
);
select is(
  (select row(status, sisa)::text from public.email_verifikasi_cek('4f000000-0000-4000-8000-000000000001', repeat('b', 64))),
  row('habis', 0)::text, 'the 5th wrong code uses the attempts up'
);
select is(
  (select status from public.email_verifikasi_cek('4f000000-0000-4000-8000-000000000001', repeat('a', 64))),
  'habis', 'after 5 wrong codes even the right one is refused: a new code is needed'
);
select is(
  (select count(*)::int from public.email_verifikasi_status('4f000000-0000-4000-8000-000000000001')),
  0, 'status no longer offers a used-up code'
);
select throws_ok($$ select * from public.email_verifikasi $$, '42501', null, 'service_role can''t read the table directly either');
reset role;
select is(
  (select percobaan from public.email_verifikasi where user_id = '4f000000-0000-4000-8000-000000000001'),
  5, 'the attempts never go past 5'
);

set local role service_role;
select lives_ok(
  $$ select public.email_verifikasi_simpan('4f000000-0000-4000-8000-000000000001', 'pemulihan@contoh.id', repeat('c', 64)) $$,
  'a new code replaces the old one'
);
reset role;
select is(
  (select row(percobaan, kode_hash = repeat('c', 64))::text from public.email_verifikasi where user_id = '4f000000-0000-4000-8000-000000000001'),
  row(0, true)::text, 'the new code starts with 0 attempts'
);
set local role service_role;
select is(
  (select row(status, email)::text from public.email_verifikasi_cek('4f000000-0000-4000-8000-000000000001', repeat('c', 64))),
  row('cocok', 'pemulihan@contoh.id')::text, 'the right code: cocok, with the email'
);
select is(
  (select status from public.email_verifikasi_cek('4f000000-0000-4000-8000-000000000001', repeat('c', 64))),
  'tidak_ada', 'a code works once: the row is gone'
);
select lives_ok(
  $$ select public.email_verifikasi_simpan('4f000000-0000-4000-8000-000000000001', 'pemulihan@contoh.id', repeat('d', 64)) $$,
  'another code'
);
reset role;
update public.email_verifikasi set kedaluwarsa = now() - interval '1 second' where user_id = '4f000000-0000-4000-8000-000000000001';
set local role service_role;
select is(
  (select status from public.email_verifikasi_cek('4f000000-0000-4000-8000-000000000001', repeat('d', 64))),
  'kedaluwarsa', 'an expired code is refused, even when right'
);
reset role;
select is(
  (select count(*)::int from public.email_verifikasi where user_id = '4f000000-0000-4000-8000-000000000001'),
  0, 'and deleted'
);
set local role service_role;
select lives_ok(
  $$ select public.email_verifikasi_simpan('4f000000-0000-4000-8000-000000000001', 'pemulihan@contoh.id', repeat('e', 64));
     select public.email_verifikasi_hapus('4f000000-0000-4000-8000-000000000001') $$,
  'hapus drops a pending code'
);
reset role;
select is((select count(*)::int from public.email_verifikasi), 0, 'nothing pending');

-- ---------------------------------------------------------------------------
-- cari_akun_portal
-- ---------------------------------------------------------------------------
set local role service_role;
select is(
  (select row(user_id, email, username, terhubung_jemaat)::text from public.cari_akun_portal('UJI.Keamanan')),
  row('4f000000-0000-4000-8000-000000000001'::uuid, 'uji.keamanan@masuk.gkp.test', 'uji.keamanan', true)::text,
  'by username (any case): the current auth email and the jemaat link'
);
select is(
  (select row(user_id, terhubung_jemaat)::text from public.cari_akun_portal(null, 'UJI-STAFF-keamanan@test.local')),
  row('4f000000-0000-4000-8000-000000000002'::uuid, false)::text,
  'by email (any case)'
);
select is((select count(*)::int from public.cari_akun_portal('tidak.ada')), 0, 'an unknown username: no row');
select is((select count(*)::int from public.cari_akun_portal(null, null)), 0, 'nothing asked: no row');
reset role;
update auth.users set email = 'pemulihan@contoh.id' where id = '4f000000-0000-4000-8000-000000000001';
set local role service_role;
select is(
  (select email from public.cari_akun_portal('uji.keamanan')),
  'pemulihan@contoh.id', 'after an email pemulihan is set, the username finds the new email (profiles.email follows)'
);
reset role;

-- ---------------------------------------------------------------------------
-- selesai_reset_password
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', json_build_object(
  'sub', '4f000000-0000-4000-8000-000000000001', 'role', 'authenticated',
  'amr', json_build_array(json_build_object('method', 'password', 'timestamp', extract(epoch from now())::bigint)))::text, true);
select throws_ok($$ select public.selesai_reset_password() $$, '42501', null, 'a password session can''t use it (no skipping the forced change)');
select set_config('request.jwt.claims', json_build_object(
  'sub', '4f000000-0000-4000-8000-000000000001', 'role', 'authenticated',
  'amr', json_build_array(json_build_object('method', 'otp', 'timestamp', extract(epoch from now())::bigint - 3700)))::text, true);
select throws_ok($$ select public.selesai_reset_password() $$, '42501', null, 'an email link opened more than an hour ago can''t');
select set_config('request.jwt.claims', json_build_object(
  'sub', '4f000000-0000-4000-8000-000000000001', 'role', 'authenticated', 'amr', 'otp')::text, true);
select throws_ok($$ select public.selesai_reset_password() $$, '42501', null, 'a malformed amr can''t');
select set_config('request.jwt.claims', json_build_object(
  'sub', '4f000000-0000-4000-8000-000000000001', 'role', 'authenticated',
  'amr', json_build_array(json_build_object('method', 'otp', 'timestamp', extract(epoch from now())::bigint - 60)))::text, true);
select lives_ok($$ select public.selesai_reset_password() $$, 'a session from the emailed link, a minute ago: allowed');
reset role;
select is(
  (select row(wajib_ganti_password, password_sementara_berlaku_sampai)::text from public.profiles where id = '4f000000-0000-4000-8000-000000000001'),
  row(false, null::timestamptz)::text, 'it clears the flag and the expiry, even an expired temporary password'
);

-- ---------------------------------------------------------------------------
-- Throttle buckets
-- ---------------------------------------------------------------------------
select results_eq(
  $$ select max_hits, window_seconds from private.auth_throttle_limits('password_fail_akun') $$,
  $$ values (5, 900) $$, 'password_fail_akun: 5 per 15 minutes'
);
select results_eq(
  $$ select max_hits, window_seconds from private.auth_throttle_limits('email_verif_kirim') order by window_seconds $$,
  $$ values (1, 60), (5, 3600) $$, 'email_verif_kirim: 1 per minute, 5 per hour'
);
select results_eq(
  $$ select max_hits, window_seconds from private.auth_throttle_limits('lupa_password_id') order by window_seconds $$,
  $$ values (1, 60), (3, 3600) $$, 'lupa_password_id: 1 per minute, 3 per hour'
);
select results_eq(
  $$ select max_hits, window_seconds from private.auth_throttle_limits('lupa_password_ip') $$,
  $$ values (10, 3600) $$, 'lupa_password_ip: 10 per hour'
);
select is(
  (select count(*)::int from private.auth_throttle_limits('login_fail_akun')) + (select count(*)::int from private.auth_throttle_limits('otp_send_email')),
  3, 'the earlier buckets are kept'
);

set local role anon;
select is(
  (select max(public.auth_throttle(array['password_fail_akun'], array[repeat('f', 64)], true)) from generate_series(1, 5)),
  0, 'five wrong current passwords are recorded'
);
select cmp_ok(
  public.auth_throttle(array['password_fail_akun'], array[repeat('f', 64)], false),
  '>', 850, 'the sixth waits about 15 minutes'
);
reset role;

select * from finish();
rollback;
