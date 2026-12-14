import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
  notFound: () => {
    throw new Error("not-found");
  },
}));
vi.mock("@/components/settings/settings-detail", () => ({ SettingsDetail: () => null }));

const { default: SettingsSectionPage } = await import("@/app/(app)/settings/[section]/page");

const open = (section: string) => SettingsSectionPage({ params: Promise.resolve({ section }), searchParams: Promise.resolve({}) });

describe("settings section links", () => {
  it("sends old links to the section that replaced them", async () => {
    await expect(open("vault")).rejects.toThrow("redirect:/settings/security");
    await expect(open("offline")).rejects.toThrow("redirect:/settings/data");
  });

  it("opens current sections and rejects unknown ones", async () => {
    await expect(open("data")).resolves.toBeTruthy();
    await expect(open("nope")).rejects.toThrow("not-found");
    await expect(open("constructor")).rejects.toThrow("not-found");
  });
});
