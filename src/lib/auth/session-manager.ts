"use client";

export const IDLE_TIMEOUT_MS = 90 * 60 * 1000; // 90 menit
export const SESSION_LAST_ACTIVITY_KEY = "hpw:session:last-activity";
export const SESSION_ACTIVE_ACCOUNT_KEY = "hpw:session:active-account";

export interface ActiveBrowserAccount {
  userId: string;
  role: string;
  startedAt: number;
}

export function touchSessionActivity(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SESSION_LAST_ACTIVITY_KEY, String(Date.now()));
  } catch {
    // Abaikan jika localStorage diblokir
  }
}

export function isSessionExpired(nowMs: number = Date.now()): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = window.localStorage.getItem(SESSION_LAST_ACTIVITY_KEY);
    if (!raw) return false;
    const lastActivity = Number(raw);
    if (!Number.isFinite(lastActivity) || lastActivity <= 0) return true;
    return nowMs - lastActivity >= IDLE_TIMEOUT_MS;
  } catch {
    return false;
  }
}

export function startSingleBrowserSession(
  userId: string,
  role: string,
  fullName: string
): void {
  if (typeof window === "undefined") return;
  try {
    const payload: ActiveBrowserAccount = {
      userId,
      role,
      startedAt: Date.now(),
    };
    window.localStorage.setItem("user-authenticated", "true");
    window.localStorage.setItem("user-role", role);
    window.localStorage.setItem("user-id", userId);
    window.localStorage.setItem("user-name", fullName);
    window.localStorage.setItem(SESSION_ACTIVE_ACCOUNT_KEY, JSON.stringify(payload));
    window.localStorage.setItem(SESSION_LAST_ACTIVITY_KEY, String(Date.now()));
  } catch {
    // Abaikan jika localStorage diblokir
  }
}

export function getActiveBrowserAccount(): ActiveBrowserAccount | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SESSION_ACTIVE_ACCOUNT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveBrowserAccount>;
    if (typeof parsed.userId === "string" && typeof parsed.role === "string") {
      return {
        userId: parsed.userId,
        role: parsed.role,
        startedAt: typeof parsed.startedAt === "number" ? parsed.startedAt : 0,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function clearBrowserSession(): void {
  if (typeof window === "undefined") return;
  try {
    // Jangan hapus preferensi tema/font/sidebar per-user agar tetap tersimpan
    window.localStorage.removeItem("user-authenticated");
    window.localStorage.removeItem("user-role");
    window.localStorage.removeItem("user-id");
    window.localStorage.removeItem("user-name");
    window.localStorage.removeItem(SESSION_LAST_ACTIVITY_KEY);
    window.localStorage.removeItem(SESSION_ACTIVE_ACCOUNT_KEY);
  } catch {
    // Abaikan jika localStorage diblokir
  }
}
