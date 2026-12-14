import type { CapacitorConfig } from "@capacitor/cli";

const appUrl = new URL(process.env.VAULT_APP_URL ?? "https://romevault.vercel.app");
if (appUrl.protocol !== "https:") throw new Error("VAULT_APP_URL must be an https URL.");

const config: CapacitorConfig = {
  appId: "com.vault.personal",
  appName: "Vault",
  webDir: "native-shell",
  loggingBehavior: "none",
  server: {
    url: appUrl.origin,
    errorPath: "index.html",
  },
  android: {
    allowMixedContent: false,
    webContentsDebuggingEnabled: false,
    backgroundColor: "#0b0d12",
  },
  plugins: {
    LocalNotifications: {
      smallIcon: "ic_stat_vault",
      iconColor: "#2b3a67",
    },
  },
};

export default config;
