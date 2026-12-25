import AsyncStorage from "@react-native-async-storage/async-storage";

import { CITIES, normalizeCityKey, type CityEntry } from "../constants/catalog";
import { SEED_OWNER_PROFILES, SEED_PAYMENTS, SEED_PROPERTIES } from "../data/demoData";
import type { AccountRole, Payment, Profile, Property, UserRole } from "../types";
import { DEMO_ADMIN_EMAIL, DEMO_ADMIN_PASSWORD } from "../lib/env";

const KEYS = {
  properties: "systio.demo.properties.v1",
  accounts: "systio.demo.accounts.v1",
  payments: "systio.demo.payments.v1",
  favorites: "systio.demo.favorites.v1",
  session: "systio.demo.session.v1",
  pendingPhone: "systio.demo.pending-phone.v1",
  pendingEmail: "systio.demo.pending-email.v1",
  passwords: "systio.demo.passwords.v1",
  adminSession: "systio.demo.admin-session.v1",
  roles: "systio.demo.roles.v1",
  cities: "systio.demo.cities.v1",
  blocks: "systio.demo.blocks.v1",
  removed: "systio.demo.removed.v1",
} as const;

export const DEMO_ADMIN_PROFILE: Profile = {
  id: "demo-admin",
  phone: null,
  email: DEMO_ADMIN_EMAIL,
  name: "SystIO Admin",
  role: "admin",
  avatar_url: null,
  free_listing_used: true,
  created_at: new Date("2025-01-01T00:00:00.000Z").toISOString(),
};

let seedPromise: Promise<void> | null = null;

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function writeJson(key: string, value: unknown): Promise<void> {
  await AsyncStorage.setItem(key, JSON.stringify(value));
}

export async function ensureDemoSeed(): Promise<void> {
  if (!seedPromise) {
    seedPromise = (async () => {
      const [properties, payments, favorites] = await Promise.all([
        AsyncStorage.getItem(KEYS.properties),
        AsyncStorage.getItem(KEYS.payments),
        AsyncStorage.getItem(KEYS.favorites),
      ]);
      const writes: Promise<void>[] = [];
      if (!properties) writes.push(writeJson(KEYS.properties, SEED_PROPERTIES));
      if (!payments) writes.push(writeJson(KEYS.payments, SEED_PAYMENTS));
      if (!favorites) writes.push(writeJson(KEYS.favorites, []));
      await Promise.all(writes);
    })();
  }
  return seedPromise;
}

export async function demoGetProperties(): Promise<Property[]> {
  await ensureDemoSeed();
  return readJson<Property[]>(KEYS.properties, SEED_PROPERTIES);
}

export async function demoSetProperties(properties: Property[]): Promise<void> {
  await writeJson(KEYS.properties, properties);
}

export async function demoGetPayments(): Promise<Payment[]> {
  await ensureDemoSeed();
  return readJson<Payment[]>(KEYS.payments, SEED_PAYMENTS);
}

export async function demoSetPayments(payments: Payment[]): Promise<void> {
  await writeJson(KEYS.payments, payments);
}

export async function demoGetFavorites(): Promise<string[]> {
  await ensureDemoSeed();
  return readJson<string[]>(KEYS.favorites, []);
}

export async function demoSetFavorites(ids: string[]): Promise<void> {
  await writeJson(KEYS.favorites, ids);
}

async function demoGetAccounts(): Promise<Profile[]> {
  return readJson<Profile[]>(KEYS.accounts, []);
}

async function demoSetAccounts(accounts: Profile[]): Promise<void> {
  await writeJson(KEYS.accounts, accounts);
}

/** Seed owners + real demo accounts, de-duplicated by id. */
export async function demoGetAllProfiles(): Promise<Profile[]> {
  const accounts = await demoGetAccounts();
  const overrides = await readJson<Record<string, UserRole>>(KEYS.roles, {});
  const blocks = await readJson<Record<string, { blocked: boolean; reason?: string }>>(
    KEYS.blocks,
    {}
  );
  const removed = await readJson<string[]>(KEYS.removed, []);
  const seen = new Set<string>();
  return [...SEED_OWNER_PROFILES, ...accounts]
    .filter((profile) => !removed.includes(profile.id))
    .map((profile) => ({
      ...profile,
      ...(overrides[profile.id] ? { role: overrides[profile.id] } : {}),
      ...(blocks[profile.id]
        ? {
            is_blocked: blocks[profile.id].blocked,
            blocked_reason: blocks[profile.id].reason ?? null,
          }
        : {}),
    }))
    .filter((profile) => {
      if (seen.has(profile.id)) return false;
      seen.add(profile.id);
      return true;
    });
}

