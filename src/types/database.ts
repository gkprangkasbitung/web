
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "portal": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "_jemaat_id_saya":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"ajukan_perubahan":
{ Args: { "data": Json }; Returns: string
                           },
"batalkan_pengajuan":
{ Args: { "id": string }; Returns: undefined
                           },
"berikan_suara":
{ Args: { "pemilihan_id": string,"penatua": (string)[],"ppj": (string)[] }; Returns: {
              "pemilihan_nama": string,"waktu": string
            }[]
                           },
"hasil_pemilihan":
{ Args: { "id": string }; Returns: {
              "jumlah_suara": number,"kontes": string,"kontes_nama": string,"nama_tampilan": string,"peringkat": number
            }[]
                           },
"kandidat":
{ Args: { "pemilihan_id": string }; Returns: {
              "jemaat_id": string,"nama_tampilan": string
            }[]
                           },
"keluarga_saya":
{ Args: Record<PropertyKey, never>; Returns: {
              "hubungan_keluarga": string,"nama": string,"status_keanggotaan": string
            }[]
                           },
"komisi_saya":
{ Args: Record<PropertyKey, never>; Returns: {
              "jabatan_nama": string,"komisi_nama": string,"komisi_slug": string,"periode": string
            }[]
                           },
"pelayanan_saya":
{ Args: { "dari": string,"sampai": string }; Returns: {
              "jam": string,"kategori_key": string,"kategori_nama": string,"peran": string,"smka_kelompok": string,"tanggal": string,"tempat_nama": string
            }[]
                           },
"pemilihan_aktif_saya":
{ Args: Record<PropertyKey, never>; Returns: {
              "dapat_memilih": boolean,"dibuka_pada": string,"ditutup_pada": string,"hasil_tersedia": boolean,"id": string,"metode": string,"nama": string,"periode": string,"status": string,"sudah_memilih": boolean,"waktu_memilih": string
            }[]
                           },
"pengajuan_saya":
{ Args: Record<PropertyKey, never>; Returns: {
              "catatan_admin": string,"created_at": string,"data": Json,"ditinjau_pada": string,"id": string,"status": string
            }[]
                           },
"pengaturan_portal":
{ Args: Record<PropertyKey, never>; Returns: {
              "tampilkan_persembahan": boolean
            }[]
                           },
"persembahan_saya":
{ Args: { "tahun": number }; Returns: {
              "jumlah": number,"tanggal": string
            }[]
                           },
