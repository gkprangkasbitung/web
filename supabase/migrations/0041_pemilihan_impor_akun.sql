-- Stage 14e: the peserta import creates jemaat records and Portal Jemaat
-- accounts (brief §18.8).
--
-- 1. jemaat: sumber ('manual' | 'impor_pemilihan'), perlu_verifikasi, and
--    nama_impor (the name exactly as the list wrote it). sumber and
--    nama_impor are set once, at insert.
-- 2. profiles.password_sementara_berlaku_sampai: a temporary password
--    expires. Set by the account trigger (from app_metadata, default 30
--    days) and by every reset; cleared after the forced change. The login
--    is refused once it has passed (the app), and the flag can't be cleared
--    any more (selesai_ganti_password_sementara), so an expired temporary
--    password opens nothing: every portal function still answers PT428.
-- 3. pemilihan.masa_berlaku_password_hari: chosen in the import preview,
--    used for the accounts that import creates and for the panitia's bulk
--    reset.
-- 4. commit_impor_peserta(p_pemilihan_id, p_payload): the one write of an
--    import. In one transaction: creates the jemaat records the panitia
--    ticked, replaces pemilihan_impor_baris and pemilihan_peserta, and fills
--    pemilihan_impor_akun. Refused (nothing written, new jemaat included)
--    while any row is undecided. 0040's impor_peserta_pemilihan, which
--    allowed saving undecided rows, is dropped.
-- 5. pemilihan_impor_akun: one row per peserta, the account status
--    (menunggu / dibuat / sudah_ada / gagal + error). The app creates the
--    accounts in small batches through GoTrue (outside any transaction),
--    so the state lives here and a run can be resumed after a closed page
--    or a restart. pemilihan_proses_akun is the lease that lets only one
--    run per election go at a time. Neither table has a policy: they are
--    read and written only through the functions below (pemilihan:update).
--    No password is stored anywhere, here included.
-- 6. The panitia's bulk reset: pemilihan_akun_belum_login() lists the
--    election's username accounts still on their temporary password, and
--    siapkan_reset_password gains an overload with the expiry.
-- 7. portal.pemilihan_aktif_saya() returns only elections the caller may
--    vote in (dapat_memilih): the portal shows nothing about an election to
--    anyone else (§18.8). berikan_suara is unchanged.
-- 8. pemilihan_daftar_jemaat() gains punya_akun; pemilihan_daftar_wilayah()
--    is new (the panitia can't read wilayah).
--
-- Nothing here touches pemilihan_partisipasi or pemilihan_suara.

-- ---------------------------------------------------------------------------
-- 1. jemaat provenance
-- ---------------------------------------------------------------------------

alter table public.jemaat
  add column sumber text not null default 'manual',
  add column perlu_verifikasi boolean not null default false,
  add column nama_impor text,
  add constraint jemaat_sumber_check check (sumber in ('manual', 'impor_pemilihan')),
  add constraint jemaat_nama_impor_check
    check (nama_impor is null or (btrim(nama_impor) <> '' and char_length(nama_impor) <= 200));

comment on column public.jemaat.sumber is
  'Where the record came from: manual (Data Jemaat) or impor_pemilihan (created by a Pemilihan peserta import, brief §18.8). Set once.';
comment on column public.jemaat.perlu_verifikasi is
  'The secretariat still has to check or complete this record (records created by an import start as true).';
comment on column public.jemaat.nama_impor is
  'The name exactly as the imported list wrote it (honorific included). Set once.';

create or replace function private.jemaat_asal_tetap()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.sumber is distinct from old.sumber or new.nama_impor is distinct from old.nama_impor then
    raise exception using errcode = '22023', message = 'Asal data jemaat tidak bisa diubah.';
  end if;
  return new;
end;
$$;

revoke all on function private.jemaat_asal_tetap() from public;

create trigger jemaat_asal_tetap
  before update of sumber, nama_impor on public.jemaat
  for each row execute function private.jemaat_asal_tetap();

-- ---------------------------------------------------------------------------
-- 2–3. Expiring temporary passwords
-- ---------------------------------------------------------------------------

-- Not writable by authenticated: 0019's column grant (full_name, avatar_url)
-- still applies.
alter table public.profiles add column password_sementara_berlaku_sampai timestamptz;

comment on column public.profiles.password_sementara_berlaku_sampai is
  'Until when the temporary password may be used (brief §18.8). Null once changed.';

alter table public.pemilihan
  add column masa_berlaku_password_hari smallint not null default 30,
  add constraint pemilihan_masa_berlaku_password_check check (masa_berlaku_password_hari between 1 and 365);

comment on column public.pemilihan.masa_berlaku_password_hari is
  'How many days the temporary passwords this election''s import (and bulk reset) issue stay valid.';

-- As in 0039, plus the expiry: app_metadata portal_password_berlaku_sampai
-- (set by our server), otherwise 30 days.
create or replace function private.handle_new_portal_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_username text := new.raw_app_meta_data ->> 'portal_username';
  v_jemaat_id uuid;
  v_nama text;
  v_berlaku timestamptz;
begin
  if v_username is null
    or (tg_op = 'UPDATE' and old.raw_app_meta_data ->> 'portal_username' is not null)
    or exists (select 1 from public.profiles p where p.id = new.id and p.username is not null)
  then
    return new;
  end if;

  if split_part(lower(new.email), '@', 1) <> v_username then
    raise exception using errcode = '22023', message = 'Email akun tidak sesuai dengan username.';
  end if;

  v_jemaat_id := (new.raw_app_meta_data ->> 'portal_jemaat_id')::uuid;
  select j.nama into v_nama from public.jemaat j where j.id = v_jemaat_id;
  if not found then
    raise exception using errcode = 'P0002', message = 'Jemaat tidak ditemukan.';
  end if;
  if exists (select 1 from public.profiles p where p.jemaat_id = v_jemaat_id) then
    raise exception using errcode = '23505', message = 'Jemaat ini sudah terhubung ke akun lain.';
  end if;

  v_berlaku := coalesce(
    (new.raw_app_meta_data ->> 'portal_password_berlaku_sampai')::timestamptz,
    now() + interval '30 days'
  );

  update public.profiles
  set username = v_username,
      jemaat_id = v_jemaat_id,
      full_name = v_nama,
      wajib_ganti_password = true,
      password_sementara_berlaku_sampai = v_berlaku
  where id = new.id;
  if not found then
    raise exception using errcode = 'P0002', message = 'Profil akun tidak ditemukan.';
  end if;

  return new;
end;
$$;

-- The reset itself (0039's rules), with the expiry of the new temporary
-- password. Both public overloads below call it after their own
-- permission check, so a refused caller learns nothing about the target.
create or replace function private.siapkan_reset_password(p_user_id uuid, p_berlaku_sampai timestamptz)
returns table (nama text, username text, email text, berlaku_sampai timestamptz)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_profile record;
begin
  if p_berlaku_sampai is null or p_berlaku_sampai <= now() or p_berlaku_sampai > now() + interval '366 days' then
    raise exception using errcode = '22023', message = 'Masa berlaku password sementara tidak valid.';
  end if;

  select p.id, p.full_name, p.username, p.email, p.jemaat_id, j.nama as jemaat_nama
  into v_profile
  from public.profiles p
  left join public.jemaat j on j.id = p.jemaat_id
  where p.id = p_user_id
  for update of p;
  if not found then
    raise exception using errcode = 'P0002', message = 'Pengguna tidak ditemukan.';
  end if;

  if p_user_id = auth.uid() then
    raise exception using errcode = '22023', message = 'Password akun sendiri tidak bisa direset dari sini.';
  end if;
  if v_profile.jemaat_id is null then
    raise exception using errcode = '22023', message = 'Hanya akun jemaat yang bisa direset passwordnya.';
  end if;
  if exists (select 1 from public.user_roles ur where ur.user_id = p_user_id) then
    raise exception using
      errcode = '22023',
      message = 'Password akun pengurus tidak bisa direset dari sini.';
  end if;

  update public.profiles
  set wajib_ganti_password = true, password_sementara_berlaku_sampai = p_berlaku_sampai
  where id = p_user_id;
  delete from auth.sessions s where s.user_id = p_user_id;

  return query
    select
      coalesce(v_profile.jemaat_nama, nullif(btrim(v_profile.full_name), ''), v_profile.email::text),
      v_profile.username::text,
      v_profile.email::text,
      p_berlaku_sampai;
end;
$$;

revoke all on function private.siapkan_reset_password(uuid, timestamptz) from public, anon, authenticated, service_role;

-- 0039's signature, now also returning berlaku_sampai (30 days).
drop function public.siapkan_reset_password(uuid);

create function public.siapkan_reset_password(p_user_id uuid)
returns table (nama text, username text, email text, berlaku_sampai timestamptz)
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not (
    public.has_permission(auth.uid(), 'users', 'update')
    or public.has_permission(auth.uid(), 'pemilihan', 'update')
  ) then
    raise exception using errcode = '42501', message = 'Kamu tidak punya akses untuk tindakan ini.';
  end if;
  return query select * from private.siapkan_reset_password(p_user_id, now() + interval '30 days');
end;
$$;

-- With a chosen expiry (the panitia's bulk reset uses the election's
-- masa_berlaku_password_hari).
create function public.siapkan_reset_password(p_user_id uuid, p_berlaku_sampai timestamptz)
returns table (nama text, username text, email text, berlaku_sampai timestamptz)
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not (
    public.has_permission(auth.uid(), 'users', 'update')
    or public.has_permission(auth.uid(), 'pemilihan', 'update')
  ) then
    raise exception using errcode = '42501', message = 'Kamu tidak punya akses untuk tindakan ini.';
  end if;
  return query select * from private.siapkan_reset_password(p_user_id, p_berlaku_sampai);
end;
$$;

-- As in 0039, plus: an expired temporary password can't be "changed" from
-- the portal (PT410); the flag stays on and the panitia resets it. Clears
-- the expiry with the flag.
create or replace function public.selesai_ganti_password_sementara()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception using errcode = '42501', message = 'Kamu tidak punya akses untuk tindakan ini.';
  end if;
  if exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.wajib_ganti_password and p.password_sementara_berlaku_sampai <= now()
  ) then
    raise exception using errcode = 'PT410', message = 'Password sementara sudah tidak berlaku. Hubungi panitia.';
  end if;
  update public.profiles
  set wajib_ganti_password = false, password_sementara_berlaku_sampai = null
  where id = auth.uid();
end;
$$;

revoke all on function public.siapkan_reset_password(uuid) from public, anon, service_role;
revoke all on function public.siapkan_reset_password(uuid, timestamptz) from public, anon, service_role;
grant execute on function public.siapkan_reset_password(uuid) to authenticated;
grant execute on function public.siapkan_reset_password(uuid, timestamptz) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Committing an import
-- ---------------------------------------------------------------------------

-- The name a new jemaat record gets (§18.8): the list's name with the
-- honorifics and titles at the front removed (the same words as
-- lib/nama-jemaat.ts), keeping the rest as written. "Bpk.Yohanes" counts
-- as "Bpk. Yohanes". A name that is only an honorific is kept whole.
-- Mirrored by namaJemaatBaru() in src/lib/nama-jemaat.ts.
create or replace function private.pemilihan_nama_jemaat_baru(p_nama text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := regexp_replace(btrim(p_nama), '[[:space:]]+', ' ', 'g');
  m text[];
begin
  loop
    m := regexp_match(v, '^([^[:space:].]+)(\.*)[[:space:]]*(.*)$');
    exit when m is null
      or m[3] = ''
      or not (lower(m[1]) = any (array[
        'bpk', 'bapak', 'bp', 'ibu', 'ib', 'sdr', 'sdri', 'saudara', 'saudari',
        'pdt', 'pnt', 'dkn', 'st', 'em', 'dr', 'drs', 'dra', 'ir', 'prof'
      ]));
    v := m[3];
  end loop;
  return v;
end;
$$;

revoke all on function private.pemilihan_nama_jemaat_baru(text) from public, anon, authenticated, service_role;

-- pemilihan_impor_akun follows the peserta list: a row per peserta,
-- menunggu while its jemaat has no account and sudah_ada when it has one
-- (made here or elsewhere). An account that was deleted waits again. Rows
-- of jemaat no longer on the list are dropped, except accounts made here.
create or replace function private.pemilihan_sinkron_akun(p_pemilihan_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  delete from public.pemilihan_impor_akun a
  where a.pemilihan_id = p_pemilihan_id
    and a.status <> 'dibuat'
    and not exists (
      select 1 from public.pemilihan_peserta pp where pp.pemilihan_id = a.pemilihan_id and pp.jemaat_id = a.jemaat_id
    );

  update public.pemilihan_impor_akun a
  set status = 'menunggu', error = null
  where a.pemilihan_id = p_pemilihan_id
    and a.status in ('dibuat', 'sudah_ada')
    and not exists (select 1 from public.profiles pr where pr.jemaat_id = a.jemaat_id);

  update public.pemilihan_impor_akun a
  set status = 'sudah_ada', error = null, diproses_pada = now()
  where a.pemilihan_id = p_pemilihan_id
    and a.status in ('menunggu', 'gagal')
    and exists (select 1 from public.profiles pr where pr.jemaat_id = a.jemaat_id);

  insert into public.pemilihan_impor_akun (pemilihan_id, jemaat_id, status, diproses_pada)
  select
    pp.pemilihan_id,
    pp.jemaat_id,
    case when exists (select 1 from public.profiles pr where pr.jemaat_id = pp.jemaat_id) then 'sudah_ada' else 'menunggu' end,
    case when exists (select 1 from public.profiles pr where pr.jemaat_id = pp.jemaat_id) then now() end
  from public.pemilihan_peserta pp
  where pp.pemilihan_id = p_pemilihan_id
  on conflict (pemilihan_id, jemaat_id) do nothing;
end;
$$;

-- Commits a previewed import (brief §18.8, step 3). p_payload:
--   baris: [ { the 0040 row fields: sumber, kelompok_wilayah, baris, nomor,
--              nama, domisili, tanda_memilih, tanda_dipilih,
--              tanda_tidak_dipilih, usia, keterangan, kategori,
--              calon_jemaat_ids, catatan, jemaat_id;
--              keputusan: 'pakai' (jemaat_id) | 'baru' | 'keluarkan';
--              dapat_memilih / dapat_dipilih: the panitia's answer where
--              the columns didn't decide (null otherwise) } ],
--   wilayah: [ { kelompok_wilayah, wilayah_id (null = tanpa wilayah) } ]
--            for every sheet with a 'baru' row,
--   status_keanggotaan: for the new records (default 'sidi'),
--   masa_berlaku_hari: 1–365 (default 30).
--
-- dapat_memilih / dapat_dipilih are derived from the ticks as in 0040; an
-- answer is accepted only where the ticks left the value open (an unknown
-- or conflicting tick, or a blank Dapat Memilih), never against them.
-- 'baru' only for a row no jemaat matched (never Ambigu), and not when a
-- jemaat with the same name already exists. A 'cocok' row keeps its match.
-- Every row must be decided; otherwise nothing is written at all.
create or replace function public.commit_impor_peserta(p_pemilihan_id uuid, p_payload jsonb)
returns table (
  jumlah_cocok int,
  jumlah_baru int,
  jumlah_dikeluarkan int,
  jumlah_peserta int,
  jumlah_akun int
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_baris jsonb;
  v_wilayah jsonb;
  v_status_anggota text;
  v_hari int;
  v_n int;
  v_e jsonb;
  v_i bigint;
  x record;
  v_memilih boolean;
  v_konfirmasi boolean;
  v_dipilih boolean;
  v_jemaat uuid;
  v_wilayah_id uuid;
  v_keluar boolean;
  v_nama text;
  v_constraint text;
  v_baru int := 0;
  v_belum int;
  v_row public.pemilihan_impor_baris;
begin
  if not public.has_permission(auth.uid(), 'pemilihan', 'update') then
    raise exception using errcode = '42501', message = 'Kamu tidak punya akses untuk tindakan ini.';
  end if;

  -- FOR UPDATE: an opening (or another import) waits for this one.
  select pm.status into v_status from public.pemilihan pm where pm.id = p_pemilihan_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Pemilihan tidak ditemukan.';
  end if;
  if v_status <> 'draft' then
    raise exception using errcode = 'PM010', message = 'Daftar peserta tidak bisa diubah setelah pemilihan dibuka.';
  end if;

  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception using errcode = '22023', message = 'Data impor tidak valid.';
  end if;
  v_baris := p_payload -> 'baris';
  v_wilayah := coalesce(p_payload -> 'wilayah', '[]'::jsonb);
  if v_baris is null or jsonb_typeof(v_baris) <> 'array' or jsonb_typeof(v_wilayah) <> 'array' then
    raise exception using errcode = '22023', message = 'Data impor tidak valid.';
  end if;
  v_n := jsonb_array_length(v_baris);
  if v_n = 0 then
    raise exception using errcode = '22023', message = 'Tidak ada baris peserta untuk diimpor.';
  end if;
  if v_n > 5000 then
    raise exception using errcode = '22023', message = 'Maksimal 5000 baris peserta sekali impor.';
  end if;
  if exists (select 1 from jsonb_array_elements(v_baris) as e (v) where jsonb_typeof(e.v) <> 'object')
    or exists (select 1 from jsonb_array_elements(v_wilayah) as e (v) where jsonb_typeof(e.v) <> 'object')
  then
    raise exception using errcode = '22023', message = 'Data impor tidak valid.';
  end if;

  v_status_anggota := coalesce(p_payload ->> 'status_keanggotaan', 'sidi');
  if v_status_anggota not in ('simpatisan', 'baptis_anak', 'sidi', 'anggota_penuh') then
    raise exception using errcode = '22023', message = 'Status keanggotaan tidak dikenal.';
  end if;
  begin
    v_hari := coalesce((p_payload ->> 'masa_berlaku_hari')::int, 30);
  exception when others then
    raise exception using errcode = '22023', message = 'Masa berlaku password sementara harus 1–365 hari.';
  end;
  if v_hari not between 1 and 365 then
    raise exception using errcode = '22023', message = 'Masa berlaku password sementara harus 1–365 hari.';
  end if;

  delete from public.pemilihan_peserta pp where pp.pemilihan_id = p_pemilihan_id;
  delete from public.pemilihan_impor_baris b where b.pemilihan_id = p_pemilihan_id;

  for v_e, v_i in select e.v, e.i from jsonb_array_elements(v_baris) with ordinality as e (v, i) loop
    begin
      select * into strict x
      from jsonb_to_record(v_e) as r (
        sumber text, kelompok_wilayah text, baris int, nomor text, nama text, domisili text,
        tanda_memilih text, tanda_dipilih text, tanda_tidak_dipilih text, usia text, keterangan text,
        kategori text, calon_jemaat_ids uuid[], catatan text[], jemaat_id uuid,
        keputusan text, dapat_memilih boolean, dapat_dipilih boolean
      );
    exception when others then
      raise exception using errcode = '22023', message = 'Data impor tidak valid.';
    end;

    v_nama := regexp_replace(btrim(coalesce(x.nama, '')), '[[:space:]]+', ' ', 'g');

    -- What the ticks say (as 0040).
    v_memilih := case x.tanda_memilih when 'ya' then true when 'tidak' then false when 'kosong' then false end;
    v_konfirmasi := x.tanda_memilih = 'kosong';
    v_dipilih := case
      when x.tanda_dipilih = 'ya' and x.tanda_tidak_dipilih in ('kosong', 'tidak') then true
      when x.tanda_tidak_dipilih = 'ya' and x.tanda_dipilih in ('kosong', 'tidak') then false
    end;

    -- The panitia's answers, only where the ticks left the value open.
    if x.dapat_memilih is not null then
      if v_memilih is not null and not v_konfirmasi and x.dapat_memilih is distinct from v_memilih then
        raise exception using
          errcode = '22023',
          message = format('Baris "%s" (%s, baris %s): Dapat Memilih harus sesuai kolom di file.', v_nama, x.kelompok_wilayah, x.baris);
      end if;
      v_memilih := x.dapat_memilih;
      v_konfirmasi := false;
    end if;
    if x.dapat_dipilih is not null then
      if v_dipilih is not null and x.dapat_dipilih is distinct from v_dipilih then
        raise exception using
          errcode = '22023',
          message = format('Baris "%s" (%s, baris %s): Dapat Dipilih harus sesuai kolom di file.', v_nama, x.kelompok_wilayah, x.baris);
      end if;
      v_dipilih := x.dapat_dipilih;
    end if;

    v_keluar := false;
    v_jemaat := null;
    if x.keputusan = 'keluarkan' then
      v_keluar := true;
      v_jemaat := x.jemaat_id;
    elsif x.keputusan = 'pakai' then
      if x.jemaat_id is null then
        raise exception using
          errcode = '22023',
          message = format('Baris "%s" (%s, baris %s): pilih jemaat yang dimaksud.', v_nama, x.kelompok_wilayah, x.baris);
      end if;
      -- A unique match keeps its jemaat; an Ambigu row may name anyone.
      if x.kategori = 'cocok' and not (x.jemaat_id = any (coalesce(x.calon_jemaat_ids, '{}'))) then
        raise exception using errcode = '22023', message = 'Data impor tidak valid.';
      end if;
      v_jemaat := x.jemaat_id;
    elsif x.keputusan = 'baru' then
      if x.kategori not in ('tidak_ditemukan', 'error') or cardinality(coalesce(x.calon_jemaat_ids, '{}')) > 0 then
        raise exception using
          errcode = '22023',
          message = format(
            'Baris "%s" (%s, baris %s) cocok dengan data jemaat yang ada, jadi tidak bisa dibuatkan jemaat baru.',
            v_nama, x.kelompok_wilayah, x.baris
          );
      end if;
      if exists (
        select 1 from public.jemaat j
        where lower(regexp_replace(btrim(j.nama), '[[:space:]]+', ' ', 'g')) = lower(private.pemilihan_nama_jemaat_baru(v_nama))
      ) then
        raise exception using
          errcode = '22023',
          message = format('Sudah ada jemaat bernama "%s". Baca ulang file, lalu pilih jemaat itu.', private.pemilihan_nama_jemaat_baru(v_nama));
      end if;
      if not exists (
        select 1 from jsonb_array_elements(v_wilayah) as w (v) where w.v ->> 'kelompok_wilayah' = x.kelompok_wilayah
      ) then
        raise exception using
          errcode = '22023', message = format('Tentukan wilayah untuk jemaat baru dari sheet "%s".', x.kelompok_wilayah);
      end if;
      begin
        select (w.v ->> 'wilayah_id')::uuid into v_wilayah_id
        from jsonb_array_elements(v_wilayah) as w (v)
        where w.v ->> 'kelompok_wilayah' = x.kelompok_wilayah
        limit 1;
        insert into public.jemaat (nama, nama_impor, wilayah_id, status_keanggotaan, sumber, perlu_verifikasi)
        values (private.pemilihan_nama_jemaat_baru(v_nama), v_nama, v_wilayah_id, v_status_anggota, 'impor_pemilihan', true)
        returning id into v_jemaat;
      exception
        when foreign_key_violation then
          raise exception using errcode = '22023', message = 'Wilayah tidak ditemukan. Muat ulang halaman, lalu coba lagi.';
        when check_violation or not_null_violation or invalid_text_representation then
          raise exception using errcode = '22023', message = 'Data impor tidak valid.';
      end;
      v_baru := v_baru + 1;
    else
      raise exception using
        errcode = '22023',
        message = format('Baris "%s" (%s, baris %s) belum diputuskan.', v_nama, x.kelompok_wilayah, x.baris);
    end if;

    begin
      insert into public.pemilihan_impor_baris (
        pemilihan_id, urutan, sumber, kelompok_wilayah, baris, nomor, nama, domisili,
        tanda_memilih, tanda_dipilih, tanda_tidak_dipilih, usia, keterangan,
        kategori, calon_jemaat_ids, catatan, jemaat_id,
        dapat_memilih, perlu_konfirmasi_memilih, dapat_dipilih, dikeluarkan
      ) values (
        p_pemilihan_id, v_i::int, x.sumber, x.kelompok_wilayah, x.baris,
        nullif(btrim(x.nomor), ''), v_nama, nullif(btrim(x.domisili), ''),
        x.tanda_memilih, x.tanda_dipilih, x.tanda_tidak_dipilih,
        nullif(btrim(x.usia), ''), nullif(btrim(x.keterangan), ''),
        x.kategori, coalesce(x.calon_jemaat_ids, '{}'), coalesce(x.catatan, '{}'), v_jemaat,
        v_memilih, v_konfirmasi, v_dipilih, v_keluar
      );
    exception
      when unique_violation then
        get stacked diagnostics v_constraint = constraint_name;
        if v_constraint = 'pemilihan_impor_baris_jemaat_key' then
          raise exception using
            errcode = '23505', message = 'Satu jemaat hanya boleh muncul sekali di daftar peserta. Ada jemaat yang dipilih untuk lebih dari satu baris.';
        end if;
        raise exception using errcode = '22023', message = 'Data impor tidak valid.';
      when foreign_key_violation then
        raise exception using errcode = '22023', message = 'Ada jemaat yang tidak ditemukan. Muat ulang halaman, lalu impor lagi.';
      when check_violation or not_null_violation or invalid_text_representation
        or invalid_parameter_value or datatype_mismatch or numeric_value_out_of_range then
        raise exception using errcode = '22023', message = 'Data impor tidak valid.';
    end;
  end loop;

  select count(*)::int into v_belum
  from public.pemilihan_impor_baris b
  where b.pemilihan_id = p_pemilihan_id and not b.beres;
  if v_belum > 0 then
    raise exception using
      errcode = '22023',
      message = format('Masih ada %s baris yang belum diputuskan (Dapat Memilih / Dapat Dipilih). Tidak ada yang disimpan.', v_belum);
  end if;

  for v_row in
    select * from public.pemilihan_impor_baris b
    where b.pemilihan_id = p_pemilihan_id and not b.dikeluarkan
    order by b.urutan
  loop
    perform private.pemilihan_impor_ke_peserta(v_row);
  end loop;

  update public.pemilihan set masa_berlaku_password_hari = v_hari where id = p_pemilihan_id;

  -- A fresh account list for the new peserta (accounts made earlier show as
  -- sudah_ada).
  delete from public.pemilihan_impor_akun a where a.pemilihan_id = p_pemilihan_id;
  perform private.pemilihan_sinkron_akun(p_pemilihan_id);

  return query
    select
      ((select count(*) from public.pemilihan_impor_baris b
        where b.pemilihan_id = p_pemilihan_id and not b.dikeluarkan) - v_baru)::int,
      v_baru,
      (select count(*)::int from public.pemilihan_impor_baris b where b.pemilihan_id = p_pemilihan_id and b.dikeluarkan),
      (select count(*)::int from public.pemilihan_peserta pp where pp.pemilihan_id = p_pemilihan_id),
      (select count(*)::int from public.pemilihan_impor_akun a where a.pemilihan_id = p_pemilihan_id and a.status = 'menunggu');
end;
$$;

drop function public.impor_peserta_pemilihan(uuid, jsonb);

comment on table public.pemilihan_impor_baris is
  'Every row of an election''s last peserta import and how it was resolved (brief §18.4, §18.8). Written only by commit_impor_peserta / perbarui_baris_impor, and only while the election is draft.';

-- ---------------------------------------------------------------------------
-- 5. Accounts for the peserta
-- ---------------------------------------------------------------------------

create table public.pemilihan_impor_akun (
  pemilihan_id uuid not null references public.pemilihan (id) on delete cascade,
  jemaat_id uuid not null references public.jemaat (id) on delete cascade,
  status text not null default 'menunggu',
  -- Why it failed, in the panitia's words. Never a password.
  error text,
  diproses_pada timestamptz,
  constraint pemilihan_impor_akun_pkey primary key (pemilihan_id, jemaat_id),
  constraint pemilihan_impor_akun_status_check check (status in ('menunggu', 'dibuat', 'sudah_ada', 'gagal')),
  constraint pemilihan_impor_akun_error_check check (
    (status = 'gagal') = (error is not null) and (error is null or char_length(error) <= 300)
  )
);

comment on table public.pemilihan_impor_akun is
  'Portal Jemaat account status per peserta of an import (brief §18.8). No password is ever stored here.';

create index pemilihan_impor_akun_jemaat_idx on public.pemilihan_impor_akun (jemaat_id);

-- The one run at a time per election: a lease the app renews with every
-- batch. A closed page lets it lapse after two minutes.
create table public.pemilihan_proses_akun (
  pemilihan_id uuid primary key references public.pemilihan (id) on delete cascade,
  token uuid not null,
  mode text not null,
  dimulai_pada timestamptz not null,
  berlaku_sampai timestamptz not null,
  dimulai_oleh uuid,
  constraint pemilihan_proses_akun_mode_check check (mode in ('menunggu', 'gagal'))
);

alter table public.pemilihan_impor_akun enable row level security;
alter table public.pemilihan_proses_akun enable row level security;
revoke all on public.pemilihan_impor_akun from public, anon, authenticated, service_role;
revoke all on public.pemilihan_proses_akun from public, anon, authenticated, service_role;

revoke all on function private.pemilihan_sinkron_akun(uuid) from public, anon, authenticated, service_role;

create or replace function private.pemilihan_akun_boleh(p_pemilihan_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_status text;
begin
  if not public.has_permission(auth.uid(), 'pemilihan', 'update') then
    raise exception using errcode = '42501', message = 'Kamu tidak punya akses untuk tindakan ini.';
  end if;
  select pm.status into v_status from public.pemilihan pm where pm.id = p_pemilihan_id;
  if not found then
    raise exception using errcode = 'P0002', message = 'Pemilihan tidak ditemukan.';
  end if;
  if v_status not in ('draft', 'dibuka') then
    raise exception using
      errcode = '22023', message = 'Akun portal untuk peserta hanya bisa dibuat atau direset selama pemilihan masih draft atau dibuka.';
  end if;
end;
$$;

revoke all on function private.pemilihan_akun_boleh(uuid) from public, anon, authenticated, service_role;

-- Starts a run: 'menunggu' (new accounts) or 'gagal' (only the rows that
-- failed before this run). Refused with 55P03 while another run's lease
-- hasn't lapsed. Returns the run's token.
create or replace function public.pemilihan_akun_mulai(p_pemilihan_id uuid, p_mode text default 'menunggu')
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_token uuid := gen_random_uuid();
  v_dapat uuid;
begin
  perform private.pemilihan_akun_boleh(p_pemilihan_id);
  if p_mode is null or p_mode not in ('menunggu', 'gagal') then
    raise exception using errcode = '22023', message = 'Data yang dikirim tidak valid.';
  end if;

  insert into public.pemilihan_proses_akun as l (pemilihan_id, token, mode, dimulai_pada, berlaku_sampai, dimulai_oleh)
  values (p_pemilihan_id, v_token, p_mode, clock_timestamp(), now() + interval '2 minutes', auth.uid())
  on conflict (pemilihan_id) do update
    set token = excluded.token,
        mode = excluded.mode,
        dimulai_pada = excluded.dimulai_pada,
        berlaku_sampai = excluded.berlaku_sampai,
        dimulai_oleh = excluded.dimulai_oleh
    where l.berlaku_sampai < now()
  returning l.token into v_dapat;

  if v_dapat is null then
    raise exception using
      errcode = '55P03',
      message = 'Pembuatan akun untuk pemilihan ini sedang berjalan di tempat lain. Tunggu sampai selesai, atau coba lagi dalam 2 menit.';
  end if;

  perform private.pemilihan_sinkron_akun(p_pemilihan_id);
  return v_token;
end;
$$;

-- The next batch of the run (renews the lease): jemaat id and name (for the
-- username), the name as listed and the sheet (for the slip), and when the
-- temporary password will expire.
create or replace function public.pemilihan_akun_klaim(p_pemilihan_id uuid, p_token uuid, p_batas int default 20)
returns table (jemaat_id uuid, nama text, nama_tampilan text, kelompok_wilayah text, berlaku_sampai timestamptz)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_mode text;
  v_dimulai timestamptz;
begin
  perform private.pemilihan_akun_boleh(p_pemilihan_id);

  update public.pemilihan_proses_akun l
  set berlaku_sampai = now() + interval '2 minutes'
  where l.pemilihan_id = p_pemilihan_id and l.token = p_token and l.berlaku_sampai >= now()
  returning l.mode, l.dimulai_pada into v_mode, v_dimulai;
  if not found then
    raise exception using
      errcode = '55P03',
      message = 'Proses pembuatan akun ini sudah berakhir atau diambil alih dari tempat lain. Muat ulang halaman.';
  end if;

  perform private.pemilihan_sinkron_akun(p_pemilihan_id);

  return query
    select a.jemaat_id, j.nama, pp.nama_tampilan, pp.kelompok_wilayah,
           now() + make_interval(days => pm.masa_berlaku_password_hari)
    from public.pemilihan_impor_akun a
    join public.jemaat j on j.id = a.jemaat_id
    join public.pemilihan_peserta pp on pp.pemilihan_id = a.pemilihan_id and pp.jemaat_id = a.jemaat_id
    join public.pemilihan pm on pm.id = a.pemilihan_id
    where a.pemilihan_id = p_pemilihan_id
      and (
        (v_mode = 'menunggu' and a.status = 'menunggu')
        or (v_mode = 'gagal' and a.status = 'gagal' and (a.diproses_pada is null or a.diproses_pada < v_dimulai))
      )
    order by pp.kelompok_wilayah nulls last, private.pemilihan_kunci_nama(pp.nama_tampilan), a.jemaat_id
    limit greatest(1, least(coalesce(p_batas, 20), 50));
end;
$$;

-- Records what happened to each claimed row: [{ jemaat_id, status
-- ('dibuat' | 'sudah_ada' | 'gagal'), error }]. dibuat / sudah_ada are
-- accepted only when the jemaat really has an account now. No token: the
-- work was done, so it is recorded even if the lease lapsed meanwhile.
create or replace function public.pemilihan_akun_catat(p_pemilihan_id uuid, p_hasil jsonb)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not public.has_permission(auth.uid(), 'pemilihan', 'update') then
    raise exception using errcode = '42501', message = 'Kamu tidak punya akses untuk tindakan ini.';
  end if;
  if p_hasil is null or jsonb_typeof(p_hasil) <> 'array' or jsonb_array_length(p_hasil) > 50 then
    raise exception using errcode = '22023', message = 'Data yang dikirim tidak valid.';
  end if;

  begin
    update public.pemilihan_impor_akun a
    set status = case
          when h.status in ('dibuat', 'sudah_ada') and not exists (select 1 from public.profiles pr where pr.jemaat_id = a.jemaat_id)
            then 'gagal'
          else h.status
        end,
        error = case
          when h.status in ('dibuat', 'sudah_ada') and not exists (select 1 from public.profiles pr where pr.jemaat_id = a.jemaat_id)
            then 'Akun tidak ditemukan setelah dibuat. Coba lagi.'
          when h.status = 'gagal' then left(coalesce(nullif(btrim(h.error), ''), 'Akun gagal dibuat.'), 300)
        end,
        -- The clock, not the transaction start: a retry run claims rows
        -- processed before it began (pemilihan_proses_akun.dimulai_pada).
        diproses_pada = clock_timestamp()
    from jsonb_to_recordset(p_hasil) as h (jemaat_id uuid, status text, error text)
    where a.pemilihan_id = p_pemilihan_id
      and a.jemaat_id = h.jemaat_id
      and h.status in ('dibuat', 'sudah_ada', 'gagal');
  exception when invalid_text_representation or datatype_mismatch then
    raise exception using errcode = '22023', message = 'Data yang dikirim tidak valid.';
  end;
end;
$$;

-- Ends a run (its own lease only).
create or replace function public.pemilihan_akun_selesai(p_pemilihan_id uuid, p_token uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not public.has_permission(auth.uid(), 'pemilihan', 'update') then
    raise exception using errcode = '42501', message = 'Kamu tidak punya akses untuk tindakan ini.';
  end if;
  delete from public.pemilihan_proses_akun l where l.pemilihan_id = p_pemilihan_id and l.token = p_token;
end;
$$;

-- The progress page: every peserta's account status. A row still waiting
-- (or failed) whose jemaat got an account elsewhere already reads
-- sudah_ada, and one whose account was deleted reads menunggu.
create or replace function public.pemilihan_akun_status(p_pemilihan_id uuid)
returns table (
  jemaat_id uuid,
  nama_tampilan text,
  kelompok_wilayah text,
  status text,
  error text,
  diproses_pada timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_permission(auth.uid(), 'pemilihan', 'update') then
    raise exception using errcode = '42501', message = 'Kamu tidak punya akses untuk tindakan ini.';
  end if;
  if not exists (select 1 from public.pemilihan pm where pm.id = p_pemilihan_id) then
    raise exception using errcode = 'P0002', message = 'Pemilihan tidak ditemukan.';
  end if;
  return query
    select
      a.jemaat_id,
      pp.nama_tampilan,
      pp.kelompok_wilayah,
      case
        when a.status in ('menunggu', 'gagal') and ada.punya then 'sudah_ada'
        when a.status in ('dibuat', 'sudah_ada') and not ada.punya then 'menunggu'
        else a.status
      end,
      case when a.status = 'gagal' and not ada.punya then a.error end,
      a.diproses_pada
    from public.pemilihan_impor_akun a
    join public.pemilihan_peserta pp on pp.pemilihan_id = a.pemilihan_id and pp.jemaat_id = a.jemaat_id
    cross join lateral (select exists (select 1 from public.profiles pr where pr.jemaat_id = a.jemaat_id) as punya) as ada
    where a.pemilihan_id = p_pemilihan_id
    order by pp.kelompok_wilayah nulls last, private.pemilihan_kunci_nama(pp.nama_tampilan), a.jemaat_id;
end;
$$;

-- Whether a run is going for the election right now, and until when its
-- lease holds.
create or replace function public.pemilihan_akun_proses(p_pemilihan_id uuid)
returns table (berjalan boolean, berlaku_sampai timestamptz, mode text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_permission(auth.uid(), 'pemilihan', 'update') then
    raise exception using errcode = '42501', message = 'Kamu tidak punya akses untuk tindakan ini.';
  end if;
  return query
    select coalesce(l.berlaku_sampai >= now(), false), l.berlaku_sampai, l.mode
    from (select 1) as one
    left join public.pemilihan_proses_akun l on l.pemilihan_id = p_pemilihan_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Bulk reset: username accounts that never signed in
-- ---------------------------------------------------------------------------

-- The election's peserta whose account is a username account (jemaat-only,
-- the kind the panitia may reset) that has never really signed in: it is
-- still on its temporary password (wajib_ganti_password). That also covers
-- an account whose temporary password expired: GoTrue records a sign-in
-- for the refused attempt, but the account never got past the forced
-- change. Draft or dibuka only, like creating them.
create or replace function public.pemilihan_akun_belum_login(p_pemilihan_id uuid)
returns table (user_id uuid, jemaat_id uuid, nama_tampilan text, kelompok_wilayah text, username text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.pemilihan_akun_boleh(p_pemilihan_id);
  return query
    select pr.id, pp.jemaat_id, pp.nama_tampilan, pp.kelompok_wilayah, pr.username::text
    from public.pemilihan_peserta pp
    join public.profiles pr on pr.jemaat_id = pp.jemaat_id
    where pp.pemilihan_id = p_pemilihan_id
      and pr.username is not null
      and pr.wajib_ganti_password
      and pr.id <> auth.uid()
      and not exists (select 1 from public.user_roles ur where ur.user_id = pr.id)
    order by pp.kelompok_wilayah nulls last, private.pemilihan_kunci_nama(pp.nama_tampilan), pp.jemaat_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. The portal lists only elections the caller may vote in
-- ---------------------------------------------------------------------------

-- As in 0038, plus "and pp.dapat_memilih".
create or replace function portal.pemilihan_aktif_saya()
returns table (
  id uuid,
  nama text,
  periode text,
  status text,
  dibuka_pada timestamptz,
  ditutup_pada timestamptz,
  dapat_memilih boolean,
  sudah_memilih boolean,
  waktu_memilih timestamptz,
  metode text,
  hasil_tersedia boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_jemaat uuid := portal._jemaat_id_saya();
begin
  return query
    select
      pm.id,
      pm.nama,
      pm.periode,
      pm.status,
      pm.dibuka_pada,
      pm.ditutup_pada,
      pp.dapat_memilih,
      pt.jemaat_id is not null,
      pt.waktu,
      pt.metode,
      private.pemilihan_hasil_publik(pm.status, pm.tampilkan_hasil_saat_berjalan)
    from public.pemilihan_peserta pp
    join public.pemilihan pm on pm.id = pp.pemilihan_id
    left join public.pemilihan_partisipasi pt on pt.pemilihan_id = pp.pemilihan_id and pt.jemaat_id = pp.jemaat_id
    where pp.jemaat_id = v_jemaat
      and pp.dapat_memilih
      and pm.status in ('dibuka', 'ditutup', 'diumumkan')
    order by pm.dibuka_pada desc nulls last, pm.created_at desc, pm.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 8. Reads for the preview; perbarui_baris_impor keeps the account list
-- ---------------------------------------------------------------------------

-- As in 0040, plus whether the jemaat already has an account (the preview's
-- "N akun akan dibuat").
drop function public.pemilihan_daftar_jemaat();

create function public.pemilihan_daftar_jemaat()
returns table (id uuid, nama text, alamat text, wilayah text, punya_akun boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_permission(auth.uid(), 'pemilihan', 'update') then
    raise exception using errcode = '42501', message = 'Kamu tidak punya akses untuk tindakan ini.';
  end if;
  return query
    select j.id, j.nama, j.alamat, w.nama, exists (select 1 from public.profiles pr where pr.jemaat_id = j.id)
    from public.jemaat j
    left join public.wilayah w on w.id = j.wilayah_id
    order by j.nama, j.id;
end;
$$;

-- The wilayah a sheet can be mapped to (pemilihan:update).
create or replace function public.pemilihan_daftar_wilayah()
returns table (id uuid, nama text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_permission(auth.uid(), 'pemilihan', 'update') then
    raise exception using errcode = '42501', message = 'Kamu tidak punya akses untuk tindakan ini.';
  end if;
  return query select w.id, w.nama from public.wilayah w order by w.sort_order, w.nama, w.id;
end;
$$;

-- As in 0040, then the account list follows the peserta change.
create or replace function public.perbarui_baris_impor(
  p_baris_id uuid,
  p_jemaat_id uuid default null,
  p_dapat_memilih boolean default null,
  p_dapat_dipilih boolean default null,
  p_dikeluarkan boolean default null
)
returns setof public.pemilihan_impor_baris
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_lama public.pemilihan_impor_baris;
  v_baru public.pemilihan_impor_baris;
  v_status text;
  v_constraint text;
begin
  if not public.has_permission(auth.uid(), 'pemilihan', 'update') then
    raise exception using errcode = '42501', message = 'Kamu tidak punya akses untuk tindakan ini.';
  end if;

  select * into v_lama from public.pemilihan_impor_baris b where b.id = p_baris_id;
  if not found then
    raise exception using errcode = 'P0002', message = 'Baris impor tidak ditemukan.';
  end if;
  select pm.status into v_status from public.pemilihan pm where pm.id = v_lama.pemilihan_id for update;
  if v_status <> 'draft' then
    raise exception using errcode = 'PM010', message = 'Daftar peserta tidak bisa diubah setelah pemilihan dibuka.';
  end if;
  -- Re-read under the election lock.
  select * into v_lama from public.pemilihan_impor_baris b where b.id = p_baris_id;

  if p_jemaat_id is not null and not exists (select 1 from public.jemaat j where j.id = p_jemaat_id) then
    raise exception using errcode = 'P0002', message = 'Jemaat tidak ditemukan.';
  end if;

  if v_lama.beres and not v_lama.dikeluarkan then
    delete from public.pemilihan_peserta pp
    where pp.pemilihan_id = v_lama.pemilihan_id and pp.jemaat_id = v_lama.jemaat_id;
  end if;

  begin
    update public.pemilihan_impor_baris b set
      jemaat_id = coalesce(p_jemaat_id, b.jemaat_id),
      dapat_memilih = coalesce(p_dapat_memilih, b.dapat_memilih),
      perlu_konfirmasi_memilih = case when p_dapat_memilih is not null then false else b.perlu_konfirmasi_memilih end,
      dapat_dipilih = coalesce(p_dapat_dipilih, b.dapat_dipilih),
      dikeluarkan = coalesce(p_dikeluarkan, b.dikeluarkan)
    where b.id = p_baris_id
    returning * into v_baru;

    if v_baru.beres and not v_baru.dikeluarkan then
      perform private.pemilihan_impor_ke_peserta(v_baru);
    end if;
  exception when unique_violation then
    get stacked diagnostics v_constraint = constraint_name;
    if v_constraint = 'pemilihan_peserta_pkey' then
      raise exception using errcode = '23505', message = 'Jemaat ini sudah ada di daftar peserta.';
    end if;
    raise exception using
      errcode = '23505', message = 'Jemaat ini sudah dipakai di baris lain. Satu jemaat hanya boleh muncul sekali.';
  end;

  perform private.pemilihan_sinkron_akun(v_lama.pemilihan_id);

  return next v_baru;
end;
$$;

-- Executable by authenticated only, like 0038/0040's API functions.
revoke all on function public.commit_impor_peserta(uuid, jsonb) from public, anon, service_role;
revoke all on function public.pemilihan_akun_mulai(uuid, text) from public, anon, service_role;
revoke all on function public.pemilihan_akun_klaim(uuid, uuid, int) from public, anon, service_role;
revoke all on function public.pemilihan_akun_catat(uuid, jsonb) from public, anon, service_role;
revoke all on function public.pemilihan_akun_selesai(uuid, uuid) from public, anon, service_role;
revoke all on function public.pemilihan_akun_status(uuid) from public, anon, service_role;
revoke all on function public.pemilihan_akun_proses(uuid) from public, anon, service_role;
revoke all on function public.pemilihan_akun_belum_login(uuid) from public, anon, service_role;
revoke all on function public.pemilihan_daftar_jemaat() from public, anon, service_role;
revoke all on function public.pemilihan_daftar_wilayah() from public, anon, service_role;
grant execute on function public.commit_impor_peserta(uuid, jsonb) to authenticated;
grant execute on function public.pemilihan_akun_mulai(uuid, text) to authenticated;
grant execute on function public.pemilihan_akun_klaim(uuid, uuid, int) to authenticated;
grant execute on function public.pemilihan_akun_catat(uuid, jsonb) to authenticated;
grant execute on function public.pemilihan_akun_selesai(uuid, uuid) to authenticated;
grant execute on function public.pemilihan_akun_status(uuid) to authenticated;
grant execute on function public.pemilihan_akun_proses(uuid) to authenticated;
grant execute on function public.pemilihan_akun_belum_login(uuid) to authenticated;
grant execute on function public.pemilihan_daftar_jemaat() to authenticated;
grant execute on function public.pemilihan_daftar_wilayah() to authenticated;
