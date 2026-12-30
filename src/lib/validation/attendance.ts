import type { ValidationResult } from "./auth";

export type AttendanceType = "check_in" | "check_out";

export interface TeacherAttendancePayload {
  attendanceType: AttendanceType;
  selfieDataUrl: string;
  latitude: number;
  longitude: number;
  accuracyMeters?: number;
  notes?: string;
}

export function validateTeacherAttendance(
  input: Partial<TeacherAttendancePayload>
): ValidationResult<TeacherAttendancePayload> {
  if (
    input.attendanceType !== "check_in" &&
    input.attendanceType !== "check_out"
  ) {
    return {
      ok: false,
      error: "Jenis presensi harus Masuk (check_in) atau Pulang (check_out).",
    };
  }

  const selfieDataUrl = (input.selfieDataUrl || "").trim();
  if (!selfieDataUrl.startsWith("data:image/")) {
    return {
      ok: false,
      error: "Foto selfie wajib diambil sebelum mengirim presensi.",
    };
  }

  const latitude = Number(input.latitude);
  const longitude = Number(input.longitude);
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return {
      ok: false,
      error: "Koordinat GPS lokasi belum valid. Aktifkan lokasi terlebih dahulu.",
    };
  }

  const accuracyMeters =
    typeof input.accuracyMeters === "number" &&
    Number.isFinite(input.accuracyMeters)
      ? Math.max(0, Math.round(input.accuracyMeters))
      : undefined;

  return {
    ok: true,
    data: {
      attendanceType: input.attendanceType,
      selfieDataUrl,
      latitude: Number(latitude.toFixed(6)),
      longitude: Number(longitude.toFixed(6)),
      accuracyMeters,
      notes: (input.notes || "").trim().slice(0, 300),
    },
  };
}
