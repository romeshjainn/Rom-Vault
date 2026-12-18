// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Debt } from "@/lib/types";
import { debtAction, dueDebtsByStatus } from "@/components/important-dates/debt-due";
import { DebtDueRow } from "@/components/important-dates/debt-due-row";
import { ConfirmDeleteDialog } from "@/components/common/confirm-delete-dialog";

const debt = (patch: Partial<Debt>): Debt => ({
  id: patch.counterparty ?? "d",
  direction: "i-owe",
  counterparty: "Ravi",
  amount: 5000,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
  ...patch,
});

describe("due-dated debts on Bills & dates", () => {
  it("buckets only open, due-dated debts by their due date", () => {
    const groups = dueDebtsByStatus(
      [
        debt({ counterparty: "Late", dueDate: "2026-12-10" }),
        debt({ counterparty: "Now", dueDate: "2026-12-18" }),
        debt({ counterparty: "Later", dueDate: "2026-12-20", direction: "owed-to-me" }),
        debt({ counterparty: "Undated" }),
        debt({ counterparty: "Settled", dueDate: "2026-12-12", settledAt: "2026-12-11" }),
        debt({ counterparty: "Paid off", dueDate: "2026-12-12", amount: 0 }),
      ],
      "2026-12-18",
    );
    expect(groups.overdue.map((item) => item.counterparty)).toEqual(["Late"]);
    expect(groups.today.map((item) => item.counterparty)).toEqual(["Now"]);
    expect(groups.upcoming.map((item) => item.counterparty)).toEqual(["Later"]);
  });

  it("names the action by direction", () => {
    expect(debtAction(debt({}))).toBe("Pay Ravi");
    expect(debtAction(debt({ direction: "owed-to-me" }))).toBe("Collect from Ravi");
  });
});

describe("rendered pieces", () => {
  let root: Root;
  let host: HTMLDivElement;

  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  });

  it("links a debt row to Money owed on /money", () => {
    act(() =>
      root.render(
        <ul>
          <DebtDueRow debt={{ ...debt({}), dueDate: "2026-12-20" }} status="upcoming" show />
        </ul>,
      ),
    );
    const link = host.querySelector("a")!;
    expect(link.getAttribute("href")).toBe("/money#money-owed");
    expect(link.textContent).toContain("Pay Ravi");
    expect(link.textContent).toContain("5,000");
  });

  it("uses a neutral confirm button for non-destructive confirms", () => {
    act(() =>
      root.render(
        <ConfirmDeleteDialog open onOpenChange={() => undefined} title="Stay unlocked?" description="Sure?" confirmLabel="Stay unlocked" tone="default" onConfirm={() => undefined} />,
      ),
    );
    const confirm = [...document.querySelectorAll("button")].find((button) => button.textContent === "Stay unlocked")!;
    expect(confirm.getAttribute("data-variant")).toBe("default");
  });
});
