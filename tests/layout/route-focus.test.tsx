// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RouteFocus } from "@/components/layout/route-focus";

const route = vi.hoisted(() => ({ pathname: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => route.pathname }));

let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  route.pathname = "/";
  document.body.innerHTML =
    '<a href="#" id="nav">Nav</a><main id="main-content" tabindex="-1"></main><div role="dialog"><input id="field"></div><div id="host"></div>';
  root = createRoot(document.getElementById("host")!);
});

afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function visit(pathname: string) {
  route.pathname = pathname;
  act(() => root.render(<RouteFocus />));
  act(() => void vi.runAllTimers());
}

describe("RouteFocus", () => {
  it("leaves focus alone on the first screen", () => {
    document.getElementById("nav")!.focus();
    visit("/");
    expect(document.activeElement?.id).toBe("nav");
  });

  it("moves focus to the page after navigating", () => {
    visit("/");
    document.getElementById("nav")!.focus();
    visit("/passwords");
    expect(document.activeElement?.id).toBe("main-content");
  });

  it("does not take focus from a dialog the new page opened", () => {
    visit("/");
    document.getElementById("field")!.focus();
    visit("/passwords");
    expect(document.activeElement?.id).toBe("field");
  });
});
