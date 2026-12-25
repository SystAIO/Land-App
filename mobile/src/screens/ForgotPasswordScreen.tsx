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
import { KeyRound, Mail, ShieldCheck } from "lucide-react-native";

import { BackButton, PrimaryButton } from "../components/Buttons";
import { TextField } from "../components/Form";
import { colors, radii, spacing } from "../constants/theme";
import type { AuthStackParamList } from "../navigation/types";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

type Props = NativeStackScreenProps<AuthStackParamList, "ForgotPassword">;

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function ForgotPasswordScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { requestPasswordReset } = useAuth();
  const { showToast } = useToast();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_RE.test(cleanEmail)) {
      setError("Enter a valid email address.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await requestPasswordReset(cleanEmail);
      navigation.navigate("EmailOtp", { email: cleanEmail, purpose: "password_reset" });
    } catch (resetError) {
      const message =
        resetError instanceof Error ? resetError.message : "Could not send the reset code.";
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
        <Text style={styles.title}>Forgot your{`\n`}password?</Text>
        <Text style={styles.subtitle}>
          Enter the email address on your account. We’ll send you a 6-digit code to set a new
          password.
        </Text>

        <View style={styles.form}>
          <TextField
            label="Email address"
            placeholder="you@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            value={email}
            onChangeText={(text) => {
              setEmail(text);
              setError(null);
            }}
            error={error}
            autoFocus
            returnKeyType="done"
            onSubmitEditing={handleSubmit}
          />
        </View>

        <View style={styles.helperRow}>
          <ShieldCheck size={13} color={colors.success} />
          <Text style={styles.helperText}>
            If no account matches this email, no message is sent.
          </Text>
        </View>

        <View style={styles.footer}>
          <PrimaryButton
            label="Send reset code"
            onPress={handleSubmit}
            loading={loading}
            icon={<Mail size={17} color={colors.white} />}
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
  form: { marginTop: 32, gap: 14 },
  helperRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 16 },
  helperText: { flex: 1, fontSize: 10.5, color: colors.muted, lineHeight: 15 },
  footer: { marginTop: "auto", paddingTop: 32 },
});
