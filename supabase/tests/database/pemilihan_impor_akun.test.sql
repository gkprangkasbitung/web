-- Stage 14e (migration 0041): the import creates jemaat records and queues
-- Portal Jemaat accounts (brief §18.8), the account run's lease and
-- statuses, expiring temporary passwords, the bulk reset list, and the
-- portal showing elections only to their voters.
--
-- People: P = panitia_pemilihan, V = viewer, R = a role with only
-- pemilihan:read, A = a jemaat-only username account (jemaat JA, never
-- signed in), L = a jemaat-only username account that signed in and later
-- changed its password (jemaat JL), N = an email account whose jemaat is a
-- non-voter peserta.
-- Elections: X (draft), Z (ditutup, for the status rules).
begin;
create extension if not exists pgtap with schema extensions;

select plan(82);

create function pg_temp.sebagai(p_user uuid) returns void language plpgsql as $$
begin
  if p_user is null then
    perform set_config('request.jwt.claims', '', true);
    perform set_config('role', 'postgres', true);
  else
    perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
    perform set_config('role', 'authenticated', true);
  end if;
end;
$$;
create function pg_temp.k(i int) returns uuid language sql immutable as $$
  select ('41000000-0000-4000-8000-0000000001' || lpad(i::text, 2, '0'))::uuid;
$$;
-- One decided row (see pemilihan_panitia.test.sql).
create function pg_temp.baris(
  p_nama text, p_jemaat uuid, p_kategori text, p_keputusan text,
  p_calon uuid[] default null, p_kelompok text default 'Wil. 1',
  p_memilih text default 'ya', p_dipilih text default 'ya', p_tidak text default 'kosong',
  p_jawab_memilih boolean default null, p_jawab_dipilih boolean default null
) returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'sumber', 'uji.xlsx › ' || p_kelompok, 'kelompok_wilayah', p_kelompok, 'baris', 8, 'nomor', null,
    'nama', p_nama, 'domisili', null, 'tanda_memilih', p_memilih, 'tanda_dipilih', p_dipilih,
    'tanda_tidak_dipilih', p_tidak, 'usia', null, 'keterangan', null, 'kategori', p_kategori,
    'calon_jemaat_ids', coalesce(to_jsonb(p_calon), case when p_kategori = 'cocok' then jsonb_build_array(p_jemaat) else '[]'::jsonb end),
    'catatan', '[]'::jsonb, 'jemaat_id', p_jemaat,
    'keputusan', p_keputusan, 'dapat_memilih', p_jawab_memilih, 'dapat_dipilih', p_jawab_dipilih
  );
$$;
create function pg_temp.impor(p_baris jsonb, p_wilayah jsonb default '[]', p_hari int default 30) returns jsonb language sql immutable as $$
  select jsonb_build_object('baris', p_baris, 'wilayah', p_wilayah, 'status_keanggotaan', 'sidi', 'masa_berlaku_hari', p_hari);
$$;
-- The ten candidates plus whatever rows a test adds.
create function pg_temp.dengan_kandidat(p_baris jsonb) returns jsonb language sql stable as $$
  select p_baris || (select jsonb_agg(pg_temp.baris('Uji Calon ' || lpad(i::text, 2, '0'), pg_temp.k(i), 'cocok', 'pakai') order by i)
                     from generate_series(1, 10) as i);
$$;
grant execute on all functions in schema pg_temp to authenticated, service_role;

insert into auth.users (id, email, raw_user_meta_data) values
  ('41000000-0000-4000-8000-000000000001', 'panitia14e@test.local', '{"full_name": "Panitia Empat Belas E"}'),
  ('41000000-0000-4000-8000-000000000003', 'viewer14e@test.local', '{}'),
  ('41000000-0000-4000-8000-000000000004', 'pembaca14e@test.local', '{}');

insert into public.roles (id, name, description) values ('41000000-0000-4000-8000-0000000000a8', 'uji_pembaca_14e', 'uji');
insert into public.role_permissions (role_id, permission_id)
select '41000000-0000-4000-8000-0000000000a8'::uuid, id from public.permissions where resource = 'pemilihan' and action = 'read';
insert into public.user_roles (user_id, role_id)
select v.user_id::uuid, r.id
from (values
  ('41000000-0000-4000-8000-000000000001', 'panitia_pemilihan'),
  ('41000000-0000-4000-8000-000000000003', 'viewer'),
  ('41000000-0000-4000-8000-000000000004', 'uji_pembaca_14e')
) as v (user_id, role_name)
join public.roles r on r.name = v.role_name;

insert into public.wilayah (id, nama) values ('41000000-0000-4000-8000-0000000000d1', 'Wilayah Uji Satu');
insert into public.jemaat (id, nama) values
  ('41000000-0000-4000-8000-0000000000a0', 'Uji Akun Anna'),
  ('41000000-0000-4000-8000-0000000000b0', 'Uji Akun Lukas'),
  ('41000000-0000-4000-8000-0000000000c0', 'Uji Akun Nona'),
  ('41000000-0000-4000-8000-0000000000c1', 'Uji Kembar'),
  ('41000000-0000-4000-8000-0000000000c2', 'Uji Kembar'),
  ('41000000-0000-4000-8000-0000000000e0', 'Uji Akun Ada');
insert into public.jemaat (id, nama) select pg_temp.k(i), 'Uji Calon ' || lpad(i::text, 2, '0') from generate_series(1, 10) as i;

