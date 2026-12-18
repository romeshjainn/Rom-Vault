// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LoginHelp } from "@/app/(auth)/login/_components/login-help";

describe("LoginHelp", () => {
  it("points to recovery without revealing how remote recovery is unlocked", () => {
    const html = renderToStaticMarkup(<LoginHelp />);
    expect(html).toContain("<details");
    expect(html).toContain("Trouble signing in?");
    expect(html).toContain("Use your recovery key or recovery questions");
    expect(html).not.toMatch(/birth|continue|href=/i);
  });
});
