import type { ValidationResult } from "./auth";

export interface SchoolSettingsInput {
  schoolName: string;
  npsn: string;
  address: string;
  email: string;
  phone: string;
  principalName: string;
  tagline: string;
}

export function validateSchoolSettings(
  input: Partial<SchoolSettingsInput>
): ValidationResult<SchoolSettingsInput> {
  const schoolName = (input.schoolName || "").trim();
  if (schoolName.length < 3 || schoolName.length > 150) {
    return { ok: false, error: "Nama sekolah wajib diisi (3–150 karakter)." };
  }

  const email = (input.email || "").trim().toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: "Format email sekolah tidak valid." };
  }

  const phone = (input.phone || "").trim();
  if (phone && phone.length > 30) {
    return { ok: false, error: "Nomor telepon terlalu panjang." };
  }

  return {
    ok: true,
    data: {
      schoolName,
      npsn: (input.npsn || "").trim().slice(0, 32),
      address: (input.address || "").trim().slice(0, 300),
      email,
      phone,
      principalName: (input.principalName || "").trim().slice(0, 120),
      tagline: (input.tagline || "").trim().slice(0, 160),
    },
  };
}

export interface StudentImportRow {
  rowNumber: number;
  studentNumber: string;
  fullName: string;
  email: string;
  gender: string;
  birthDate: string;
  classGroup: string;
}

export interface ImportRowValidation {
  rowNumber: number;
  data: StudentImportRow;
  errors: string[];
  isDuplicate: boolean;
  isValid: boolean;
}

export interface ImportPreviewSummary {
  totalRows: number;
  validCount: number;
  errorCount: number;
  duplicateCount: number;
  rows: ImportRowValidation[];
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if ((ch === "," || ch === ";") && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function previewStudentCsvImport(
  csvText: string,
  existingEmails: string[] = [],
  existingNumbers: string[] = []
): ImportPreviewSummary {
  const cleaned = csvText.replace(/^\uFEFF/, "").trim();
  if (!cleaned) {
    return {
      totalRows: 0,
      validCount: 0,
      errorCount: 0,
      duplicateCount: 0,
      rows: [],
    };
  }

  const lines = cleaned.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length <= 1) {
    return {
      totalRows: 0,
      validCount: 0,
      errorCount: 0,
      duplicateCount: 0,
      rows: [],
    };
  }

  const seenEmails = new Set(existingEmails.map((e) => e.trim().toLowerCase()));
  const seenNumbers = new Set(existingNumbers.map((n) => n.trim().toUpperCase()));
  const rows: ImportRowValidation[] = [];

  for (let i = 1; i < lines.length; i += 1) {
    const cols = parseCsvLine(lines[i]);
    const studentNumber = (cols[0] || "").trim().toUpperCase();
    const fullName = (cols[1] || "").trim();
    const email = (cols[2] || "").trim().toLowerCase();
    const gender = (cols[3] || "").trim().toUpperCase();
    const birthDate = (cols[4] || "").trim();
    const classGroup = (cols[5] || "").trim();

    const errors: string[] = [];
    if (!studentNumber) errors.push("NIS/Nomor Induk wajib diisi");
    if (fullName.length < 2) errors.push("Nama lengkap minimal 2 karakter");
    if (!EMAIL_RE.test(email)) errors.push("Email tidak valid");
    if (gender !== "L" && gender !== "P") errors.push("Jenis kelamin harus L atau P");
    if (!DATE_RE.test(birthDate)) errors.push("Tanggal lahir harus format YYYY-MM-DD");
    if (!classGroup) errors.push("Rombel/Kelas wajib diisi");

    let isDuplicate = false;
    if (email && seenEmails.has(email)) {
      isDuplicate = true;
      errors.push("Duplikasi email terdeteksi");
    }
    if (studentNumber && seenNumbers.has(studentNumber)) {
      isDuplicate = true;
      errors.push("Duplikasi nomor induk terdeteksi");
    }

    if (email) seenEmails.add(email);
    if (studentNumber) seenNumbers.add(studentNumber);

    rows.push({
      rowNumber: i + 1,
      data: {
        rowNumber: i + 1,
        studentNumber,
        fullName,
        email,
        gender,
        birthDate,
        classGroup,
      },
      errors,
      isDuplicate,
      isValid: errors.length === 0,
    });
  }

  return {
    totalRows: rows.length,
    validCount: rows.filter((r) => r.isValid).length,
    errorCount: rows.filter((r) => !r.isValid).length,
    duplicateCount: rows.filter((r) => r.isDuplicate).length,
    rows,
  };
}
