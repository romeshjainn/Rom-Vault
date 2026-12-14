import { describe, expect, it } from "vitest";
import { bankIds } from "@/lib/banks";
import { cardNetworkLabels } from "@/lib/validation/card";
import type { CardNetwork } from "@/lib/types";
import {
  brandForHost,
  brandIcons,
  compactName,
  hostOf,
  monogramOf,
  resolveBankLogo,
  resolveNetworkLogo,
  resolveServiceLogo,
  serviceBrands,
} from "@/lib/logos";

type Row = { brand: string; url: string; resolves: string | null };

// resolves: the brand id that gets a real logo, or null where simple-icons has no mark (monogram fallback).
const PW3: Row[] = [
  { brand: "Instagram", url: "https://www.instagram.com/accounts/login", resolves: "instagram" },
  { brand: "Google", url: "https://accounts.google.com/signin", resolves: "google" },
  { brand: "Facebook", url: "https://www.facebook.com", resolves: "facebook" },
  { brand: "WhatsApp", url: "https://web.whatsapp.com", resolves: "whatsapp" },
  { brand: "Amazon", url: "https://www.amazon.in/ap/signin", resolves: null },
  { brand: "LinkedIn", url: "https://www.linkedin.com/login", resolves: null },
  { brand: "GitHub", url: "https://github.com/login", resolves: "github" },
  { brand: "Netflix", url: "https://www.netflix.com/login", resolves: "netflix" },
  { brand: "Microsoft", url: "https://login.microsoftonline.com", resolves: null },
  { brand: "Apple", url: "https://appleid.apple.com", resolves: "apple" },
  { brand: "YouTube", url: "https://www.youtube.com", resolves: "youtube" },
  { brand: "Twitter", url: "https://twitter.com/login", resolves: "x" },
  { brand: "X", url: "https://x.com/i/flow/login", resolves: "x" },
];

const MORE: Row[] = [
  { brand: "Gmail", url: "https://mail.google.com", resolves: "gmail" },
  { brand: "Google Drive", url: "https://drive.google.com", resolves: "googledrive" },
  { brand: "Paytm", url: "https://paytm.com", resolves: "paytm" },
  { brand: "PhonePe", url: "https://www.phonepe.com", resolves: "phonepe" },
  { brand: "Google Pay", url: "https://pay.google.com", resolves: "googlepay" },
  { brand: "HDFC Bank", url: "https://netbanking.hdfcbank.com", resolves: "hdfc" },
  { brand: "ICICI Bank", url: "https://www.icicibank.com", resolves: "icici" },
  { brand: "Axis Bank", url: "https://retail.axisbank.com", resolves: "axis" },
  { brand: "State Bank of India", url: "https://onlinesbi.sbi", resolves: null },
  { brand: "Kotak", url: "https://netbanking.kotak.com", resolves: null },
  { brand: "Swiggy", url: "https://www.swiggy.com", resolves: "swiggy" },
  { brand: "Zomato", url: "https://www.zomato.com", resolves: "zomato" },
  { brand: "Flipkart", url: "https://www.flipkart.com", resolves: null },
  { brand: "Myntra", url: "https://www.myntra.com", resolves: null },
  { brand: "eBay", url: "https://www.ebay.com", resolves: "ebay" },
  { brand: "Income Tax", url: "https://www.incometax.gov.in", resolves: null },
  { brand: "Aadhaar", url: "https://uidai.gov.in", resolves: null },
  { brand: "DigiLocker", url: "https://www.digilocker.gov.in", resolves: null },
  { brand: "IRCTC", url: "https://www.irctc.co.in", resolves: null },
  { brand: "GitLab", url: "https://gitlab.com", resolves: "gitlab" },
  { brand: "Vercel", url: "https://vercel.com/login", resolves: "vercel" },
  { brand: "npm", url: "https://www.npmjs.com", resolves: "npm" },
  { brand: "Docker", url: "https://hub.docker.com", resolves: "docker" },
  { brand: "Stack Overflow", url: "https://stackoverflow.com", resolves: "stackoverflow" },
  { brand: "Supabase", url: "https://supabase.com/dashboard", resolves: "supabase" },
  { brand: "Spotify", url: "https://open.spotify.com", resolves: "spotify" },
  { brand: "Disney+ Hotstar", url: "https://www.hotstar.com", resolves: null },
  { brand: "Prime Video", url: "https://www.primevideo.com", resolves: null },
  { brand: "Discord", url: "https://discord.com/login", resolves: "discord" },
  { brand: "Telegram", url: "https://web.telegram.org", resolves: "telegram" },
  { brand: "Reddit", url: "https://www.reddit.com", resolves: "reddit" },
  { brand: "Dropbox", url: "https://www.dropbox.com", resolves: "dropbox" },
  { brand: "iCloud", url: "https://www.icloud.com", resolves: "icloud" },
  { brand: "PayPal", url: "https://www.paypal.com", resolves: "paypal" },
  { brand: "Slack", url: "https://app.slack.com", resolves: null },
  { brand: "OpenAI", url: "https://chatgpt.com", resolves: null },
];

