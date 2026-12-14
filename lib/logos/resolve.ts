import type { BankId, CardNetwork } from "@/lib/types";
import { bankInitials } from "@/lib/banks";
import { brandIcons, type BrandIcon, type BrandIconKey } from "@/lib/logos/icons";
import { serviceBrands, type ServiceBrand } from "@/lib/logos/services";

export type LogoVia = "bank" | "network" | "domain" | "alias";

export type LogoResolution =
  | { kind: "icon"; id: string; name: string; icon: BrandIcon; via: LogoVia }
  | { kind: "monogram"; id?: string; name?: string; text: string; via?: LogoVia };

export type ServiceQuery = { url?: string; name?: string };

export const bankIcons: Partial<Record<BankId, BrandIconKey>> = {
  hdfc: "hdfcbank",
  icici: "icicibank",
  axis: "axisbank",
};

export const networkIcons: Partial<Record<CardNetwork, BrandIconKey>> = {
  visa: "visa",
  mastercard: "mastercard",
  amex: "americanexpress",
  diners: "dinersclub",
  discover: "discover",
  jcb: "jcb",
};

const HOST_LABEL = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;

export function hostOf(input?: string): string | null {
  const raw = input?.trim();
  if (!raw || /\s/.test(raw)) return null;
  let host: string;
  try {
    host = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`).hostname;
  } catch {
    return null;
  }
  host = host.toLowerCase().replace(/\.$/, "").replace(/^www\./, "");
  const labels = host.split(".");
  if (labels.length < 2 || !labels.every((label) => HOST_LABEL.test(label))) return null;
  return host;
}

const domainIndex = serviceBrands
  .flatMap((brand) => brand.domains.map((domain) => ({ domain, brand })))
  .sort((a, b) => b.domain.length - a.domain.length);

export function brandForHost(host: string): ServiceBrand | undefined {
  for (const { domain, brand } of domainIndex) {
    if (host === domain || (!brand.exact && host.endsWith(`.${domain}`))) return brand;
  }
  return undefined;
}

const TRAILING_NOISE = new Set(["account", "login", "app", "website", "web", "site", "id", "online", "official"]);

export function compactName(name: string) {
  const words = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/\+/g, " plus ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
  while (words.length > 1 && TRAILING_NOISE.has(words[words.length - 1])) words.pop();
  return words.join("");
}

const aliasIndex = new Map<string, ServiceBrand>();
for (const brand of serviceBrands) {
  for (const alias of [brand.name, brand.id, ...(brand.aliases ?? [])]) {
    const key = compactName(alias);
    if (key && !aliasIndex.has(key)) aliasIndex.set(key, brand);
  }
}

export function brandForName(name?: string): ServiceBrand | undefined {
  const key = name ? compactName(name) : "";
  return key ? aliasIndex.get(key) : undefined;
}

export function monogramOf(name?: string, host?: string | null) {
  const words = (name ?? "").replace(/[^\p{L}\p{N} ]/gu, " ").trim().split(/\s+/).filter(Boolean);
  if (words.length > 0) {
    const [first, second] = words.map((word) => Array.from(word));
    return (second && second.length > 1 ? first[0] + second[0] : first[0]).toUpperCase();
  }
  if (host) {
    const labels = host.split(".");
    const base = labels.length > 2 && labels[labels.length - 2].length <= 3 ? labels[labels.length - 3] : labels[labels.length - 2];
    return (base ?? "?").slice(0, 1).toUpperCase();
  }
  return "?";
}

function fromBrand(brand: ServiceBrand, via: LogoVia, host: string | null): LogoResolution {
  if (brand.icon) return { kind: "icon", id: brand.id, name: brand.name, icon: brandIcons[brand.icon], via };
  return { kind: "monogram", id: brand.id, name: brand.name, text: monogramOf(brand.name, host), via };
}

export function resolveServiceLogo(query: ServiceQuery): LogoResolution {
  const host = hostOf(query.url);
  if (host) {
    const brand = brandForHost(host);
    return brand ? fromBrand(brand, "domain", host) : { kind: "monogram", text: monogramOf(query.name, host) };
  }
  const brand = brandForName(query.name);
  return brand ? fromBrand(brand, "alias", null) : { kind: "monogram", text: monogramOf(query.name) };
}

export function resolveBankLogo(bank: BankId, bankName?: string): LogoResolution {
  const key = bankIcons[bank];
  if (key) return { kind: "icon", id: bank, name: brandIcons[key].title, icon: brandIcons[key], via: "bank" };
  if (bank === "other") {
    const brand = brandForName(bankName);
    if (brand?.icon && (brand.category === "banking" || brand.category === "payments")) return fromBrand(brand, "alias", null);
  }
  return { kind: "monogram", id: bank, text: bankInitials(bank, bankName), via: "bank" };
}

export function resolveNetworkLogo(network: CardNetwork): BrandIcon | null {
  const key = networkIcons[network];
  return key ? brandIcons[key] : null;
}
