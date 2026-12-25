import type { NavigatorScreenParams } from "@react-navigation/native";

export type EmailOtpPurpose = "email_verification" | "password_reset";

export type AuthStackParamList = {
  Welcome: undefined;
  SignIn: undefined;
  SignUp: undefined;
  EmailOtp: { email: string; purpose: EmailOtpPurpose };
  ForgotPassword: undefined;
  ResetPassword: { email: string; otp: string };
  RoleSetup: undefined;
  AdminLogin: undefined;
};

export type TabParamList = {
  Home: undefined;
  Explore: { city?: string } | undefined;
  Listings: undefined;
  Profile: undefined;
};

export type InfoKind = "help" | "terms" | "privacy" | "about";

export type RootStackParamList = {
  Tabs: NavigatorScreenParams<TabParamList> | undefined;
  PropertyDetail: { id: string };
  ListProperty: { editId?: string } | undefined;
  EditProfile: undefined;
  Favorites: undefined;
  Info: { kind: InfoKind };
};

export type AdminTabParamList = {
  Overview: undefined;
  Approvals: undefined;
  AdminListings: undefined;
  Users: undefined;
};

export type AdminStackParamList = {
  AdminTabs: NavigatorScreenParams<AdminTabParamList> | undefined;
  AdminPropertyDetail: { id: string };
  AdminNotifications: undefined;
};