-- A and L: username accounts made the way GoTrue makes them (0039's trigger).
insert into auth.users (id, email, raw_app_meta_data) values
  ('41000000-0000-4000-8000-000000000006', 'uji.anna@masuk.test',
   '{"portal_username": "uji.anna", "portal_jemaat_id": "41000000-0000-4000-8000-0000000000a0"}'),
  ('41000000-0000-4000-8000-000000000007', 'uji.lukas@masuk.test',
   '{"portal_username": "uji.lukas", "portal_jemaat_id": "41000000-0000-4000-8000-0000000000b0", "portal_password_berlaku_sampai": "2030-01-02T03:04:05Z"}');
update auth.users set last_sign_in_at = now() where id = '41000000-0000-4000-8000-000000000007';
-- N: an email account linked to a candidate-only peserta.
insert into auth.users (id, email) values ('41000000-0000-4000-8000-000000000008', 'nona14e@test.local');
update public.profiles set jemaat_id = '41000000-0000-4000-8000-0000000000c0' where id = '41000000-0000-4000-8000-000000000008';

insert into public.pemilihan (id, nama, dibuka_pada, ditutup_pada) values
  ('41000000-0000-4000-8000-000000000e01', 'Pemilihan Uji Akun', now(), now() + interval '1 hour');

-- ---------------------------------------------------------------------------
-- Catalog
-- ---------------------------------------------------------------------------
select ok(
  (select bool_and(relrowsecurity) from pg_class where oid in ('public.pemilihan_impor_akun'::regclass, 'public.pemilihan_proses_akun'::regclass)),
  'RLS is on for both account tables'
);
select is(
  (select count(*)::int from pg_policy where polrelid in ('public.pemilihan_impor_akun'::regclass, 'public.pemilihan_proses_akun'::regclass)),
  0, '... with no policy: only the functions read and write them'
);
select is(
  (select count(*)::int from unnest(array['anon', 'authenticated', 'service_role']) as r (role)
   cross join unnest(array['public.pemilihan_impor_akun', 'public.pemilihan_proses_akun']) as t (tbl)
   cross join unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) as p (priv)
   where has_table_privilege(r.role, t.tbl, p.priv)),
  0, 'no API role (service_role included) holds any privilege on them'
);
select is(
  (select count(*)::int from information_schema.columns
   where table_schema = 'public' and table_name in ('pemilihan_impor_akun', 'pemilihan_proses_akun', 'pemilihan_impor_baris')
     and column_name ~* 'pass|sandi'),
  0, 'no import or account table has a password column'
);
select is(
  (select count(*)::int from pg_proc where oid in (
     'public.commit_impor_peserta(uuid, jsonb)'::regprocedure, 'public.pemilihan_akun_mulai(uuid, text)'::regprocedure,
     'public.pemilihan_akun_klaim(uuid, uuid, int)'::regprocedure, 'public.pemilihan_akun_catat(uuid, jsonb)'::regprocedure,
     'public.pemilihan_akun_selesai(uuid, uuid)'::regprocedure, 'public.pemilihan_akun_status(uuid)'::regprocedure,
     'public.pemilihan_akun_proses(uuid)'::regprocedure, 'public.pemilihan_akun_belum_login(uuid)'::regprocedure,
     'public.pemilihan_daftar_jemaat()'::regprocedure, 'public.pemilihan_daftar_wilayah()'::regprocedure,
     'public.siapkan_reset_password(uuid)'::regprocedure, 'public.siapkan_reset_password(uuid, timestamptz)'::regprocedure,
     'public.selesai_ganti_password_sementara()'::regprocedure, 'public.perbarui_baris_impor(uuid, uuid, boolean, boolean, boolean)'::regprocedure,
     'private.pemilihan_sinkron_akun(uuid)'::regprocedure, 'private.pemilihan_akun_boleh(uuid)'::regprocedure,
     'private.siapkan_reset_password(uuid, timestamptz)'::regprocedure, 'private.handle_new_portal_user()'::regprocedure,
     'portal.pemilihan_aktif_saya()'::regprocedure
   ) and prosecdef and proconfig = array['search_path=""']),
  19, 'every new or changed function is security definer with an empty search_path'
);
select is(
  (select count(*)::int from pg_proc p
   where p.oid in ('private.pemilihan_sinkron_akun(uuid)'::regprocedure, 'private.pemilihan_akun_boleh(uuid)'::regprocedure,
                   'private.siapkan_reset_password(uuid, timestamptz)'::regprocedure, 'private.pemilihan_nama_jemaat_baru(text)'::regprocedure)
     and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute')
          or has_function_privilege('service_role', p.oid, 'execute'))),
  0, 'the private helpers aren''t executable by API roles'
);
select is(
  (select count(*)::int from pg_proc where proname = 'impor_peserta_pemilihan'), 0, '0040''s impor_peserta_pemilihan is gone'
);
select ok(
  not has_column_privilege('authenticated', 'public.profiles', 'password_sementara_berlaku_sampai', 'update'),
  'authenticated may not update password_sementara_berlaku_sampai'
);

