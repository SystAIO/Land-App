import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { useAuth } from "./AuthContext";
import type { AdminData, AdminStats, Profile, Property, PropertyStatus } from "../types";
import {
  adminBlockUser,
  adminDeleteProperty,
  adminRemoveUser,
  adminSetPropertyStatus,
  adminToggleFeatured,
  fetchAdminData,
} from "../services/api";

export type AdminNotification = {
  id: string;
  kind: "pending" | "updated";
  title: string;
  body: string;
  createdAt: string;
  propertyId: string;
};

type AdminContextValue = {
  data: AdminData;
  stats: AdminStats;
  pending: Property[];
  notifications: AdminNotification[];
  unreadCount: number;
  seenIds: string[];
  markRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  setStatus: (
    propertyId: string,
    status: Extract<PropertyStatus, "approved" | "declined" | "pending">,
    note?: string
  ) => Promise<void>;
  toggleFeatured: (propertyId: string, featured: boolean) => Promise<void>;
  removeProperty: (propertyId: string) => Promise<void>;
  blockUser: (userId: string, blocked: boolean, reason?: string) => Promise<void>;
  removeUser: (userId: string) => Promise<void>;
  profileById: (id: string) => Profile | undefined;
};

const EMPTY: AdminData = { properties: [], profiles: [], payments: [] };
const SEEN_KEY = "systio.admin.seen-notifications.v1";

const AdminContext = createContext<AdminContextValue | null>(null);

