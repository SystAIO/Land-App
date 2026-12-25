import React, { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Mail, ShieldCheck, Sparkles, UserPlus } from "lucide-react-native";

import { BackButton, PrimaryButton } from "../components/Buttons";
import { BrandMark } from "../components/Brand";
import { TextField } from "../components/Form";
import { colors, radii, spacing } from "../constants/theme";
import type { AuthStackParamList } from "../navigation/types";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

type Props = NativeStackScreenProps<AuthStackParamList, "SignUp">;

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function SignUpScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { signUp, isDemo } = useAuth();
  const { showToast } = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignUp = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_RE.test(cleanEmail)) {
      setError("Enter a valid email address.");
      return;
    }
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
      await signUp({ email: cleanEmail, password });
      navigation.navigate("EmailOtp", { email: cleanEmail, purpose: "email_verification" });
    } catch (signUpError) {
      const message =
        signUpError instanceof Error ? signUpError.message : "Could not create your account.";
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
        <View style={styles.brandRow}>
          <BrandMark size={44} />
          <View style={styles.securePill}>
            <ShieldCheck size={10} color={colors.success} />
            <Text style={styles.secureText}>Email verification</Text>
          </View>
        </View>

        <Text style={styles.title}>Create your{`\n`}account</Text>
        <Text style={styles.subtitle}>
          We’ll email you a 6-digit code to verify your address. Then choose how you want to use
          SystIO Land.
        </Text>

        <View style={styles.inputSection}>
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
            returnKeyType="next"
          />
          <TextField
            label="Password"
            placeholder="At least 8 characters"
            secureTextEntry
            autoCapitalize="none"
            autoComplete="new-password"
            value={password}
            onChangeText={(text) => {
              setPassword(text);
              setError(null);
            }}
            returnKeyType="next"
          />
          <TextField
            label="Confirm password"
            placeholder="Repeat your password"
            secureTextEntry
            autoCapitalize="none"
            autoComplete="new-password"
            value={confirm}
            onChangeText={(text) => {
              setConfirm(text);
              setError(null);
            }}
            returnKeyType="done"
            onSubmitEditing={handleSignUp}
          />
        </View>

        {isDemo ? (
          <View style={styles.demoCard}>
            <Sparkles size={16} color={colors.goldDeep} />
            <View style={{ flex: 1 }}>
              <Text style={styles.demoTitle}>Demo mode</Text>
              <Text style={styles.demoBody}>
                No real email is sent. Use <Text style={styles.bold}>123456</Text> on the next
                screen.
              </Text>
            </View>
          </View>
        ) : null}

        <View style={styles.footer}>
          <PrimaryButton
            label="Create account"
            onPress={handleSignUp}
            loading={loading}
            icon={<UserPlus size={17} color={colors.white} />}
          />
          <Pressable
            onPress={() => navigation.navigate("SignIn")}
            style={styles.switchRow}
            accessibilityRole="button"
          >
            <Text style={styles.switchMuted}>Already have an account? </Text>
            <Text style={styles.switchLink}>Sign in</Text>
          </Pressable>
          <View style={styles.mailNote}>
            <Mail size={12} color={colors.muted} />
            <Text style={styles.mailNoteText}>A verification code will be sent to your inbox.</Text>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.white },
  content: { flexGrow: 1, paddingHorizontal: spacing.xl },
  brandRow: {
    marginTop: 26,
    marginBottom: 30,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  securePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.successSoft,
    borderRadius: radii.pill,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  secureText: { color: colors.success, fontSize: 9.5, fontWeight: "800" },
  title: {
    fontSize: 34,
    lineHeight: 39,
    fontWeight: "900",
    color: colors.ink,
    letterSpacing: -1.3,
  },
  subtitle: {
    fontSize: 13.5,
    lineHeight: 20,
    color: colors.muted,
    marginTop: 10,
    maxWidth: 360,
  },
  inputSection: { marginTop: 32, gap: 14 },
  demoCard: {
    flexDirection: "row",
    gap: 10,
    padding: 13,
    borderRadius: radii.md,
    backgroundColor: colors.goldSoft,
    borderWidth: 1,
    borderColor: "#F1DDA9",
    marginTop: 22,
  },
  demoTitle: { fontSize: 11.5, fontWeight: "900", color: colors.goldDeep },
  demoBody: { fontSize: 11, lineHeight: 16, color: "#7A5A12", marginTop: 2 },
  bold: { fontWeight: "900" },
  footer: { marginTop: "auto", paddingTop: 32, gap: 12 },
  switchRow: { flexDirection: "row", justifyContent: "center", paddingVertical: 4 },
  switchMuted: { fontSize: 12.5, color: colors.muted, fontWeight: "600" },
  switchLink: { fontSize: 12.5, color: colors.primary, fontWeight: "800" },
  mailNote: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5 },
  mailNoteText: { fontSize: 10, color: colors.faint, fontWeight: "600" },
});
