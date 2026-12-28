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
import { Lock, Mail, ShieldCheck, Sparkles } from "lucide-react-native";

import { BackButton, PrimaryButton } from "../components/Buttons";
import { BrandMark } from "../components/Brand";
import { TextField } from "../components/Form";
import { colors, radii, spacing } from "../constants/theme";
import type { AuthStackParamList } from "../navigation/types";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

type Props = NativeStackScreenProps<AuthStackParamList, "SignIn">;

export function SignInScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { signIn, isDemo } = useAuth();
  const { showToast } = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignIn = async () => {
    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const result = await signIn({ email: email.trim(), password });
      if (result.needsProfile) navigation.replace("RoleSetup");
    } catch (signInError) {
      const message =
        signInError instanceof Error ? signInError.message : "Could not sign in.";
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
            <Lock size={10} color={colors.success} />
            <Text style={styles.secureText}>Email secured</Text>
          </View>
        </View>

        <Text style={styles.title}>Welcome{`\n`}back</Text>
        <Text style={styles.subtitle}>
          Sign in with your email and password to explore listings or manage your properties.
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
            autoFocus
            returnKeyType="next"
          />
          <TextField
            label="Password"
            placeholder="••••••••"
            secureTextEntry
            autoCapitalize="none"
            autoComplete="password"
            value={password}
            onChangeText={(text) => {
              setPassword(text);
              setError(null);
            }}
            returnKeyType="done"
            onSubmitEditing={handleSignIn}
            error={error}
          />
          <Pressable
            onPress={() => navigation.navigate("ForgotPassword")}
            style={styles.forgotRow}
            accessibilityRole="button"
          >
            <Text style={styles.forgotText}>Forgot password?</Text>
          </Pressable>
        </View>

        {isDemo ? (
          <View style={styles.demoCard}>
            <Sparkles size={16} color={colors.goldDeep} />
            <View style={{ flex: 1 }}>
              <Text style={styles.demoTitle}>Demo mode</Text>
              <Text style={styles.demoBody}>
                Create an account with any email; the demo verification code is always{" "}
                <Text style={styles.bold}>123456</Text>.
              </Text>
            </View>
          </View>
        ) : null}

        <View style={styles.footer}>
          <PrimaryButton
            label="Sign in"
            onPress={handleSignIn}
            loading={loading}
            icon={<Mail size={17} color={colors.white} />}
          />
          <Pressable
            onPress={() => navigation.navigate("SignUp")}
            style={styles.switchRow}
            accessibilityRole="button"
          >
            <Text style={styles.switchMuted}>New to SystIO Land? </Text>
            <Text style={styles.switchLink}>Create an account</Text>
          </Pressable>
          <Text style={styles.terms}>
            By continuing you agree to our Terms of Service and Privacy Policy.
          </Text>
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
  secureText: {
    color: colors.success,
    fontSize: 9.5,
    fontWeight: "800",
    letterSpacing: 0.2,
  },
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
  inputSection: { marginTop: 34, gap: 14 },
  forgotRow: { alignSelf: "flex-end", paddingVertical: 2 },
  forgotText: {
    fontSize: 12,
    color: colors.primary,
    fontWeight: "700",
  },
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
  terms: {
    textAlign: "center",
    fontSize: 9.5,
    color: colors.faint,
    lineHeight: 14,
    paddingHorizontal: 16,
  },
});