describe("service logo coverage (PW-3 named brands)", () => {
  it.each(PW3)("$brand: $url", ({ url, resolves, brand }) => {
    const byUrl = resolveServiceLogo({ url });
    expect(byUrl.kind === "icon" ? byUrl.id : null).toBe(resolves);
    const byName = resolveServiceLogo({ name: brand });
    expect(byName.kind === "icon" ? byName.id : null).toBe(resolves);
    if (resolves === null) {
      expect(byUrl.kind).toBe("monogram");
      expect(byUrl.kind === "monogram" && byUrl.text.length).toBeGreaterThan(0);
    }
  });

  it("matches the Twitter and X names to the one X mark", () => {
    expect(resolveServiceLogo({ name: "twitter" })).toMatchObject({ kind: "icon", id: "x" });
    expect(resolveServiceLogo({ name: "X" })).toMatchObject({ kind: "icon", id: "x" });
  });

  it("gives the three brands simple-icons no longer ships a named monogram, never a drawn logo", () => {
    for (const [url, text] of [
      ["amazon.in", "A"],
      ["linkedin.com", "L"],
      ["microsoft.com", "M"],
    ]) {
      expect(resolveServiceLogo({ url })).toMatchObject({ kind: "monogram", text });
    }
  });
});

describe("service logo coverage (other categories)", () => {
  it.each(MORE)("$brand: $url", ({ url, resolves, brand }) => {
    const byUrl = resolveServiceLogo({ url });
    const id = byUrl.kind === "icon" ? byUrl.id : null;
    expect(id).toBe(resolves);
    if (resolves === null) expect(byUrl.kind).toBe("monogram");
    else expect(byUrl).toMatchObject({ kind: "icon" });
    expect(resolveServiceLogo({ name: brand }).kind).toBe(resolves === null ? "monogram" : "icon");
  });

  it("every registry entry with an icon resolves to a non-empty path", () => {
    for (const brand of serviceBrands) {
      if (!brand.icon) continue;
      expect(brandIcons[brand.icon].path.length, brand.id).toBeGreaterThan(20);
    }
  });

  it("prints the resolved/fallback table", () => {
    const resolved = serviceBrands.filter((brand) => brand.icon);
    const fallback = serviceBrands.filter((brand) => !brand.icon);
    expect(resolved.length).toBeGreaterThan(90);
    expect(fallback.map((brand) => brand.id)).toEqual(expect.arrayContaining(["amazon", "linkedin", "microsoft", "sbi", "kotak", "irctc", "incometax"]));
  });
});

describe("registry integrity", () => {
  it("has unique ids, lowercase bare domains and one owner per domain", () => {
    const ids = new Set<string>();
    const owners = new Map<string, string>();
    for (const brand of serviceBrands) {
      expect(ids.has(brand.id), `duplicate id ${brand.id}`).toBe(false);
      ids.add(brand.id);
      for (const domain of brand.domains) {
        expect(domain, brand.id).toMatch(/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/);
        expect(domain.startsWith("www."), domain).toBe(false);
        expect(owners.get(domain), `domain ${domain} owned twice`).toBeUndefined();
        owners.set(domain, brand.id);
      }
    }
  });

  it("gives each name alias to one brand only", () => {
    const owners = new Map<string, string>();
    const clashes: string[] = [];
    for (const brand of serviceBrands) {
      for (const alias of new Set([brand.name, brand.id, ...(brand.aliases ?? [])].map(compactName))) {
        const owner = owners.get(alias);
        if (owner && owner !== brand.id) clashes.push(`${alias}: ${owner} / ${brand.id}`);
        owners.set(alias, brand.id);
      }
    }
    expect(clashes).toEqual([]);
  });

  it("never maps a brand to a different company's icon", () => {
    const expected: Record<string, string> = { cred: "none", canva: "none", slack: "none", openai: "none", amazon: "none", linkedin: "none", microsoft: "none" };
    for (const [id, icon] of Object.entries(expected)) {
      expect(serviceBrands.find((brand) => brand.id === id)?.icon ?? "none").toBe(icon);
    }
  });
});

