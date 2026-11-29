# Rebuild brief: GKP Rangkasbitung website and admin panel

## 1. Goal

You are rebuilding the public website and the admin panel of **GKP Rangkasbitung**, a church congregation in Rangkasbitung, Indonesia. The current app is in daily use by church staff and volunteers, many of them non-technical. The rebuild gets a **completely new visual design**, but it must keep **every feature, business rule, and permission in this brief**, and it must stay **compatible with the existing Supabase database**, which already holds real congregation, schedule, and finance data.

Ground rules:

- This brief is the functional spec. Where it describes behavior, build that behavior, not a simplified version. If something is unclear, ask before dropping it.
- Never invent church facts, member data, schedules, or money figures. Where real content is missing (for example the public "Tentang Kami" page), use clearly marked placeholders with `TODO` comments.
- All user-facing text is **Bahasa Indonesia**. Reuse the Indonesian labels quoted in this brief.
- The old repo's `supabase/migrations/` folder (files `0001` to `0017`) is provided with this brief. If it isn't, stop and ask for it.
- Build module by module. After each module, run the type check and the production build, and walk through the relevant acceptance checks in section 13.

## 2. Design direction

Mood: minimalist, calm, and content-first. Built for non-technical staff, so clarity beats decoration.

- Palette (define as CSS variables and map them into Tailwind/shadcn tokens):
  | Token | Light | Dark |
  |---|---|---|
  | background | #FAFAF9 | #0C0A09 |
  | surface (card, sidebar, topbar) | #FFFFFF | #1C1917 |
  | border | #E7E5E4 | #292524 |
  | foreground | #1C1917 | #FAFAF9 |
  | muted-foreground | #57534E | #A8A29E |
  | accent (primary buttons, active states) | #1F4D3F | #7FB5A3 (with dark text on accent fills) |
  | destructive (Hapus, Pengeluaran) | #B42318 | #F97066 |
  Verify every text/background pair against WCAG AA in both themes.