-- jemaat provenance
select is(
  (select format('%s|%s|%s', sumber, perlu_verifikasi, coalesce(nama_impor, '∅')) from public.jemaat where id = '41000000-0000-4000-8000-0000000000e0'),
  'manual|f|∅', 'a jemaat made by hand: sumber manual, nothing to verify'
);
select throws_ok(
  $$ insert into public.jemaat (nama, sumber) values ('Uji Sumber', 'lain') $$, '23514', null::text, 'sumber is manual or impor_pemilihan'
);
select throws_ok(
  $$ update public.jemaat set sumber = 'impor_pemilihan' where id = '41000000-0000-4000-8000-0000000000e0' $$,
  '22023', 'Asal data jemaat tidak bisa diubah.', 'sumber can''t change after insert'
);
select is(
  (select array_agg(private.pemilihan_nama_jemaat_baru(x) order by o)
   from unnest(array['Bpk. Yohanes Santoso, S.Th.', 'Bpk.Yohanes', 'Ibu  Sri', 'Pdt. Em. Andi', 'Ibunda Ratna', 'Bpk.', 'Sdri Citra br. Simanjuntak'])
     with ordinality as t (x, o)),
  array['Yohanes Santoso, S.Th.', 'Yohanes', 'Sri', 'Andi', 'Ibunda Ratna', 'Bpk.', 'Citra br. Simanjuntak'],
  'a new record''s name: honorifics at the front dropped, the rest as written'
);

-- ---------------------------------------------------------------------------
-- Commit
-- ---------------------------------------------------------------------------
select pg_temp.sebagai('41000000-0000-4000-8000-000000000004');
select throws_ok(
  $$ select * from public.commit_impor_peserta('41000000-0000-4000-8000-000000000e01',
       pg_temp.impor(pg_temp.dengan_kandidat('[]'::jsonb))) $$,
  '42501', null::text, 'pemilihan:read alone can''t commit'
);

select pg_temp.sebagai('41000000-0000-4000-8000-000000000001');
select throws_ok(
  $$ select * from public.commit_impor_peserta('41000000-0000-4000-8000-000000000e01', pg_temp.impor(pg_temp.dengan_kandidat(jsonb_build_array(
       pg_temp.baris('Uji Kembar', null, 'ambigu', 'baru',
         array['41000000-0000-4000-8000-0000000000c1', '41000000-0000-4000-8000-0000000000c2']::uuid[]))),
       '[{"kelompok_wilayah": "Wil. 1", "wilayah_id": null}]')) $$,
  '22023', 'Baris "Uji Kembar" (Wil. 1, baris 8) cocok dengan data jemaat yang ada, jadi tidak bisa dibuatkan jemaat baru.',
  'an Ambigu row never becomes a new jemaat'
);
select throws_ok(
  $$ select * from public.commit_impor_peserta('41000000-0000-4000-8000-000000000e01', pg_temp.impor(pg_temp.dengan_kandidat(jsonb_build_array(
       pg_temp.baris('Uji Kembar', null, 'ambigu', null,
         array['41000000-0000-4000-8000-0000000000c1', '41000000-0000-4000-8000-0000000000c2']::uuid[]))))) $$,
  '22023', 'Baris "Uji Kembar" (Wil. 1, baris 8) belum diputuskan.', 'an undecided Ambigu row refuses the commit'
);
select throws_ok(
  $$ select * from public.commit_impor_peserta('41000000-0000-4000-8000-000000000e01', pg_temp.impor(pg_temp.dengan_kandidat(jsonb_build_array(
       pg_temp.baris('Uji Kembar', null, 'ambigu', 'pakai',
         array['41000000-0000-4000-8000-0000000000c1', '41000000-0000-4000-8000-0000000000c2']::uuid[]))))) $$,
  '22023', 'Baris "Uji Kembar" (Wil. 1, baris 8): pilih jemaat yang dimaksud.', '"pakai" without a jemaat is refused'
);
select throws_ok(
  $$ select * from public.commit_impor_peserta('41000000-0000-4000-8000-000000000e01', pg_temp.impor(pg_temp.dengan_kandidat(jsonb_build_array(
       pg_temp.baris('Bpk. Uji Baru Pertama', null, 'tidak_ditemukan', 'baru'),
       pg_temp.baris('Uji Error', '41000000-0000-4000-8000-0000000000e0', 'error', 'pakai', p_dipilih => 'ya', p_tidak => 'ya'))),
       '[{"kelompok_wilayah": "Wil. 1", "wilayah_id": null}]')) $$,
  '22023', 'Masih ada 1 baris yang belum diputuskan (Dapat Memilih / Dapat Dipilih). Tidak ada yang disimpan.',
  'an error row without the panitia''s answer refuses the commit'
);
select throws_ok(
  $$ select * from public.commit_impor_peserta('41000000-0000-4000-8000-000000000e01', pg_temp.impor(pg_temp.dengan_kandidat(jsonb_build_array(
       pg_temp.baris('Bpk. Uji Baru Pertama', null, 'tidak_ditemukan', 'baru'),
       pg_temp.baris('Uji Akun Ada', '41000000-0000-4000-8000-0000000000e0', 'cocok', 'pakai', p_jawab_dipilih => false))),
       '[{"kelompok_wilayah": "Wil. 1", "wilayah_id": null}]')) $$,
  '22023', 'Baris "Uji Akun Ada" (Wil. 1, baris 8): Dapat Dipilih harus sesuai kolom di file.',
  'an answer against the file''s ticks is refused (candidates as the columns say)'
);
select throws_ok(
  $$ select * from public.commit_impor_peserta('41000000-0000-4000-8000-000000000e01', pg_temp.impor(pg_temp.dengan_kandidat(jsonb_build_array(
       pg_temp.baris('Bpk. Uji Baru Pertama', null, 'tidak_ditemukan', 'baru'))))) $$,
  '22023', 'Tentukan wilayah untuk jemaat baru dari sheet "Wil. 1".', 'a new record needs its sheet''s wilayah'
);
select throws_ok(
  $$ select * from public.commit_impor_peserta('41000000-0000-4000-8000-000000000e01', pg_temp.impor(pg_temp.dengan_kandidat(jsonb_build_array(
       pg_temp.baris('Bpk. Uji Baru Pertama', null, 'tidak_ditemukan', 'baru'))),
       '[{"kelompok_wilayah": "Wil. 1", "wilayah_id": "41000000-0000-4000-8000-00000000ffff"}]')) $$,
  '22023', 'Wilayah tidak ditemukan. Muat ulang halaman, lalu coba lagi.', 'an unknown wilayah is refused'
);
select throws_ok(
  $$ select * from public.commit_impor_peserta('41000000-0000-4000-8000-000000000e01', pg_temp.impor(pg_temp.dengan_kandidat(jsonb_build_array(
       pg_temp.baris('Ibu Uji Akun Ada', null, 'tidak_ditemukan', 'baru'))),
       '[{"kelompok_wilayah": "Wil. 1", "wilayah_id": null}]')) $$,
  '22023', 'Sudah ada jemaat bernama "Uji Akun Ada". Baca ulang file, lalu pilih jemaat itu.',
  'no new record when a jemaat with that name exists'
);
select throws_ok(
  $$ select * from public.commit_impor_peserta('41000000-0000-4000-8000-000000000e01', pg_temp.impor(pg_temp.dengan_kandidat(jsonb_build_array(
       pg_temp.baris('Uji Akun Ada', '41000000-0000-4000-8000-0000000000e0', 'cocok', 'pakai'))), '[]', 0)) $$,
  '22023', 'Masa berlaku password sementara harus 1–365 hari.', 'masa berlaku 1–365 days'
);
-- Fails at the last row, after creating the first one's jemaat.
select throws_ok(
  $$ select * from public.commit_impor_peserta('41000000-0000-4000-8000-000000000e01', pg_temp.impor(pg_temp.dengan_kandidat(jsonb_build_array(
       pg_temp.baris('Bpk. Uji Baru Pertama', null, 'tidak_ditemukan', 'baru'),
       pg_temp.baris('Uji Dobel', pg_temp.k(1), 'cocok', 'pakai'))),
       '[{"kelompok_wilayah": "Wil. 1", "wilayah_id": null}]')) $$,
  '23505', null::text, 'a commit failing in the middle (one jemaat on two rows) ...'
);
select pg_temp.sebagai(null);
select is(
  (select format('%s|%s|%s',
     (select count(*) from public.jemaat where sumber = 'impor_pemilihan'),
     (select count(*) from public.pemilihan_peserta where pemilihan_id = '41000000-0000-4000-8000-000000000e01'),
     (select count(*) from public.pemilihan_impor_akun where pemilihan_id = '41000000-0000-4000-8000-000000000e01'))),
  '0|0|0', '... and every refused commit left no new jemaat, no peserta, and no account rows'
);

