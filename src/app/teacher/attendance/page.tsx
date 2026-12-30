"use client";

import { useState, useEffect, useRef } from "react";
import { Layout } from "@/components/layout/layout";
import { RoleGuard } from "@/components/auth/role-guard";
import type { UserRole } from "@/lib/validation/auth";
import {
  validateTeacherAttendance,
  type AttendanceType,
} from "@/lib/validation/attendance";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  loadTeacherAttendance,
  saveTeacherAttendance,
  type TeacherAttendanceRecord,
} from "@/lib/storage/attendance-store";
import {
  Camera,
  MapPin,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Upload,
  ExternalLink,
  Clock,
} from "lucide-react";

const TEACHER_ROLES: UserRole[] = ["teacher"];

export default function TeacherAttendancePage() {
  const [records, setRecords] = useState<TeacherAttendanceRecord[]>([]);
  const [attendanceType, setAttendanceType] =
    useState<AttendanceType>("check_in");
  const [selfieDataUrl, setSelfieDataUrl] = useState<string>("");
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [geoStatus, setGeoStatus] = useState<string>("Mendeteksi lokasi GPS...");
  const [notes, setNotes] = useState("");
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const teacherName =
    (typeof window !== "undefined" &&
      window.localStorage.getItem("user-name")) ||
    "Guru";

  const detectLocation = () => {
    if (typeof window === "undefined" || !("geolocation" in navigator)) {
      setGeoStatus("Browser tidak mendukung geolokasi.");
      return;
    }
    setGeoStatus("Mendeteksi koordinat GPS otomatis...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(Number(pos.coords.latitude.toFixed(6)));
        setLongitude(Number(pos.coords.longitude.toFixed(6)));
        setAccuracy(Math.round(pos.coords.accuracy));
        setGeoStatus("Koordinat lokasi terdeteksi otomatis.");
      },
      () => {
        setGeoStatus(
          "Izin lokasi ditolak/tidak tersedia. Izinkan akses lokasi di browser lalu klik Deteksi Ulang."
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  useEffect(() => {
    detectLocation();

    let active = true;
    async function loadPersonalAttendance() {
      const client = getSupabaseBrowserClient();
      if (!client) return;
      const { data } = await client.auth.getSession();
      const token = data.session?.access_token;
      if (!token) return;

      const res = await fetch("/api/teacher/attendance", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok || !active) return;
      const json = (await res.json()) as { records?: TeacherAttendanceRecord[] };
      if (active && Array.isArray(json.records)) {
        setRecords(json.records);
        saveTeacherAttendance(json.records);
      }
    }
    loadPersonalAttendance();

    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      active = false;
    };
  }, []);

  const startCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        "Kamera langsung tidak tersedia. Silakan unggah foto selfie dari perangkat."
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 50);
    } catch {
      setCameraError(
        "Akses kamera ditolak atau tidak ditemukan. Gunakan tombol Unggah Selfie sebagai alternatif."
      );
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const captureSelfie = () => {
    const video = videoRef.current;
    if (!video) return;
    const width = video.videoWidth || 480;
    const height = video.videoHeight || 360;
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = Math.round((height / width) * 320);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    setSelfieDataUrl(canvas.toDataURL("image/jpeg", 0.72));
    stopCamera();
  };

  const handleFallbackFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = typeof reader.result === "string" ? reader.result : "";
      if (!rawUrl) return;
      const img = new window.Image();
      img.onload = () => {
        const maxDim = 480;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          setSelfieDataUrl(canvas.toDataURL("image/jpeg", 0.78));
        } else {
          setSelfieDataUrl(rawUrl);
        }
      };
      img.onerror = () => setSelfieDataUrl(rawUrl);
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const check = validateTeacherAttendance({
      attendanceType,
      selfieDataUrl,
      latitude: latitude ?? NaN,
      longitude: longitude ?? NaN,
      accuracyMeters: accuracy ?? undefined,
      notes,
    });

    if (!check.ok) {
      setError(check.error);
      return;
    }

    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const recordedAt = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(
      now.getDate()
    )}T${pad(now.getHours())}:${pad(now.getMinutes())}`;

    let savedRecord: TeacherAttendanceRecord = {
      id: `pres-${Date.now()}`,
      teacherName,
      attendanceType: check.data.attendanceType,
      selfieDataUrl: check.data.selfieDataUrl,
      latitude: check.data.latitude,
      longitude: check.data.longitude,
      accuracyMeters: check.data.accuracyMeters,
      notes: check.data.notes || "",
      recordedAt,
    };

    try {
      const client = getSupabaseBrowserClient();
      const sessionRes = client ? await client.auth.getSession() : null;
      const token = sessionRes?.data.session?.access_token;
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch("/api/teacher/attendance", {
        method: "POST",
        headers,
        body: JSON.stringify({
          ...check.data,
          teacherName,
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as { record?: TeacherAttendanceRecord };
        if (json.record) {
          savedRecord = json.record;
        }
      }
    } catch {
      // Tetap simpan ke penyimpanan lokal browser
    }

    const updated = [savedRecord, ...records];
    setRecords(updated);
    saveTeacherAttendance(updated);
    setSelfieDataUrl("");
    setNotes("");
    setNotice(
      `Presensi ${
        check.data.attendanceType === "check_in" ? "Masuk" : "Pulang"
      } berhasil dicatat pada koordinat ${check.data.latitude}, ${check.data.longitude}.`
    );
  };

  return (
    <RoleGuard allowedRoles={TEACHER_ROLES}>
      <Layout>
        <div className="space-y-6">
          <div className="bg-[var(--pk-surface)] p-6 rounded-2xl shadow-sm border border-[var(--pk-border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-display font-extrabold text-[var(--pk-text)] tracking-tight flex items-center gap-2">
                <Camera className="w-6 h-6 text-[var(--pk-primary)] shrink-0" />
                Presensi Guru (Selfie &amp; Lokasi GPS)
              </h1>
              <p className="text-sm text-[var(--pk-muted)] mt-1">
                Ambil foto selfie dan pastikan koordinat lokasi GPS terdeteksi otomatis sebelum mengirim presensi.
              </p>
            </div>
            <button
              type="button"
              onClick={detectLocation}
              className="shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-xs font-bold text-[var(--pk-text)] hover:border-[var(--pk-primary)] cursor-pointer"
            >
              <RefreshCw className="w-4 h-4 text-[var(--pk-primary)]" />
              Deteksi Ulang GPS
            </button>
          </div>

          {notice && (
            <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-xs font-bold text-emerald-700 flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                {notice}
              </span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="underline cursor-pointer"
              >
                Tutup
              </button>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/30 text-xs font-bold text-red-600 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Form Presensi Selfie & GPS */}
            <form
              onSubmit={handleSubmit}
              className="bg-[var(--pk-surface)] p-6 rounded-2xl border border-[var(--pk-border)] shadow-sm space-y-4"
            >
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: "check_in" as const, label: "Presensi Masuk" },
                  { id: "check_out" as const, label: "Presensi Pulang" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAttendanceType(opt.id)}
                    className={`py-2.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                      attendanceType === opt.id
                        ? "bg-[var(--pk-primary)] text-white"
                        : "bg-[var(--pk-background)] border border-[var(--pk-border)] text-[var(--pk-muted)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* Area Kamera / Selfie */}
              <div className="space-y-2">
                <p className="text-xs font-bold text-[var(--pk-muted)] uppercase">
                  Foto Selfie Guru
                </p>
                <div className="h-60 rounded-2xl border border-[var(--pk-border)] bg-[var(--pk-background)] overflow-hidden flex items-center justify-center relative">
                  {cameraActive ? (
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className="w-full h-full object-cover"
                    />
                  ) : selfieDataUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={selfieDataUrl}
                      alt="Pratinjau Selfie Guru"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="text-center p-4 space-y-1 text-xs text-[var(--pk-muted)]">
                      <Camera className="w-8 h-8 mx-auto opacity-50" />
                      <p>Belum ada foto selfie diambil.</p>
                    </div>
                  )}
                </div>

                {cameraError && (
                  <p className="text-[11px] font-semibold text-amber-600">
                    {cameraError}
                  </p>
                )}

                <div className="flex flex-wrap gap-2">
                  {!cameraActive ? (
                    <button
                      type="button"
                      onClick={startCamera}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--pk-primary)] text-white text-xs font-bold cursor-pointer"
                    >
                      <Camera className="w-4 h-4" />
                      {selfieDataUrl ? "Ambil Ulang Kamera" : "Buka Kamera Selfie"}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={captureSelfie}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                    >
                      <Camera className="w-4 h-4" />
                      Ambil Foto Sekarang
                    </button>
                  )}

                  <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-xs font-bold text-[var(--pk-text)] cursor-pointer hover:border-[var(--pk-primary)]">
                    <Upload className="w-4 h-4 text-[var(--pk-primary)]" />
                    Unggah Selfie
                    <input
                      type="file"
                      accept="image/*"
                      capture="user"
                      className="sr-only"
                      onChange={handleFallbackFile}
                    />
                  </label>
                </div>
              </div>

              {/* Koordinat GPS Otomatis */}
              <div className="p-3.5 rounded-xl bg-[var(--pk-background)] border border-[var(--pk-border)] space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[var(--pk-text)] inline-flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-[var(--pk-primary)]" />
                    Koordinat Lokasi Otomatis
                  </span>
                  {latitude !== null && longitude !== null && (
                    <a
                      href={`https://maps.google.com/?q=${latitude},${longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--pk-primary)] hover:underline"
                    >
                      Lihat Peta
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
                <p className="text-[11px] text-[var(--pk-muted)]">{geoStatus}</p>
                {latitude !== null && longitude !== null && (
                  <p className="font-mono text-xs font-bold text-[var(--pk-text)]">
                    Lat: {latitude} | Lng: {longitude}
                    {accuracy !== null ? ` (±${accuracy} m)` : ""}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="attendance-notes"
                  className="block text-xs font-bold text-[var(--pk-muted)] uppercase mb-1"
                >
                  Catatan Kegiatan (Opsional)
                </label>
                <input
                  id="attendance-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Contoh: Mengajar Matematika Paket C IPS 1"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--pk-border)] bg-[var(--pk-background)] text-[var(--pk-text)] text-xs"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-[var(--pk-primary)] hover:bg-[var(--pk-primary-hover)] text-white text-sm font-bold shadow-md cursor-pointer"
              >
                Kirim Presensi {attendanceType === "check_in" ? "Masuk" : "Pulang"}
              </button>
            </form>

            {/* Riwayat Presensi */}
            <div className="bg-[var(--pk-surface)] p-6 rounded-2xl border border-[var(--pk-border)] shadow-sm space-y-4">
              <h2 className="text-base font-display font-bold text-[var(--pk-text)] flex items-center gap-2">
                <Clock className="w-5 h-5 text-[var(--pk-primary)]" />
                Riwayat Presensi Terbaru ({records.length})
              </h2>
              <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
                {records.map((rec) => (
                  <div
                    key={rec.id}
                    className="p-3.5 rounded-xl bg-[var(--pk-background)] border border-[var(--pk-border)] flex items-center gap-3.5"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={rec.selfieDataUrl}
                      alt={rec.teacherName}
                      className="w-12 h-12 rounded-xl object-cover shrink-0 border border-[var(--pk-border)]"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-[var(--pk-text)] truncate">
                          {rec.teacherName}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            rec.attendanceType === "check_in"
                              ? "bg-emerald-500/15 text-emerald-600"
                              : "bg-blue-500/15 text-blue-600"
                          }`}
                        >
                          {rec.attendanceType === "check_in" ? "Masuk" : "Pulang"}
                        </span>
                      </div>
                      <p className="text-[11px] font-mono text-[var(--pk-muted)] mt-0.5">
                        {rec.latitude}, {rec.longitude} •{" "}
                        {rec.recordedAt.replace("T", " ")}
                      </p>
                      {rec.notes && (
                        <p className="text-[11px] text-[var(--pk-text)] truncate mt-0.5">
                          {rec.notes}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </Layout>
    </RoleGuard>
  );
}
