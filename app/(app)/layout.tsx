import { VaultProvider } from "@/lib/vault-store";
import { VaultGate } from "@/components/lock/vault-gate";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { BottomTabBar } from "@/components/layout/bottom-tab-bar";
import { RouteFocus } from "@/components/layout/route-focus";
import { TopBar } from "@/components/layout/top-bar";
import { VaultContent } from "@/components/layout/vault-content";
import { SmsSyncProvider } from "@/components/money/sms-sync-provider";
import { ShareInboxSync } from "@/components/notes/share-inbox-sync";
import { OfflineCopySync } from "@/components/offline/offline-copy-sync";
import { PwaController } from "@/components/offline/pwa-controller";
import { OtaController } from "@/components/ota/ota-controller";
import { ImportantDateNotifications } from "@/components/important-dates/important-date-notifications";
import { ReminderSync } from "@/components/reminders/reminder-sync";
import { WidgetSync } from "@/components/widgets/widget-sync";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <PwaController />
      <OtaController />
      <VaultGate>
        <VaultProvider>
          <OfflineCopySync />
          <ReminderSync />
          <WidgetSync />
          <ShareInboxSync />
          <ImportantDateNotifications />
          <RouteFocus />
          <a
            href="#main-content"
            className="sr-only z-50 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground outline-none focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            Skip to content
          </a>
          <div className="flex min-h-dvh flex-1">
            <AppSidebar />
            <div className="flex min-w-0 flex-1 flex-col">
              <TopBar />
              <main id="main-content" tabIndex={-1} className="mx-auto outline-none w-full max-w-7xl flex-1 px-4 pt-4 pb-[calc(7rem+env(safe-area-inset-bottom))] md:px-6 md:pt-5 md:pb-12 lg:px-8">
                <SmsSyncProvider>
                  <VaultContent>{children}</VaultContent>
                </SmsSyncProvider>
              </main>
            </div>
            <BottomTabBar />
          </div>
        </VaultProvider>
      </VaultGate>
    </>
  );
}