- Type: Geist for UI, Geist Mono for No. Anggota, slugs, IP addresses, and tabular figures.
- Shape: radius 8px (inputs, buttons), 12px (cards, dialogs). Cards use a 1px border and no heavy shadows. No gradients and no emoji.
- Density: 4px spacing scale, 32px page padding on desktop and 16px on mobile, 36px control height, table rows around 48px, divider lines only (no zebra stripes).
- Badges: pill-shaped, tinted background with dark text, and always carrying a text label.
- Admin shell: fixed 248px sidebar (brand at top, menu per section 9.1, account menu at bottom), 64px top bar (theme switcher; menu button on mobile). Page header = title + one-line description + primary action on the right.
- Public home: simple top header, a hero with the church name and the service schedule for this week, a card for the latest warta, then TODO placeholder sections.
- Reference mockup: [[link artifact CMS Admin Minimalis]](https://claude.ai/artifact/GxcFfdAC4ZF6QNs8JeWD57). Use it for the visual language only. The menu, labels, and features follow this brief.

Requirements that apply whatever the look:

- Light and dark mode, both first-class, with a theme switcher offering "Terang", "Gelap", "Sistem" (default "Sistem"). Define all colors as design tokens or CSS variables.
- Responsive down to 360px wide. On small screens the admin sidebar becomes a slide-over menu.
- Accessibility: semantic HTML, full keyboard navigation, visible focus, WCAG AA contrast, `aria-label` on icon-only buttons, `prefers-reduced-motion` respected, and color never the only signal (status badges always carry text).
- Every destructive action asks for confirmation in a dialog that names the record and states the consequence. Buttons say what they do ("Hapus", "Batal").
- Feedback: a success or error toast after every mutation; plain-language inline form errors; skeletons while content loads, spinners only on buttons that are working; never a blank screen.
- Empty states: one friendly line plus the primary action.
- Tables: numbers, amounts, and dates right-aligned with tabular figures.
- Formats: dates in `id-ID` (long: "Minggu, 14 September 2025"; short: "14 September 2025"); timestamps in WIB (Asia/Jakarta), for example "14 Sep 2025, 09.30 WIB"; money in IDR without decimals, for example "Rp 1.500.000".

## 3. Stack and hard constraints

Hard constraints:

- **Supabase** (Postgres, Auth, Row Level Security) on the **existing project**. Copy migrations `0001` to `0017` into the new repo unchanged. Never rename, drop, or recreate existing tables, columns, functions, views, or policies. Any schema change goes in a new, additive migration (`0018` and up).
- Check permissions **on the server for every page and every mutation**, and keep RLS enabled on every table. A hidden button is never the security boundary.
- The service-role key is **server-only**. Use it only to invite and delete auth users, and for the narrowly scoped server-side reads described in section 12, item 1. Stage 14d (§18.7) adds two more: creating Portal Jemaat username accounts (`auth.admin.createUser`) and setting a temporary password on a reset (`auth.admin.updateUserById`). Stage 14f (§17.5) adds three narrow ones: the Email Pemulihan code table (only through its `service_role` functions), setting a verified email pemulihan (`auth.admin.updateUserById` with `email_confirm`), and looking up an account's current auth email by username or email on the server (`cari_akun_portal`: username login, Lupa Password).
- Regenerate database types from the live project (`supabase gen types typescript`).

Environment variables (reuse the current values):

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=   # server-only
```

Recommended stack (what the current app uses; keep it unless there's a reason not to):

- Next.js App Router with TypeScript in strict mode. Server Components by default; client components only where interactivity needs them. `@supabase/ssr` cookie sessions, refreshed in middleware.
- Tailwind CSS with an accessible headless component library (currently shadcn/ui on Base UI), lucide icons, `sonner` toasts, `next-themes`.
- TanStack Table for data tables, `@dnd-kit` for drag-and-drop ordering, pnpm.

## 4. Roles and permissions

Permissions are `resource:action` pairs with actions `create`, `read`, `update`, `delete`. Resources in use: `warta`, `users`, `roles`, `activity_log`. (`announcements` and `content` exist in the database from an early version; no screen uses them. Keep them and ignore them.)

A quirk to preserve: **every church-content module is guarded by the `warta` resource**, not by its own resource. That covers Warta, Peribadahan, Litbang, Sarana & Dana, Tempat, Wilayah, Data Jemaat, Keluarga, Label Jemaat, and pastoral notes. The existing RLS policies depend on it.

Seeded roles and what they can do:

| Role        | warta                        | users                        | roles                        | activity_log |
| ----------- | ---------------------------- | ---------------------------- | ---------------------------- | ------------ |
| super_admin | create, read, update, delete | create, read, update, delete | create, read, update, delete | read         |
| admin       | create, read, update, delete | none                         | read                         | none         |
| editor      | create, read, update         | none                         | none                         | none         |
| viewer      | read                         | none                         | none                         | none         |

What each permission unlocks:

- `warta:read` shows all content modules. Without `warta:update` they are read-only: edit dialogs open as "Lihat" views with disabled fields, and add and delete controls are hidden.
- `warta:create` allows "Buat Warta Baru". `warta:update` allows every other content edit, including publishing warta and writing pastoral notes. `warta:delete` allows deleting a warta.
- `users:*` is the Pengguna module, super_admin only by design (reassigning roles is privilege-sensitive).
- `roles:read` shows Roles & Permissions; `roles:create` and `roles:delete` add and remove roles.
- `activity_log:read` shows Log Aktivitas (super_admin only).
- Dashboard and Profil Saya are open to every **staff** account, that is, every account with at least one role (changed in stage 11f, see §15). An account without a role opening anything under `/admin` is sent to `/portal?error=akses`, and every admin and account route answers it with 403.

Server helpers to recreate:

- `getAuthenticatedUser()` verifies the session with Supabase Auth (not just the cookie) and loads the profile, roles, and the union of their permissions. Cache it per request.
- `requirePermission(resource, action)` for pages: redirect to `/admin?error=forbidden` when missing.
- `requirePermissionApi(resource, action)` for route handlers and actions: 401 without a session, 403 without the permission.
- RLS uses the existing Postgres function `has_permission(user_id, resource, action)`.

## 5. Database reference (already exists)

All ids are `uuid` (`gen_random_uuid()`). "Set null" and "cascade" describe the `on delete` behavior.

Accounts and access

- `profiles`: `id` (= `auth.users.id`), `email`, `full_name`, `avatar_url`, `jemaat_id` (nullable, unique, FK `jemaat`, set null), `created_at`. A trigger inserts the row when a user signs up or is invited (copying `full_name` from user metadata) and keeps `email` in sync.
- `roles` (`name` unique, `description`), `permissions` (`resource` + `action`, unique pair), `role_permissions`, `user_roles`.

Warta (weekly bulletin)

- `warta`: `slug` (unique), `status` (`draft` or `published`, default `draft`), `tanggal_kebaktian` (date), `judul_kebaktian`, `tema_kebaktian`, `renungan_judul`, `renungan_kitab`, `renungan_isi`, `renungan_sumber`, `created_by`, `published_at`, `created_at`, `updated_at`.
- `warta_litbang_items`: a warta's own copy of the Litbang cards: `warta_id` (cascade), `litbang_category_id` (set null), `name`, `deskripsi`, `sort_order`.
- `warta_kesaksian_items`: `warta_id` (cascade), `judul`, `deskripsi`, `sort_order`.

Peribadahan (worship schedule)

- `peribadahan_categories`: `key` (unique), `name`, `sort_order`; 9 seeded rows (section 9.5).
- `peribadahan_items`: `category_id` (restrict), `tanggal` (date), `jam` (time), `tempat_id`, `wilayah_id`, `pelayan_firman_id`, `liturgos_id`, `pemusik_id` (all set null), `tema`, `dpa`, `catatan`, `kehadiran_laki_laki`, `kehadiran_perempuan`, `kehadiran_anak` (integers), `bahan_alkitab`, `sort_order`, `created_at`, `updated_at`.
- `peribadahan_smka_kelompok`: `item_id` (cascade), `kelompok` (one of `batita`, `balita`, `kecil`, `tanggung`, `besar`, `tunas_remaja`, `guru_sekolah_minggu`, `orang_tua`), `pf_id` (jemaat, set null), `laki_laki`, `perempuan`; unique `(item_id, kelompok)`.

Master data

- `tempat`: `nama`, `keterangan`, `sort_order`. `wilayah`: `nama`, `sort_order`. `label_jemaat`: `nama` (unique), `sort_order`. `jemaat_labels`: `jemaat_id` + `label_id` (both cascade).

Congregation

- `jemaat`: `nama`, `nomor_anggota` (unique), `jenis_kelamin` (`laki_laki` or `perempuan`), `status_keanggotaan` (`simpatisan`, `baptis_anak`, `sidi`, or `anggota_penuh`), `wilayah_id` (set null), `pekerjaan`, `alamat`, `no_hp`, `tanggal_lahir`, `tanggal_masuk`, `keluarga_id` (set null), `hubungan_keluarga` (text), `sudah_baptis` and `sudah_sidi` (legacy booleans, unused; keep them), `created_at`.
- `keluarga`: `nama` (unique).
- `jemaat_catatan_pastoral`: `jemaat_id` (cascade), `jenis`, `tanggal` (default today), `penulis_id`, `penulis_nama`, `isi`, `created_at`.

Litbang (program template)

- `litbang_categories`: `name`, `deskripsi`, `active` (default true), `sort_order`, `updated_at`.

Sarana & Dana (finance)

- `sarana_dana_items`: `key` (unique), `name`, `saldo_awal` (opening balance), `keterangan`, `updated_at`. Seeded: `kas_jemaat` "Kas Jemaat", `kas_sarana_prasarana` "Kas Sarana dan Prasarana", `persembahan_bulanan` "Persembahan Bulanan".
- `sarana_dana_transactions`: `item_id` (cascade), `tanggal`, `tipe` (`masuk` or `keluar`), `jumlah` (numeric, at least 0), `keterangan`, `jemaat_id` (set null), `created_by`, `created_at`.
- View `sarana_dana_balances`: `id`, `key`, `name`, `keterangan`, and `saldo` = `saldo_awal` + sum of `masuk` − sum of `keluar`.

Audit

- `activity_logs`: `user_id`, `user_email`, `module`, `activity`, `ip_address`, `created_at`. Append-only: users may insert rows for themselves, and there are no update or delete policies.

RLS today:

- Anonymous read: published `warta` with their Litbang and Kesaksian rows; `peribadahan_categories`, `peribadahan_items`, `peribadahan_smka_kelompok`, `tempat`, `wilayah`, `jemaat`, `label_jemaat`, `jemaat_labels`, `keluarga`, `sarana_dana_items`, `sarana_dana_transactions`, `sarana_dana_balances`. This exposes personal data; section 12, item 1 says how to tighten it.
- `warta:read` is required for draft warta, `litbang_categories`, and pastoral notes.
- Writes need `warta:update` on every content table (`warta:create` also works for inserting a warta and its snapshot rows); deleting a warta needs `warta:delete`.
- RBAC tables need `roles:*`. `user_roles`, and other people's `profiles`, need `users:*`; everyone can read and update their own profile.
- `activity_logs`: insert own rows; reading needs `activity_log:read`.

## 6. Authentication

- `/login` ("Masuk Admin", "Khusus untuk pengurus dan admin GKP Rangkasbitung."): email and password, button "Masuk". Errors: "Email dan password wajib diisi.", "Email atau password salah." After login, go to `?next=` only if it starts with `/admin` (no open redirects), otherwise to `/admin`. A signed-in visitor to `/login` is redirected the same way. Logs "Login". Stage 11f (§15): the layout follows docs/design/portal-login-admin.html with links "Pilih portal lain" and "Masuk ke Portal Jemaat"; an account without a role is signed out again with "Akun ini tidak memiliki akses pengurus."; the log line is "Login ke Portal Pengurus".
- Middleware refreshes the session cookie on every request and sends any `/admin` request without a session to `/login?next={path}`, and any `/jemaat` request without a session to `/portal/masuk?next={path}` (§15).
- Invitations come from the Pengguna module: the server calls `auth.admin.inviteUserByEmail` with metadata `full_name` and `redirectTo` set to `{origin}/auth/callback?next=/auth/set-password`.
- `/auth/callback` exchanges the `code` for a session, then redirects to `next` (default `/admin`), or to `/login` on failure.
- `/auth/set-password` ("Atur Password", "Selamat datang, {email}. Buat password untuk akun kamu."): requires a session; new password and confirmation, at least 8 characters and matching; button "Simpan Password"; then `/admin`.
- "Keluar" in the account menu logs "Logout", signs out, and returns to `/login`. Stage 11f (§15): it returns to `/portal`, and the log line is "Logout dari Portal Pengurus".

## 7. Activity log

Every successful mutation in every module writes one `activity_logs` row right after it succeeds:

- `module`: `auth`, `akun`, `warta`, `peribadahan`, `litbang`, `sarana_dana`, `tempat`, `wilayah`, `jemaat`, `label_jemaat`, `users`, or `roles` (Keluarga changes log under `jemaat`).
- `activity`: a short Indonesian sentence that names the record, for example `Membuat warta "Minggu Adven I" (2025-11-30)`, `Mempublikasikan warta "…"`, `Menambah jadwal Kebaktian Minggu tanggal 2025-11-30`, `Menghapus catatan pastoral untuk "…"`, `Mengundang pengguna "…"`.
- `user_id`, `user_email`, and `ip_address` (the first entry of `x-forwarded-for`, else `x-real-ip`).
- A logging failure goes to the server console and never breaks the action.
- Display labels: auth "Autentikasi", akun "Akun Saya", warta "Warta", peribadahan "Peribadahan", litbang "Litbang", sarana_dana "Sarana & Dana", tempat "Tempat", wilayah "Wilayah", jemaat "Jemaat", label_jemaat "Label Jemaat", users "Pengguna", roles "Roles & Permissions".
- Stage 14a adds module `pemilihan` "Pemilihan" (§18). Its rows never contain a voter's choices.

## 8. Public website

Shell: a header with "GKP Rangkasbitung" and links "Beranda" (`/`), "Tentang Kami", "Jadwal Ibadah", "Warta", "Kontak", plus the theme switcher; a footer "© {year} GKP Rangkasbitung."; `lang="id"`; page titles use the template "{page} | GKP Rangkasbitung".

Beranda, Tentang Kami, Jadwal Ibadah, and Kontak are placeholders today. Design real layouts for them, filled with clearly marked `TODO` placeholder content. Optionally, Jadwal Ibadah can list the coming week's `peribadahan_items`.

`/warta`: published warta only, newest `tanggal_kebaktian` first, each with date, judul, and tema, linking to `/warta/[slug]`. Empty: "Belum ada warta yang diterbitkan."

`/warta/[slug]`: published only (404 otherwise). Sections, in order:

1. Header: tanggal kebaktian (long date), judul kebaktian, tema.
2. "Renungan", only if it has a judul or isi: judul, kitab, isi (keep line breaks), "Sumber: …".
3. "Bidang Peribadahan": every `peribadahan_items` row dated from `tanggal_kebaktian` through `tanggal_kebaktian` + 6 days (the service week, Minggu–Sabtu), ordered by date then `sort_order`, with the range shown. Each row shows its category name and only the fields that are filled: Waktu, Tempat, Wilayah, DPA, Tema, Pelayan Firman, Liturgos (labelled "Pelayan Liturgi" for SMKA), Pemusik and Bahan Alkitab (SMKA only), Kehadiran Laki-laki, Kehadiran Perempuan, Kehadiran Anak-anak, then catatan. SMKA rows add a small table (Kelompok, PF, L, P) listing only the groups that have data.
4. "Bidang Litbang", if any: a numbered list of this warta's Litbang rows, name and deskripsi (keep line breaks).
5. "Bidang Sarana dan Dana": the finance report for the **previous** week, `tanggal_kebaktian` − 7 through − 1 days, with the range shown. For each Sarana & Dana item: Saldo Awal, Pemasukan, Pengeluaran, Saldo Akhir (formula in section 9.7).
6. "Bidang Kesaksian dan Keesaan", if any: each item's judul and deskripsi.

## 9. Admin panel

### 9.1 Shell

- A sidebar with the brand "GKP Rangkasbitung" and these entries, in this order, each shown only when permitted: Dashboard, Warta, Peribadahan (sub-entries: one per category, by `sort_order`), Litbang, Sarana & Dana (sub-entries: one per item), Tempat, Wilayah, Data Jemaat, Keluarga, Label Jemaat, Pengguna, Roles & Permissions, Log Aktivitas. Stage 14b added "Pemilihan" (`pemilihan:read`) after the Konten Situs group, before Pengguna. Mark the active entry; an active sub-entry does not also mark its parent.
- An account menu at the bottom of the sidebar: initials avatar, name (or email), role names ("Tanpa role" if none). Its dropdown shows the email, "Profil Saya", and "Keluar".
- A top bar with the theme switcher, and the menu button on small screens.
- Don't rebuild the prototype page "Peribadahan (Baru)" at `/admin/peribadahan-lengkap`. It only demonstrated the table pattern with placeholder data.

### 9.2 Table pattern (every admin list)

Build this once and reuse it:

- Sorting: sortable headers are buttons that cycle ascending → descending → unsorted. Only the active column shows a direction indicator.
- Column search: free-text columns get a small search control in the header that opens a popover with one input, filtering that column only (case-insensitive "contains").
- Faceted filters: categorical columns get a multi-select filter in a toolbar above the table. Its options are the distinct values actually present, each with its row count. The trigger shows how many values are selected. A "Reset" button appears while any filter is active and clears them all.
- Filters combine with AND, and with sorting.
- Pagination under the table: "Tampilkan [10 | 20 | 50 | 100] per halaman" (default 10), "{from}–{to} dari {total} {noun}" counted over the filtered rows, previous and next. Changing the page size returns to page 1.
- Row actions sit in a "⋯" menu at the end of the row, revealed on hover or focus on desktop and always visible on touch: "Edit" ("Lihat" for read-only users) and "Hapus" (confirmation dialog). Some modules add more, noted below.
- Empty state spanning the table: "Belum ada {item}." plus the add action. When filters hide every row: "Tidak ada {item} yang cocok dengan filter ini." plus "Reset filter".
- Loading: for bounded lists (master data, jemaat, keluarga, users, a Sarana & Dana ledger, peribadahan) load every row that matches the server-side pre-filters and sort, filter, and paginate on the client, so facet counts are right. Log Aktivitas grows without limit, so it stays server-paginated.

### 9.3 Dashboard (`/admin`)

"Dashboard", "Selamat datang, {name or email}.", the user's role names, and their permission count. You may add read-only, permission-aware summaries (this week's services, the latest warta and its status, current Sarana & Dana balances). If the URL has `?error=forbidden`, show a short notice that the user has no access to the page they tried to open.

### 9.4 Warta

List `/admin/warta` (`warta:read`), newest first: Tanggal (sortable), Judul (sortable, searchable), Status (badge "Published" or "Draft", facet), and row actions "Edit" (opens the editor) and "Hapus" (`warta:delete`; confirm `Hapus "{judul}"?` with "Semua data Litbang dan Kesaksian khusus warta ini akan ikut terhapus. Tindakan ini tidak bisa dibatalkan."). A date-range filter on tanggal kebaktian. Button "Buat Warta Baru" (`warta:create`).

Create `/admin/warta/new` (`warta:create`):

- "Informasi": Tanggal Kebaktian (required), Judul Kebaktian (required), Tema Kebaktian. "Renungan": Judul Renungan, Kitab Renungan (placeholder "Mis. Mazmur 23:1-6"), Isi Renungan (multi-line), Sumber Renungan. A note under the form: "Bidang Peribadahan, Litbang, Sarana & Dana, dan Kesaksian dapat diisi setelah warta dibuat."
- Slug: `slugify("{tanggal_kebaktian}-{judul_kebaktian}")` (lowercase, strip diacritics, each run of other characters becomes "-", trim dashes). If it's taken, append "-" and 4 random base-36 characters (up to 5 attempts). The slug never changes afterwards.
- Save as `draft` with `created_by`.
- Snapshot the Litbang template: copy every `litbang_categories` row with `active = true` (name, deskripsi, sort_order, and its id as `litbang_category_id`) into `warta_litbang_items`. If this fails, report "Warta dibuat, tapi gagal menyalin Litbang: …".
- Toast "Warta berhasil dibuat" and open the editor.

Editor `/admin/warta/[id]` (`warta:read`; editing needs `warta:update`). The title is the judul, the subtitle the date. Header actions: "Terbitkan" / "Tarik ke Draft" (`warta:update`; publishing sets `published_at` to now, unpublishing clears it; toasts "Warta diterbitkan" / "Warta ditarik ke draft") and "Hapus Warta" (`warta:delete`; confirm, then back to the list). Sections:

1. Informasi & Renungan: the create form's fields, prefilled, with "Simpan Informasi & Renungan"; saving updates `updated_at`.
2. Bidang Peribadahan: the service week (`tanggal_kebaktian` through + 6 days), with the range and "(Minggu-Sabtu)" shown. These are the **same rows** as the Peribadahan module (never a copy), so edits show up in both places. Same add, edit, and delete as section 9.5; here "Tambah Jadwal" lets the user pick any date inside the service week (default: the kebaktian date). A plain paginated list is enough; no sorting needed.
3. Bidang Litbang: this warta's own cards. Each card's deskripsi is editable, with "Simpan"; the name is fixed. Changes affect only this warta, never the template or other warta.
4. Bidang Sarana dan Dana: the previous week (`tanggal_kebaktian` − 7 through − 1), with the range and "(Minggu-Sabtu sebelum tanggal kebaktian)" shown. One tab per Sarana & Dana item; each tab shows four figures (Saldo Awal, Pemasukan, Pengeluaran, Saldo Akhir) and that item's transactions within the range, with the same add, edit, and delete as section 9.7. They are the same rows, so they sync both ways.
5. Bidang Kesaksian dan Keesaan: an open-ended list for this warta. Each item has Judul (required) and Deskripsi, edited in place with "Simpan" and removed with "Hapus" (confirm). An add form closes the list ("Tambah Item Baru": Judul, Deskripsi, "Tambah"); new items go last.

Read-only users see every section with disabled inputs and no action buttons.

### 9.5 Peribadahan (worship schedule)

One table of schedule rows (`peribadahan_items`), each with a category and a date. It's live, shared data: the Peribadahan pages and every warta read and write the same rows.

Categories and their fields (an unknown key uses the `umum` layout):

| key           | Name                    | Fields besides Tanggal                                           | Attendance | Notes field  |
| ------------- | ----------------------- | ---------------------------------------------------------------- | ---------- | ------------ |
| umum          | Kebaktian Minggu        | Waktu, Tempat, Pelayan Firman, Liturgos, Pemandu Nyanyian Jemaat, Pemain Musik | L, P, Anak, Online (§16.1) | "Keterangan" |
| smka          | Kebaktian SMKA          | Waktu, Tema, Pelayan Liturgi, Pemusik, Bahan Alkitab, group grid | per group  | none         |
| krt           | Kebaktian Rumah Tangga  | Waktu, Tempat, Wilayah, DPA, Tema, Pelayan Firman, Liturgos      | L, P, Anak | "Catatan"    |
| pa            | Pemahaman Alkitab       | Waktu, Tempat, DPA, Tema, Pelayan Firman, Liturgos               | L, P, Anak | "Catatan"    |
| lansia        | Kebaktian Lansia        | Waktu, Tempat, DPA, Tema, Pelayan Firman, Liturgos               | L, P       | "Catatan"    |
| perempuan     | Kebaktian Perempuan     | Waktu, Tempat, DPA, Tema, Pelayan Firman, Liturgos               | P          | "Catatan"    |
| pria          | Kebaktian Pria          | Waktu, Tempat, DPA, Tema, Pelayan Firman, Liturgos               | L          | "Catatan"    |
| doa_pagi      | Doa Pagi                | Waktu, Tempat                                                    | L, P, Anak | "Catatan"    |
| pemuda_remaja | Kebaktian Pemuda Remaja | Waktu, Tempat, DPA, Tema, Pelayan Firman, Liturgos               | L, P       | "Catatan"    |

Field details: "Waktu" is a time input (`jam`); "Tempat" and "Wilayah" are selects over their master lists; "Dasar Pemahaman Alkitab (DPA)" and "Tema" are text; attendance fields are "Jumlah Kehadiran (Laki-laki / Perempuan / Anak-anak)", integers of at least 0. For SMKA, "Pelayan Liturgi" is stored in `liturgos_id`. For `umum`, "Pemandu Nyanyian Jemaat" is stored in `pnj_id` and "Pemain Musik" in `pemusik_id`; "Kehadiran Online" is an integer of at least 0, like the other attendance fields. Both are rejected (not merely hidden) outside `umum`, enforced at the database (§16.1).

SMKA group grid: 8 fixed rows, saved together with the item and upserted by (item, group). "Kelas Batita", "Kelas Balita", "Kelas Kecil", "Kelas Tanggung", "Kelas Besar", and "Kelas Tunas Remaja" each have PF (a person) plus L and P counts; "Guru Sekolah Minggu" and "Orang Tua" have only L and P.

Person pickers (Pelayan Firman, Liturgos, Pemusik, Pemandu Nyanyian Jemaat, PF, and elsewhere in the app) are a searchable combobox over all jemaat. Typing matches the name **or any of the person's labels** (typing "Liturgos" lists everyone labelled Liturgos), and each option shows the person's labels.

Pages:

- `/admin/peribadahan` (all categories, newest date first): Tanggal (long date, sortable), Waktu (sortable), Jenis (category name, searchable), Ringkasan (Tempat · Wilayah · Tema · DPA joined, searchable), row actions. Toolbar: Wilayah and Tempat facets across all categories, a server-side search over tema, DPA, catatan, and bahan alkitab ("Cari tema/DPA/catatan..."), and a date-range filter.
- `/admin/peribadahan/[key]` (one category): Tanggal, Waktu, then that category's own columns (Tempat, Wilayah, DPA, Tema, Pelayan Firman, Liturgos, as applicable; SMKA shows Tema, Liturgos, Pemusik, Bahan Alkitab; `umum` additionally shows Pemandu Nyanyian Jemaat and Pemusik). The Tempat and Wilayah facets appear only when the category has those fields.

Actions:

- "Tambah Jadwal" dialog: Tanggal (default next Sunday, or today when today is Sunday; inside a warta, see 9.4), Jenis (hidden on a single-category page), Waktu. The new row gets `sort_order` = the number of rows already on that date. Toast: "Baris ditambahkan - lengkapi detailnya lewat menu Edit".
- An edit dialog with every field of that row's category (SMKA includes its grid) and "Simpan"; saving updates `updated_at`.
- "Hapus" with a confirmation naming "{category} · {long date}".

### 9.6 Litbang template (`/admin/litbang`)

A reorderable list of program cards that seeds new warta.

- Each card: a drag handle (mouse and keyboard; the new order is saved as `sort_order` = position), a Name input, an "Aktif" checkbox, a Deskripsi textarea, "Simpan", and "Hapus" (confirm). The textarea placeholder reads "Tulis deskripsi bebas, mis." followed by two example bullets: "• Katekisasi Dasar setiap Sabtu di Ruang Konsistori pkl. 17.00 WIB" and "• Katekisasi Lanjutan setiap Jumat di Ruang Konsistori pkl. 17.00 WIB".
- Inactive cards look de-emphasised. Toggling shows "Diaktifkan - akan ikut ke warta baru" or "Dinonaktifkan - dilewati saat warta baru dibuat".
- "Tambah Litbang" dialog: Nama (required), Deskripsi; the card goes last.
- Only active cards are copied into a warta, and only when that warta is created. Later template changes never touch existing warta.

### 9.7 Sarana & Dana (finance)

Three fixed items; there is no add or delete for items.

- Overview `/admin/sarana-dana`: Nama, Saldo Saat Ini (from `sarana_dana_balances`, IDR, right-aligned), Keterangan. Row actions: "Edit" (a dialog that edits Keterangan only) and "Lihat Transaksi" (opens the ledger).
- Ledger `/admin/sarana-dana/[key]`: the item name as title; a "Saldo Saat Ini" figure; an inline "Saldo Awal" number field with "Simpan" (`warta:update`); a server-side date-range filter; then the transactions table:
  - Tanggal (sortable), Tipe (badge "Pemasukan" or "Pengeluaran", sortable), Jumlah (sortable; "+" or "−" prefix, expenses in the error color, right-aligned), Jemaat (**Persembahan Bulanan only**, searchable), Keterangan (sortable, searchable), and row actions "Edit" and "Hapus" (confirm `Hapus transaksi {amount} pada {date}?`).
  - "Tambah Transaksi" dialog: Tanggal (default today); Tipe, a select of Pemasukan or Pengeluaran (for Persembahan Bulanan, the fixed text "Pemasukan (tetap)" instead); Jemaat, optional and searchable (Persembahan Bulanan only); Jumlah (digits only, shown with thousand separators such as "1.000.000"); Keterangan. The edit dialog has the same fields and resets to the saved values each time it opens.
- Server rules: Persembahan Bulanan transactions are always `masuk`; `jemaat_id` is kept only for Persembahan Bulanan and forced to null for other items, on create and on update; `jumlah` must be a number of at least 0.
- Current balance: `saldo_awal` + sum of `masuk` − sum of `keluar` (read it from the view).
- Report for a range from `start` to `end`, per item: Saldo Awal = `saldo_awal` + the net of every transaction dated before `start`; Pemasukan = sum of `masuk` in range; Pengeluaran = sum of `keluar` in range; Saldo Akhir = Saldo Awal + Pemasukan − Pengeluaran.

### 9.8 Master data: Tempat, Wilayah, Label Jemaat

All three share one shape: the table pattern, an add dialog, an edit dialog titled with the record name, and delete with confirmation. New rows go last (`sort_order` = current count), and the default order is `sort_order`.

- Tempat (`/admin/tempat`): Nama (required, sortable, searchable), Keterangan (placeholder "Alamat/keterangan", sortable, searchable). Used by Peribadahan. Confirm: `Hapus tempat "{nama}"?`
- Wilayah (`/admin/wilayah`): Nama. Used by Kebaktian Rumah Tangga and by jemaat profiles.
- Label Jemaat (`/admin/label-jemaat`): "Nama Label" (unique; placeholder "Mis. Pendeta"). Labels attach to jemaat (many-to-many) and power the person-picker search.

Deleting a Tempat or Wilayah clears references to it; deleting a label removes its assignments.

### 9.9 Data Jemaat (`/admin/jemaat`)

- Header "Data Jemaat" with "{n} jiwa · {m} keluarga"; actions "Ekspor CSV" and "Tambah Jemaat" (`warta:update`).
- Table: No. Anggota (monospace), Nama (initials avatar plus name; sortable, searchable), Keluarga (searchable), Wilayah (facet), Status (badge, facet), Kontak (searchable). Row actions: "Edit" (opens the detail page; "Lihat" for read-only users) and "Hapus" (confirm `Hapus {nama}?`).
- Status badges read Simpatisan, Baptis Anak, Sidi, Anggota Penuh. Give them distinct styles (for example Simpatisan outlined in the accent, Baptis Anak tinted, Sidi and Anggota Penuh neutral) and always show the text.
- Initials avatar: the initials of the first and last word of the name, on a background chosen deterministically from the name out of a small, calm palette.
- CSV export: columns No. Anggota, Nama, Keluarga, Wilayah, Status (label), Kontak; UTF-8 with a BOM so Excel shows the characters correctly; file name `data-jemaat-YYYY-MM-DD.csv`. It exports **every row matching the current search and filters**, not only the visible page.
- Profile fields (add dialog and detail page): Nama (required), No. Anggota (unique; placeholder "mis. RB-0142"), Jenis Kelamin (Laki-laki, Perempuan), Status Keanggotaan, Wilayah, Pekerjaan, Alamat, Nomor HP/WA (digits only), Tanggal Lahir, Tanggal Masuk, Nama Keluarga (a searchable combobox of existing keluarga; empty result: "Tidak ditemukan - buat dulu di halaman Keluarga"), Hubungan dalam Keluarga (fixed list: Kepala Keluarga, Istri, Anak, Orang Tua, Kerabat Lain), Label (multi-select; if none exist: "Belum ada label - buat di halaman Label Jemaat.").
- The family is submitted by **name**: the server finds an existing `keluarga` case-insensitively or creates it, and an empty name clears the link. Labels are saved as a whole set, replacing all previous assignments.
- Detail page `/admin/jemaat/[id]`: back link "Kembali ke daftar jemaat"; a header with No. Anggota, Nama, status badge, wilayah badge, a family chip linking to the family page, and the labels; actions "Hapus" (confirm "Catatan pastoral milik jemaat ini akan ikut terhapus. Tindakan ini tidak bisa dibatalkan.", then back to the list) and "Simpan Perubahan". Sections:
  - "Profil": the profile fields.
  - "Anggota Keluarga": the other members of the same family (name linking to their page, hubungan, status badge); empty: "Belum ada anggota keluarga lain yang tercatat."
  - "Catatan Pastoral" (internal only): Tanggal (right-aligned), Jenis (badge), Penulis, Isi (wraps), with "Edit" (dialog) and "Hapus" (confirm "Hapus catatan ini?"); newest first, paginated; empty: "Belum ada catatan pastoral." An add form below it: Jenis (placeholder "Jenis (mis. Kunjungan)", required), Tanggal (default today), Isi (placeholder "Hasil kunjungan, pergumulan keluarga, kebutuhan diakonia...", required), "Simpan Catatan". The server sets the author: `penulis_id`, and `penulis_nama` from the user's full name or email.
- Deleting a jemaat removes their pastoral notes and label assignments and clears every reference to them elsewhere (schedule roles, SMKA PF, linked account, offering entries).
- Stage 14e (§18.8): records a Pemilihan import created carry the badge "Dari impor pemilihan" (list and detail; the detail also shows the name as the list wrote it), a "Perlu verifikasi" filter on the list, and "Tandai sudah diverifikasi" on the detail page (`warta:update`, logged).

### 9.10 Keluarga (`/admin/keluarga`)

- Header "Keluarga" with "{n} kartu keluarga. Setiap jemaat bisa dikaitkan ke satu keluarga dengan hubungannya masing-masing - atur relasinya di halaman detail keluarga." Button "Tambah Keluarga": "Nama Keluarga" (placeholder "mis. Kel. Saragih"). Names are unique, compared case-insensitively ("Nama keluarga sudah digunakan").
- Table: Nama Keluarga (sortable, searchable), Jumlah Anggota (sortable, right-aligned), Anggota (member names separated by commas, searchable). Row actions "Edit" (opens the detail page) and "Hapus".
- Deleting a family keeps its members but detaches them (clears `keluarga_id` and `hubungan_keluarga`). When it has members, the confirmation says: "Anggota yang masih tercatat di keluarga ini akan dilepas (tidak ikut terhapus), dan hubungan keluarganya dikosongkan. Tindakan ini tidak bisa dibatalkan."
- Detail `/admin/keluarga/[id]`: back link "Kembali ke daftar keluarga"; title and "{n} anggota"; "Ubah Nama" (dialog, same uniqueness rule) and "Hapus". Members table: No. Anggota, Nama (links to the jemaat), Wilayah, Status, Kontak, Hubungan Keluarga (an inline select with "Simpan", enabled only after a change), and the row action "Keluarkan" (after a confirmation, removes the person from the family and clears their hubungan). Below it, "Tambah Anggota": a searchable picker of jemaat not already in this family, Hubungan Keluarga, and "Tambahkan".

### 9.11 Pengguna (`/admin/users`, super_admin)

- "Undang Pengguna" dialog: Email (required), Nama Lengkap, Role (a single role or "Tidak ada"), Jemaat (link to a jemaat or "Tidak ada"), button "Kirim Undangan", toast "Undangan terkirim". If the invite works but the role or jemaat step fails, say so explicitly ("Pengguna diundang, tapi gagal set role: …").
  - Stage 11f (§15): a "Jenis akun" choice first, "Pengurus" (everything above) or "Akun Jemaat": Email plus Jemaat (required), no role and no Nama Lengkap (the account takes the jemaat's name). Its link lands on "Atur Password", like a Pengurus invite; afterwards the account signs in with email and that password. A jemaat still has at most one account.
- Stage 14d (§18.7): "Buat Akun Username" (`users:create`) next to "Undang Pengguna", and the row action "Reset Password" (`users:update`, jemaat-only accounts).
- Table: Nama (initials avatar; sortable, searchable), Username (stage 14d; "Password sementara" badge until changed), Email (sortable, searchable; "—" for a username account, whose auth email is internal), Role (badge, facet), Jenis Akun (badges "Pengurus" and/or "Jemaat", or "Tanpa akses"; facet; stage 11f), Jemaat (searchable). Row actions:
  - "Edit" / "Lihat": a dialog with Role and Jemaat selects and "Simpan". Changing the role replaces all of the user's roles with the chosen one (one role per user in the UI). A jemaat can be linked to at most one account.
  - "Hapus": not offered on your own row, and the server refuses it too ("Tidak bisa menghapus akun sendiri"). Confirm `Hapus akun {email}?` with "Akun ini tidak akan bisa login lagi. Riwayat warta yang pernah dibuat akun ini tetap tersimpan. Tindakan ini tidak bisa dibatalkan." It deletes the auth user; profile and role rows cascade.

### 9.12 Roles & Permissions (`/admin/roles`)

- A grid of roles sorted by name, each with its description and one badge per permission (`resource:action`).
- "Tambah Role" (`roles:create`): Nama Role (required, unique), Deskripsi.
- "Hapus" (`roles:delete`), confirming "Pengguna dengan role ini akan kehilangan seluruh permission-nya. Tindakan ini tidak bisa dibatalkan."
- There is currently no way to change a role's permissions in the UI (see section 12).

### 9.13 Log Aktivitas (`/admin/log-aktivitas`, `activity_log:read`)

- An explanation line: activity is recorded automatically for every change in the admin (who, what, and from where) and can't be edited or deleted.
- Columns: Waktu (WIB, right-aligned, sortable), Pengguna (email), Modul (badge with the display label, sortable), Aktivitas, IP.
- Filters: text search over activity and email ("Cari aktivitas atau email..."), a date range (the end date counts through 23:59:59), and a Modul dropdown. Newest first by default.
- Server-side filtering and pagination, because the table has no upper bound.

### 9.14 Profil Saya (`/admin/akun`)

- "Informasi Akun": the email, role badges ("Tanpa role" if none), and an editable "Nama Lengkap" with "Simpan" (an empty value saves as null).
- "Ganti Password": new password and confirmation (at least 8 characters, matching), button "Ganti Password".
- Both log under module `akun`.

## 10. API shape

If you keep route handlers: REST-style under `/api/admin/...` and `/api/account/...`, JSON in and out, `{ data }` on success, `{ error }` with 400, 401, 403, or 404 on failure, and 207 when the main write succeeded but a follow-up write failed (label assignment, Litbang snapshot, invite role or jemaat link, SMKA groups). Each handler checks permission, validates, writes, logs the activity, and responds. Server Actions are fine too, with the same checks and messages.

Current endpoints, for reference:

- `/api/admin/warta` GET, POST · `/[id]` GET, PATCH (fields or `status`), DELETE · `/[id]/kesaksian` POST · `/[id]/kesaksian/[itemId]` PATCH, DELETE · `/[id]/litbang/[itemId]` PATCH (deskripsi)
- `/api/admin/peribadahan` GET (`?tanggal=`), POST · `/[id]` PATCH (fields plus an optional `smka_kelompok` array), DELETE
- `/api/admin/litbang-template` POST · `/[id]` PATCH (name, deskripsi, active), DELETE · `/reorder` POST `{ ids }`
- `/api/admin/sarana-dana/[id]` PATCH (saldo_awal, keterangan) · `/[id]/transactions` POST · `/[id]/transactions/[transactionId]` PATCH, DELETE
- `/api/admin/tempat`, `/wilayah`, `/label-jemaat` GET, POST · `/[id]` PATCH, DELETE
- `/api/admin/jemaat` GET (`?q=&wilayah=&status=`, used by the CSV export), POST · `/[id]` PATCH, DELETE · `/[id]/catatan-pastoral` POST · `/[id]/catatan-pastoral/[catatanId]` PATCH, DELETE
- `/api/admin/keluarga` POST · `/[id]` PATCH (rename), DELETE
- `/api/admin/users` POST (invite) · `/[id]` DELETE · `/[id]/role` PATCH `{ roleId }` · `/[id]/jemaat` PATCH `{ jemaatId }` (null unlinks)
- `/api/admin/roles` GET, POST · `/[id]` PATCH, DELETE
- `/api/account/profile` PATCH `{ full_name }` · `/api/account/password` POST `{ password, confirm }`

## 11. Rules that cut across modules

- Dates are stored as `YYYY-MM-DD`. Add and subtract days on the calendar date itself (treated as a UTC date), never through local time.
- "Today" is always the current date in Asia/Jakarta. A plain UTC date is still yesterday until 07:00 WIB (see section 12, item 10).
- Service week = `tanggal_kebaktian` through + 6 days. Finance week = − 7 through − 1 days.
- "Next Sunday" = today if today is Sunday, otherwise the coming Sunday.
- Money inputs strip everything except digits while typing, show `id-ID` thousand separators, and store a number. Phone inputs keep digits only.
- Ordered lists append new rows with `sort_order` = current count (tempat, wilayah, labels, Litbang cards, Kesaksian items, and peribadahan rows per date).
- Peribadahan rows and Sarana & Dana transactions are never copied into a warta; a warta reads them by date range. Litbang is the only per-warta copy.
- Deleting a warta deletes only its own Litbang and Kesaksian rows.
- Unique values: `warta.slug`, `keluarga.nama` (checked case-insensitively in the app), `label_jemaat.nama`, `jemaat.nomor_anggota`, `profiles.jemaat_id`, `roles.name`, category and item `key`s, and SMKA `(item, kelompok)`.
- After any mutation, refresh the affected data so every open view shows it.
- Read-only mode (no `warta:update`): the same screens, with inputs disabled and no add, edit, or delete controls.

## 12. Known issues to fix during the rebuild

1. **Personal data is readable by anyone (high priority).** RLS allows anonymous `select` on `jemaat` (phone numbers, addresses, birth dates, occupations), `keluarga`, and `sarana_dana_transactions` (including `jemaat_id`, that is, who gave how much). The anon key ships to every browser, so anyone can read these tables through the Supabase REST API. In a new additive migration, limit these tables to signed-in users with `warta:read`, and give the public site only what it shows:
   - the service week's schedule with people's **names only**, through a `security definer` Postgres function (for example `public_warta_schedule(start date, end date)`) or a narrow view; and
   - the finance report as **aggregates only** (per item: Saldo Awal, Pemasukan, Pengeluaran, Saldo Akhir), through a similar function, or a server-only service-role read that never returns individual rows.

   Then verify with the anon key that `jemaat` and individual transactions can't be read, and that `/warta/[slug]` still renders completely.

2. The CSV export must follow the current table filters and search.
3. Add a permission editor to Roles & Permissions (a grid of roles by `resource:action` checkboxes, requiring `roles:update`), and stop super_admin from removing its own `roles:*` or `users:*` access.
4. Replace the public placeholder pages (Beranda, Tentang Kami, Jadwal Ibadah, Kontak) with real layouts and marked placeholder content.
5. Inside a warta, "Tambah Jadwal" should accept any date in the service week, not only the kebaktian date.
6. Multi-step writes aren't atomic today (role reassignment deletes then inserts, label replacement, and invite plus role plus jemaat link). Move them into Postgres functions called through RPC.
7. The admin Warta list currently defaults to oldest first. Make it newest first, as Peribadahan, the ledgers, and the activity log already are.
8. Show a clear notice after a `?error=forbidden` redirect.
9. Leave the unused `announcements` and `content` resources and the `sudah_baptis` and `sudah_sidi` columns in the database, and keep them out of the UI.
10. Default dates are computed in UTC today: "today" comes from `new Date().toISOString().slice(0, 10)`, and the "next Sunday" helper mixes the browser's local weekday with a UTC date. So between 00:00 and 07:00 WIB, the default dates in "Tambah Transaksi" and the pastoral note form (and the CSV file name) are yesterday, and "Tambah Jadwal" pre-fills a Saturday. Compute every default date in Asia/Jakarta.

## 13. Acceptance checks

1. As viewer: every content module is visible and read-only; Pengguna, Roles & Permissions, and Log Aktivitas are hidden; opening `/admin/users` directly redirects with the forbidden notice; the matching API calls return 403.
2. As editor: can create and edit a warta but can't delete it. As admin: everything in content, no Pengguna. As super_admin: everything.
3. Creating a warta copies only the active Litbang cards. Editing that warta's Litbang changes neither the template nor other warta. Deactivating a card leaves existing warta untouched.
4. A peribadahan row added inside a warta appears on `/admin/peribadahan` and on its category page, and the reverse.
5. The public warta page shows the service week's schedule and the previous week's finance report, and the four figures per item match the formula in 9.7.
6. Persembahan Bulanan stays `masuk` even if a request sends `keluar`, and stores the chosen jemaat. For other items `jemaat_id` is always null and the Jemaat column is hidden.
7. Editing an SMKA row saves all 8 groups; the public page lists only the groups with data.
8. Facet counts match the data; Wilayah plus Status narrows with AND; "Reset" clears everything; sorting keeps the filters.
9. The CSV export matches the filtered rows and opens correctly in Excel.
10. Deleting a family keeps its members but clears their family and hubungan.
11. Deleting a jemaat removes their pastoral notes, and schedules that referenced them show an empty field instead of failing.
12. Nobody can delete their own account.
13. The invite flow works end to end: the email arrives, the link lands on "Atur Password", and the new user reaches `/admin` with the assigned role.
14. Every mutation adds an activity log row with the right module, an Indonesian sentence, the email, and the IP.
15. `/login?next=https://example.com` ends on `/admin`, not the external site.
16. Light, dark, and system themes all work; the admin works at 360px wide and with the keyboard alone; every delete asks for confirmation.
17. After fix 12.1: the anon key can't read `jemaat` or individual transactions, and `/warta/[slug]` still renders fully.
18. At 05:00 WIB on a Sunday, "Tambah Jadwal" defaults to that Sunday, and "Tambah Transaksi" and a new pastoral note default to that same day.

## 14. Site content modules (new)

New admin group "Konten Situs" in the sidebar, after Label Jemaat. New permission resource `situs` (create, read, update, delete), seeded: super_admin and admin get all four, editor gets create/read/update, viewer gets read. Plus a separate permission `situs_rekening:update` for bank-account details, seeded to super_admin and admin only. All new tables live in new additive migrations, have RLS enabled, and allow anon `select` only on published/active rows and only on the columns the public site shows. Every mutation writes an activity log row with module `situs` (display label "Konten Situs").

### 14.1 Profil Gereja (`/admin/profil-gereja`)

A single settings record, edited as one form with sections and one "Simpan" per section:

- Beranda: hero title, hero subtitle, hero photo.
- Sambutan: text, pastor name, pastor title, pastor photo.
- Tentang: sejarah (multi-line text), visi, misi (ordered list of lines), sejarah photo.
- Linimasa: ordered list of { tahun, teks } items, add/edit/delete/reorder.
- Kontak: alamat, telepon/WhatsApp (digits only, used for a wa.me link), email, jam sekretariat, Google Maps URL (must be a google.com/maps or maps.app.goo.gl URL).
- Sosial media: Instagram, YouTube, Facebook URLs (https only, validated per host).
- Persembahan (requires `situs_rekening:update`): nama bank, nomor rekening, atas nama, optional QRIS image. Changes are logged with old and new values.

### 14.2 Pelayanan (`/admin/pelayanan`)

Reorderable cards like Litbang (§9.6): nama (required), deskripsi, jadwal (free text), icon (chosen from a fixed list), aktif. Only active cards show on the public site, in order.

### 14.3 Majelis (`/admin/majelis`)

Reorderable list: nama (required), jabatan (required), foto, aktif. Free text, not linked to `jemaat`.

### 14.4 Kegiatan (`/admin/kegiatan`) — calendar edition

- `kategori_kegiatan` (master, `/admin/kegiatan/kategori`): nama (unique), warna (one key from a fixed palette defined in code with light and dark variants, never a free hex), sort_order. Seed: Ibadah khusus, Pemuda & Remaja, Anak, Diakonia, Rapat & organisasi.
- `kegiatan`: judul (required), slug (unique, immutable), kategori_id (required, restrict), tanggal_mulai (required), tanggal_selesai (required, ≥ tanggal_mulai, span ≤ 31 days), waktu_mulai, waktu_selesai (optional; empty = all-day), tempat, maps_url (Google Maps hosts only), deskripsi, info_pendaftaran, foto, penyelenggara_komisi_id (optional, FK komisi, set null), status (`draft`/`published`).
- Public `/kegiatan?bulan=YYYY-MM` (default: current month in Asia/Jakarta): month grid starting on Minggu, a list view, and a category legend. Multi-day events appear on every day they cover, labelled "(n/total)". Data comes from a public function that takes one month and returns only published events that overlap it.
- Public `/kegiatan/[slug]`: detail per docs/design/kegiatan-detail.html, with "Tambahkan ke kalender saya" (.ics) and "Bagikan lewat WhatsApp".
- Beranda "Kegiatan mendatang": next 3 published events with tanggal_selesai ≥ today (Asia/Jakarta), so ongoing events still show.

### 14.5 Photo uploads

Supabase Storage bucket `situs` (public read, write only via server with `situs:update`). Accept JPEG, PNG, WebP up to 5 MB; verify by magic bytes, not extension; re-encode server-side, which strips EXIF (including GPS) and caps the long edge at 2000 px; store under a random file name. Deleting or replacing a photo removes the old object. Require alt text for every photo.

### 14.6 Public site

Beranda, Tentang Kami, and Kontak read from these modules through public, column-limited reads. An empty field hides its section instead of showing a placeholder. Content changes revalidate the affected public pages.

### 14.7 Pendeta (`/admin/pendeta`)

Table pattern (§9.2), permission `situs`. Fields: nama (required, including titles, e.g. "Pdt. ..."), peran (required, e.g. "Pendeta Jemaat"), tahun_mulai (required), tahun_selesai (empty = currently serving), foto, keterangan (short text, optional), tampil (default true).

- DB constraints: tahun_mulai between 1800 and the current year (Asia/Jakarta); tahun_selesai null or between tahun_mulai and the current year.
- Default order: currently serving first, then past pastors by tahun_selesai desc, then tahun_mulai desc. No manual reordering.
- The "Sambutan" section of Profil Gereja (§14.1) selects a pastor from this list (FK, set null on delete) instead of storing its own name and photo.
- Public "Tentang Kami": section "Pendeta Jemaat" (currently serving, with photo, peran, and "Melayani sejak {tahun}"), then "Pendeta yang pernah melayani" ("{mulai}–{selesai}"). Rows with tampil = false are hidden. A missing photo falls back to an initials avatar.

### 14.8 Komisi (`/admin/komisi`)

Permission `situs`; managing members also requires `warta:read` (members are jemaat).

- `jabatan_komisi` (master, `/admin/komisi/jabatan`): nama (unique), sort_order, tunggal (boolean: at most one holder per komisi). Seed: Ketua (tunggal), Wakil Ketua (tunggal), Sekretaris (tunggal), Bendahara (tunggal), Anggota.
- `komisi`: nama (unique), slug (unique, immutable), deskripsi, periode (text, e.g. "2024–2027"), foto, pembina_jemaat_id (FK jemaat, set null), tampil (default true), sort_order.
- `komisi_anggota`: komisi_id (cascade), jemaat_id (cascade), jabatan_id (restrict); unique (komisi_id, jemaat_id); partial unique index so a `tunggal` jabatan has at most one holder per komisi.
- DB rules: a member's jemaat must have status_keanggotaan in (`sidi`, `anggota_penuh`). The pembina must carry the label "Penatua" (label id kept in one setting, not matched by name in code).
- If a member's status later changes to something ineligible, keep the row but flag it in the admin ("Tidak memenuhi syarat") and hide it from the public site.
- Public `/komisi` (list) and `/komisi/[slug]` (detail): nama, deskripsi, periode, foto, pembina name, and members as name + jabatan only, ordered by jabatan sort_order then name. Read through a column-limited public function; no other jemaat columns ever reach anon.

## 15. Portal login (stage 11f; jemaat login switched to email + password, follow-up)

Two portals, one access rule. Which login page someone used never grants anything: access always comes from the account itself, decided on the server.

- **Staff** = the account has at least one role (`user_roles`). Opens `/admin`, Dashboard and Profil Saya included.
- **Jemaat** = `profiles.jemaat_id` is set. Opens `/jemaat`.
- An account can be both, and then opens both. RLS is unchanged: an account without a role has no permission, so it reads nothing from `jemaat`, `keluarga`, or the finance tables through the Supabase REST API.

Pages:

- `/portal` (docs/design/portal-pilih.html, portal-pilih-mobile.html): "Masuk ke portal", cards "Portal Jemaat" (→ `/portal/masuk`) and "Pengurus & Admin" (→ `/login`), and "Belum punya akun Portal Jemaat? Hubungi sekretariat untuk aktivasi." A signed-in visitor goes straight on: staff → `/admin`, jemaat only → `/jemaat`. With `?error=akses` it first shows a notice that the account has no access to the page it tried, with buttons to the portals the account does have and "Keluar".
- `/portal/masuk` (docs/design/portal-login-jemaat.html): email + password, the same shape as `/login` (§6), run in a Server Action. Stage 14d (§18.7): two tabs, "Username & password" (the default) and "Email & password", with wrong-password limits on both. The password proves the account; `signInWithPassword` then the account's link to a jemaat decides access, checked after signing in — a wrong password and an account that isn't a jemaat answer the same visible way ("Email atau password salah." / signed out again with "Akun ini belum terhubung ke data jemaat. Hubungi sekretariat untuk aktivasi Portal Jemaat."), so a visitor can't tell which is which. After login, `?next=` only if it is a `/jemaat` path, otherwise `/jemaat`.
- `/login`: see §6.
- `/jemaat`: "Selamat datang, {nama of the linked jemaat}", "Portal Jemaat sedang disiapkan.", "Keluar". It reads only the account's own jemaat name.
- `next` on either login page is accepted only inside that page's own area (`/admin` or `/jemaat`), never with `//`, a scheme, a backslash, or a dot segment.
- "Keluar" anywhere returns to `/portal`. Activity log (module `auth`): "Login ke Portal Pengurus", "Login ke Portal Jemaat", "Logout dari Portal Pengurus", "Logout dari Portal Jemaat".
- Invites: both a "Pengurus" and an "Akun Jemaat" invite (brief §9.11) land on `/auth/set-password` ("Atur Password") and are confirmed/accepted the same way; `/auth/set-password` redirects to the account's own home afterward (`/admin` or `/jemaat`). A jemaat invite's link carries an extra hint so a *failed or expired* link still lands back on `/portal/masuk?error=tautan` instead of `/login` — by then there's no session to tell which portal the link was for.
- Supabase settings (sign-up off, the invite template, SMTP, redirect URLs) are listed in `docs/deploy-checklist.md`; the app doesn't change them from code.
- No "forgot password" page for jemaat: someone who forgets theirs asks the secretariat, who resets access the same way as any other account (Pengguna). Superseded in stage 14f: accounts with an email pemulihan can use "Lupa password?" (§17.5); the others still ask the secretariat or the panitia.

Acceptance checks:

1. An account linked to a jemaat but without a role: `/admin` → `/portal?error=akses`, every admin route → 403, and `select` on `jemaat` or the finance tables with its own token over Supabase REST returns nothing.
2. A staff account without a jemaat link: `/jemaat` → `/portal?error=akses`. A staff account that is also a jemaat opens both.
3. `/portal/masuk?next=https://example.com` and `?next=/admin` both end on `/jemaat`; `/login?next=//evil.com` ends on `/admin`.
4. A password login for an account that isn't a jemaat is signed out again; the account is never told whether the problem was the password or the jemaat link.
5. An "Akun Jemaat" invite end to end: the email arrives, its link lands on "Atur Password", and setting a password lands on `/jemaat`.
6. An expired or reused jemaat invite link lands on `/portal/masuk?error=tautan`, not `/login`.

## 16. Warta document (DOCX) generation

Admins generate a printable Warta (.docx) from a warta's data using the Word template in `templates/warta/warta.docx` (docxtemplater syntax). The tag contract is documented in `docs/warta-template.md`; the template is trusted repo content and is never uploaded by users.

### 16.1 New data

- Peribadahan `umum`: add Pemandu Nyanyian Jemaat (`pnj_id`, jemaat, set null) and Pemain Musik (existing `pemusik_id`) to the category layout; add `kehadiran_online` (integer ≥ 0) for `umum`.
- Warta: `renungan_ayat` (multi-line verse text); "Bahan Bacaan & Nyanyian" section: tata_kebaktian, nas_pembimbing, pembacaan_alkitab, pembacaan_mazmur, and an ordered `warta_pujian` list (buku: KJ | PKJ | NKB | Lainnya, nomor, keterangan bait/ayat).
- Profil Gereja: `jadwal_rutin` ordered list (nama, keterangan waktu, e.g. "Minggu, pkl. 08.00 WIB"), plus website URL and telepon sekretariat if missing.
- Pendeta (§14.7): `no_hp` (digits only, never shown on the public website) and `tampil_di_warta` (default true for currently serving pastors).

### 16.2 Content rules

- Service week = tanggal_kebaktian … +6; finance week = −7 … −1 (§11).
- Every Peribadahan category section loops over that category's rows in the service week (ordered by date, sort_order) and is hidden when empty. KRT rows carry their own wilayah, DPA and tema.
- Litbang loops over the warta's own `warta_litbang_items`.
- Sarana & Dana per item: Saldo Awal at the start of the finance week, every penerimaan and pengeluaran row in range (tanggal singkat, keterangan, jumlah), totals, and Saldo Akhir; numbers must equal the core report function (§9.7).
- Persembahan Bulanan: names only, never amounts; a transaction without a jemaat shows "NN".
- Kehadiran: every Peribadahan row in the finance week that has attendance data, with L/P/Anak, Online where present, a per-service total, and the SMKA group breakdown.
- Left column: jadwal_rutin, sekretariat contact, social links, current pastors with tampil_di_warta (name + no_hp), and rekening from Profil Gereja.
- Money formatted id-ID without "Rp" inside tables (column headers carry it); dates per §2.
- 
### 16.3 Preview and download
- `GET /api/admin/warta/[id]/docx?mode=preview|download` (requires `warta:read`; drafts allowed). Node runtime, `Cache-Control: no-store`. The server builds the view model, computes `contentHash` = SHA-256 of the canonical JSON of the view model plus the template version, and returns it in the `X-Warta-Hash` header.
- Preview: "Pratinjau Warta" in the warta editor opens a full-screen dialog that renders the returned DOCX in the browser with `docx-preview` (loaded client-side only, on demand), page by page at the template's page size, with zoom. A side panel shows "Kelengkapan Warta" (missing data, each item linking to the editor section that fixes it) and "Dibuat pukul HH.mm". Previews are not logged.
- Download: the "Unduh Warta (.docx)" button lives only inside the preview dialog. It requests `mode=download&hash=<contentHash>`; if the current data hashes differently, the server returns 409 ("Data warta berubah sejak pratinjau dibuat. Muat ulang pratinjau.") instead of a file. On success: attachment `warta-YYYY-MM-DD[-DRAFT].docx`, and the activity log records "Mengunduh warta "…"" under module `warta`.
- URLs that end up as hyperlinks in the document (website, social links) must be http(s) only.

## 17. Portal Jemaat (v1)

Signed-in accounts with `profiles.jemaat_id` (isJemaat, §11f) use `/jemaat`. Staff roles are irrelevant here; access is by ownership only.

### 17.1 Data access
- A dedicated Postgres schema `portal` holds only `security definer` functions (`set search_path = ''`, fully qualified names). Every function derives the caller's jemaat from `auth.uid()` → `profiles.jemaat_id` and never takes a jemaat id, keluarga id or user id as a parameter. `execute` is granted to `authenticated` only; `anon` gets nothing.
- Functions return only the columns the page shows. No portal function ever reads `jemaat_catatan_pastoral`.
- Functions (return columns settled in stage 13a):
  - `profil_saya()`: nama, nomor_anggota, jenis_kelamin, status_keanggotaan, wilayah_nama, keluarga_nama, hubungan_keluarga, tanggal_lahir, tanggal_masuk, pekerjaan, alamat, no_hp.
  - `keluarga_saya()`: the members, the caller included: nama, hubungan_keluarga, status_keanggotaan only.
  - `pelayanan_saya(dari date, sampai date)`: range capped at 400 days, both ends included; rows where the caller is pelayan_firman, liturgos, pemusik, pnj, or SMKA PF, with category name, date, time, and place. The role comes back as a key (`peran`, with `kategori_key` and `smka_kelompok`), and the app labels it from the category config (e.g. "Pelayan Liturgi" for SMKA), so the labels live in one place.
  - `komisi_saya()`: komisi_nama, komisi_slug, periode, jabatan_nama, with the public site's visibility (komisi with tampil, eligible members only), plus a "Pembina" row where the caller is the komisi's pembina.
  - `persembahan_saya(tahun int)`: own Persembahan Bulanan rows only: tanggal + jumlah; returns nothing unless the site setting `portal_tampilkan_persembahan` is true.
  - `pengaturan_portal()`: `tampilkan_persembahan`, so the portal can hide `/jemaat/persembahan` while the setting is off.
  - `pengajuan_saya()`: id, data, status, catatan_admin, created_at, ditinjau_pada (not who reviewed it).
  - `ajukan_perubahan(data jsonb)`, `batalkan_pengajuan(id)`.
- The setting lives in Profil Gereja (`profil_gereja.portal_tampilkan_persembahan`, default false).

### 17.2 Change requests
- Table `jemaat_pengajuan_perubahan`: jemaat_id, diajukan_oleh (auth uid), data (jsonb), status (`menunggu` | `disetujui` | `ditolak` | `dibatalkan`), catatan_admin, ditinjau_oleh, timestamps. At most one `menunggu` row per jemaat (partial unique index).
- Allowed fields (whitelist enforced in the function): no_hp (digits only, 8–15), alamat (≤ 500), pekerjaan (≤ 200). Anything else is rejected. An empty value clears the field; only the fields that differ from the current data are stored.
- Jemaat cannot insert or update the table directly (no RLS write policies); only through the portal functions.
- Admin page "Pengajuan Perubahan" (under Data Jemaat, `warta:read` to view, `warta:update` to decide): old vs new values, Setujui / Tolak (with catatan). Approval applies the change to `jemaat` and closes the request in one RPC, and is logged under module `jemaat`. Tolak requires a catatan (1–500 characters). Sidebar badge with the count of `menunggu`.
- The jemaat's own submissions and cancellations are logged under module `jemaat` too. A waiting request stays waiting when the jemaat deletes their login (§17.4).

### 17.3 Pages
`/jemaat` (Beranda), `/jemaat/profil`, `/jemaat/pelayanan`, `/jemaat/komisi`, `/jemaat/persembahan` (hidden while the setting is off), `/jemaat/akun`. Mobile-first (most jemaat use phones), large tap targets, plain Indonesian.

### 17.4 Account deletion
"Hapus akun login" on `/jemaat/akun`: confirmation, then the server deletes the auth user (service role, server-only). The jemaat record stays; `profiles.jemaat_id` disappears with the profile. Staff accounts cannot be deleted from here.

### 17.5 Account security (Portal Jemaat)
- Ganti Password (`/jemaat/akun`): current password + new password + confirmation. Rules: min 8 characters, not equal to the username, not in a common-password list. The server re-verifies the current password before updating, then signs out the account's other sessions. Clears wajib_ganti_password and password_sementara_berlaku_sampai. No email involved.
- Email Pemulihan (`/jemaat/akun`): user enters an email + current password; the server sends a 6-digit code (valid 15 minutes, max 5 attempts, resend throttled) through the project's SMTP. On a correct code the server sets the account's auth email to that address (admin API, confirmed) so profiles.email updates. "Email sudah dipakai akun lain." if taken. Changing or removing the email later uses the same flow.
- Username login resolves username → the account's current auth email on the server only; the email is never returned to the client.
- Lupa Password (`/portal/lupa-password`): the user enters a username or email. The server always answers "Jika akun Anda memiliki email pemulihan, tautan reset telah dikirim. Jika belum, hubungi panitia." For an account with a real email it calls Supabase resetPasswordForEmail with redirect `/auth/reset-password`; for one still on the internal PORTAL_LOGIN_DOMAIN it sends nothing. Throttled per identifier and per IP.
- `/auth/reset-password`: new password + confirmation (same rules), then sign in and clear the temporary-password flags.
- Settled in stage 14f (migration 0042):
  - Common passwords: a fixed list in `src/lib/password-rules.ts` (international top choices plus Indonesian and church words), compared ignoring case and spaces. The same rules (8–72, not the username, not common) also apply to the forced change after a temporary password.
  - Ganti Password checks the current password with a sign-in on a stateless server client (its session revoked right after), throttled per account (`password_fail_akun`: 5 per 15 minutes; every refusal ≥ 800 ms), then sets the new one on the visitor's own session, signs out every other session (`scope: others`), and clears both flags. Log: "Mengganti password" (module `akun`).
  - Email Pemulihan: `email_verifikasi` (user_id, email, kode_hash, kedaluwarsa, percobaan, dibuat_pada) has no API privilege at all, not even for service_role; the server reaches it through four service_role functions. The code is `crypto.randomInt`, stored as SHA-256 of `email-pemulihan:{user_id}:{code}`; the 5th wrong code uses the attempts up, after which even the right one is refused until a new code is sent. Resend: 1 per minute, 5 per hour per account (`email_verif_kirim`). Sent with nodemailer through the project's SMTP (`SMTP_*` env, the same provider as Supabase Auth); Bahasa Indonesia template in `src/lib/mail.ts`. Whether the address belongs to another account is said only after the right code ("Email sudah dipakai akun lain."), so the form can't probe addresses; GoTrue answers a taken address with a bare 500, so the server checks with `cari_akun_portal`. Staff accounts (also a jemaat) can't change their email here; it is managed in Pengguna. "Hapus email pemulihan" (current password) returns a username account to its internal address. Logs (module `akun`): `Mengirim kode verifikasi email pemulihan ke "…"`, `Memasang email pemulihan "…"`, `Mengganti email pemulihan menjadi "…"`, `Menghapus email pemulihan "…"`; never the code.
  - Username login looks up the account's current auth email on the server; the throttle subject stays the username's internal address whichever tab is used, so a recovery email doesn't give a second set of tries.
  - Lupa Password: the answer comes 1.2 s after the request whatever happens; the lookup and the send run after the response (`after`). Sent only to an account linked to a jemaat whose email isn't on PORTAL_LOGIN_DOMAIN. Limits: per identifier 1 per minute and 3 per hour (`lupa_password_id`), per IP 10 per hour (`lupa_password_ip`); a refusal for the limit is the same for every identifier.
  - The reset email (template `supabase/templates/recovery.html`) links to `/auth/callback?next=/auth/reset-password&portal=jemaat&token_hash=…&type=recovery` from the Site URL; a bad link lands on `/portal/masuk?error=tautan`. `/auth/reset-password` accepts only a session from an email link opened in the last hour (JWT `amr` method `otp`, which GoTrue uses for recovery links); `selesai_reset_password()` checks the same in the database, so a jemaat can't call it to skip the forced change. Afterwards: other sessions signed out, log "Mengatur ulang password lewat email" (module `akun`), then the account's home.

## 18. Pemilihan Majelis Jemaat

### 18.1 Concepts
- `pemilihan` (an election): nama, periode, status (`draft` → `dibuka` → `ditutup` → `diumumkan`), dibuka_pada, ditutup_pada (WIB), tampilkan_hasil_saat_berjalan (boolean, default false).
  - Settled in stage 14a: the window is dibuka_pada (inclusive) to ditutup_pada (exclusive), with dibuka_pada < ditutup_pada. Status only moves forward one step at a time.
  - After draft, only tampilkan_hasil_saat_berjalan may still change, at any time. Everything else, the schedule included, is frozen.
  - Each status change records who and when (`dibuka_oleh`/`waktu_dibuka`, `ditutup_oleh`/`waktu_ditutup`, `diumumkan_oleh`/`waktu_diumumkan`), for the berita acara.
  - Opening needs: a schedule whose ditutup_pada hasn't passed, at least one peserta with dapat_memilih, and at least as many candidates as each contest's minimum.
  - Only drafts can be deleted.
- Two contests per election, seeded from a fixed config (table `pemilihan_kontes`: kode, nama, min_pilih, max_pilih, CHECK min ≤ max; readable by any signed-in account, changed only by migrations):
  - **Penatua (Majelis Jemaat)**: choose min 10, max 30;
  - **PPJ (Pengawas Perbendaharaan Jemaat)**: choose min 5, max 15.
  - No gender rule. The same person may be chosen in both contests. Limits live in the DB, not in UI code.
- `pemilihan_peserta`: one row per jemaat per election: jemaat_id, dapat_memilih, dapat_dipilih, nama_tampilan (with honorific, e.g. "Bpk. …"). Frozen once the election opens (trigger rejects changes when status ≠ draft). A jemaat on any election's list can't be deleted (FK restrict).
- Candidates for both contests = peserta with dapat_dipilih. Voters = peserta with dapat_memilih who have a Portal Jemaat account (§17).

### 18.2 Secret ballot (hard requirement)
- `pemilihan_partisipasi` (pemilihan_id, jemaat_id, waktu): unique (pemilihan_id, jemaat_id). It records **that** someone voted, never **what**.
- `pemilihan_suara` (id uuid v4 random, pemilihan_id, kontes, kandidat_jemaat_id): no voter column, no created_at, no sequential id. Nothing anywhere links a suara row to a voter.
- Activity log, server logs and error reports never contain a voter's choices.
- A vote is final: no edit, no delete, and no screen ever shows a voter what they chose.
- Known limit, documented in docs: someone with direct superuser access to the database could in theory correlate rows through low-level storage details. App-level and RLS access cannot.
- Settled in stage 14a (`docs/pemilihan-kerahasiaan.md`):
  - Neither table has any policy, and every privilege is revoked from anon, authenticated, and service_role (service_role bypasses RLS).
  - Neither table has a foreign key to a row that identifies a person (jemaat, pemilihan_peserta, profiles, auth.users). A foreign-key check locks the referenced row, and the lock leaves the voting transaction's id in its `xmax`, which REST exposes to anyone who may read that table. That would let a viewer match each ballot to its voter.
  - The only shared rows a vote touches are the election row (locked FOR SHARE, so closing waits for votes in flight) and the two contest rows.
  - Votes are final through triggers: no update, delete, or truncate.
  - The "known limit" is not only theoretical: with direct database access (Supabase dashboard/SQL Editor, platform roles, backups), matching is easy. The docs say so plainly.

### 18.3 Casting a vote (portal)
- One RPC `portal.berikan_suara(pemilihan_id, penatua uuid[], ppj uuid[])`, security definer, voter derived from `auth.uid()`. In one transaction: check status `dibuka` and now() within the window; caller is a peserta with dapat_memilih; arrays have no duplicates, every id is a candidate of this election, counts within each contest's min/max; insert partisipasi (unique constraint stops a second vote); insert one suara row per choice. Any failure → nothing written, clear Indonesian error.
- Settled in stage 14a:
  - It returns `waktu` (for the receipt) and `pemilihan_nama`.
  - The app logs `Memberikan suara pada pemilihan "{nama}"` (module `pemilihan`), never the choices.
  - Errors carry stable SQLSTATEs, answered by PostgREST with HTTP 400, for the UI to map (`src/lib/pemilihan/types.ts`). Messages never name a choice.

    | Code | Meaning |
    | --- | --- |
    | PM001 | outside the window |
    | PM002 | not a voter |
    | PM003 | already voted ("Anda sudah memberikan suara."), including the unique-violation race |
    | PM004 | too few or too many in a contest |
    | PM005 | not a candidate of this election |
    | PM006 | duplicate |
    | PM007 | form number used |
    | PM008 | panitia assisting their own record |
    | PM009 | form number missing or too long |
    | PM010 | frozen (peserta or election after draft, or a vote) |
    | PM011 | status change refused, or the election can't open yet |

    `PT403`, `42501`, and `P0002` keep their meaning.
- Portal reads (stage 14a):
  - `portal.pemilihan_aktif_saya()` returns the caller's elections past draft (dibuka, ditutup, diumumkan), newest first: id, nama, periode, status, dibuka_pada, ditutup_pada, dapat_memilih, sudah_memilih, waktu_memilih, metode, and hasil_tersedia (whether §18.6 lets the portal show the results).
  - `portal.kandidat(pemilihan_id)` returns jemaat_id and nama_tampilan, sorted by name ignoring a leading Bpk./Ibu/Sdr./Sdri. Only for a voter of that election, while it is dibuka.
- Ballot UI at `/jemaat/pemilihan/[id]`: Penatua and PPJ as two steps, searchable alphabetical list with checkboxes, sticky counter ("12 dari maks. 30 dipilih"), inline warning below minimum or at maximum (further checkboxes disabled at max), a review step listing all choices, a confirmation dialog stating the vote cannot be changed, then a receipt ("Suara Anda tercatat pada Minggu, 7 Desember 2026, 10.42 WIB"). Choices live only in the browser until submit; no server-side draft.

### 18.4 Panitia (admin)
- New permission resource `pemilihan` (create, read, update, delete) and `pemilihan_hasil:read`; new seeded role `panitia_pemilihan`. Seeded: super_admin all; panitia_pemilihan all.
  - Stage 14a seeded these, plus `pemilihan_bantu:create` (§18.5), to those two roles only.
  - RLS: `pemilihan` select/insert/update/delete with `pemilihan:read`/`create`/`update`/`delete`; `pemilihan_peserta` select with `pemilihan:read` and writes with `pemilihan:update`.
  - The Roles & Permissions editor (`set_role_ui_permissions`, `VISIBLE_RESOURCES`) doesn't show these resources yet. Both get them together in 14b, because widening only the database side would make a save from the editor drop these grants.
- `/admin/pemilihan`: create/edit an election (draft only), import the peserta list, open/close with confirmation, announce.
- Import: see §18.8. Rows are matched to existing jemaat; unmatched rows may create new jemaat records only when the panitia ticks them; ambiguous rows are always resolved by hand.
  - Settled in stage 14b (migration 0040), on request:
    - **XLSX only** (CSV dropped): one file with several sheets and/or several files at once (one per wilayah), at most 10 files of 1 MB each. Read on the server, cell values only: a formula is never evaluated (its stored value is used, none → empty), hyperlinks and hidden sheets are ignored.
    - The panitia's own format: the header is found by the row holding "No" and "Nama" (not the first row) and may span two rows ("Usia" split into <25 and >65); columns are mapped by their text (line breaks, repeated spaces, and case ignored), never by position. Read: No, Nama, Dapat Memilih, Dapat Dipilih, Tidak Dapat Dipilih, Usia (<25/>65), Domisili (optional), Keterangan. The sheet name (the file name for a default "Sheet1") is kept as `kelompok_wilayah`, information only.
    - Ticks: √ ✓ ✔ v Ya Y 1 TRUE mean yes; empty means no; Tidak/T/N/0/FALSE are an explicit no; anything else is an error, never guessed.
    - Per row: Dapat Dipilih and Tidak Dapat Dipilih must have exactly one tick (error otherwise); a blank Dapat Memilih is "no" pending the panitia's confirmation; a row without a name is ignored; a skipped number is information only. The database derives dapat_memilih / dapat_dipilih from the ticks again, so the rule holds for any caller.
    - Matching uses the username generator's normalizer (`lib/nama-jemaat.ts`: honorifics/titles, "br."/"Br.", spaced hyphens, accents, case, spaces). A name on more than one row (in any sheet) is Ambigu even with one matching jemaat. Domisili orders an Ambigu row's candidates (compared with alamat and wilayah).
    - Every row of the last import is kept (`pemilihan_impor_baris`) with its group (Cocok, Ambigu, Tidak ditemukan, Error validasi) and the panitia's decision; resolved rows are the peserta list, kept in step atomically. One jemaat appears at most once (unique index and the peserta key). Opening is refused while a row is unresolved (`PM011`).
    - Usia and Keterangan become `alasan_tidak_dapat_dipilih` for rows that may not be chosen; Keterangan is kept on every peserta row. Both are for the panitia only, never in the portal.
    - Ringkasan peserta: may vote, may be chosen, may not be chosen (with reasons), may vote without a portal account, with "Buat akun username" (§18.7) and the slips.
- Live page `/admin/pemilihan/[id]/hasil`: turnout (sudah memilih / total pemilih, %, refreshed every 10 s by polling an aggregate RPC) for `pemilihan:read`; vote tallies per contest, ranked, for `pemilihan_hasil:read`, in real time and in any status. Ties marked "Seri".
  - Changed in stage 14a, on request. This used to read "only while `dibuka` if tampilkan_hasil_saat_berjalan is true, otherwise only after `ditutup`". tampilkan_hasil_saat_berjalan now governs the Portal Jemaat only (§18.6).
  - `docs/pemilihan-kerahasiaan.md` records the risk: comparing live tallies before and after a known voter reveals that ballot. So `pemilihan_hasil:read` should stay with few people.
- RPCs (stage 14a):
  - `hasil_partisipasi(p_pemilihan_id)` (`pemilihan:read`) returns total_pemilih (every peserta with dapat_memilih, account or not), sudah_memilih, persen (1 decimal), mandiri, dibantu, and dibantu_per_panitia `[{user_id, nama, jumlah}]`.
  - `hasil_suara(p_pemilihan_id)` (`pemilihan_hasil:read`) returns kontes, kontes_nama, jemaat_id, nama_tampilan, jumlah_suara, and peringkat (`rank()`: equal votes share it). Every candidate is listed, 0 included.
- After close: export results (CSV) and a printable berita acara (counts per contest, turnout, open/close times, panitia who closed it).
  - Stage 14b: the CSV is one row per candidate per contest from hasil_suara (Kontes, Peringkat, Nama, Jumlah Suara, Seri), escaped against CSV injection. The berita acara prints the name, schedule and actual open/close times, the panitia who closed it, voters, turnout (mandiri/dibantu), assisted votes per panitia, and the ranking per contest, all from hasil_partisipasi / hasil_suara.
- Activity log: create, import, open, close, announce. Never the choices. Stage 14b also logs edits, deletes, each resolved import row, and the Portal Jemaat switch. A voter's own portal vote is logged as `Memberikan suara pada pemilihan "{nama}"` (stage 14a), the same fact partisipasi holds.
### 18.5 Assisted voting (Pemungutan Suara Dibantu)
- Permission `pemilihan_bantu:create` (seeded to panitia_pemilihan and super_admin).
- `/admin/pemilihan/[id]/bantu`: panitia searches a voter (dapat_memilih, not yet voted), ticks "Identitas pemilih sudah diverifikasi", enters the paper form number (required, unique per election), then fills the same two-step ballot from the paper form, review, confirmation modal.
- RPC `berikan_suara_dibantu(pemilihan_id, jemaat_id, nomor_formulir, penatua uuid[], ppj uuid[])`: same validation and transaction as §18.3; partisipasi gets metode = `dibantu`, dibantu_oleh = auth.uid(), nomor_formulir. Suara rows stay unlinked. A panitia cannot assist their own jemaat record (they vote through the portal).
- Stage 14a details:
  - The parameters are named `p_…` like every other public RPC.
  - The form number is trimmed, 1–50 characters, and unique per election case-insensitively.
  - It returns `waktu` and `nama_pemilih` (the peserta's nama_tampilan) for the log line.
  - metode, dibantu_oleh, and nomor_formulir exist only on partisipasi. dibantu_oleh has no foreign key, so deleting that panitia's account neither fails nor rewrites the row; the name then shows as missing.
- Partisipasi rows from the portal get metode = `mandiri`.
- The voter's portal shows "Suara Anda dicatat oleh panitia pada {waktu}" for an assisted vote.
- Activity log: "Membantu pemilih memberikan suara: {nama} (formulir {nomor})". Never the choices.
- Berita acara adds the number of assisted votes per panitia.
- Assisted voters do not need a portal account.

### 18.6 Portal results
- `portal.hasil_pemilihan(id)` returns ranked tallies only when (status `dibuka` or `ditutup`, and tampilkan_hasil_saat_berjalan) or status `diumumkan`; otherwise nothing. Shown at `/jemaat/pemilihan/[id]/hasil`.
  - Stage 14a, on request: the switch may be turned on or off at any time, and it covers `ditutup` too (before, only `dibuka`).
  - Any account linked to a jemaat may read the results, not only the election's peserta.
  - Columns: kontes, kontes_nama, nama_tampilan, jumlah_suara, peringkat.
  - An unknown id answers P0002.

### 18.7 Username accounts (Portal Jemaat)
- `profiles.username` (citext, unique, `^[a-z0-9]+(\.[a-z0-9]+)*$`, 3–30 chars, reserved words rejected).
- Auth email for these accounts = `{username}@{PORTAL_LOGIN_DOMAIN}` (env; a subdomain the church controls, with no mailbox). Never shown to jemaat. Accounts are created server-side with the service role (`email_confirm: true`); public sign-up stays disabled.
- Username generator: strip honorifics and titles (Bpk., Ibu, Sdr., Sdri., Pdt., Pnt., Dkn., St., anything after a comma), NFKD and remove diacritics, lowercase, keep a–z0–9, first word + "." + last word (single word: that word), truncate to 30, on collision append 2, 3, … Admin can edit the suggestion before saving.
- Temporary password: 12 random characters from an unambiguous alphabet, shown once (printable slip), never stored or logged in plain text. `profiles.wajib_ganti_password = true` forces a change at first login before any portal page.
- `/portal/masuk` offers both "Username & password" and "Kode lewat email". Username login: generic error "Username atau password salah.", throttled per username and per IP, temporary lockout after repeated failures.
- Admin/panitia (`users:update`, or `pemilihan:update` for jemaat-only accounts) can reset a password: new temporary password, shown once, logged without the password.
- Stage 14b, on request: the panitia (`pemilihan:update`) may also create username accounts, only for voters (dapat_memilih) of an election in draft or dibuka; the accounts are jemaat-only like every username account.
- Settled in stage 14d (migration 0039):
  - Reserved words: a username is refused when any dot-separated segment, without trailing digits, is in `private.username_kata_terlarang()` (admin, root, sekretariat, panitia, pengurus, majelis, gkp, portal, jemaat, …), so "admin2" and "gkp.admin" are refused too. The list is mirrored in `src/lib/portal-username.ts`; a test compares the two. A name whose suggestion would be reserved, or shorter than 3 characters, gets no suggestion: the admin types one.
  - Honorifics stripped by the generator: the list above plus Bapak, Saudara, Saudari, Em., Dr., Drs., Dra., Ir., Prof. Only at the front of the name.
  - The auth user, its username, jemaat link, the jemaat's name, and `wajib_ganti_password = true` are written in one transaction (a trigger reads app_metadata set by the server). A jemaat that already has an account, or a reserved word, leaves no account behind. Uniqueness is final in the database: a taken username comes back from GoTrue as `email_exists`, and the server retries with 2, 3, … (at most 20), marking the slip's username "disesuaikan".
  - Batches: 1–50 jemaat per request. Unknown or already-linked jemaat refuse the whole batch before anything is created (400); otherwise 201, or 207 listing the ones that failed.
  - Temporary password: 12 characters from `abcdefghjkmnpqrstuvwxyz23456789` (`crypto.randomInt`), at least one letter and one digit. Returned once, in the API response (`Cache-Control: no-store`), to the admin's browser for the slip; never stored, logged, or written to the console.
  - Slip: printed from the browser (only the slips print): nama, username, password sementara, the `/portal/masuk` address, and a note to change the password.
  - Forced change: the proxy sends every `/jemaat` path except `/jemaat/ganti-password` there while the flag is on; `requireJemaat()` does the same for pages and actions; every portal function answers `PT428` ("Ganti password sementara terlebih dahulu.", HTTP 428). `/jemaat/ganti-password` (new password + confirmation, 8–72 characters, different from the temporary one) then calls `selesai_ganti_password_sementara()` and logs "Mengganti password sementara" (module `akun`).
  - Reset (`siapkan_reset_password`): only jemaat-only accounts (a jemaat link and no role), never your own; staff accounts keep the invite flow, because the forced change exists only in the portal. It turns the flag on and deletes the account's sessions (signing out other devices at their next refresh), then the server sets the new password. Log: `Mereset password akun "{username or email}" ({nama})`, module `users`. The panitia's button comes with 14b's pages; the endpoint already accepts `pemilihan:update`.
  - Login limits: 5 wrong passwords per account per 15 minutes (both tabs count together: a username maps to its internal email first; an account that doesn't exist counts the same way), then "Terlalu banyak percobaan masuk. Coba lagi dalam N menit."; 30 per IP per 15 minutes. Every refused attempt takes at least 800 ms. A malformed username answers exactly like a wrong password.
  - Account names shown to a jemaat (portal shell, Akun Saya, Hapus Akun, `/portal?error=akses`) are the username, else the email.
  - Logs: `Membuat akun username "{username}" untuk "{nama}"` (module `users`).
- Bulk action in Pengguna and in the election peserta summary: "Buat akun username" for selected jemaat who have no account, with a print page of slips (nama, username, temporary password).

### 18.8 Import with automatic provisioning
- Step 1, preview (no writes): rows grouped per sheet into Cocok, Ambigu, Tidak ditemukan, Error validasi (§18.4 rules).
- Step 2, panitia decisions:
  - Ambigu: pick the jemaat (required). Never auto-created.
  - Tidak ditemukan: per row (or "pilih semua" per sheet) either "Buat data jemaat baru" or "Keluarkan dari daftar". New records get nama (honorifics stripped, original spelling kept in nama_impor), wilayah mapped from the sheet name (panitia confirms the sheet → wilayah mapping once per import), status_keanggotaan chosen once per import in the preview (default `sidi`), sumber = `impor_pemilihan`, perlu_verifikasi = true.
- Step 3, commit (one RPC, one transaction, requires `pemilihan:update`): create the ticked jemaat records, then replace pemilihan_peserta. Nothing is written if any row is still unresolved.
- Step 4, accounts (after the commit, outside the DB transaction): every peserta whose jemaat has no account gets a username account (§18.7), whether or not dapat_memilih. It is idempotent and resumable: a row-level status table (`menunggu`, `dibuat`, `sudah_ada`, `gagal` + error), processed in small batches with throttling, with a "Coba lagi yang gagal" button. A failure on one row never stops the others.
- Temporary passwords expire: `password_sementara_berlaku_sampai` (default 30 days, set per import). After expiry the login is refused with "Password sementara sudah tidak berlaku. Hubungi panitia." and panitia resets it (§18.7).
- Export: right after creation or reset, the page offers "Unduh Excel" and "Unduh PDF". Both list nama, username, password sementara and berlaku sampai, grouped per sheet/wilayah and sorted by name; the PDF also has cut-out slips with the text "Serahkan langsung kepada yang bersangkutan." Files are generated in the browser from the passwords returned by the batch responses and held only in page memory; the server never stores, logs or regenerates them. Closing the page loses them; the fix is "Reset password akun yang belum pernah login". Each file shows a notice to delete it after the slips are handed out. The activity log records "Mengekspor daftar akun (N akun, format X)", never contents.
- Portal behaviour: every account can log in and use the portal. The Pemilihan card and ballot appear only when the voter's peserta row has dapat_memilih; otherwise the portal shows nothing about voting. The RPC (§18.3) already enforces this server-side.
- The Data Jemaat list gets a filter "Perlu verifikasi" and a badge for records with sumber = impor_pemilihan, so the secretariat can complete or merge them later.
- Activity log: "Mengimpor peserta pemilihan "…": X cocok, Y jemaat baru, Z dikeluarkan" and "Membuat N akun portal dari impor (M gagal)". Never usernames with passwords.
- Settled in stage 14e (migration 0041), on request:
  - **Every row is decided in the preview**, not after saving: Ambigu → pick a jemaat (a candidate or anyone) or "Keluarkan dari daftar"; Tidak ditemukan → ticked "Buat data jemaat baru" or left out (unticked, the default; "Pilih semua di sheet ini"); rows whose ticks leave Dapat Memilih / Dapat Dipilih open (unknown or conflicting ticks, a blank Dapat Memilih) get the panitia's answer or are left out. `commit_impor_peserta(p_pemilihan_id, p_payload)` replaces 0040's `impor_peserta_pemilihan` (dropped) and refuses the whole commit while any row is undecided. The saved import's table still allows corrections while draft (`perbarui_baris_impor`).
  - The database re-derives the values from the ticks and accepts an answer only where the ticks left it open, never against them. "Buat baru" only for a row no jemaat matched (never Ambigu), and not when a jemaat with the same name exists. The route also re-runs the matching on the server against Data Jemaat as it is now and refuses a preview it doesn't reproduce ("Data Jemaat berubah sejak pratinjau dibuat…").
  - Before committing: the sheet → wilayah mapping (a wilayah, or "Tanpa wilayah"; prefilled when the names match) for sheets with new records, status_keanggotaan (default sidi), and the temporary passwords' validity (default 30 days, 1–365, stored as `pemilihan.masa_berlaku_password_hari`). Summary "X cocok, Y jemaat baru, Z dikeluarkan, N akun akan dibuat" with a confirmation.
  - New records: `nama` with the honorifics at the front removed (the rest as written, degrees included; `private.pemilihan_nama_jemaat_baru`, mirrored by `namaJemaatBaru`), `nama_impor` the list's spelling, `sumber = 'impor_pemilihan'` and `nama_impor` fixed after insert, `perlu_verifikasi = true`.
  - Accounts: `pemilihan_impor_akun` (one row per peserta; RLS without policies, no privilege for any API role) and a lease `pemilihan_proses_akun` (one run per election; renewed per batch, lapses after 2 minutes, so a closed page only pauses the run). The panitia's page drives the run: batches of 20, 100 ms between accounts, 500 ms between batches; usernames from the jemaat's name with 2, 3, … on a clash; a name with no automatic username fails with its reason. "Coba lagi yang gagal" claims only rows that failed before that run started. A row is `dibuat` / `sudah_ada` only when the jemaat really has an account; one made elsewhere reads `sudah_ada`; a deleted account waits again. Draft or dibuka only.
  - Slips are printed from the page (14f adds the Excel/PDF export), per sheet/wilayah on separate pages, sorted by name, with nama, username, password sementara, berlaku sampai, and "Serahkan langsung kepada yang bersangkutan." The passwords live only in page memory; leaving the page warns first.
  - **Every temporary password expires**: also accounts from Pengguna and single resets (30 days). The account trigger takes the expiry from app_metadata; `siapkan_reset_password` gains an overload with the expiry and returns it. Login with an expired one is refused (no session kept), the forced change refuses it too (`selesai_ganti_password_sementara` → `PT410`, so the flag stays on and every portal function keeps answering PT428).
  - "Reset password akun yang belum pernah login" lists the election's username accounts **still on their temporary password** (`wajib_ganti_password`), not only those without a sign-in: GoTrue records a sign-in for the refused attempt of an expired password, and that account needs the reset most. Each gets a new temporary password with the election's validity; logged "Mereset password N akun yang belum pernah login pada pemilihan "…"".
  - `portal.pemilihan_aktif_saya()` now returns only elections where the caller has dapat_memilih. The card, the ballot page and the results page show anyone else (and an unknown id) only "Anda tidak terdaftar sebagai pemilih pada pemilihan ini.", without the election's name. This narrows §18.6 ("any account linked to a jemaat may read the results") for the portal pages; `portal.hasil_pemilihan` itself is unchanged.
  - Logs: `Mengimpor peserta pemilihan "…": X cocok, Y jemaat baru, Z dikeluarkan`, `Membuat N akun portal dari impor pemilihan "…" (M gagal)` per batch, `Menandai data jemaat "…" sudah diverifikasi` (module `jemaat`).
- Settled in stage 14f (export):
  - The batch responses (create run and bulk reset) were already the only source: each returns, for its own rows only, nama, username, password, berlakuSampai and kelompok (`AkunSlip`, camelCase like every other response), with `Cache-Control: no-store`. The page keeps them in React state only (no localStorage, sessionStorage, IndexedDB, or server).
  - "Unduh Excel": written in the browser on PizZip (no spreadsheet library): one sheet per kelompok (names cleaned to Excel's rules and made unique), a warning line, then No, Nama, Username, Password Sementara, Berlaku Sampai. Every cell is an inline string with the Text format, so "00123456" stays text; names that could read as a formula get a leading apostrophe.
  - "Unduh PDF": written in the browser with pdf-lib: the table per kelompok (each on its own page), then cut-out slips, six per A4 page, each kelompok on its own pages, with the hand-over line; every page carries the notice to delete the file. The standard PDF fonts cover Latin-1 only, so other characters lose their accent or become "?" (the Excel keeps the exact name).
  - File names `akun-portal-{pemilihan}-{YYYYMMDD-HHmm}.xlsx|pdf` (WIB). The writers and their libraries load only when a button is pressed.
  - Leaving the page warns while some passwords on it haven't been exported to a file yet (a print doesn't count: the browser can't report it). After each export the page posts only `{ format, jumlah }` to `POST /api/admin/pemilihan/[id]/akun/ekspor` (`pemilihan:update`), which logs `Mengekspor daftar akun pemilihan "…" (N akun, format Excel|PDF)`.
  - The export lives on the election's account card only; Pengguna's "Buat Akun Username" keeps its print slips (§18.7).