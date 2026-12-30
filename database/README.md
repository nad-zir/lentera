# Database SQL — SIAKAD PKBM Hasta Parama Widya

Folder ini berisi seluruh skrip SQL PostgreSQL & Row Level Security (RLS) untuk Supabase.

## Cara Menjalankan

### Opsi 1: Supabase SQL Editor (Sekali Jalan)
1. Buka **Supabase Dashboard → SQL Editor → New query**.
2. Salin seluruh isi berkas [all_migrations_combined.sql](./all_migrations_combined.sql) lalu klik **Run**.

### Opsi 2: Bertahap per File (`migrations/`)
Jalankan berkas di dalam `migrations/` secara berurutan dari `0001` hingga `0011`:
1. `0001_auth_rbac.sql` — Profil, role, kode pendaftaran SHA-256, audit logs, RLS dasar
2. `0002_master_data.sql` — Identitas sekolah, tahun ajaran, kelas/rombel, siswa, guru, mapel
3. `0003_chapters_objectives.sql` — BAB & Tujuan Pembelajaran (maksimal 3 TP per BAB)
4. `0004_materials_schedules.sql` — Materi, lampiran, jadwal, pembatasan waktu rilis siswa
5. `0005_assessments.sql` — Tugas & asesmen (PG, Isian Singkat, Uraian, Custom)
6. `0006_meetings.sql` — Jadwal pertemuan daring/tatap muka (`Asia/Jakarta`)
7. `0007_grades_report_cards.sql` — Nilai siswa & publikasi rapor
8. `0008_ai_generator.sql` — Penyimpanan API key AI terenkripsi/admin-only & log draft
9. `0009_branding_r2.sql` — Aset branding global (Cloudflare R2 + fallback default)
10. `0010_backup_hardening.sql` — Riwayat backup/restore terenkripsi & indeks audit
11. `0011_teacher_attendance_principal.sql` — Presensi guru (Selfie + GPS) & role Kepala Sekolah (`principal`)