"profil_saya":
{ Args: Record<PropertyKey, never>; Returns: {
              "alamat": string,"hubungan_keluarga": string,"jenis_kelamin": string,"keluarga_nama": string,"nama": string,"no_hp": string,"nomor_anggota": string,"pekerjaan": string,"status_keanggotaan": string,"tanggal_lahir": string,"tanggal_masuk": string,"wilayah_nama": string
            }[]
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "activity_logs": {
                  Row: {
                    "activity": string,"created_at": string,"id": string,"ip_address": string | null,"module": string,"user_email": string | null,"user_id": string | null
                  }
                  Insert: {
                    "activity": string,"created_at"?: string,"id"?: string,"ip_address"?: string | null,"module": string,"user_email"?: string | null,"user_id"?: string | null
                  }
                  Update: {
                    "activity"?: string,"created_at"?: string,"id"?: string,"ip_address"?: string | null,"module"?: string,"user_email"?: string | null,"user_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"email_verifikasi": {
                  Row: {
                    "dibuat_pada": string,"email": string,"kedaluwarsa": string,"kode_hash": string,"percobaan": number,"user_id": string
                  }
                  Insert: {
                    "dibuat_pada"?: string,"email": string,"kedaluwarsa": string,"kode_hash": string,"percobaan"?: number,"user_id": string
                  }
                  Update: {
                    "dibuat_pada"?: string,"email"?: string,"kedaluwarsa"?: string,"kode_hash"?: string,"percobaan"?: number,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"jabatan_komisi": {
                  Row: {
                    "created_at": string,"id": string,"nama": string,"sort_order": number,"tunggal": boolean
                  }
                  Insert: {
                    "created_at"?: string,"id"?: string,"nama": string,"sort_order"?: number,"tunggal"?: boolean
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"nama"?: string,"sort_order"?: number,"tunggal"?: boolean
                  }
                  Relationships: [
                    
                  ]
                },"jemaat": {
                  Row: {
                    "alamat": string | null,"created_at": string,"hubungan_keluarga": string | null,"id": string,"jenis_kelamin": string | null,"keluarga_id": string | null,"nama": string,"nama_impor": string | null,"no_hp": string | null,"nomor_anggota": string | null,"pekerjaan": string | null,"perlu_verifikasi": boolean,"status_keanggotaan": string | null,"sudah_baptis": boolean,"sudah_sidi": boolean,"sumber": string,"tanggal_lahir": string | null,"tanggal_masuk": string | null,"wilayah_id": string | null
                  }
                  Insert: {
                    "alamat"?: string | null,"created_at"?: string,"hubungan_keluarga"?: string | null,"id"?: string,"jenis_kelamin"?: string | null,"keluarga_id"?: string | null,"nama": string,"nama_impor"?: string | null,"no_hp"?: string | null,"nomor_anggota"?: string | null,"pekerjaan"?: string | null,"perlu_verifikasi"?: boolean,"status_keanggotaan"?: string | null,"sudah_baptis"?: boolean,"sudah_sidi"?: boolean,"sumber"?: string,"tanggal_lahir"?: string | null,"tanggal_masuk"?: string | null,"wilayah_id"?: string | null
                  }
                  Update: {
                    "alamat"?: string | null,"created_at"?: string,"hubungan_keluarga"?: string | null,"id"?: string,"jenis_kelamin"?: string | null,"keluarga_id"?: string | null,"nama"?: string,"nama_impor"?: string | null,"no_hp"?: string | null,"nomor_anggota"?: string | null,"pekerjaan"?: string | null,"perlu_verifikasi"?: boolean,"status_keanggotaan"?: string | null,"sudah_baptis"?: boolean,"sudah_sidi"?: boolean,"sumber"?: string,"tanggal_lahir"?: string | null,"tanggal_masuk"?: string | null,"wilayah_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "jemaat_keluarga_id_fkey"
      columns: ["keluarga_id"]
isOneToOne: false
      referencedRelation: "keluarga"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "jemaat_wilayah_id_fkey"
      columns: ["wilayah_id"]
isOneToOne: false
      referencedRelation: "wilayah"
      referencedColumns: ["id"]
    }
                  ]
                },"jemaat_catatan_pastoral": {
                  Row: {
                    "created_at": string,"id": string,"isi": string,"jemaat_id": string,"jenis": string,"penulis_id": string | null,"penulis_nama": string | null,"tanggal": string
                  }
                  Insert: {
                    "created_at"?: string,"id"?: string,"isi": string,"jemaat_id": string,"jenis": string,"penulis_id"?: string | null,"penulis_nama"?: string | null,"tanggal"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"isi"?: string,"jemaat_id"?: string,"jenis"?: string,"penulis_id"?: string | null,"penulis_nama"?: string | null,"tanggal"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "jemaat_catatan_pastoral_jemaat_id_fkey"
      columns: ["jemaat_id"]
isOneToOne: false
      referencedRelation: "jemaat"
      referencedColumns: ["id"]
    }
                  ]
                },"jemaat_labels": {
                  Row: {
                    "jemaat_id": string,"label_id": string
                  }
                  Insert: {
                    "jemaat_id": string,"label_id": string
                  }
                  Update: {
                    "jemaat_id"?: string,"label_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "jemaat_labels_jemaat_id_fkey"
      columns: ["jemaat_id"]
isOneToOne: false
      referencedRelation: "jemaat"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "jemaat_labels_label_id_fkey"
      columns: ["label_id"]
isOneToOne: false
      referencedRelation: "label_jemaat"
      referencedColumns: ["id"]
    }
                  ]
                },"jemaat_pengajuan_perubahan": {
                  Row: {
                    "catatan_admin": string | null,"created_at": string,"data": NonNullable<Json>,"diajukan_oleh": string | null,"ditinjau_oleh": string | null,"ditinjau_pada": string | null,"id": string,"jemaat_id": string,"status": string,"updated_at": string
                  }
                  Insert: {
                    "catatan_admin"?: string | null,"created_at"?: string,"data": NonNullable<Json>,"diajukan_oleh"?: string | null,"ditinjau_oleh"?: string | null,"ditinjau_pada"?: string | null,"id"?: string,"jemaat_id": string,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "catatan_admin"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"diajukan_oleh"?: string | null,"ditinjau_oleh"?: string | null,"ditinjau_pada"?: string | null,"id"?: string,"jemaat_id"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "jemaat_pengajuan_perubahan_jemaat_id_fkey"
      columns: ["jemaat_id"]
isOneToOne: false
      referencedRelation: "jemaat"
      referencedColumns: ["id"]
    }
                  ]
                },"kategori_kegiatan": {
                  Row: {
                    "created_at": string,"id": string,"nama": string,"sort_order": number,"warna": string
                  }
                  Insert: {
                    "created_at"?: string,"id"?: string,"nama": string,"sort_order"?: number,"warna": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"nama"?: string,"sort_order"?: number,"warna"?: string
                  }
                  Relationships: [
                    
                  ]
                },"kegiatan": {
                  Row: {
                    "created_at": string,"deskripsi": string | null,"foto_alt": string | null,"foto_path": string | null,"id": string,"info_pendaftaran": string | null,"judul": string,"kategori_id": string,"maps_url": string | null,"penyelenggara_komisi_id": string | null,"slug": string,"status": string,"tanggal_mulai": string,"tanggal_selesai": string,"tempat": string | null,"updated_at": string,"waktu_mulai": string | null,"waktu_selesai": string | null
                  }
                  Insert: {
                    "created_at"?: string,"deskripsi"?: string | null,"foto_alt"?: string | null,"foto_path"?: string | null,"id"?: string,"info_pendaftaran"?: string | null,"judul": string,"kategori_id": string,"maps_url"?: string | null,"penyelenggara_komisi_id"?: string | null,"slug": string,"status"?: string,"tanggal_mulai": string,"tanggal_selesai": string,"tempat"?: string | null,"updated_at"?: string,"waktu_mulai"?: string | null,"waktu_selesai"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"deskripsi"?: string | null,"foto_alt"?: string | null,"foto_path"?: string | null,"id"?: string,"info_pendaftaran"?: string | null,"judul"?: string,"kategori_id"?: string,"maps_url"?: string | null,"penyelenggara_komisi_id"?: string | null,"slug"?: string,"status"?: string,"tanggal_mulai"?: string,"tanggal_selesai"?: string,"tempat"?: string | null,"updated_at"?: string,"waktu_mulai"?: string | null,"waktu_selesai"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "kegiatan_kategori_id_fkey"
      columns: ["kategori_id"]
isOneToOne: false
      referencedRelation: "kategori_kegiatan"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "kegiatan_penyelenggara_komisi_id_fkey"
      columns: ["penyelenggara_komisi_id"]
isOneToOne: false
      referencedRelation: "komisi"
      referencedColumns: ["id"]
    }
                  ]
                },"keluarga": {
                  Row: {
                    "created_at": string,"id": string,"nama": string
                  }
                  Insert: {
                    "created_at"?: string,"id"?: string,"nama": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"nama"?: string
                  }
                  Relationships: [
                    
                  ]
                },"komisi": {
                  Row: {
                    "created_at": string,"deskripsi": string | null,"foto_alt": string | null,"foto_path": string | null,"id": string,"nama": string,"pembina_jemaat_id": string | null,"periode": string | null,"slug": string,"sort_order": number,"tampil": boolean
                  }
                  Insert: {
                    "created_at"?: string,"deskripsi"?: string | null,"foto_alt"?: string | null,"foto_path"?: string | null,"id"?: string,"nama": string,"pembina_jemaat_id"?: string | null,"periode"?: string | null,"slug": string,"sort_order"?: number,"tampil"?: boolean
                  }
                  Update: {
                    "created_at"?: string,"deskripsi"?: string | null,"foto_alt"?: string | null,"foto_path"?: string | null,"id"?: string,"nama"?: string,"pembina_jemaat_id"?: string | null,"periode"?: string | null,"slug"?: string,"sort_order"?: number,"tampil"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "komisi_pembina_jemaat_id_fkey"
      columns: ["pembina_jemaat_id"]
isOneToOne: false
      referencedRelation: "jemaat"
      referencedColumns: ["id"]
    }
                  ]
                },"komisi_anggota": {
                  Row: {
                    "created_at": string,"id": string,"jabatan_id": string,"jabatan_tunggal": boolean,"jemaat_id": string,"komisi_id": string
                  }
                  Insert: {
                    "created_at"?: string,"id"?: string,"jabatan_id": string,"jabatan_tunggal"?: boolean,"jemaat_id": string,"komisi_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"jabatan_id"?: string,"jabatan_tunggal"?: boolean,"jemaat_id"?: string,"komisi_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "komisi_anggota_jabatan_id_fkey"
      columns: ["jabatan_id"]
isOneToOne: false
      referencedRelation: "jabatan_komisi"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "komisi_anggota_jemaat_id_fkey"
      columns: ["jemaat_id"]
isOneToOne: false
      referencedRelation: "jemaat"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "komisi_anggota_komisi_id_fkey"
      columns: ["komisi_id"]
isOneToOne: false
      referencedRelation: "komisi"
      referencedColumns: ["id"]
    }
                  ]
                },"komisi_settings": {
                  Row: {
                    "id": number,"pembina_label_id": string | null
                  }
                  Insert: {
                    "id"?: number,"pembina_label_id"?: string | null
                  }
                  Update: {
                    "id"?: number,"pembina_label_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "komisi_settings_pembina_label_id_fkey"
      columns: ["pembina_label_id"]
isOneToOne: false
      referencedRelation: "label_jemaat"
      referencedColumns: ["id"]
    }
                  ]
                },"label_jemaat": {
                  Row: {
                    "created_at": string,"id": string,"nama": string,"sort_order": number
                  }
                  Insert: {
                    "created_at"?: string,"id"?: string,"nama": string,"sort_order"?: number
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"nama"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    
                  ]
                },"litbang_categories": {
                  Row: {
                    "active": boolean,"deskripsi": string | null,"id": string,"name": string,"sort_order": number,"updated_at": string
                  }
                  Insert: {
                    "active"?: boolean,"deskripsi"?: string | null,"id"?: string,"name": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"deskripsi"?: string | null,"id"?: string,"name"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"majelis": {
                  Row: {
                    "aktif": boolean,"created_at": string,"foto_alt": string | null,"foto_path": string | null,"id": string,"jabatan": string,"nama": string,"sort_order": number
                  }
                  Insert: {
                    "aktif"?: boolean,"created_at"?: string,"foto_alt"?: string | null,"foto_path"?: string | null,"id"?: string,"jabatan": string,"nama": string,"sort_order"?: number
                  }
                  Update: {
                    "aktif"?: boolean,"created_at"?: string,"foto_alt"?: string | null,"foto_path"?: string | null,"id"?: string,"jabatan"?: string,"nama"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    
                  ]
                },"pelayanan": {
                  Row: {
                    "aktif": boolean,"created_at": string,"deskripsi": string | null,"icon": string,"id": string,"jadwal": string | null,"nama": string,"sort_order": number
                  }
                  Insert: {
                    "aktif"?: boolean,"created_at"?: string,"deskripsi"?: string | null,"icon": string,"id"?: string,"jadwal"?: string | null,"nama": string,"sort_order"?: number
                  }
                  Update: {
                    "aktif"?: boolean,"created_at"?: string,"deskripsi"?: string | null,"icon"?: string,"id"?: string,"jadwal"?: string | null,"nama"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    
                  ]
                },"pemilihan": {
                  Row: {
                    "created_at": string,"created_by": string | null,"dibuka_oleh": string | null,"dibuka_pada": string | null,"ditutup_oleh": string | null,"ditutup_pada": string | null,"diumumkan_oleh": string | null,"id": string,"masa_berlaku_password_hari": number,"nama": string,"periode": string | null,"status": string,"tampilkan_hasil_saat_berjalan": boolean,"updated_at": string,"waktu_dibuka": string | null,"waktu_ditutup": string | null,"waktu_diumumkan": string | null
                  }
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"dibuka_oleh"?: string | null,"dibuka_pada"?: string | null,"ditutup_oleh"?: string | null,"ditutup_pada"?: string | null,"diumumkan_oleh"?: string | null,"id"?: string,"masa_berlaku_password_hari"?: number,"nama": string,"periode"?: string | null,"status"?: string,"tampilkan_hasil_saat_berjalan"?: boolean,"updated_at"?: string,"waktu_dibuka"?: string | null,"waktu_ditutup"?: string | null,"waktu_diumumkan"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"dibuka_oleh"?: string | null,"dibuka_pada"?: string | null,"ditutup_oleh"?: string | null,"ditutup_pada"?: string | null,"diumumkan_oleh"?: string | null,"id"?: string,"masa_berlaku_password_hari"?: number,"nama"?: string,"periode"?: string | null,"status"?: string,"tampilkan_hasil_saat_berjalan"?: boolean,"updated_at"?: string,"waktu_dibuka"?: string | null,"waktu_ditutup"?: string | null,"waktu_diumumkan"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"pemilihan_impor_akun": {
                  Row: {
                    "diproses_pada": string | null,"error": string | null,"jemaat_id": string,"pemilihan_id": string,"status": string
                  }
                  Insert: {
                    "diproses_pada"?: string | null,"error"?: string | null,"jemaat_id": string,"pemilihan_id": string,"status"?: string
                  }
                  Update: {
                    "diproses_pada"?: string | null,"error"?: string | null,"jemaat_id"?: string,"pemilihan_id"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "pemilihan_impor_akun_jemaat_id_fkey"
      columns: ["jemaat_id"]
isOneToOne: false
      referencedRelation: "jemaat"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pemilihan_impor_akun_pemilihan_id_fkey"
      columns: ["pemilihan_id"]
isOneToOne: false
      referencedRelation: "pemilihan"
      referencedColumns: ["id"]
    }
                  ]
                },"pemilihan_impor_baris": {
                  Row: {
                    "baris": number,"beres": boolean | null,"calon_jemaat_ids": (string)[],"catatan": (string)[],"dapat_dipilih": boolean | null,"dapat_memilih": boolean | null,"dikeluarkan": boolean,"domisili": string | null,"id": string,"jemaat_id": string | null,"kategori": string,"kelompok_wilayah": string,"keterangan": string | null,"nama": string,"nomor": string | null,"pemilihan_id": string,"perlu_konfirmasi_memilih": boolean,"sumber": string,"tanda_dipilih": string,"tanda_memilih": string,"tanda_tidak_dipilih": string,"urutan": number,"usia": string | null
                  }
                  Insert: {
                    "baris": number,"beres"?: never,"calon_jemaat_ids"?: (string)[],"catatan"?: (string)[],"dapat_dipilih"?: boolean | null,"dapat_memilih"?: boolean | null,"dikeluarkan"?: boolean,"domisili"?: string | null,"id"?: string,"jemaat_id"?: string | null,"kategori": string,"kelompok_wilayah": string,"keterangan"?: string | null,"nama": string,"nomor"?: string | null,"pemilihan_id": string,"perlu_konfirmasi_memilih"?: boolean,"sumber": string,"tanda_dipilih": string,"tanda_memilih": string,"tanda_tidak_dipilih": string,"urutan": number,"usia"?: string | null
                  }
                  Update: {
                    "baris"?: number,"beres"?: never,"calon_jemaat_ids"?: (string)[],"catatan"?: (string)[],"dapat_dipilih"?: boolean | null,"dapat_memilih"?: boolean | null,"dikeluarkan"?: boolean,"domisili"?: string | null,"id"?: string,"jemaat_id"?: string | null,"kategori"?: string,"kelompok_wilayah"?: string,"keterangan"?: string | null,"nama"?: string,"nomor"?: string | null,"pemilihan_id"?: string,"perlu_konfirmasi_memilih"?: boolean,"sumber"?: string,"tanda_dipilih"?: string,"tanda_memilih"?: string,"tanda_tidak_dipilih"?: string,"urutan"?: number,"usia"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "pemilihan_impor_baris_jemaat_id_fkey"
      columns: ["jemaat_id"]
isOneToOne: false
      referencedRelation: "jemaat"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pemilihan_impor_baris_pemilihan_id_fkey"
      columns: ["pemilihan_id"]
isOneToOne: false
      referencedRelation: "pemilihan"
      referencedColumns: ["id"]
    }
                  ]
                },"pemilihan_kontes": {
                  Row: {
                    "kode": string,"max_pilih": number,"min_pilih": number,"nama": string,"urutan": number
                  }
                  Insert: {
                    "kode": string,"max_pilih": number,"min_pilih": number,"nama": string,"urutan": number
                  }
                  Update: {
                    "kode"?: string,"max_pilih"?: number,"min_pilih"?: number,"nama"?: string,"urutan"?: number
                  }
                  Relationships: [
                    
                  ]
                },"pemilihan_partisipasi": {
                  Row: {
                    "dibantu_oleh": string | null,"jemaat_id": string,"metode": string,"nomor_formulir": string | null,"pemilihan_id": string,"waktu": string
                  }
                  Insert: {
                    "dibantu_oleh"?: string | null,"jemaat_id": string,"metode": string,"nomor_formulir"?: string | null,"pemilihan_id": string,"waktu"?: string
                  }
                  Update: {
                    "dibantu_oleh"?: string | null,"jemaat_id"?: string,"metode"?: string,"nomor_formulir"?: string | null,"pemilihan_id"?: string,"waktu"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "pemilihan_partisipasi_pemilihan_id_fkey"
      columns: ["pemilihan_id"]
isOneToOne: false
      referencedRelation: "pemilihan"
      referencedColumns: ["id"]
    }
                  ]
                },"pemilihan_peserta": {
                  Row: {
                    "alasan_tidak_dapat_dipilih": string | null,"created_at": string,"dapat_dipilih": boolean,"dapat_memilih": boolean,"jemaat_id": string,"kelompok_wilayah": string | null,"keterangan": string | null,"nama_tampilan": string,"pemilihan_id": string
                  }
                  Insert: {
                    "alasan_tidak_dapat_dipilih"?: string | null,"created_at"?: string,"dapat_dipilih"?: boolean,"dapat_memilih"?: boolean,"jemaat_id": string,"kelompok_wilayah"?: string | null,"keterangan"?: string | null,"nama_tampilan": string,"pemilihan_id": string
                  }
                  Update: {
                    "alasan_tidak_dapat_dipilih"?: string | null,"created_at"?: string,"dapat_dipilih"?: boolean,"dapat_memilih"?: boolean,"jemaat_id"?: string,"kelompok_wilayah"?: string | null,"keterangan"?: string | null,"nama_tampilan"?: string,"pemilihan_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "pemilihan_peserta_jemaat_id_fkey"
      columns: ["jemaat_id"]
isOneToOne: false
      referencedRelation: "jemaat"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pemilihan_peserta_pemilihan_id_fkey"
      columns: ["pemilihan_id"]
isOneToOne: false
      referencedRelation: "pemilihan"
      referencedColumns: ["id"]
    }
                  ]
                },"pemilihan_proses_akun": {
                  Row: {
                    "berlaku_sampai": string,"dimulai_oleh": string | null,"dimulai_pada": string,"mode": string,"pemilihan_id": string,"token": string
                  }
                  Insert: {
                    "berlaku_sampai": string,"dimulai_oleh"?: string | null,"dimulai_pada": string,"mode": string,"pemilihan_id": string,"token": string
                  }
                  Update: {
                    "berlaku_sampai"?: string,"dimulai_oleh"?: string | null,"dimulai_pada"?: string,"mode"?: string,"pemilihan_id"?: string,"token"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "pemilihan_proses_akun_pemilihan_id_fkey"
      columns: ["pemilihan_id"]
isOneToOne: true
      referencedRelation: "pemilihan"
      referencedColumns: ["id"]
    }
                  ]
                },"pemilihan_suara": {
                  Row: {
                    "id": string,"kandidat_jemaat_id": string,"kontes": string,"pemilihan_id": string
                  }
                  Insert: {
                    "id"?: string,"kandidat_jemaat_id": string,"kontes": string,"pemilihan_id": string
                  }
                  Update: {
                    "id"?: string,"kandidat_jemaat_id"?: string,"kontes"?: string,"pemilihan_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "pemilihan_suara_kontes_fkey"
      columns: ["kontes"]
isOneToOne: false
      referencedRelation: "pemilihan_kontes"
      referencedColumns: ["kode"]
    },{
      foreignKeyName: "pemilihan_suara_pemilihan_id_fkey"
      columns: ["pemilihan_id"]
isOneToOne: false
      referencedRelation: "pemilihan"
      referencedColumns: ["id"]
    }
                  ]
                },"pendeta": {
                  Row: {
                    "created_at": string,"foto_alt": string | null,"foto_path": string | null,"id": string,"keterangan": string | null,"nama": string,"no_hp": string | null,"peran": string,"tahun_mulai": number,"tahun_selesai": number | null,"tampil": boolean,"tampil_di_warta": boolean
                  }
                  Insert: {
                    "created_at"?: string,"foto_alt"?: string | null,"foto_path"?: string | null,"id"?: string,"keterangan"?: string | null,"nama": string,"no_hp"?: string | null,"peran": string,"tahun_mulai": number,"tahun_selesai"?: number | null,"tampil"?: boolean,"tampil_di_warta"?: boolean
                  }
                  Update: {
                    "created_at"?: string,"foto_alt"?: string | null,"foto_path"?: string | null,"id"?: string,"keterangan"?: string | null,"nama"?: string,"no_hp"?: string | null,"peran"?: string,"tahun_mulai"?: number,"tahun_selesai"?: number | null,"tampil"?: boolean,"tampil_di_warta"?: boolean
                  }
                  Relationships: [
                    
                  ]
                },"peribadahan_categories": {
                  Row: {
                    "id": string,"key": string,"name": string,"sort_order": number,"updated_at": string
                  }
                  Insert: {
                    "id"?: string,"key": string,"name": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "id"?: string,"key"?: string,"name"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"peribadahan_items": {
                  Row: {
                    "bahan_alkitab": string | null,"catatan": string | null,"category_id": string,"created_at": string,"dpa": string | null,"id": string,"jam": string | null,"kehadiran_anak": number | null,"kehadiran_laki_laki": number | null,"kehadiran_online": number | null,"kehadiran_perempuan": number | null,"liturgos_id": string | null,"pelayan_firman_id": string | null,"pemusik_id": string | null,"pnj_id": string | null,"sort_order": number,"tanggal": string,"tema": string | null,"tempat_id": string | null,"updated_at": string,"wilayah_id": string | null
                  }
                  Insert: {
                    "bahan_alkitab"?: string | null,"catatan"?: string | null,"category_id": string,"created_at"?: string,"dpa"?: string | null,"id"?: string,"jam"?: string | null,"kehadiran_anak"?: number | null,"kehadiran_laki_laki"?: number | null,"kehadiran_online"?: number | null,"kehadiran_perempuan"?: number | null,"liturgos_id"?: string | null,"pelayan_firman_id"?: string | null,"pemusik_id"?: string | null,"pnj_id"?: string | null,"sort_order"?: number,"tanggal": string,"tema"?: string | null,"tempat_id"?: string | null,"updated_at"?: string,"wilayah_id"?: string | null
                  }
                  Update: {
                    "bahan_alkitab"?: string | null,"catatan"?: string | null,"category_id"?: string,"created_at"?: string,"dpa"?: string | null,"id"?: string,"jam"?: string | null,"kehadiran_anak"?: number | null,"kehadiran_laki_laki"?: number | null,"kehadiran_online"?: number | null,"kehadiran_perempuan"?: number | null,"liturgos_id"?: string | null,"pelayan_firman_id"?: string | null,"pemusik_id"?: string | null,"pnj_id"?: string | null,"sort_order"?: number,"tanggal"?: string,"tema"?: string | null,"tempat_id"?: string | null,"updated_at"?: string,"wilayah_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "peribadahan_items_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "peribadahan_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "peribadahan_items_liturgos_id_fkey"
      columns: ["liturgos_id"]
isOneToOne: false
      referencedRelation: "jemaat"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "peribadahan_items_pelayan_firman_id_fkey"
      columns: ["pelayan_firman_id"]
isOneToOne: false
      referencedRelation: "jemaat"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "peribadahan_items_pemusik_id_fkey"
      columns: ["pemusik_id"]
isOneToOne: false
      referencedRelation: "jemaat"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "peribadahan_items_pnj_id_fkey"
      columns: ["pnj_id"]
isOneToOne: false
      referencedRelation: "jemaat"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "peribadahan_items_tempat_id_fkey"
      columns: ["tempat_id"]
isOneToOne: false
      referencedRelation: "tempat"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "peribadahan_items_wilayah_id_fkey"
      columns: ["wilayah_id"]
isOneToOne: false
      referencedRelation: "wilayah"
      referencedColumns: ["id"]
    }
                  ]
                },"peribadahan_smka_kelompok": {
                  Row: {
                    "id": string,"item_id": string,"kelompok": string,"laki_laki": number | null,"perempuan": number | null,"pf_id": string | null
                  }
                  Insert: {
                    "id"?: string,"item_id": string,"kelompok": string,"laki_laki"?: number | null,"perempuan"?: number | null,"pf_id"?: string | null
                  }
                  Update: {
                    "id"?: string,"item_id"?: string,"kelompok"?: string,"laki_laki"?: number | null,"perempuan"?: number | null,"pf_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "peribadahan_smka_kelompok_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "peribadahan_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "peribadahan_smka_kelompok_pf_id_fkey"
      columns: ["pf_id"]
isOneToOne: false
      referencedRelation: "jemaat"
      referencedColumns: ["id"]
    }
                  ]
                },"permissions": {
                  Row: {
                    "action": string,"description": string | null,"id": string,"resource": string
                  }
                  Insert: {
                    "action": string,"description"?: string | null,"id"?: string,"resource": string
                  }
                  Update: {
                    "action"?: string,"description"?: string | null,"id"?: string,"resource"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profil_gereja": {
                  Row: {
                    "alamat": string | null,"email": string | null,"facebook_url": string | null,"hero_foto_alt": string | null,"hero_foto_path": string | null,"hero_judul": string | null,"hero_subjudul": string | null,"id": number,"instagram_url": string | null,"jam_sekretariat": string | null,"maps_url": string | null,"misi": (string)[],"portal_tampilkan_persembahan": boolean,"sambutan_pendeta_id": string | null,"sambutan_teks": string | null,"sejarah": string | null,"sejarah_foto_alt": string | null,"sejarah_foto_path": string | null,"telepon": string | null,"telepon_sekretariat": string | null,"updated_at": string,"visi": string | null,"website_url": string | null,"youtube_url": string | null
                  }
                  Insert: {
                    "alamat"?: string | null,"email"?: string | null,"facebook_url"?: string | null,"hero_foto_alt"?: string | null,"hero_foto_path"?: string | null,"hero_judul"?: string | null,"hero_subjudul"?: string | null,"id"?: number,"instagram_url"?: string | null,"jam_sekretariat"?: string | null,"maps_url"?: string | null,"misi"?: (string)[],"portal_tampilkan_persembahan"?: boolean,"sambutan_pendeta_id"?: string | null,"sambutan_teks"?: string | null,"sejarah"?: string | null,"sejarah_foto_alt"?: string | null,"sejarah_foto_path"?: string | null,"telepon"?: string | null,"telepon_sekretariat"?: string | null,"updated_at"?: string,"visi"?: string | null,"website_url"?: string | null,"youtube_url"?: string | null
                  }
                  Update: {
                    "alamat"?: string | null,"email"?: string | null,"facebook_url"?: string | null,"hero_foto_alt"?: string | null,"hero_foto_path"?: string | null,"hero_judul"?: string | null,"hero_subjudul"?: string | null,"id"?: number,"instagram_url"?: string | null,"jam_sekretariat"?: string | null,"maps_url"?: string | null,"misi"?: (string)[],"portal_tampilkan_persembahan"?: boolean,"sambutan_pendeta_id"?: string | null,"sambutan_teks"?: string | null,"sejarah"?: string | null,"sejarah_foto_alt"?: string | null,"sejarah_foto_path"?: string | null,"telepon"?: string | null,"telepon_sekretariat"?: string | null,"updated_at"?: string,"visi"?: string | null,"website_url"?: string | null,"youtube_url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "profil_gereja_sambutan_pendeta_id_fkey"
      columns: ["sambutan_pendeta_id"]
isOneToOne: false
      referencedRelation: "pendeta"
      referencedColumns: ["id"]
    }
                  ]
                },"profil_gereja_jadwal_rutin": {
                  Row: {
                    "created_at": string,"id": string,"keterangan_waktu": string,"nama": string,"sort_order": number
                  }
                  Insert: {
                    "created_at"?: string,"id"?: string,"keterangan_waktu": string,"nama": string,"sort_order"?: number
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"keterangan_waktu"?: string,"nama"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    
                  ]
                },"profil_gereja_linimasa": {
                  Row: {
                    "created_at": string,"id": string,"sort_order": number,"tahun": string,"teks": string
                  }
                  Insert: {
                    "created_at"?: string,"id"?: string,"sort_order"?: number,"tahun": string,"teks": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"sort_order"?: number,"tahun"?: string,"teks"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profil_gereja_rekening": {
                  Row: {
                    "atas_nama": string | null,"id": number,"nama_bank": string | null,"nomor_rekening": string | null,"qris_foto_alt": string | null,"qris_foto_path": string | null,"updated_at": string
                  }
                  Insert: {
                    "atas_nama"?: string | null,"id"?: number,"nama_bank"?: string | null,"nomor_rekening"?: string | null,"qris_foto_alt"?: string | null,"qris_foto_path"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "atas_nama"?: string | null,"id"?: number,"nama_bank"?: string | null,"nomor_rekening"?: string | null,"qris_foto_alt"?: string | null,"qris_foto_path"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "avatar_url": string | null,"created_at": string,"email": string | null,"full_name": string | null,"id": string,"jemaat_id": string | null,"password_sementara_berlaku_sampai": string | null,"username": string | null,"wajib_ganti_password": boolean
                  }
                  Insert: {
                    "avatar_url"?: string | null,"created_at"?: string,"email"?: string | null,"full_name"?: string | null,"id": string,"jemaat_id"?: string | null,"password_sementara_berlaku_sampai"?: string | null,"username"?: string | null,"wajib_ganti_password"?: boolean
                  }
                  Update: {
                    "avatar_url"?: string | null,"created_at"?: string,"email"?: string | null,"full_name"?: string | null,"id"?: string,"jemaat_id"?: string | null,"password_sementara_berlaku_sampai"?: string | null,"username"?: string | null,"wajib_ganti_password"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_jemaat_id_fkey"
      columns: ["jemaat_id"]
isOneToOne: false
      referencedRelation: "jemaat"
      referencedColumns: ["id"]
    }
                  ]
                },"role_permissions": {
                  Row: {
                    "permission_id": string,"role_id": string
                  }
                  Insert: {
                    "permission_id": string,"role_id": string
                  }
                  Update: {
                    "permission_id"?: string,"role_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "role_permissions_permission_id_fkey"
      columns: ["permission_id"]
isOneToOne: false
      referencedRelation: "permissions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "role_permissions_role_id_fkey"
      columns: ["role_id"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["id"]
    }
                  ]
                },"roles": {
                  Row: {
                    "created_at": string,"description": string | null,"id": string,"name": string
                  }
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"name": string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"sarana_dana_items": {
                  Row: {
                    "id": string,"keterangan": string | null,"key": string,"name": string,"saldo_awal": number,"updated_at": string
                  }
                  Insert: {
                    "id"?: string,"keterangan"?: string | null,"key": string,"name": string,"saldo_awal"?: number,"updated_at"?: string
                  }
                  Update: {
                    "id"?: string,"keterangan"?: string | null,"key"?: string,"name"?: string,"saldo_awal"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"sarana_dana_transactions": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"item_id": string,"jemaat_id": string | null,"jumlah": number,"keterangan": string | null,"tanggal": string,"tipe": string
                  }
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"item_id": string,"jemaat_id"?: string | null,"jumlah": number,"keterangan"?: string | null,"tanggal": string,"tipe": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"item_id"?: string,"jemaat_id"?: string | null,"jumlah"?: number,"keterangan"?: string | null,"tanggal"?: string,"tipe"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sarana_dana_transactions_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "sarana_dana_balances"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sarana_dana_transactions_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "sarana_dana_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sarana_dana_transactions_jemaat_id_fkey"
      columns: ["jemaat_id"]
isOneToOne: false
      referencedRelation: "jemaat"
      referencedColumns: ["id"]
    }
                  ]
                },"tempat": {
                  Row: {
                    "created_at": string,"id": string,"keterangan": string | null,"nama": string,"sort_order": number
                  }
                  Insert: {
                    "created_at"?: string,"id"?: string,"keterangan"?: string | null,"nama": string,"sort_order"?: number
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"keterangan"?: string | null,"nama"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    
                  ]
                },"user_roles": {
                  Row: {
                    "role_id": string,"user_id": string
                  }
                  Insert: {
                    "role_id": string,"user_id": string
                  }
                  Update: {
                    "role_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_roles_role_id_fkey"
      columns: ["role_id"]
isOneToOne: false
      referencedRelation: "roles"
      referencedColumns: ["id"]
    }
                  ]
                },"warta": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"judul_kebaktian": string,"nas_pembimbing": string | null,"pembacaan_alkitab": string | null,"pembacaan_mazmur": string | null,"published_at": string | null,"renungan_ayat": string | null,"renungan_isi": string | null,"renungan_judul": string | null,"renungan_kitab": string | null,"renungan_sumber": string | null,"slug": string,"status": string,"tanggal_kebaktian": string,"tata_kebaktian": string | null,"tema_kebaktian": string | null,"updated_at": string
                  }
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"judul_kebaktian": string,"nas_pembimbing"?: string | null,"pembacaan_alkitab"?: string | null,"pembacaan_mazmur"?: string | null,"published_at"?: string | null,"renungan_ayat"?: string | null,"renungan_isi"?: string | null,"renungan_judul"?: string | null,"renungan_kitab"?: string | null,"renungan_sumber"?: string | null,"slug": string,"status"?: string,"tanggal_kebaktian": string,"tata_kebaktian"?: string | null,"tema_kebaktian"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"judul_kebaktian"?: string,"nas_pembimbing"?: string | null,"pembacaan_alkitab"?: string | null,"pembacaan_mazmur"?: string | null,"published_at"?: string | null,"renungan_ayat"?: string | null,"renungan_isi"?: string | null,"renungan_judul"?: string | null,"renungan_kitab"?: string | null,"renungan_sumber"?: string | null,"slug"?: string,"status"?: string,"tanggal_kebaktian"?: string,"tata_kebaktian"?: string | null,"tema_kebaktian"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"warta_kesaksian_items": {
                  Row: {
                    "deskripsi": string | null,"id": string,"judul": string,"sort_order": number,"warta_id": string
                  }
                  Insert: {
                    "deskripsi"?: string | null,"id"?: string,"judul": string,"sort_order"?: number,"warta_id": string
                  }
                  Update: {
                    "deskripsi"?: string | null,"id"?: string,"judul"?: string,"sort_order"?: number,"warta_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "warta_kesaksian_items_warta_id_fkey"
      columns: ["warta_id"]
isOneToOne: false
      referencedRelation: "warta"
      referencedColumns: ["id"]
    }
                  ]
                },"warta_litbang_items": {
                  Row: {
                    "deskripsi": string | null,"id": string,"litbang_category_id": string | null,"name": string,"sort_order": number,"warta_id": string
                  }
                  Insert: {
                    "deskripsi"?: string | null,"id"?: string,"litbang_category_id"?: string | null,"name": string,"sort_order"?: number,"warta_id": string
                  }
                  Update: {
                    "deskripsi"?: string | null,"id"?: string,"litbang_category_id"?: string | null,"name"?: string,"sort_order"?: number,"warta_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "warta_litbang_items_litbang_category_id_fkey"
      columns: ["litbang_category_id"]
isOneToOne: false
      referencedRelation: "litbang_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "warta_litbang_items_warta_id_fkey"
      columns: ["warta_id"]
isOneToOne: false
      referencedRelation: "warta"
      referencedColumns: ["id"]
    }
                  ]
                },"warta_pujian": {
                  Row: {
                    "buku": string,"created_at": string,"id": string,"keterangan": string | null,"nomor": string | null,"urutan": number,"warta_id": string
                  }
                  Insert: {
                    "buku": string,"created_at"?: string,"id"?: string,"keterangan"?: string | null,"nomor"?: string | null,"urutan"?: number,"warta_id": string
                  }
                  Update: {
                    "buku"?: string,"created_at"?: string,"id"?: string,"keterangan"?: string | null,"nomor"?: string | null,"urutan"?: number,"warta_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "warta_pujian_warta_id_fkey"
      columns: ["warta_id"]
isOneToOne: false
      referencedRelation: "warta"
      referencedColumns: ["id"]
    }
                  ]
                },"wilayah": {
                  Row: {
                    "created_at": string,"id": string,"nama": string,"sort_order": number
                  }
                  Insert: {
                    "created_at"?: string,"id"?: string,"nama": string,"sort_order"?: number
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"nama"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            "sarana_dana_balances": {
                  Row: {
                    "id": string | null,"keterangan": string | null,"key": string | null,"name": string | null,"saldo": number | null
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "add_komisi_anggota":
{ Args: { "p_jabatan_id": string,"p_jemaat_id": string,"p_komisi_id": string }; Returns: {
              "created_at": string,
"id": string,
"jabatan_id": string,
"jabatan_tunggal": boolean,
"jemaat_id": string,
"komisi_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "komisi_anggota"
        isOneToOne: true
        isSetofReturn: false
      } },
"auth_throttle":
{ Args: { "p_buckets": (string)[],"p_record": boolean,"p_subjects": (string)[] }; Returns: number
                           },
"berikan_suara_dibantu":
{ Args: { "p_jemaat_id": string,"p_nomor_formulir": string,"p_pemilihan_id": string,"p_penatua": (string)[],"p_ppj": (string)[] }; Returns: {
              "nama_pemilih": string,"waktu": string
            }[]
                           },
"cari_akun_portal":
{ Args: { "p_email"?: string,"p_username"?: string }; Returns: {
              "email": string,"terhubung_jemaat": boolean,"user_id": string,"username": string
            }[]
                           },
"commit_impor_peserta":
{ Args: { "p_payload": Json,"p_pemilihan_id": string }; Returns: {
              "jumlah_akun": number,"jumlah_baru": number,"jumlah_cocok": number,"jumlah_dikeluarkan": number,"jumlah_peserta": number
            }[]
                           },
"create_warta":
{ Args: { "p_judul_kebaktian": string,"p_renungan_ayat"?: string,"p_renungan_isi"?: string,"p_renungan_judul"?: string,"p_renungan_kitab"?: string,"p_renungan_sumber"?: string,"p_slug": string,"p_tanggal_kebaktian": string,"p_tema_kebaktian"?: string }; Returns: string
                           },
"delete_keluarga":
{ Args: { "p_id": string }; Returns: undefined
                           },
"email_verifikasi_cek":
{ Args: { "p_kode_hash": string,"p_user_id": string }; Returns: {
              "email": string,"sisa": number,"status": string
            }[]
                           },
"email_verifikasi_hapus":
{ Args: { "p_user_id": string }; Returns: undefined
                           },
"email_verifikasi_simpan":
{ Args: { "p_email": string,"p_kode_hash": string,"p_user_id": string }; Returns: string
                           },
"email_verifikasi_status":
{ Args: { "p_user_id": string }; Returns: {
              "email": string,"kedaluwarsa": string,"sisa": number
            }[]
                           },
"get_my_access":
{ Args: Record<PropertyKey, never>; Returns: {
              "action": string,"resource": string,"role_id": string,"role_name": string
            }[]
                           },
"get_my_jemaat":
{ Args: Record<PropertyKey, never>; Returns: {
              "id": string,"nama": string
            }[]
                           },
"has_permission":
{ Args: { "p_action": string,"p_resource": string,"p_user_id": string }; Returns: boolean
                           },
"hasil_partisipasi":
{ Args: { "p_pemilihan_id": string }; Returns: {
              "dibantu": number,"dibantu_per_panitia": Json,"mandiri": number,"persen": number,"sudah_memilih": number,"total_pemilih": number
            }[]
                           },
"hasil_suara":
{ Args: { "p_pemilihan_id": string }; Returns: {
              "jemaat_id": string,"jumlah_suara": number,"kontes": string,"kontes_nama": string,"nama_tampilan": string,"peringkat": number
            }[]
                           },
"kegiatan_bulan":
{ Args: { "p_bulan": string }; Returns: {
              "id": string,"judul": string,"kategori_id": string,"kategori_nama": string,"kategori_warna": string,"slug": string,"tanggal_mulai": string,"tanggal_selesai": string,"tempat": string,"waktu_mulai": string,"waktu_selesai": string
            }[]
                           },
"kegiatan_detail":
{ Args: { "p_slug": string }; Returns: Json
                           },
"kegiatan_mendatang":
{ Args: { "p_exclude_id"?: string,"p_limit"?: number }; Returns: {
              "foto_alt": string,"foto_path": string,"id": string,"judul": string,"kategori_nama": string,"kategori_warna": string,"slug": string,"tanggal_mulai": string,"tanggal_selesai": string,"tempat": string,"waktu_mulai": string,"waktu_selesai": string
            }[]
                           },
"link_user_jemaat":
{ Args: { "p_jemaat_id"?: string,"p_user_id": string }; Returns: undefined
                           },
"pemilihan_akun_belum_login":
{ Args: { "p_pemilihan_id": string }; Returns: {
              "jemaat_id": string,"kelompok_wilayah": string,"nama_tampilan": string,"user_id": string,"username": string
            }[]
                           },
"pemilihan_akun_catat":
{ Args: { "p_hasil": Json,"p_pemilihan_id": string }; Returns: undefined
                           },
"pemilihan_akun_klaim":
{ Args: { "p_batas"?: number,"p_pemilihan_id": string,"p_token": string }; Returns: {
              "berlaku_sampai": string,"jemaat_id": string,"kelompok_wilayah": string,"nama": string,"nama_tampilan": string
            }[]
                           },
"pemilihan_akun_mulai":
{ Args: { "p_mode"?: string,"p_pemilihan_id": string }; Returns: string
                           },
"pemilihan_akun_proses":
{ Args: { "p_pemilihan_id": string }; Returns: {
              "berjalan": boolean,"berlaku_sampai": string,"mode": string
            }[]
                           },
"pemilihan_akun_selesai":
{ Args: { "p_pemilihan_id": string,"p_token": string }; Returns: undefined
                           },
"pemilihan_akun_status":
{ Args: { "p_pemilihan_id": string }; Returns: {
              "diproses_pada": string,"error": string,"jemaat_id": string,"kelompok_wilayah": string,"nama_tampilan": string,"status": string
            }[]
                           },
"pemilihan_belum_memilih":
{ Args: { "p_pemilihan_id": string }; Returns: {
              "jemaat_id": string,"kelompok_wilayah": string,"nama_tampilan": string
            }[]
                           },
"pemilihan_daftar_jemaat":
{ Args: Record<PropertyKey, never>; Returns: {
              "alamat": string,"id": string,"nama": string,"punya_akun": boolean,"wilayah": string
            }[]
                           },
"pemilihan_daftar_wilayah":
{ Args: Record<PropertyKey, never>; Returns: {
              "id": string,"nama": string
            }[]
                           },
"pemilihan_jemaat_akun":
{ Args: { "p_jemaat_ids": (string)[] }; Returns: {
              "jemaat_id": string,"nama": string,"pemilih": boolean,"punya_akun": boolean
            }[]
                           },
"pemilihan_kandidat_admin":
{ Args: { "p_pemilihan_id": string }; Returns: {
              "jemaat_id": string,"nama_tampilan": string
            }[]
                           },
"pemilihan_pencatat":
{ Args: { "p_pemilihan_id": string }; Returns: {
              "dibuat_oleh": string,"dibuka_oleh": string,"ditutup_oleh": string,"diumumkan_oleh": string
            }[]
                           },
"pemilihan_peserta_akun":
{ Args: { "p_pemilihan_id": string }; Returns: {
              "akun_jemaat_id": string,"jemaat_id": string,"punya_akun": boolean,"username": string
            }[]
                           },
"pemilihan_ringkasan":
{ Args: Record<PropertyKey, never>; Returns: {
              "baris_belum_beres": number,"pemilihan_id": string,"persen": number,"sudah_memilih": number,"total_pemilih": number
            }[]
                           },
"pemilihan_untuk_bantu":
{ Args: { "p_pemilihan_id": string }; Returns: {
              "dibuka_pada": string,"ditutup_pada": string,"id": string,"nama": string,"periode": string,"status": string
            }[]
                           },
"perbarui_baris_impor":
{ Args: { "p_baris_id": string,"p_dapat_dipilih"?: boolean,"p_dapat_memilih"?: boolean,"p_dikeluarkan"?: boolean,"p_jemaat_id"?: string }; Returns: {
              "baris": number,
"beres": boolean | null,
"calon_jemaat_ids": (string)[],
"catatan": (string)[],
"dapat_dipilih": boolean | null,
"dapat_memilih": boolean | null,
"dikeluarkan": boolean,
"domisili": string | null,
"id": string,
"jemaat_id": string | null,
"kategori": string,
"kelompok_wilayah": string,
"keterangan": string | null,
"nama": string,
"nomor": string | null,
"pemilihan_id": string,
"perlu_konfirmasi_memilih": boolean,
"sumber": string,
"tanda_dipilih": string,
"tanda_memilih": string,
"tanda_tidak_dipilih": string,
"urutan": number,
"usia": string | null
            }[]
                          SetofOptions: {
        from: "*"
        to: "pemilihan_impor_baris"
        isOneToOne: false
        isSetofReturn: true
      } },
"public_jadwal_mendatang":
{ Args: Record<PropertyKey, never>; Returns: {
              "bahan_alkitab": string,"category_key": string,"category_name": string,"dpa": string,"id": string,"jam": string,"liturgos_nama": string,"pelayan_firman_nama": string,"pemusik_nama": string,"sort_order": number,"tanggal": string,"tema": string,"tempat_nama": string,"wilayah_nama": string
            }[]
                           },
"public_jadwal_pekan_ini":
{ Args: Record<PropertyKey, never>; Returns: {
              "bahan_alkitab": string,"catatan": string,"category_key": string,"category_name": string,"dpa": string,"id": string,"jam": string,"kehadiran_anak": number,"kehadiran_laki_laki": number,"kehadiran_perempuan": number,"liturgos_nama": string,"pelayan_firman_nama": string,"pemusik_nama": string,"smka_kelompok": Json,"sort_order": number,"tanggal": string,"tema": string,"tempat_nama": string,"wilayah_nama": string
            }[]
                           },
"public_komisi_detail":
{ Args: { "p_slug": string }; Returns: Json
                           },
"public_komisi_list":
{ Args: Record<PropertyKey, never>; Returns: {
              "deskripsi": string,"foto_alt": string,"foto_path": string,"id": string,"nama": string,"slug": string
            }[]
                           },
"public_pendeta":
{ Args: Record<PropertyKey, never>; Returns: {
              "foto_alt": string,"foto_path": string,"id": string,"keterangan": string,"nama": string,"peran": string,"tahun_mulai": number,"tahun_selesai": number
            }[]
                           },
"public_profil_gereja":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"public_warta_finance":
{ Args: { "p_slug": string }; Returns: {
              "key": string,"name": string,"pemasukan": number,"pengeluaran": number,"saldo_akhir": number,"saldo_awal": number
            }[]
                           },
"public_warta_schedule":
{ Args: { "p_slug": string }; Returns: {
              "bahan_alkitab": string,"catatan": string,"category_key": string,"category_name": string,"dpa": string,"id": string,"jam": string,"kehadiran_anak": number,"kehadiran_laki_laki": number,"kehadiran_perempuan": number,"liturgos_nama": string,"pelayan_firman_nama": string,"pemusik_nama": string,"smka_kelompok": Json,"sort_order": number,"tanggal": string,"tema": string,"tempat_nama": string,"wilayah_nama": string
            }[]
                           },
"reorder_jadwal_rutin":
{ Args: { "p_ids": (string)[] }; Returns: undefined
                           },
"reorder_komisi":
{ Args: { "p_ids": (string)[] }; Returns: undefined
                           },
"reorder_litbang_categories":
{ Args: { "p_ids": (string)[] }; Returns: undefined
                           },
"reorder_majelis":
{ Args: { "p_ids": (string)[] }; Returns: undefined
                           },
"reorder_pelayanan":
{ Args: { "p_ids": (string)[] }; Returns: undefined
                           },
"reorder_profil_linimasa":
{ Args: { "p_ids": (string)[] }; Returns: undefined
                           },
"reorder_warta_pujian":
{ Args: { "p_ids": (string)[],"p_warta_id": string }; Returns: undefined
                           },
"replace_jemaat_labels":
{ Args: { "p_jemaat_id": string,"p_label_ids": (string)[] }; Returns: undefined
                           },
"sarana_dana_report":
{ Args: { "p_end": string,"p_start": string }; Returns: {
              "key": string,"name": string,"pemasukan": number,"pengeluaran": number,"saldo_akhir": number,"saldo_awal": number
            }[]
                           },
"save_jemaat":
{ Args: { "p_alamat"?: string,"p_hubungan_keluarga"?: string,"p_id"?: string,"p_jenis_kelamin"?: string,"p_keluarga_nama"?: string,"p_label_ids"?: (string)[],"p_nama": string,"p_no_hp"?: string,"p_nomor_anggota"?: string,"p_pekerjaan"?: string,"p_status_keanggotaan"?: string,"p_tanggal_lahir"?: string,"p_tanggal_masuk"?: string,"p_wilayah_id"?: string }; Returns: string
                           },
"search_activity_logs":
{ Args: { "p_search"?: string }; Returns: {
              "activity": string,
"created_at": string,
"id": string,
"ip_address": string | null,
"module": string,
"user_email": string | null,
"user_id": string | null
            }[]
                          SetofOptions: {
        from: "*"
        to: "activity_logs"
        isOneToOne: false
        isSetofReturn: true
      } },
"search_peribadahan_item_ids":
{ Args: { "p_search": string }; Returns: {
              "id": string
            }[]
                           },
"selesai_ganti_password_sementara":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"selesai_reset_password":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"set_jemaat_keluarga":
{ Args: { "p_hubungan_keluarga"?: string,"p_jemaat_id": string,"p_keluarga_id"?: string }; Returns: undefined
                           },
"set_role_permissions":
{ Args: { "p_permission_ids": (string)[],"p_role_id": string }; Returns: undefined
                           },
"set_role_ui_permissions":
{ Args: { "p_permission_ids": (string)[],"p_role_id": string }; Returns: undefined
                           },
"set_user_access":
{ Args: { "p_jemaat_id"?: string,"p_role_id"?: string,"p_user_id": string }; Returns: undefined
                           },
"set_user_role":
{ Args: { "p_role_id"?: string,"p_user_id": string }; Returns: undefined
                           },
"setujui_pengajuan":
{ Args: { "p_id": string }; Returns: string
                           },
"siapkan_reset_password":
{ Args: { "p_user_id": string }; Returns: {
              "berlaku_sampai": string,"email": string,"nama": string,"username": string
            }[]
                           } |
{ Args: { "p_berlaku_sampai": string,"p_user_id": string }; Returns: {
              "berlaku_sampai": string,"email": string,"nama": string,"username": string
            }[]
                           },
"situs_referenced_photo_paths":
{ Args: Record<PropertyKey, never>; Returns: string[]
                           },
"tolak_pengajuan":
{ Args: { "p_catatan": string,"p_id": string }; Returns: string
                           },
"update_komisi_anggota_jabatan":
{ Args: { "p_jabatan_id": string,"p_jemaat_id": string,"p_komisi_id": string }; Returns: {
              "created_at": string,
"id": string,
"jabatan_id": string,
"jabatan_tunggal": boolean,
"jemaat_id": string,
"komisi_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "komisi_anggota"
        isOneToOne: true
        isSetofReturn: false
      } },
"update_peribadahan_item":
{ Args: { "p_bahan_alkitab"?: string,"p_catatan"?: string,"p_dpa"?: string,"p_id": string,"p_jam"?: string,"p_kehadiran_anak"?: number,"p_kehadiran_laki_laki"?: number,"p_kehadiran_online"?: number,"p_kehadiran_perempuan"?: number,"p_liturgos_id"?: string,"p_pelayan_firman_id"?: string,"p_pemusik_id"?: string,"p_pnj_id"?: string,"p_smka_kelompok"?: Json,"p_tema"?: string,"p_tempat_id"?: string,"p_wilayah_id"?: string }; Returns: undefined
                           },
"update_profil_gereja_rekening":
{ Args: { "p_atas_nama"?: string,"p_nama_bank"?: string,"p_nomor_rekening"?: string,"p_qris_foto_alt"?: string,"p_qris_foto_path"?: string }; Returns: Json
                           },
"warta_docx_gereja":
{ Args: Record<PropertyKey, never>; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "portal": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const

