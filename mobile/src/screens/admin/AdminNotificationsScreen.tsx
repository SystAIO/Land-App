import React from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Bell, CheckCheck, ChevronRight, Clock, Sparkles } from "lucide-react-native";

import { AdminPill, AdminSectionHeader, AdminShell } from "../../components/admin/AdminUI";
import { EmptyState } from "../../components/EmptyState";
import { colors, radii, shadow, spacing } from "../../constants/theme";
import { useAdmin } from "../../context/AdminContext";
import type { AdminStackParamList } from "../../navigation/types";
import { timeAgo } from "../../utils/format";

type Props = NativeStackScreenProps<AdminStackParamList, "AdminNotifications">;

export function AdminNotificationsScreen({ navigation }: Props) {
  const { notifications, unreadCount, seenIds, markRead, markAllRead, refreshing, refresh, error } =
    useAdmin();

  return (
    <AdminShell
      title="Notifications"
      subtitle="Real activity from the review queue, generated from live listing data."
      right={
        unreadCount > 0 ? (
          <Pressable
            onPress={() => void markAllRead()}
            style={styles.markAll}
            accessibilityRole="button"
            accessibilityLabel="Mark all notifications read"
          >
            <CheckCheck size={14} color={colors.white} />
            <Text style={styles.markAllText}>Mark all read</Text>
          </Pressable>
        ) : null
      }
    >
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
        <View style={styles.summary}>
          <View style={styles.summaryIcon}>
            <Bell size={20} color={colors.goldDeep} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.summaryTitle}>
              {unreadCount ? `${unreadCount} unread` : "You’re all caught up"}
            </Text>
            <Text style={styles.summarySub}>
              {notifications.length} item{notifications.length === 1 ? "" : "s"} in the review queue
            </Text>
          </View>
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        {notifications.length ? (
          <>
            <AdminSectionHeader title="Review queue" sub="Newest activity first." />
            <View style={styles.list}>
              {notifications.map((item) => (
                <Pressable
                  key={item.id}
                  onPress={() => {
                    void markRead(item.id);
                    navigation.navigate("AdminPropertyDetail", { id: item.propertyId });
                  }}
                  style={({ pressed }) => [
                    styles.row,
                    !seenIds.includes(item.id) && styles.rowUnread,
                    pressed && { opacity: 0.85 },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={item.title}
                >
                  <View style={styles.rowIcon}>
                    {item.kind === "updated" ? (
                      <Sparkles size={15} color={colors.primary} />
                    ) : (
                      <Clock size={15} color={colors.goldDeep} />
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle}>{item.title}</Text>
                    <Text style={styles.rowBody} numberOfLines={2}>
                      {item.body}
                    </Text>
                    <Text style={styles.rowTime}>{timeAgo(item.createdAt)}</Text>
                  </View>
                  <AdminPill label={item.kind === "updated" ? "EDITED" : "NEW"} tone="gold" />
                  <ChevronRight size={14} color={colors.faint} />
                </Pressable>
              ))}
            </View>
          </>
        ) : (
          <EmptyState
            icon={<Bell size={28} color={colors.primary} />}
            title="No pending reviews"
            body="Seller submissions and re-submissions will appear here as soon as they arrive."
          />
        )}

        <Text style={styles.footer}>
          Notifications are derived from your admin data. They do not use push services.
        </Text>
      </ScrollView>
    </AdminShell>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: spacing.lg,
    paddingTop: 14,
    paddingBottom: 36,
  },
  markAll: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(255,255,255,0.12)",
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  markAllText: {
    fontSize: 9,
    fontWeight: "800",
    color: colors.white,
  },
  summary: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    backgroundColor: colors.goldSoft,
    borderRadius: radii.lg,
    padding: 13,
  },
  summaryIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  summaryTitle: {
    fontSize: 14,
    fontWeight: "900",
    color: colors.ink,
  },
  summarySub: {
    fontSize: 9.5,
    color: colors.muted,
    marginTop: 2,
  },
  error: {
    marginTop: 12,
    color: colors.danger,
    fontSize: 10.5,
    fontWeight: "600",
  },
  list: {
    gap: 8,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.lineSoft,
    padding: 11,
    ...shadow.soft,
  },
  rowUnread: {
    borderColor: colors.gold,
    backgroundColor: "#FFFDF8",
  },
  rowIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.canvas,
    alignItems: "center",
    justifyContent: "center",
  },
  rowTitle: {
    fontSize: 10.5,
    fontWeight: "900",
    color: colors.ink,
  },
  rowBody: {
    fontSize: 9,
    color: colors.muted,
    marginTop: 2,
  },
  rowTime: {
    fontSize: 8,
    color: colors.faint,
    marginTop: 2,
  },
  footer: {
    fontSize: 9,
    color: colors.faint,
    textAlign: "center",
    marginTop: spacing.xl,
  },
});
