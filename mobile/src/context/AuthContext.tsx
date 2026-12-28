import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  DEMO_MODE,
  DEMO_ADMIN_EMAIL,
  DEMO_ADMIN_PASSWORD,
  DEMO_OTP,
} from "../lib/env";
import { apiFetch, getToken, setToken } from "../lib/api";
import type { AccountRole, Profile } from "../types";

// ============================================================
// Auth Context Value
// ============================================================

type AuthContextValue = {
  ready: boolean;
  profile: Profile | null;
  pendingEmail: string | null;
  needsProfile: boolean;
  isDemo: boolean;
  isAdmin: boolean;
  signUp: (input: { email: string; password: string }) => Promise<void>;
  resendEmailOtp: (email: string) => Promise<void>;
  verifyEmailOtp: (input: { email: string; otp: string }) => Promise<{ needsProfile: boolean }>;
  signIn: (input: { email: string; password: string }) => Promise<{ needsProfile: boolean }>;
  requestPasswordReset: (email: string) => Promise<void>;
  resetPassword: (input: {
    email: string;
    otp: string;
    newPassword: string;
  }) => Promise<void>;
  saveProfile: (input: { name: string; role: AccountRole }) => Promise<void>;
  adminLogin: (email: string, password: string) => Promise<void>;
  updateProfile: (patch: {
    name?: string;
    role?: AccountRole;
    avatar_url?: string | null;
  }) => Promise<void>;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
  resetDemoAccount: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

const sleep = (ms: number) =>
  new Promise((resolve) => setTimeout(resolve, ms));

// ============================================================
// Profile mapper
// ============================================================

function mapProfile(row: Record<string, unknown>): Profile {
  return {
    id: String(row.id),
    phone: (row.phone as string | null) ?? null,
    email: (row.email as string | null) ?? null,
    name: (row.name as string | null) ?? "",
    role: (row.role as Profile["role"]) ?? "owner",
    avatar_url: (row.avatar_url as string | null) ?? null,
    free_listing_used: Boolean(row.free_listing_used),
    created_at: (row.created_at as string) ?? new Date().toISOString(),
    onboarding_completed: Boolean(row.onboarding_completed),
    phone_verified: Boolean(row.phone_verified),
    email_verified: Boolean(row.email_verified),
    is_blocked: Boolean(row.is_blocked),
    blocked_reason: (row.blocked_reason as string | null) ?? null,
  };
}

/** Loads the current user's profile from the backend (requires stored JWT). */
async function fetchCurrentProfile(): Promise<Profile | null> {
  if (!(await getToken())) return null;
  try {
    const { profile } = await apiFetch<{ profile: Record<string, unknown> }>("/profile");
    return mapProfile(profile);
  } catch {
    await setToken(null);
    return null;
  }
}

// ============================================================
// AuthProvider
// ============================================================

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [needsProfile, setNeedsProfile] = useState(false);
  const mounted = useRef(true);

  const applyProfile = useCallback((nextProfile: Profile | null) => {
    setProfile(nextProfile);
    if (!nextProfile) {
      setNeedsProfile(false);
      return;
    }
    if (nextProfile.role === "admin") {
      setNeedsProfile(false);
      setPendingEmail(null);
      return;
    }
    const incomplete =
      nextProfile.name.trim().length === 0 || !nextProfile.onboarding_completed;
    setNeedsProfile(incomplete);
    if (incomplete && nextProfile.email) setPendingEmail(nextProfile.email);
  }, []);

  // === 1. refreshProfile — reload profile from backend ===
  const refreshProfile = useCallback(async () => {
    if (DEMO_MODE) {
      const { demoGetCurrentProfile } = await import("../services/demoStore");
      const current = await demoGetCurrentProfile();
      if (current) applyProfile(current);
      return;
    }
    const next = await fetchCurrentProfile();
    if (next) applyProfile(next);
  }, [applyProfile]);

  // === 2. Initialize auth state on mount ===
  useEffect(() => {
    mounted.current = true;

    if (DEMO_MODE) {
      (async () => {
        try {
          const { demoGetCurrentProfile } = await import("../services/demoStore");
          const current = await demoGetCurrentProfile();
          if (mounted.current && current) {
            applyProfile(current);
          }
          if (mounted.current && !current) {
            setNeedsProfile(true);
          }
        } catch {
          // Keep going; onboarding screen will handle
        } finally {
          if (mounted.current) setReady(true);
        }
      })();
      return () => {
        mounted.current = false;
      };
    }

    // Real mode: restore the persisted backend token
    (async () => {
      try {
        const next = await fetchCurrentProfile();
        if (mounted.current && next) applyProfile(next);
      } catch (err) {
        console.error("restore session error:", err);
      } finally {
        if (mounted.current) setReady(true);
      }
    })();

    return () => {
      mounted.current = false;
    };
  }, [applyProfile]);

  // === 3. signUp — create account and send verification email ===
  const signUp = useCallback(async (input: { email: string; password: string }) => {
    const email = input.email.trim().toLowerCase();
    if (DEMO_MODE) {
      await sleep(600);
      const { demoCreateAccount } = await import("../services/demoStore");
      await demoCreateAccount(email, input.password);
      setPendingEmail(email);
      return;
    }
    await apiFetch("/auth/signup", {
      method: "POST",
      body: { email, password: input.password },
      auth: false,
    });
    setPendingEmail(email);
  }, []);

  // === 4. resendEmailOtp ===
  const resendEmailOtp = useCallback(async (email: string) => {
    const target = email.trim().toLowerCase();
    if (DEMO_MODE) {
      await sleep(500);
      return;
    }
    await apiFetch("/auth/resend-email-otp", {
      method: "POST",
      body: { email: target },
      auth: false,
    });
  }, []);

  // === 5. verifyEmailOtp — verify 6-digit email OTP and establish session ===
  const verifyEmailOtp = useCallback(
    async (input: { email: string; otp: string }) => {
      const email = input.email.trim().toLowerCase();
      if (DEMO_MODE) {
        if (input.otp !== DEMO_OTP) {
          throw new Error("That code is incorrect. Use 123456 in demo mode.");
        }
        const { demoFindProfileByEmail, demoUpdateProfile, demoSetSession } =
          await import("../services/demoStore");
        const existing = await demoFindProfileByEmail(email);
        if (!existing) throw new Error("Account not found. Please sign up again.");
        const verified = await demoUpdateProfile({ ...existing, email_verified: true });
        await demoSetSession(verified.id);
        setPendingEmail(email);
        applyProfile(verified);
        return {
          needsProfile: verified.name.trim().length === 0 || !verified.onboarding_completed,
        };
      }

      const { token: nextToken, profile } = await apiFetch<{
        token: string;
        profile: Record<string, unknown>;
      }>("/auth/verify-email", {
        method: "POST",
        body: { email, otp: input.otp },
        auth: false,
      });
      await setToken(nextToken);
      const next = mapProfile(profile);
      setPendingEmail(email);
      applyProfile(next);
      return { needsProfile: next.name.trim().length === 0 || !next.onboarding_completed };
    },
    [applyProfile]
  );

  // === 6. signIn — email + password ===
  const signIn = useCallback(
    async (input: { email: string; password: string }) => {
      const email = input.email.trim().toLowerCase();
      if (DEMO_MODE) {
        const { demoSignIn } = await import("../services/demoStore");
        const signedIn = await demoSignIn(email, input.password);
        applyProfile(signedIn);
        return {
          needsProfile: signedIn.name.trim().length === 0 || !signedIn.onboarding_completed,
        };
      }

      const { token: nextToken, profile } = await apiFetch<{
        token: string;
        profile: Record<string, unknown>;
      }>("/auth/login", {
        method: "POST",
        body: { email, password: input.password },
        auth: false,
      });
      await setToken(nextToken);
      const next = mapProfile(profile);
      applyProfile(next);
      return { needsProfile: next.name.trim().length === 0 || !next.onboarding_completed };
    },
    [applyProfile]
  );

  // === 7. requestPasswordReset — email a reset OTP ===
  const requestPasswordReset = useCallback(async (email: string) => {
    const target = email.trim().toLowerCase();
    if (DEMO_MODE) {
      await sleep(500);
      return;
    }
    await apiFetch("/auth/forgot-password", {
      method: "POST",
      body: { email: target },
      auth: false,
    });
  }, []);

  // === 8. resetPassword ===
  const resetPassword = useCallback(
    async (input: { email: string; otp: string; newPassword: string }) => {
      const email = input.email.trim().toLowerCase();
      if (DEMO_MODE) {
        const { demoSetPassword } = await import("../services/demoStore");
        await demoSetPassword(email, input.newPassword);
        return;
      }
      await apiFetch("/auth/reset-password", {
        method: "POST",
        body: { email, otp: input.otp, newPassword: input.newPassword },
        auth: false,
      });
    },
    []
  );

  // === 9. saveProfile — finish onboarding (name + role) ===
  const saveProfile = useCallback(
    async (input: { name: string; role: AccountRole }) => {
      const name = input.name.trim();
      if (name.length < 2) throw new Error("Please enter your full name.");

      if (DEMO_MODE) {
        if (!pendingEmail) throw new Error("Your email is missing. Please start again.");
        const { demoCreateProfile } = await import("../services/demoStore");
        const created = await demoCreateProfile({ name, email: pendingEmail, role: input.role });
        applyProfile(created);
        setPendingEmail(null);
        setNeedsProfile(false);
        return;
      }

      const { token: nextToken, profile } = await apiFetch<{
        token: string;
        profile: Record<string, unknown>;
        message?: string;
      }>("/auth/save-profile", {
        method: "POST",
        body: { name, role: input.role },
      });

      await setToken(nextToken);
      applyProfile(mapProfile(profile));
      setPendingEmail(null);
      setNeedsProfile(false);
    },
    [applyProfile, pendingEmail]
  );

  // === 10. adminLogin — admin email/password sign-in ===
  const adminLogin = useCallback(
    async (email: string, password: string) => {
      if (DEMO_MODE) {
        const { demoSignInAdmin } = await import("../services/demoStore");
        const admin = await demoSignInAdmin(email, password);
        applyProfile(admin);
        setNeedsProfile(false);
        return;
      }

      const { token: nextToken, profile } = await apiFetch<{
        token: string;
        profile: Record<string, unknown>;
        message?: string;
      }>("/auth/admin-login", {
        method: "POST",
        body: { email: email.trim().toLowerCase(), password },
        auth: false,
      });

      await setToken(nextToken);
      const next = mapProfile(profile);
      if (next.role !== "admin") {
        await setToken(null);
        throw new Error("This account is not an admin account.");
      }
      applyProfile(next);
      setNeedsProfile(false);
    },
    [applyProfile]
  );

  // === 11. updateProfile — patch name/role/avatar ===
  const updateProfile = useCallback(
    async (patch: { name?: string; role?: AccountRole; avatar_url?: string | null }) => {
      if (!profile) throw new Error("Please sign in.");

      if (patch.role && !["owner", "broker", "browse"].includes(patch.role)) {
        throw new Error("Invalid account type.");
      }

      if (DEMO_MODE) {
        const { demoUpdateProfile } = await import("../services/demoStore");
        const saved = await demoUpdateProfile({ ...profile, ...patch });
        applyProfile(saved);
        return;
      }

      const { token: nextToken, profile: nextProfile } = await apiFetch<{
        token: string;
        profile: Record<string, unknown>;
        message?: string;
      }>("/auth/update-profile", {
        method: "POST",
        body: patch,
      });

      await setToken(nextToken);
      applyProfile(mapProfile(nextProfile));
    },
    [applyProfile, profile]
  );

  // === 12. signOut — clear session and local state ===
  const signOut = useCallback(async () => {
    if (DEMO_MODE) {
      const { demoSignOut } = await import("../services/demoStore");
      await demoSignOut();
    } else {
      try {
        await apiFetch("/auth/signout", { method: "POST", auth: true });
      } catch {
        // ignore
      }
    }
    await setToken(null);
    setProfile(null);
    setPendingEmail(null);
    setNeedsProfile(false);
  }, []);

  // === 13. resetDemoAccount — reset demo state ===
  const resetDemoAccount = useCallback(async () => {
    if (!DEMO_MODE) return;
    const { demoReset } = await import("../services/demoStore");
    await demoReset();
    setProfile(null);
    setPendingEmail(null);
    setNeedsProfile(false);
  }, []);

  // === 14. Context value memo ===
  const value = useMemo<AuthContextValue>(
    () => ({
      ready,
      profile,
      pendingEmail,
      needsProfile,
      isDemo: DEMO_MODE,
      isAdmin: profile?.role === "admin",
      signUp,
      resendEmailOtp,
      verifyEmailOtp,
      signIn,
      requestPasswordReset,
      resetPassword,
      saveProfile,
      adminLogin,
      updateProfile,
      refreshProfile,
      signOut,
      resetDemoAccount,
    }),
    [
      ready,
      profile,
      pendingEmail,
      needsProfile,
      signUp,
      resendEmailOtp,
      verifyEmailOtp,
      signIn,
      requestPasswordReset,
      resetPassword,
      saveProfile,
      adminLogin,
      updateProfile,
      refreshProfile,
      signOut,
      resetDemoAccount,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// -------------------------------------------------------------------------
// Hook
// -------------------------------------------------------------------------

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}

// -------------------------------------------------------------------------
// Demo credentials (kept for reference)
// -------------------------------------------------------------------------

export const DEMO_CREDENTIALS = {
  email: DEMO_ADMIN_EMAIL,
  password: DEMO_ADMIN_PASSWORD,
};
