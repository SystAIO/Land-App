import React, { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { KeyRound, Lock } from "lucide-react-native";

import { BackButton, PrimaryButton } from "../components/Buttons";
import { TextField } from "../components/Form";
import { colors, radii, spacing } from "../constants/theme";
import type { AuthStackParamList } from "../navigation/types";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

type Props = NativeStackScreenProps<AuthStackParamList, "ResetPassword">;

export function ResetPasswordScreen({ navigation, route }: Props) {
  const insets = useSafeAreaInsets();
  const { email, otp } = route.params;
  const { resetPassword } = useAuth();
  const { showToast } = useToast();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleReset = async () => {
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await resetPassword({ email, otp, newPassword: password });
      showToast("Password updated. Please sign in.", "success");
      navigation.navigate("SignIn");
    } catch (resetError) {
      const message =
        resetError instanceof Error ? resetError.message : "Could not reset your password.";
      setError(message);
      showToast(message, "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 10, paddingBottom: insets.bottom + 24 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <BackButton onPress={() => navigation.goBack()} />
        <View style={styles.iconCircle}>
          <KeyRound size={26} color={colors.primary} strokeWidth={2} />
        </View>
        <Text style={styles.title}>Choose a new{`\n`}password</Text>
        <Text style={styles.subtitle}>
          Your identity for <Text style={styles.email}>{email}</Text> is confirmed. Set a new
          password of at least 8 characters.
        </Text>

        <View style={styles.form}>
          <TextField
            label="New password"
            placeholder="At least 8 characters"
            secureTextEntry
            autoCapitalize="none"
            autoComplete="new-password"
            value={password}
            onChangeText={(text) => {
              setPassword(text);
              setError(null);
            }}
            autoFocus
            returnKeyType="next"
          />
          <TextField
            label="Confirm new password"
            placeholder="Repeat your password"
            secureTextEntry
            autoCapitalize="none"
            autoComplete="new-password"
            value={confirm}
            onChangeText={(text) => {
              setConfirm(text);
              setError(null);
            }}
            error={error}
            returnKeyType="done"
            onSubmitEditing={handleReset}
          />
        </View>

        <View style={styles.footer}>
          <PrimaryButton
            label="Update password"
            onPress={handleReset}
            loading={loading}
            icon={<Lock size={16} color={colors.white} />}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.white },
  content: { flexGrow: 1, paddingHorizontal: spacing.xl },
  iconCircle: {
    width: 58,
    height: 58,
    borderRadius: radii.pill,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 34,
  },
  title: {
    fontSize: 32,
    fontWeight: "900",
    color: colors.ink,
    letterSpacing: -1.2,
    marginTop: 20,
  },
  subtitle: { fontSize: 13.5, lineHeight: 20, color: colors.muted, marginTop: 9 },
  email: { color: colors.ink, fontWeight: "800" },
  form: { marginTop: 32, gap: 14 },
  footer: { marginTop: "auto", paddingTop: 32 },
});
