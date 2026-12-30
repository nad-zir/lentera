# Paket Deployment — SIAKAD PKBM Hasta Parama Widya

Folder `deploy/` berisi berkas aplikasi produksi yang bersih (tanpa `node_modules`, `.env.local`, log, maupun berkas dokumentasi/referensi internal) dan siap diunggah ke platform deployment seperti **Vercel**, **Railway**, **Render**, atau **VPS Node.js**.

## Langkah Deployment

1. **Siapkan Database**: Jalankan skrip SQL dari folder `../database/` di proyek Supabase Anda terlebih dahulu.
2. **Atur Environment Variables** pada platform deployment (lihat `.env.example`):
   - **Wajib**: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `APP_URL`, `BACKUP_ENCRYPTION_SECRET`
   - **Opsional (Storage R2)**: `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_BASE_URL`
   - **Opsional (Email & AI)**: `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `GEMINI_API_KEY` / `GEMINI_API_KEYS`
3. **Build & Jalankan**:
   - **Vercel / PaaS**: Unggah isi folder `deploy/` (atau hubungkan repo dengan Root Directory `deploy`), lalu jalankan build default (`npm install` → `npm run build` → `npm run start`).
   - **VPS Node.js**:
     ```bash
     npm ci
     npm run build
     npm run start
     ```
