// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DebitCard } from "@/lib/types";
import { account, debitCard } from "../relations/fixtures";

vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));

const { DebitCardForm, DEBIT_CARD_FORM_ID } = await import("@/components/debit-cards/debit-card-form");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  document.body.innerHTML = "";
});

function input(label: string) {
  const labelEl = [...container.querySelectorAll("label")].find((el) => el.textContent?.startsWith(label));
  if (!labelEl) throw new Error(`No label "${label}"`);
  const field = document.getElementById(labelEl.htmlFor);
  if (!(field instanceof HTMLInputElement)) throw new Error(`No input for "${label}"`);
  return field;
}

function type(field: HTMLInputElement, value: string) {
  act(() => {
    field.focus();
    valueSetter.call(field, value);
    field.setSelectionRange(value.length, value.length);
    field.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText" }));
  });
}

function submit() {
  act(() => {
    (document.getElementById(DEBIT_CARD_FORM_ID) as HTMLFormElement).requestSubmit();
  });
}

function openMore() {
  const trigger = [...container.querySelectorAll("button")].find((button) => button.textContent?.includes("More details"));
  act(() => trigger?.click());
}

async function render(props: Partial<React.ComponentProps<typeof DebitCardForm>> = {}) {
  const onSave = vi.fn<(card: DebitCard) => void>();
  await act(async () => {
    root.render(<DebitCardForm accounts={[account("a1"), account("a2", { nickname: "Joint" })]} onSave={onSave} {...props} />);
  });
  return onSave;
}

describe("DebitCardForm", () => {
  it("pre-links the account from the deep link and saves money limits with decimals", async () => {
    const onSave = await render({ defaultAccountId: "a2" });
    type(input("Card number"), "4111111111111111");
    expect(input("Card number").value).toBe("4111 1111 1111 1111");
    type(input("Expiry"), "1230");
    expect(input("Expiry").value).toBe("12/30");
    openMore();
    type(input("ATM limit"), "1,000.50");
    submit();

    expect(onSave).toHaveBeenCalledTimes(1);
    const saved = onSave.mock.calls[0][0];
    expect(saved.accountId).toBe("a2");
    expect(saved.number).toBe("4111111111111111");
    expect(saved.network).toBe("visa");
    expect(saved.atmLimit).toBe(1000.5);
    expect(saved.posLimit).toBeUndefined();
  });

  it("asks for the network next to the number, outside More details, only when it can't be detected", async () => {
    const onSave = await render({ defaultAccountId: "a1" });
    expect(container.querySelector('button[aria-label="Visa"]')).toBeNull();
    type(input("Card number"), "4111111111111111");
    expect(container.querySelector('button[aria-label="Visa"]')).toBeNull();
    expect(container.textContent).toContain("Wrong network? Choose it yourself");

    type(input("Card number"), "9999999999999999");
    expect(container.querySelector('button[aria-label="RuPay"]')).not.toBeNull();
    expect(container.textContent).toContain("We couldn't tell the network from the number");
    expect(container.textContent).not.toContain("Card type");
    type(input("Expiry"), "1230");
    submit();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("detects American Express and asks for its 4-digit CVV", async () => {
    await render({ defaultAccountId: "a1" });
    type(input("Card number"), "378282246310005");
    expect(input("Card number").value).toBe("3782 822463 10005");
    openMore();

    expect(container.querySelector('[aria-label="American Express"]')).not.toBeNull();
    expect(container.textContent).toContain("4 digits, on the front of the card");
    expect(input("CVV").type).toBe("password");
    expect(input("Card PIN").type).toBe("password");
  });

  it("saves the CVV and PIN, and rejects ones with the wrong length", async () => {
    const onSave = await render({ defaultAccountId: "a1" });
    type(input("Card number"), "4111111111111111");
    type(input("Expiry"), "1230");
    openMore();
    type(input("CVV"), "12a3");
    expect(input("CVV").value).toBe("123");
    type(input("Card PIN"), "12345");
    submit();
    expect(onSave).not.toHaveBeenCalled();
    expect(container.textContent).toContain("PIN is 4 or 6 digits");

    type(input("Card PIN"), "4321");
    submit();
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0]).toMatchObject({ cvv: "123", pin: "4321" });
  });

  it("drops a cleared CVV and PIN when editing", async () => {
    const onSave = await render({ card: { ...debitCard("d1", "a1"), cvv: "123", pin: "4321" } });
    openMore();
    expect(input("CVV").value).toBe("123");
    type(input("CVV"), "");
    type(input("Card PIN"), "");
    submit();
    expect(onSave.mock.calls[0][0].cvv).toBeUndefined();
    expect(onSave.mock.calls[0][0].pin).toBeUndefined();
  });

  it("focuses the first invalid field and explains the error", async () => {
    const onSave = await render({ defaultAccountId: "a1" });
    type(input("Card number"), "4111111111111112");
    submit();

    expect(onSave).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(input("Card number"));
    expect(input("Card number").getAttribute("aria-invalid")).toBe("true");
    expect(container.textContent).toContain("That card number isn't valid");
    expect(container.textContent).toContain("Enter the expiry date");
  });

  it("opens More details and focuses a bad limit", async () => {
    const onSave = await render({ defaultAccountId: "a1" });
    type(input("Card number"), "4111111111111111");
    type(input("Expiry"), "12/30");
    openMore();
    type(input("POS limit"), "12.345");
    openMore();
    submit();

    expect(onSave).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(input("POS limit"));
    expect(container.textContent).toContain("Use at most 2 decimal places");
  });

  it("keeps an existing expired card editable and preserves its links", async () => {
    const card = debitCard("dc1", "a1", { expiry: "01/25", atmLimit: 25000, links: [{ collection: "notes", id: "n1" }] });
    const onSave = await render({ card });
    type(input("Nickname"), "Old card");
    submit();

    expect(onSave).toHaveBeenCalledTimes(1);
    const saved = onSave.mock.calls[0][0];
    expect(saved).toMatchObject({ id: "dc1", nickname: "Old card", expiry: "01/25", atmLimit: 25000 });
    expect(saved.links).toEqual([{ collection: "notes", id: "n1" }]);
  });
});