-- The real commit.
create temporary table impor_x as
select pg_temp.dengan_kandidat(jsonb_build_array(
  pg_temp.baris('Ibu Uji Akun Anna', '41000000-0000-4000-8000-0000000000a0', 'cocok', 'pakai'),
  pg_temp.baris('Bpk. Uji Akun Lukas', '41000000-0000-4000-8000-0000000000b0', 'cocok', 'pakai', p_memilih => 'kosong', p_jawab_memilih => true),
  pg_temp.baris('Sdri. Uji Akun Nona', '41000000-0000-4000-8000-0000000000c0', 'cocok', 'pakai', p_memilih => 'tidak'),
  pg_temp.baris('Uji Kembar', '41000000-0000-4000-8000-0000000000c2', 'ambigu', 'pakai',
    array['41000000-0000-4000-8000-0000000000c1', '41000000-0000-4000-8000-0000000000c2']::uuid[]),
  pg_temp.baris('Bpk. Uji Baru Pertama', null, 'tidak_ditemukan', 'baru'),
  pg_temp.baris('Ibu Uji Baru Kedua', null, 'tidak_ditemukan', 'baru', p_kelompok => 'Wil. 2', p_dipilih => 'kosong', p_tidak => 'ya'),
  pg_temp.baris('Uji Tidak Dicentang', null, 'tidak_ditemukan', 'keluarkan'),
  pg_temp.baris('Uji Error Dijawab', null, 'error', 'baru', p_dipilih => 'ya', p_tidak => 'ya', p_jawab_dipilih => false)
)) as v;
grant select on impor_x to authenticated;