export function AdminProvider({ children }: { children: React.ReactNode }) {
  const { profile, refreshProfile } = useAuth();
  const [data, setData] = useState<AdminData>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [seen, setSeen] = useState<string[]>([]);

  useEffect(() => {
    AsyncStorage.getItem(SEEN_KEY)
      .then((raw) => {
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) setSeen(parsed.map(String));
        }
      })
      .catch(() => setSeen([]));
  }, []);

  const persistSeen = useCallback(async (next: string[]) => {
    setSeen(next);
    await AsyncStorage.setItem(SEEN_KEY, JSON.stringify(next));
  }, []);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true);
      setError(null);
      try {
        const next = await fetchAdminData();
        setData(next);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "Could not load admin data.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    []
  );

  useEffect(() => {
    if (profile?.role === "admin") load();
  }, [load, profile?.role]);

  const refresh = useCallback(async () => {
    await load(true);
  }, [load]);

  const setStatus = useCallback(
    async (
      propertyId: string,
      status: Extract<PropertyStatus, "approved" | "declined" | "pending">,
      note?: string
    ) => {
      await adminSetPropertyStatus(propertyId, status, note);
      setData((current) => ({
        ...current,
        properties: current.properties.map((property) =>
          property.id === propertyId
            ? {
                ...property,
                status,
                admin_note: status === "declined" ? note ?? null : null,
              }
            : property
        ),
      }));
      await refresh();
      await refreshProfile();
    },
    [refresh, refreshProfile]
  );

  const toggleFeatured = useCallback(
    async (propertyId: string, featured: boolean) => {
      await adminToggleFeatured(propertyId, featured);
      setData((current) => ({
        ...current,
        properties: current.properties.map((property) =>
          property.id === propertyId ? { ...property, is_featured: featured } : property
        ),
      }));
    },
    []
  );

  const removeProperty = useCallback(
    async (propertyId: string) => {
      await adminDeleteProperty(propertyId);
      setData((current) => ({
        ...current,
        properties: current.properties.filter((property) => property.id !== propertyId),
      }));
    },
    []
  );

  const blockUser = useCallback(
    async (userId: string, blocked: boolean, reason?: string) => {
      await adminBlockUser(userId, blocked, reason);
      setData((current) => ({
        ...current,
        profiles: current.profiles.map((profile) =>
          profile.id === userId
            ? {
                ...profile,
                is_blocked: blocked,
                blocked_reason: blocked ? reason ?? null : null,
              }
            : profile
        ),
      }));
      await refresh();
    },
    [refresh]
  );

  const removeUser = useCallback(
    async (userId: string) => {
      await adminRemoveUser(userId);
      setData((current) => ({
        ...current,
        profiles: current.profiles.filter((profile) => profile.id !== userId),
        properties: current.properties.filter((property) => property.owner_id !== userId),
      }));
      await refresh();
    },
    [refresh]
  );

  const stats = useMemo<AdminStats>(() => {
    const approved = data.properties.filter((property) => property.status === "approved").length;
    const pending = data.properties.filter((property) => property.status === "pending").length;
    const declined = data.properties.filter((property) => property.status === "declined").length;
    const owners = data.profiles.filter((entry) => entry.role === "owner").length;
    const brokers = data.profiles.filter((entry) => entry.role === "broker").length;
    const browsers = data.profiles.filter((entry) => entry.role === "browse").length;
    const paid = data.payments.filter((payment) => payment.status === "paid");
    return {
      totalListings: data.properties.length,
      pending,
      approved,
      declined,
      totalUsers: owners + brokers + browsers,
      owners,
      brokers,
      browsers,
      revenue: paid.reduce((sum, payment) => sum + payment.amount, 0) / 100,
      paidListings: paid.filter((payment) => payment.kind === "listing_fee").length,
      freeListings: paid.filter((payment) => payment.kind === "free_listing").length,
    };
  }, [data]);

  const pending = useMemo(
    () =>
      data.properties
        .filter((property) => property.status === "pending")
        .sort((a, b) => +new Date(a.created_at) - +new Date(b.created_at)),
    [data.properties]
  );

  const notifications = useMemo<AdminNotification[]>(
    () =>
      data.properties
        .filter((property) => property.status === "pending")
        .map((property) => {
          const updated = property.updated_at
            ? new Date(property.updated_at).getTime() > new Date(property.created_at).getTime() + 1000
            : false;
          return {
            id: `${updated ? "updated" : "pending"}-${property.id}`,
            kind: updated ? ("updated" as const) : ("pending" as const),
            title: updated ? "Seller edited a listing — needs re-approval" : "New listing awaiting review",
            body: `${property.title} · ${property.owner_name}`,
            createdAt: property.updated_at ?? property.created_at,
            propertyId: property.id,
          };
        })
        .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)),
    [data.properties]
  );

  const unreadCount = notifications.filter((item) => !seen.includes(item.id)).length;

  const markRead = useCallback(
    async (id: string) => {
      await persistSeen(Array.from(new Set([...seen, id])));
    },
    [persistSeen, seen]
  );

  const markAllRead = useCallback(async () => {
    await persistSeen(notifications.map((item) => item.id));
  }, [notifications, persistSeen]);

  const profileById = useCallback(
    (id: string) => data.profiles.find((entry) => entry.id === id),
    [data.profiles]
  );

  const value = useMemo<AdminContextValue>(
    () => ({
      data,
      stats,
      pending,
      notifications,
      unreadCount,
      seenIds: seen,
      markRead,
      markAllRead,
      loading,
      refreshing,
      error,
      refresh,
      setStatus,
      toggleFeatured,
      removeProperty,
      blockUser,
      removeUser,
      profileById,
    }),
    [
      data,
      stats,
      pending,
      notifications,
      unreadCount,
      seen,
      markRead,
      markAllRead,
      loading,
      refreshing,
      error,
      refresh,
      setStatus,
      toggleFeatured,
      removeProperty,
      blockUser,
      removeUser,
      profileById,
    ]
  );

  return <AdminContext.Provider value={value}>{children}</AdminContext.Provider>;
}

export function useAdmin(): AdminContextValue {
  const context = useContext(AdminContext);
  if (!context) throw new Error("useAdmin must be used inside AdminProvider");
  return context;
}