describe("domain matching", () => {
  it.each([
    ["google.com", "google"],
    ["GOOGLE.COM", "google"],
    ["https://www.google.com/search?q=a", "google"],
    ["https://accounts.google.com", "google"],
    ["google.co.in", "google"],
    ["mail.google.com", "gmail"],
    ["https://mail.google.com/mail/u/0", "gmail"],
    ["firebase.google.com", "firebase"],
    ["google.com.", "google"],
    ["google.com:8443/path", "google"],
    ["user@gmail.com", "gmail"],
    ["https://github.com@evil.com", null],
  ])("%s -> %s", (input, id) => {
    expect(brandForHost(hostOf(input) ?? "")?.id ?? null).toBe(id);
  });

  it.each([
    "google.com.evil.com",
    "https://google.com.evil.com/login",
    "evil-google.com",
    "notgoogle.com",
    "googIe.com",
    "google.com@evil.com",
    "https://google.com@evil.com/",
    "https://evil.com/google.com",
    "https://evil.com/?next=https://google.com",
    "https://evil.com#google.com",
    "google.co",
    "google.com.au.evil.com",
    "xn--ggle-0nda.com",
    "https://gооgle.com",
    "githuh.com",
    "instagram.com.fake.in",
    "https://instagram.com.evil.in",
    "mygithub.com",
    "wordpress.com.evil.com",
  ])("a lookalike %s never gets a real brand's logo", (input) => {
    const resolved = resolveServiceLogo({ url: input, name: "Google" });
    expect(resolved.kind).toBe("monogram");
    expect(resolved.kind === "monogram" ? resolved.id : undefined).toBeUndefined();
  });

  it("does not let a name override an unknown or conflicting URL", () => {
    expect(resolveServiceLogo({ url: "https://evil.com", name: "Instagram" }).kind).toBe("monogram");
    expect(resolveServiceLogo({ url: "https://github.com", name: "Netflix" })).toMatchObject({ kind: "icon", id: "github" });
  });

  it("falls back to the name only when there is no usable URL", () => {
    expect(resolveServiceLogo({ name: "Instagram" })).toMatchObject({ kind: "icon", id: "instagram", via: "alias" });
    expect(resolveServiceLogo({ url: "", name: "Instagram" })).toMatchObject({ kind: "icon", id: "instagram" });
    expect(resolveServiceLogo({ url: "not a url", name: "Instagram login" })).toMatchObject({ kind: "icon", id: "instagram" });
  });

  it("matches names exactly, not by substring", () => {
    expect(resolveServiceLogo({ name: "My Google" }).kind).toBe("monogram");
    expect(resolveServiceLogo({ name: "Googles" }).kind).toBe("monogram");
    expect(resolveServiceLogo({ name: "  GITHUB " })).toMatchObject({ kind: "icon", id: "github" });
    expect(resolveServiceLogo({ name: "Insta" })).toMatchObject({ kind: "icon", id: "instagram" });
    expect(resolveServiceLogo({ name: "Disney+ Hotstar" })).toMatchObject({ kind: "monogram", id: "hotstar" });
  });

  it("does not give user-content hosts to the platform when subdomains are not trusted", () => {
    expect(resolveServiceLogo({ url: "wordpress.com" }).kind).toBe("icon");
    expect(resolveServiceLogo({ url: "someone.wordpress.com" }).kind).toBe("monogram");
    expect(resolveServiceLogo({ url: "someone.tumblr.com" }).kind).toBe("monogram");
  });

  it("builds a monogram from the name, else the domain", () => {
    expect(monogramOf("Acme Corp")).toBe("AC");
    expect(monogramOf("acme")).toBe("A");
    expect(monogramOf(undefined, "mail.example.com")).toBe("E");
    expect(monogramOf(undefined, "shop.example.co.in")).toBe("E");
    expect(monogramOf("")).toBe("?");
    expect(resolveServiceLogo({ url: "https://portal.unknownbank.in" })).toMatchObject({ kind: "monogram", text: "U" });
  });
});

describe("bank and network logos", () => {
  const withLogo = ["hdfc", "icici", "axis"];

  it("resolves every bank id to a logo or a monogram", () => {
    for (const bank of bankIds) {
      const resolved = resolveBankLogo(bank, bank === "other" ? "Some Bank" : undefined);
      expect(resolved.kind, bank).toBe(withLogo.includes(bank) ? "icon" : "monogram");
      if (resolved.kind === "monogram") expect(resolved.text.length).toBeGreaterThan(0);
    }
  });

  it("uses the bank name for 'other' banks that have a mark", () => {
    expect(resolveBankLogo("other", "HSBC")).toMatchObject({ kind: "icon", id: "hsbc" });
    expect(resolveBankLogo("other", "Paytm")).toMatchObject({ kind: "icon", id: "paytm" });
    expect(resolveBankLogo("other", "Cooperative Bank")).toMatchObject({ kind: "monogram", text: "C" });
    expect(resolveBankLogo("other", "Netflix").kind).toBe("monogram");
  });

  it("resolves each card network or leaves it to a text mark", () => {
    const networks = Object.keys(cardNetworkLabels) as CardNetwork[];
    const missing = networks.filter((network) => resolveNetworkLogo(network) === null);
    expect(missing.sort()).toEqual(["rupay", "unionpay"]);
  });
});
