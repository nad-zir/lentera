export type UserRole = "admin" | "principal" | "teacher" | "student";

export type ValidationResult<T> =
  | {
      ok: true;
      data: T;
    }
  | {
      ok: false;
      error: string;
    };

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isValidRole(value: unknown): value is UserRole {
  return (
    value === "admin" ||
    value === "principal" ||
    value === "teacher" ||
    value === "student"
  );
}

export function getDashboardPathForRole(role: UserRole): string {
  if (role === "admin") return "/admin";
  if (role === "principal") return "/principal";
  if (role === "teacher") return "/teacher";
  return "/student";
}

export function validateEmail(email: string): ValidationResult<string> {
  const normalized = email.trim().toLowerCase();
  if (!normalized || !EMAIL_PATTERN.test(normalized)) {
    return { ok: false, error: "Format email tidak valid." };
  }
  return { ok: true, data: normalized };
}

export function validatePassword(password: string): ValidationResult<string> {
  if (password.length < 8) {
    return { ok: false, error: "Password minimal 8 karakter." };
  }
  if (password.length > 128) {
    return { ok: false, error: "Password terlalu panjang." };
  }
  return { ok: true, data: password };
}

export interface RegisterPayload {
  fullName: string;
  birthDate: string;
  email: string;
  password: string;
  registrationCode: string;
}

export function validateRegisterPayload(input: Partial<RegisterPayload>): ValidationResult<RegisterPayload> {
  const fullName = (input.fullName || "").trim();
  if (fullName.length < 2 || fullName.length > 120) {
    return { ok: false, error: "Nama lengkap wajib diisi (2–120 karakter)." };
  }

  const birthDate = (input.birthDate || "").trim();
  if (!DATE_PATTERN.test(birthDate)) {
    return { ok: false, error: "Format tanggal lahir tidak valid (YYYY-MM-DD)." };
  }

  const emailCheck = validateEmail(input.email || "");
  if (!emailCheck.ok) return emailCheck;

  const passwordCheck = validatePassword(input.password || "");
  if (!passwordCheck.ok) return passwordCheck;

  const registrationCode = (input.registrationCode || "").trim().toUpperCase();
  if (registrationCode.length < 4 || registrationCode.length > 64) {
    return { ok: false, error: "Kode registrasi tidak valid." };
  }

  return {
    ok: true,
    data: {
      fullName,
      birthDate,
      email: emailCheck.data,
      password: passwordCheck.data,
      registrationCode,
    },
  };
}