/** Built-in cities plus any approved-listing cities created in demo mode. */
export async function demoGetCities(): Promise<CityEntry[]> {
  const custom = await readJson<CityEntry[]>(KEYS.cities, []);
  const merged = [...CITIES, ...custom];
  const seen = new Set<string>();
  return merged.filter((entry) => {
    const key = normalizeCityKey(entry.city);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Adds a city after admin approval, de-duplicated by normalised name. */
export async function demoAddCity(entry: CityEntry): Promise<void> {
  const custom = await readJson<CityEntry[]>(KEYS.cities, []);
  const key = normalizeCityKey(entry.city);
  if (!key || CITIES.some((city) => normalizeCityKey(city.city) === key)) return;
  if (custom.some((city) => normalizeCityKey(city.city) === key)) return;
  await writeJson(KEYS.cities, [...custom, entry]);
}

/** Demo-mode role changes (admin console) persist as an override map. */
export async function demoSetUserRole(userId: string, role: UserRole): Promise<void> {
  const overrides = await readJson<Record<string, UserRole>>(KEYS.roles, {});
  overrides[userId] = role;
  await writeJson(KEYS.roles, overrides);
}

export async function demoSetUserBlocked(
  userId: string,
  blocked: boolean,
  reason?: string
): Promise<void> {
  const blocks = await readJson<Record<string, { blocked: boolean; reason?: string }>>(
    KEYS.blocks,
    {}
  );
  if (blocked) blocks[userId] = { blocked: true, reason };
  else delete blocks[userId];
  await writeJson(KEYS.blocks, blocks);
}

export async function demoRemoveUser(userId: string): Promise<void> {
  const accounts = await demoGetAccounts();
  await demoSetAccounts(accounts.filter((profile) => profile.id !== userId));
  const removed = await readJson<string[]>(KEYS.removed, []);
  await writeJson(KEYS.removed, [...new Set([...removed, userId])]);
  const properties = await demoGetProperties();
  await demoSetProperties(properties.filter((property) => property.owner_id !== userId));
}

export async function demoGetCurrentProfile(): Promise<Profile | null> {
  const isAdmin = await AsyncStorage.getItem(KEYS.adminSession);
  if (isAdmin === "true") return DEMO_ADMIN_PROFILE;

  const sessionId = await AsyncStorage.getItem(KEYS.session);
  if (!sessionId) return null;
  const accounts = await demoGetAccounts();
  const blocks = await readJson<Record<string, { blocked: boolean }>>(KEYS.blocks, {});
  const profile = accounts.find((entry) => entry.id === sessionId) ?? null;
  if (!profile || blocks[profile.id]?.blocked) return null;
  return profile;
}

export async function demoFindProfileByPhone(phone: string): Promise<Profile | null> {
  const accounts = await demoGetAccounts();
  return accounts.find((profile) => profile.phone === phone) ?? null;
}

export async function demoFindProfileByEmail(email: string): Promise<Profile | null> {
  const accounts = await demoGetAccounts();
  const target = email.trim().toLowerCase();
  return accounts.find((profile) => (profile.email ?? "").toLowerCase() === target) ?? null;
}

async function demoGetPasswords(): Promise<Record<string, string>> {
  return readJson<Record<string, string>>(KEYS.passwords, {});
}

export async function demoCreateAccount(email: string, password: string): Promise<Profile> {
  const target = email.trim().toLowerCase();
  const existing = await demoFindProfileByEmail(target);
  if (existing) throw new Error("An account with this email already exists.");

  const accounts = await demoGetAccounts();
  const profile: Profile = {
    id: `demo-user-${Date.now()}-${Math.floor(Math.random() * 9999)}`,
    phone: null,
    email: target,
    name: "",
    role: "owner",
    avatar_url: null,
    free_listing_used: false,
    created_at: new Date().toISOString(),
    onboarding_completed: false,
    phone_verified: false,
    email_verified: false,
  };
  await demoSetAccounts([...accounts, profile]);
  const passwords = await demoGetPasswords();
  passwords[target] = password;
  await writeJson(KEYS.passwords, passwords);
  await AsyncStorage.setItem(KEYS.pendingEmail, target);
  return profile;
}

export async function demoSignIn(email: string, password: string): Promise<Profile> {
  const target = email.trim().toLowerCase();
  if (target === DEMO_ADMIN_EMAIL.toLowerCase() && password === DEMO_ADMIN_PASSWORD) {
    return demoSignInAdmin(DEMO_ADMIN_EMAIL, DEMO_ADMIN_PASSWORD);
  }
  const profile = await demoFindProfileByEmail(target);
  const passwords = await demoGetPasswords();
  if (!profile || !profile.email_verified || passwords[target] !== password) {
    throw new Error("Invalid email or password.");
  }
  await AsyncStorage.removeItem(KEYS.adminSession);
  await AsyncStorage.setItem(KEYS.session, profile.id);
  return profile;
}

export async function demoSetPassword(email: string, password: string): Promise<void> {
  const target = email.trim().toLowerCase();
  const passwords = await demoGetPasswords();
  passwords[target] = password;
  await writeJson(KEYS.passwords, passwords);
}

export async function demoCreateProfile(input: {
  name: string;
  email: string;
  role: AccountRole;
}): Promise<Profile> {
  const target = input.email.trim().toLowerCase();
  const existing = await demoFindProfileByEmail(target);
  if (existing) {
    const updated: Profile = {
      ...existing,
      name: input.name.trim(),
      role: input.role,
      email_verified: true,
      onboarding_completed: true,
    };
    await demoUpdateProfile(updated);
    await AsyncStorage.setItem(KEYS.session, updated.id);
    await AsyncStorage.removeItem(KEYS.pendingEmail);
    return updated;
  }

  const accounts = await demoGetAccounts();
  const profile: Profile = {
    id: `demo-user-${Date.now()}-${Math.floor(Math.random() * 9999)}`,
    phone: null,
    email: target,
    name: input.name.trim(),
    role: input.role,
    avatar_url: null,
    free_listing_used: false,
    created_at: new Date().toISOString(),
    email_verified: true,
    onboarding_completed: true,
  };
  await demoSetAccounts([...accounts, profile]);
  await AsyncStorage.setItem(KEYS.session, profile.id);
  await AsyncStorage.removeItem(KEYS.pendingEmail);
  return profile;
}

export async function demoUpdateProfile(profile: Profile): Promise<Profile> {
  const accounts = await demoGetAccounts();
  const next = accounts.map((entry) => (entry.id === profile.id ? profile : entry));
  await demoSetAccounts(next);
  return profile;
}

export async function demoSetSession(profileId: string | null): Promise<void> {
  if (profileId) await AsyncStorage.setItem(KEYS.session, profileId);
  else await AsyncStorage.removeItem(KEYS.session);
}

export async function demoSetPendingPhone(phone: string | null): Promise<void> {
  if (phone) await AsyncStorage.setItem(KEYS.pendingPhone, phone);
  else await AsyncStorage.removeItem(KEYS.pendingPhone);
}

export async function demoSetPendingEmail(email: string | null): Promise<void> {
  if (email) await AsyncStorage.setItem(KEYS.pendingEmail, email);
  else await AsyncStorage.removeItem(KEYS.pendingEmail);
}

export async function demoGetPendingPhone(): Promise<string | null> {
  return AsyncStorage.getItem(KEYS.pendingPhone);
}

export async function demoSignInAdmin(email: string, password: string): Promise<Profile> {
  if (
    email.trim().toLowerCase() !== DEMO_ADMIN_EMAIL ||
    password !== DEMO_ADMIN_PASSWORD
  ) {
    throw new Error("Incorrect admin email or password.");
  }
  await AsyncStorage.setItem(KEYS.adminSession, "true");
  return DEMO_ADMIN_PROFILE;
}

export async function demoSignOut(): Promise<void> {
  await AsyncStorage.multiRemove([
    KEYS.session,
    KEYS.adminSession,
    KEYS.pendingPhone,
    KEYS.pendingEmail,
  ]);
}

export async function demoReset(): Promise<void> {
  seedPromise = null;
  await AsyncStorage.multiRemove(Object.values(KEYS));
}