select pg_temp.sebagai('41000000-0000-4000-8000-000000000001');
select is(
  (select format('%s|%s|%s|%s|%s', jumlah_cocok, jumlah_baru, jumlah_dikeluarkan, jumlah_peserta, jumlah_akun)
   from public.commit_impor_peserta('41000000-0000-4000-8000-000000000e01', pg_temp.impor((select v from impor_x),
     '[{"kelompok_wilayah": "Wil. 1", "wilayah_id": "41000000-0000-4000-8000-0000000000d1"}, {"kelompok_wilayah": "Wil. 2", "wilayah_id": null}]', 45))),
  '14|3|1|17|14', 'commit: 14 matched, 3 new jemaat, 1 left out, 17 peserta, 14 accounts to make'
);
select pg_temp.sebagai(null);
select is(
  (select array_agg(format('%s|%s|%s|%s|%s', nama, nama_impor, coalesce(wilayah_id::text, '∅'), status_keanggotaan, perlu_verifikasi) order by nama)
   from public.jemaat where sumber = 'impor_pemilihan'),
  array[
    'Uji Baru Kedua|Ibu Uji Baru Kedua|∅|sidi|t',
    'Uji Baru Pertama|Bpk. Uji Baru Pertama|41000000-0000-4000-8000-0000000000d1|sidi|t',
    'Uji Error Dijawab|Uji Error Dijawab|41000000-0000-4000-8000-0000000000d1|sidi|t'
  ],
  'new records: name without honorific, the list''s spelling kept, mapped wilayah, sidi, perlu_verifikasi'
);
select is(
  (select count(*)::int from public.jemaat where nama like '%Tidak Dicentang%'), 0, 'an unticked row creates no jemaat ...'
);
select is(
  (select count(*)::int from public.pemilihan_peserta where pemilihan_id = '41000000-0000-4000-8000-000000000e01' and nama_tampilan = 'Uji Tidak Dicentang'),
  0, '... and is not a peserta'
);
select is(
  (select format('%s|%s', dikeluarkan, beres) from public.pemilihan_impor_baris
   where pemilihan_id = '41000000-0000-4000-8000-000000000e01' and nama = 'Uji Tidak Dicentang'),
  't|t', '... it is kept as a row left out'
);
select is(
  (select array_agg(format('%s|%s', nama_tampilan, dapat_dipilih) order by nama_tampilan) from public.pemilihan_peserta pp
   join public.jemaat j on j.id = pp.jemaat_id
   where pp.pemilihan_id = '41000000-0000-4000-8000-000000000e01' and j.sumber = 'impor_pemilihan'),
  array['Bpk. Uji Baru Pertama|t', 'Ibu Uji Baru Kedua|f', 'Uji Error Dijawab|f'],
  'new records are peserta under the list''s name, with dapat_dipilih from the ticks or the answer'
);
select is(
  (select masa_berlaku_password_hari from public.pemilihan where id = '41000000-0000-4000-8000-000000000e01'),
  45::smallint, 'the commit stores the masa berlaku'
);
select is(
  (select array_agg(format('%s:%s', j.nama, a.status) order by j.nama) from public.pemilihan_impor_akun a
   join public.jemaat j on j.id = a.jemaat_id
   where a.pemilihan_id = '41000000-0000-4000-8000-000000000e01' and a.status <> 'menunggu'),
  array['Uji Akun Anna:sudah_ada', 'Uji Akun Lukas:sudah_ada', 'Uji Akun Nona:sudah_ada'],
  'peserta who already have an account: sudah_ada (no second account); the rest wait'
);
select is(
  (select count(*)::int from public.pemilihan_impor_akun where pemilihan_id = '41000000-0000-4000-8000-000000000e01' and status = 'menunggu'),
  14, '... 14 menunggu, including non-voters (§18.8: every peserta)'
);

-- Re-import while draft: no duplicates; existing accounts stay sudah_ada.
create temporary table baru_pertama as select id from public.jemaat where nama = 'Uji Baru Pertama';
grant select on baru_pertama to authenticated;
select pg_temp.sebagai('41000000-0000-4000-8000-000000000001');
select is(
  (select format('%s|%s', jumlah_baru, jumlah_akun)
   from public.commit_impor_peserta('41000000-0000-4000-8000-000000000e01', pg_temp.impor(pg_temp.dengan_kandidat(jsonb_build_array(
     pg_temp.baris('Ibu Uji Akun Anna', '41000000-0000-4000-8000-0000000000a0', 'cocok', 'pakai'),
     pg_temp.baris('Bpk. Uji Akun Lukas', '41000000-0000-4000-8000-0000000000b0', 'cocok', 'pakai', p_memilih => 'kosong', p_jawab_memilih => true),
     pg_temp.baris('Sdri. Uji Akun Nona', '41000000-0000-4000-8000-0000000000c0', 'cocok', 'pakai', p_memilih => 'tidak'),
     pg_temp.baris('Bpk. Uji Baru Pertama', (select id from baru_pertama), 'cocok', 'pakai'))), '[]', 45))),
  '0|11', 're-import (the new record now matches): no new jemaat, 11 accounts to make'
);
select pg_temp.sebagai(null);
select is(
  (select format('%s|%s', count(*), count(*) filter (where status = 'sudah_ada'))
   from public.pemilihan_impor_akun where pemilihan_id = '41000000-0000-4000-8000-000000000e01'),
  '14|3', '... one account row per peserta, the existing accounts still sudah_ada'
);
select is(
  (select count(*)::int from public.jemaat where sumber = 'impor_pemilihan'), 3, '... the records from the first commit stay (for the secretariat)'
);

-- ---------------------------------------------------------------------------
-- The account run
-- ---------------------------------------------------------------------------
select pg_temp.sebagai('41000000-0000-4000-8000-000000000004');
select throws_ok($$ select public.pemilihan_akun_mulai('41000000-0000-4000-8000-000000000e01') $$, '42501', null::text, 'pemilihan:read alone can''t start a run');
select throws_ok($$ select * from public.pemilihan_akun_status('41000000-0000-4000-8000-000000000e01') $$, '42501', null::text, '... nor read the statuses');
select pg_temp.sebagai('41000000-0000-4000-8000-000000000003');
select throws_ok($$ select * from public.pemilihan_akun_belum_login('41000000-0000-4000-8000-000000000e01') $$, '42501', null::text, 'viewer can''t list accounts to reset');

