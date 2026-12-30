"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import {
  getDashboardPathForRole,
  isValidRole,
  type UserRole,
} from "@/lib/validation/auth";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  clearBrowserSession,
  getActiveBrowserAccount,
  isSessionExpired,
  SESSION_ACTIVE_ACCOUNT_KEY,
  SESSION_LAST_ACTIVITY_KEY,
  touchSessionActivity,
} from "@/lib/auth/session-manager";
import { useTheme } from "@/lib/theme/theme-provider";

interface RoleGuardProps {
  allowedRoles: UserRole[];
  children: React.ReactNode;
}

/**
 * Client-side navigation guard for role dashboards.
 * Also enforces:
 * 1. Single active account per browser (cross-tab synchronization).
 * 2. Automatic logout after 90 minutes of user inactivity.
 * NOTE: Client guards improve UX only; authoritative authorization MUST always
 * be enforced by Supabase RLS policies and server API routes.
 */
export function RoleGuard({ allowedRoles, children }: RoleGuardProps) {
  const router = useRouter();
  const { updateUser } = useTheme();
  const [status, setStatus] = useState<"checking" | "allowed" | "denied">("checking");

  useEffect(() => {
    let active = true;
    let activeUserId = "";

    async function forceLogout(reason?: "timeout" | "switched") {
      try {
        const client = getSupabaseBrowserClient();
        if (client) {
          await client.auth.signOut();
        }
      } catch {
        // Abaikan jika mode demo/offline
      }
      clearBrowserSession();
      updateUser("guest");
      if (!active) return;
      setStatus("denied");
      router.replace(reason ? `/auth/login?reason=${reason}` : "/auth/login");
    }

    async function verifyAccess() {
      // Cek batas waktu diam 90 menit terlebih dahulu
      if (isSessionExpired()) {
        await forceLogout("timeout");
        return;
      }

      const client = getSupabaseBrowserClient();

      // 1. Prefer verified Supabase session + profiles.role when configured
      if (client) {
        try {
          const { data: sessionData } = await client.auth.getSession();
          const user = sessionData.session?.user;

          if (user) {
            const activeAccount = getActiveBrowserAccount();
            if (activeAccount && activeAccount.userId !== user.id) {
              // Tab lain mengganti akun di browser yang sama
              await forceLogout("switched");
              return;
            }

            const { data: profile } = await client
              .from("profiles")
              .select("role, is_active")
              .eq("id", user.id)
              .maybeSingle();

            if (!active) return;

            if (profile && profile.is_active && isValidRole(profile.role)) {
              activeUserId = user.id;
              if (!localStorage.getItem(SESSION_LAST_ACTIVITY_KEY)) {
                touchSessionActivity();
              }
              if (allowedRoles.includes(profile.role)) {
                setStatus("allowed");
                return;
              }
              setStatus("denied");
              router.replace(getDashboardPathForRole(profile.role));
              return;
            }
          }
        } catch {
          // Fall through to local demo check below only if demo session exists
        }
      }

      // 2. Fallback for local demo session (Milestone 1 testing before Supabase env setup)
      try {
        const isDemoAuth = localStorage.getItem("user-authenticated") === "true";
        const storedRole = localStorage.getItem("user-role");
        const storedUserId = localStorage.getItem("user-id") || "";

        if (!active) return;

        if (!isDemoAuth || !isValidRole(storedRole)) {
          setStatus("denied");
          router.replace("/auth/login");
          return;
        }

        activeUserId = storedUserId;
        if (!localStorage.getItem(SESSION_LAST_ACTIVITY_KEY)) {
          touchSessionActivity();
        }

        if (!allowedRoles.includes(storedRole)) {
          setStatus("denied");
          router.replace(getDashboardPathForRole(storedRole));
          return;
        }

        setStatus("allowed");
      } catch {
        if (!active) return;
        setStatus("denied");
        router.replace("/auth/login");
      }
    }

    verifyAccess();

    // Pantau aktivitas pengguna (throttle per 15 detik) + cek idle timeout 90 menit
    let lastTouchMs = 0;
    const handleActivity = () => {
      const now = Date.now();
      if (isSessionExpired(now)) {
        void forceLogout("timeout");
        return;
      }
      if (now - lastTouchMs >= 15_000) {
        lastTouchMs = now;
        touchSessionActivity();
      }
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible" && isSessionExpired()) {
        void forceLogout("timeout");
      }
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key === "user-authenticated" && event.newValue !== "true") {
        updateUser("guest");
        setStatus("denied");
        router.replace("/auth/login");
        return;
      }

      if (
        (event.key === "user-id" || event.key === SESSION_ACTIVE_ACCOUNT_KEY) &&
        event.newValue
      ) {
        const latestUserId = localStorage.getItem("user-id") || "";
        const latestRole = localStorage.getItem("user-role");
        if (activeUserId && latestUserId && latestUserId !== activeUserId) {
          updateUser(latestUserId);
          if (isValidRole(latestRole)) {
            router.replace(getDashboardPathForRole(latestRole));
          } else {
            router.replace("/auth/login?reason=switched");
          }
        }
      }
    };

    const activityEvents: (keyof WindowEventMap)[] = [
      "mousemove",
      "mousedown",
      "keydown",
      "scroll",
      "touchstart",
      "click",
    ];
    activityEvents.forEach((evt) =>
      window.addEventListener(evt, handleActivity, { passive: true })
    );
    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    window.addEventListener("storage", handleStorage);

    const intervalId = window.setInterval(() => {
      if (isSessionExpired()) {
        void forceLogout("timeout");
      }
    }, 30_000);

    return () => {
      active = false;
      activityEvents.forEach((evt) =>
        window.removeEventListener(evt, handleActivity)
      );
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      window.removeEventListener("storage", handleStorage);
      window.clearInterval(intervalId);
    };
  }, [allowedRoles, router, updateUser]);

  if (status !== "allowed") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--pk-background)] text-[var(--pk-text)]">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-7 h-7 animate-spin text-[var(--pk-primary)]" />
          <p className="text-sm font-medium text-[var(--pk-muted)]">
            Memverifikasi akses akun...
          </p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
