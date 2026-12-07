import type { Metadata, Viewport } from "next";
import { Geist_Mono, Manrope } from "next/font/google";
import { AndroidBackHandler } from "@/components/layout/android-back-handler";
import { ThemeColorSync } from "@/components/layout/theme-color-sync";
import { ThemeProvider } from "@/components/layout/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Vault",
    template: "%s · Vault",
  },
  description: "A private, organized home for your documents, credentials, and finances.",
  applicationName: "Vault",
  appleWebApp: { capable: true, title: "Vault", statusBarStyle: "default" },
  formatDetection: { telephone: false, email: false, address: false, date: false },
  icons: { apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f7f8" },
    { media: "(prefers-color-scheme: dark)", color: "#0d0e11" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${manrope.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <ThemeColorSync />
          <AndroidBackHandler />
          {children}
          <Toaster position="bottom-right" mobileOffset={{ bottom: "var(--toast-mobile-bottom, 16px)" }} />
        </ThemeProvider>
      </body>
    </html>
  );
}