select pg_temp.sebagai('41000000-0000-4000-8000-000000000001');
create temporary table run_a as select public.pemilihan_akun_mulai('41000000-0000-4000-8000-000000000e01') as token;
grant select on run_a to authenticated;
select ok((select token from run_a) is not null, 'the panitia starts a run');
select throws_ok(
  $$ select public.pemilihan_akun_mulai('41000000-0000-4000-8000-000000000e01') $$,
  '55P03', 'Pembuatan akun untuk pemilihan ini sedang berjalan di tempat lain. Tunggu sampai selesai, atau coba lagi dalam 2 menit.',
  'a second run for the same election is refused while the first holds the lease'
);
select is(
  (select format('%s|%s', berjalan, mode) from public.pemilihan_akun_proses('41000000-0000-4000-8000-000000000e01')),
  't|menunggu', 'pemilihan_akun_proses says a run is going'
);
select throws_ok(
  $$ select * from public.pemilihan_akun_klaim('41000000-0000-4000-8000-000000000e01', gen_random_uuid()) $$,
  '55P03', null::text, 'another token can''t claim rows'
);
create temporary table klaim_1 as
  select * from public.pemilihan_akun_klaim('41000000-0000-4000-8000-000000000e01', (select token from run_a), 5);
grant select on klaim_1 to authenticated;
select is((select count(*)::int from klaim_1), 5, 'the run claims a batch of at most the given size');
select ok(
  (select bool_and(berlaku_sampai between now() + interval '44 days 23 hours' and now() + interval '45 days 1 hour') from klaim_1),
  '... each with the election''s 45-day expiry'
);
select ok(
  (select bool_and(nama_tampilan is not null) and bool_and(jemaat_id is not null) from klaim_1), '... with the names for the username and the slip'
);

