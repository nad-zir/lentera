import crypto from "crypto";
import {
  createSupabaseAdminClient,
  createSupabaseUserClient,
} from "@/lib/supabase/server";

export interface VerifiedApiAuth {
  userId: string;
  role: string;
  isActive: boolean;
}

interface CacheEntry {
  auth: VerifiedApiAuth;
  expiresAt: number;
}

const AUTH_CACHE_TTL_MS = 20_000;
const AUTH_CACHE_MAX_SIZE = 500;
const authCache = new Map<string, CacheEntry>();

function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function pruneCache(now: number): void {
  if (authCache.size <= AUTH_CACHE_MAX_SIZE) return;
  for (const [key, entry] of authCache.entries()) {
    if (entry.expiresAt <= now) {
      authCache.delete(key);
    }
  }
  if (authCache.size > AUTH_CACHE_MAX_SIZE) {
    const firstKey = authCache.keys().next().value;
    if (firstKey) authCache.delete(firstKey);
  }
}

export async function getVerifiedApiAuth(
  token: string
): Promise<VerifiedApiAuth | null> {
  const now = Date.now();
  const key = hashToken(token);
  const cached = authCache.get(key);
  if (cached && cached.expiresAt > now) {
    return cached.auth;
  }

  const userClient = createSupabaseUserClient(token);
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) {
    return null;
  }

  const admin = createSupabaseAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("role, is_active")
    .eq("id", userData.user.id)
    .maybeSingle();

  if (!profile) {
    return null;
  }

  const auth: VerifiedApiAuth = {
    userId: userData.user.id,
    role: String(profile.role),
    isActive: Boolean(profile.is_active),
  };

  authCache.set(key, {
    auth,
    expiresAt: now + AUTH_CACHE_TTL_MS,
  });
  pruneCache(now);

  return auth;
}

export function invalidateApiAuthCache(): void {
  authCache.clear();
}
