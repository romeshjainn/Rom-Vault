// @vitest-environment jsdom
import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DocumentFile, Profile } from "@/lib/types";

const mocks = vi.hoisted(() => ({
  log: [] as string[],
  avatar: undefined as DocumentFile | undefined,
  saveWorks: true,
  upload: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("sonner", () => ({ toast: mocks.toast }));
vi.mock("@/lib/files/attachments", () => ({ uploadAttachment: mocks.upload }));
vi.mock("@/components/files/use-files-context", () => ({ useFilesContext: () => ({ userId: "u1", vaultKey: {}, supabase: {}, cache: null, queue: null }) }));
vi.mock("@/components/account/avatar-photo", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/account/avatar-photo")>()),
  toAvatarFile: async () => new File(["small"], "profile-picture.jpg", { type: "image/jpeg" }),
}));
vi.mock("@/lib/vault-store", () => ({
  useVault: () => ({
    profile: { avatar: mocks.avatar },
    actions: {
      updateProfile: (patch: Partial<Profile>) => {
        mocks.log.push(`save:${patch.avatar?.id ?? "none"}`);
        if (mocks.saveWorks) mocks.avatar = patch.avatar;
      },
      flush: async () => {
        mocks.log.push("flush");
        return { profile: { avatar: mocks.avatar } };
      },
      discardAttachments: async (ids: string[]) => {
        mocks.log.push(`delete:${ids.join()}`);
        return 0;
      },
    },
  }),
}));

const { squareCrop } = await import("@/components/account/avatar-photo");
const { useProfilePicture } = await import("@/components/account/use-profile-picture");

let picture: ReturnType<typeof useProfilePicture>;
let root: Root;

function Probe() {
  const current = useProfilePicture();
  useEffect(() => {
    picture = current;
  });
  return null;
}

const old = { id: "old", name: "a.jpg", kind: "image", sizeKb: 1 } satisfies DocumentFile;
const photo = new File(["big"], "me.png", { type: "image/png" });

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  mocks.log.length = 0;
  mocks.avatar = old;
  mocks.saveWorks = true;
  mocks.upload.mockImplementation(async () => {
    mocks.log.push("upload");
    return { id: "new", name: "profile-picture.jpg", mime: "image/jpeg", kind: "image", sizeBytes: 5, sha256: "s", wrappedKey: { v: 1, iv: "i", ct: "c" }, itemId: null };
  });
  root = createRoot(document.createElement("div"));
  await act(async () => root.render(<Probe />));
});

afterEach(() => act(() => root.unmount()));

describe("profile picture", () => {
  it("crops the centre square", () => {
    expect(squareCrop(400, 300)).toEqual({ x: 50, y: 0, side: 300 });
    expect(squareCrop(301, 500)).toEqual({ x: 0, y: 99, side: 301 });
  });

  it("deletes the old picture only after the new one is saved", async () => {
    await act(async () => picture.change(photo));
    expect(mocks.log).toEqual(["upload", "save:new", "flush", "delete:old"]);
  });

  it("keeps the old picture when the upload fails", async () => {
    mocks.upload.mockRejectedValueOnce(new Error("network"));
    await act(async () => picture.change(photo));
    expect(mocks.log).toEqual([]);
    expect(mocks.toast.error).toHaveBeenCalled();
  });

  it("drops the new file, not the old one, when the profile isn't saved", async () => {
    mocks.saveWorks = false;
    await act(async () => picture.change(photo));
    expect(mocks.log).toEqual(["upload", "save:new", "flush", "delete:new"]);
  });

  it("removes the picture from the profile before deleting the file", async () => {
    await act(async () => picture.remove());
    expect(mocks.log).toEqual(["save:none", "flush", "delete:old"]);
  });
});
