import { allNavItems } from "@/lib/nav";
import { settingsSections } from "@/components/settings/settings-sections";

export const OTA_SHELL_URLS = [
  ...new Set([...allNavItems.map((item) => item.href), "/money/update", "/shared", "/notes/dates", "/settings", ...settingsSections.map((section) => `/settings/${section.id}`)]),
];