-- Two of them: one account really made (as GoTrue + 0039's trigger would), one failed.
select pg_temp.sebagai(null);
insert into auth.users (id, email, raw_app_meta_data)
select '41000000-0000-4000-8000-0000000000f1', 'uji.calon01@masuk.test',
       jsonb_build_object('portal_username', 'uji.calon01', 'portal_jemaat_id', pg_temp.k(1),
                          'portal_password_berlaku_sampai', (select berlaku_sampai from klaim_1 where jemaat_id = pg_temp.k(1)));
select pg_temp.sebagai('41000000-0000-4000-8000-000000000001');
select lives_ok(
  $$ select public.pemilihan_akun_catat('41000000-0000-4000-8000-000000000e01', jsonb_build_array(
       jsonb_build_object('jemaat_id', pg_temp.k(1), 'status', 'dibuat'),
       jsonb_build_object('jemaat_id', pg_temp.k(2), 'status', 'gagal', 'error', 'Akun gagal dibuat. Coba lagi.'),
       jsonb_build_object('jemaat_id', pg_temp.k(3), 'status', 'dibuat'))) $$,
  'the run records its results'
);
select is(
  (select array_agg(format('%s|%s|%s', s.nama_tampilan, s.status, coalesce(s.error, '∅')) order by s.nama_tampilan)
   from public.pemilihan_akun_status('41000000-0000-4000-8000-000000000e01') s where s.jemaat_id in (pg_temp.k(1), pg_temp.k(2), pg_temp.k(3))),
  array['Uji Calon 01|dibuat|∅', 'Uji Calon 02|gagal|Akun gagal dibuat. Coba lagi.', 'Uji Calon 03|gagal|Akun tidak ditemukan setelah dibuat. Coba lagi.'],
  'dibuat only with a real account; a failure keeps its reason; the other rows are unaffected'
);
select pg_temp.sebagai(null);
select ok(
  (select password_sementara_berlaku_sampai between now() + interval '44 days 23 hours' and now() + interval '45 days 1 hour'
   from public.profiles where id = '41000000-0000-4000-8000-0000000000f1'),
  'the account trigger stores the expiry from app_metadata'
);
select is(
  (select count(*)::int from public.pemilihan_impor_akun where pemilihan_id = '41000000-0000-4000-8000-000000000e01' and status = 'menunggu'),
  8, 'the others still wait (11 − 3)'
);

select pg_temp.sebagai('41000000-0000-4000-8000-000000000001');
select lives_ok(
  $$ select public.pemilihan_akun_selesai('41000000-0000-4000-8000-000000000e01', (select token from run_a)) $$, 'the run ends'
);
select is(
  (select berjalan from public.pemilihan_akun_proses('41000000-0000-4000-8000-000000000e01')), false, '... and releases the lease'
);

-- "Coba lagi yang gagal": only the failed rows.
create temporary table run_b as select public.pemilihan_akun_mulai('41000000-0000-4000-8000-000000000e01', 'gagal') as token;
grant select on run_b to authenticated;
select is(
  (select array_agg(nama_tampilan order by nama_tampilan) from public.pemilihan_akun_klaim('41000000-0000-4000-8000-000000000e01', (select token from run_b))),
  array['Uji Calon 02', 'Uji Calon 03'], 'a retry run claims only the rows that failed'
);
select lives_ok(
  $$ select public.pemilihan_akun_catat('41000000-0000-4000-8000-000000000e01', jsonb_build_array(
       jsonb_build_object('jemaat_id', pg_temp.k(2), 'status', 'gagal', 'error', 'Masih gagal.'),
       jsonb_build_object('jemaat_id', pg_temp.k(3), 'status', 'gagal', 'error', 'Masih gagal.'))) $$,
  'they fail again'
);
select is(
  (select count(*)::int from public.pemilihan_akun_klaim('41000000-0000-4000-8000-000000000e01', (select token from run_b))),
  0, '... and the same retry run doesn''t claim them twice'
);

-- A lapsed lease (closed page) can be taken over.
select pg_temp.sebagai(null);
update public.pemilihan_proses_akun set berlaku_sampai = now() - interval '1 second' where pemilihan_id = '41000000-0000-4000-8000-000000000e01';
select pg_temp.sebagai('41000000-0000-4000-8000-000000000001');
select throws_ok(
  $$ select * from public.pemilihan_akun_klaim('41000000-0000-4000-8000-000000000e01', (select token from run_b)) $$,
  '55P03', null::text, 'a lapsed run can''t go on'
);
select ok(
  (select public.pemilihan_akun_mulai('41000000-0000-4000-8000-000000000e01') is not null), '... and a new run takes over'
);

-- An account made elsewhere counts as sudah_ada; leaving a peserta out drops its row.
select pg_temp.sebagai(null);
insert into auth.users (id, email, raw_app_meta_data) values
  ('41000000-0000-4000-8000-0000000000f4', 'uji.calon04@masuk.test',
   jsonb_build_object('portal_username', 'uji.calon04', 'portal_jemaat_id', pg_temp.k(4)));
select pg_temp.sebagai('41000000-0000-4000-8000-000000000001');
select is(
  (select status from public.pemilihan_akun_status('41000000-0000-4000-8000-000000000e01') where jemaat_id = pg_temp.k(4)),
  'sudah_ada', 'a waiting row whose jemaat got an account elsewhere reads sudah_ada'
);
select lives_ok(
  $$ select * from public.perbarui_baris_impor(
       (select id from public.pemilihan_impor_baris where pemilihan_id = '41000000-0000-4000-8000-000000000e01' and jemaat_id = pg_temp.k(5)),
       p_dikeluarkan => true) $$,
  'the panitia leaves a peserta out after the commit'
);
select is(
  (select count(*)::int from public.pemilihan_akun_status('41000000-0000-4000-8000-000000000e01') where jemaat_id = pg_temp.k(5)),
  0, '... and its account row goes with it'
);

-- Draft or dibuka only.
select pg_temp.sebagai(null);
insert into public.pemilihan (id, nama) values ('41000000-0000-4000-8000-000000000e09', 'Pemilihan Uji Tutup');
alter table public.pemilihan disable trigger pemilihan_guard;
update public.pemilihan set status = 'ditutup' where id = '41000000-0000-4000-8000-000000000e09';
alter table public.pemilihan enable trigger pemilihan_guard;
select pg_temp.sebagai('41000000-0000-4000-8000-000000000001');
select throws_ok(
  $$ select public.pemilihan_akun_mulai('41000000-0000-4000-8000-000000000e09') $$,
  '22023', 'Akun portal untuk peserta hanya bisa dibuat atau direset selama pemilihan masih draft atau dibuka.',
  'no account run for a closed election'
);
select throws_ok(
  $$ select * from public.pemilihan_akun_belum_login('41000000-0000-4000-8000-000000000e09') $$,
  '22023', null::text, '... nor the bulk reset'
);

-- ---------------------------------------------------------------------------
-- Bulk reset list, resets with an expiry
-- ---------------------------------------------------------------------------
select pg_temp.sebagai(null);
-- L changed the temporary password after signing in.
update public.profiles set wajib_ganti_password = false, password_sementara_berlaku_sampai = null
where id = '41000000-0000-4000-8000-000000000007';
select pg_temp.sebagai('41000000-0000-4000-8000-000000000001');
select is(
  (select array_agg(username order by username) from public.pemilihan_akun_belum_login('41000000-0000-4000-8000-000000000e01')),
  array['uji.anna', 'uji.calon01', 'uji.calon04'],
  'never got past the temporary password: username accounts of peserta only (L changed it, N is an email account)'
);
select is(
  (select format('%s|%s', username, berlaku_sampai = now() + interval '100 days')
   from public.siapkan_reset_password('41000000-0000-4000-8000-000000000006', now() + interval '100 days')),
  'uji.anna|t', 'the reset with an expiry returns it ...'
);
select pg_temp.sebagai(null);
select is(
  (select format('%s|%s', wajib_ganti_password, password_sementara_berlaku_sampai = now() + interval '100 days')
   from public.profiles where id = '41000000-0000-4000-8000-000000000006'),
  't|t', '... and stores it with the flag'
);
select pg_temp.sebagai('41000000-0000-4000-8000-000000000001');
select ok(
  (select berlaku_sampai between now() + interval '29 days 23 hours' and now() + interval '30 days 1 hour'
   from public.siapkan_reset_password('41000000-0000-4000-8000-000000000007')),
  '0039''s one-argument reset now gives 30 days'
);
select throws_ok(
  $$ select * from public.siapkan_reset_password('41000000-0000-4000-8000-000000000006', now() - interval '1 day') $$,
  '22023', 'Masa berlaku password sementara tidak valid.', 'an expiry in the past is refused'
);
select pg_temp.sebagai('41000000-0000-4000-8000-000000000003');
select throws_ok(
  $$ select * from public.siapkan_reset_password('41000000-0000-4000-8000-000000000006', now() + interval '1 day') $$,
  '42501', null::text, 'viewer: refused (permission first)'
);

-- ---------------------------------------------------------------------------
-- Expiring temporary passwords
-- ---------------------------------------------------------------------------
select pg_temp.sebagai(null);
insert into auth.users (id, email, raw_app_meta_data) values
  ('41000000-0000-4000-8000-0000000000f6', 'uji.calon06@masuk.test',
   jsonb_build_object('portal_username', 'uji.calon06', 'portal_jemaat_id', pg_temp.k(6)));
select ok(
  (select password_sementara_berlaku_sampai between now() + interval '29 days 23 hours' and now() + interval '30 days 1 hour'
   from public.profiles where id = '41000000-0000-4000-8000-0000000000f6'),
  'without an expiry in app_metadata the account gets 30 days'
);
update public.profiles set password_sementara_berlaku_sampai = now() - interval '1 minute' where id = '41000000-0000-4000-8000-0000000000f6';
select pg_temp.sebagai('41000000-0000-4000-8000-0000000000f6');
select throws_ok(
  $$ select public.selesai_ganti_password_sementara() $$,
  'PT410', 'Password sementara sudah tidak berlaku. Hubungi panitia.', 'an expired temporary password can''t be cleared'
);
select throws_ok($$ select * from portal.profil_saya() $$, 'PT428', null::text, '... so the portal stays closed (PT428)');
select pg_temp.sebagai(null);
select is(
  (select wajib_ganti_password from public.profiles where id = '41000000-0000-4000-8000-0000000000f6'), true, '... and the flag stays on'
);
update public.profiles set password_sementara_berlaku_sampai = now() + interval '1 day' where id = '41000000-0000-4000-8000-0000000000f6';
select pg_temp.sebagai('41000000-0000-4000-8000-0000000000f6');
select lives_ok($$ select public.selesai_ganti_password_sementara() $$, 'a valid one is cleared after the change');
select pg_temp.sebagai(null);
select is(
  (select format('%s|%s', wajib_ganti_password, coalesce(password_sementara_berlaku_sampai::text, '∅'))
   from public.profiles where id = '41000000-0000-4000-8000-0000000000f6'),
  'f|∅', '... flag and expiry both cleared'
);

-- ---------------------------------------------------------------------------
-- The portal: only voters see the election
-- ---------------------------------------------------------------------------
select pg_temp.sebagai(null);
update public.pemilihan set dibuka_pada = now() - interval '1 minute' where id = '41000000-0000-4000-8000-000000000e01';
-- Bring Calon 05 back (left out above) so it can still open; then open it.
update public.pemilihan_impor_baris set dikeluarkan = false
where pemilihan_id = '41000000-0000-4000-8000-000000000e01' and jemaat_id = pg_temp.k(5);
insert into public.pemilihan_peserta (pemilihan_id, jemaat_id, nama_tampilan, dapat_memilih, dapat_dipilih)
values ('41000000-0000-4000-8000-000000000e01', pg_temp.k(5), 'Uji Calon 05', true, true);
select pg_temp.sebagai('41000000-0000-4000-8000-000000000001');
select lives_ok(
  $$ update public.pemilihan set status = 'dibuka' where id = '41000000-0000-4000-8000-000000000e01' $$, 'the election opens'
);
select pg_temp.sebagai(null);
select pg_temp.sebagai('41000000-0000-4000-8000-000000000008');
select is(
  (select count(*)::int from portal.pemilihan_aktif_saya()), 0, 'a peserta without dapat_memilih sees no election in the portal'
);
select throws_ok(
  $$ select * from portal.berikan_suara('41000000-0000-4000-8000-000000000e01',
       array(select pg_temp.k(i) from generate_series(1, 10) as i), array(select pg_temp.k(i) from generate_series(1, 5) as i)) $$,
  'PM002', null::text, '... and berikan_suara refuses them'
);
select pg_temp.sebagai(null);
update public.profiles set wajib_ganti_password = false where id = '41000000-0000-4000-8000-000000000007';
select pg_temp.sebagai('41000000-0000-4000-8000-000000000007');
select is(
  (select array_agg(format('%s|%s', nama, dapat_memilih)) from portal.pemilihan_aktif_saya()),
  array['Pemilihan Uji Akun|t'], 'a voter (Lukas, confirmed at commit) sees it'
);

-- ---------------------------------------------------------------------------
-- Reads for the preview
-- ---------------------------------------------------------------------------
select pg_temp.sebagai('41000000-0000-4000-8000-000000000001');
select is(
  (select array_agg(format('%s:%s', nama, punya_akun) order by nama) from public.pemilihan_daftar_jemaat()
   where id in ('41000000-0000-4000-8000-0000000000a0', '41000000-0000-4000-8000-0000000000e0')),
  array['Uji Akun Ada:f', 'Uji Akun Anna:t'], 'pemilihan_daftar_jemaat says who already has an account'
);
select ok(
  (select count(*) from public.pemilihan_daftar_wilayah() where nama = 'Wilayah Uji Satu') = 1, 'the panitia lists the wilayah'
);
select pg_temp.sebagai('41000000-0000-4000-8000-000000000004');
select throws_ok($$ select * from public.pemilihan_daftar_wilayah() $$, '42501', null::text, 'pemilihan:read alone can''t');

-- Records an import made show up for "Perlu verifikasi".
select pg_temp.sebagai(null);
select is(
  (select count(*)::int from public.jemaat where perlu_verifikasi and sumber = 'impor_pemilihan'), 3,
  'the new records are waiting for verification'
);

select * from finish();
rollback;
