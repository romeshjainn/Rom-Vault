import type { BankId } from "@/lib/types";

export type SmsIssuer = { id: string; bank: BankId; prefixes: string[]; name: RegExp };

const issuer = (id: string, prefixes: string[], name: RegExp, bank: BankId = "other"): SmsIssuer => ({ id, bank, prefixes, name });

export const smsIssuers: SmsIssuer[] = [
  issuer("hdfc", ["HDFC"], /hdfc/i, "hdfc"),
  issuer("sbi", ["SBI", "CBSSBI", "ATMSBI", "SBYONO"], /\bsbi\b|state bank of india/i, "sbi"),
  issuer("icici", ["ICICI"], /icici/i, "icici"),
  issuer("axis", ["AXIS"], /axis/i, "axis"),
  issuer("kotak", ["KOTAK"], /kotak/i, "kotak"),
  issuer("pnb", ["PNB"], /\bpnb\b|punjab national/i, "pnb"),
  issuer("bob", ["BOB"], /\bbob\b|bank of baroda/i, "bob"),
  issuer("canara", ["CANB"], /canara/i, "canara"),
  issuer("union", ["UNION", "UBOI"], /union bank/i, "union"),
  issuer("idfc", ["IDFC"], /idfc/i, "idfc"),
  issuer("yes", ["YESB"], /yes bank/i, "yes"),
  issuer("indusind", ["INDUS"], /indus\s?ind/i, "indusind"),
  issuer("federal", ["FEDB", "FEDSCP"], /federal|scapia/i, "federal"),
  issuer("rbl", ["RBL"], /\brbl\b/i),
  issuer("au", ["AUBANK", "AUBSMS", "AUSFB"], /\bau\b/i, "au"),
  issuer("boi", ["BOI"], /\bboi\b|^bank of india/i),
  issuer("idbi", ["IDBI"], /idbi/i, "idbi"),
  issuer("indian", ["INDBNK"], /^indian bank/i),
  issuer("iob", ["IOB"], /\biob\b|indian overseas/i),
  issuer("central", ["CENTBK", "CBOI"], /central bank/i),
  issuer("bandhan", ["BDNSMS", "BANDHN"], /bandhan/i),
  issuer("hsbc", ["HSBC"], /hsbc/i),
  issuer("sc", ["SCBANK", "SCBNK", "STANC"], /standard chartered/i),
  issuer("citi", ["CITI"], /citi/i),
  issuer("amex", ["AMEX"], /amex|american express/i),
  issuer("dbs", ["DBS"], /\bdbs\b/i),
  issuer("kvb", ["KVB"], /\bkvb\b|karur/i),
  issuer("karnataka", ["KTKBNK", "KBLBNK"], /karnataka bank/i),
  issuer("south-indian", ["SIBSMS", "SIBBNK", "SIBLTD"], /south indian/i),
  issuer("tmb", ["TMB"], /\btmb\b|tamilnad/i),
  issuer("uco", ["UCOB"], /\buco\b/i),
  issuer("maharashtra", ["MAHABK"], /bank of maharashtra/i),
  issuer("psb", ["PSBANK"], /punjab (?:&|and) sind/i),
  issuer("jk", ["JKB"], /j\s?(?:&|and)\s?k|jammu/i),
  issuer("dcb", ["DCBB"], /\bdcb\b/i),
  issuer("equitas", ["EQUTAS", "EQUITA"], /equitas/i),
  issuer("ujjivan", ["UJJIVN", "UJJIVA"], /ujjivan/i),
  issuer("onecard", ["ONECRD"], /one\s?card/i),
  issuer("slice", ["SLICE"], /slice/i),
  issuer("paytm", ["PAYTMB"], /paytm/i),
  issuer("airtel", ["AIRBNK"], /airtel/i),
  issuer("ippb", ["IPBMSG", "IPPB"], /\bippb\b|india post/i),
];

const HEADER = /^(?:[A-Z]{2}-)?([A-Z][A-Z0-9]{2,10})(?:-([STPG]))?$/;
const NON_BANK = /(?:LI|LIF|LIFE|MF|SE|SEC|ER|ERG|ERGO|GEN|PRU|LOM|AMC|DIR|DR|INS|HL)$/;

export function issuerOfSender(address: string): SmsIssuer | null {
  const header = HEADER.exec(address.trim().toUpperCase());
  if (!header || header[2] === "P" || NON_BANK.test(header[1])) return null;
  return smsIssuers.find(({ prefixes }) => prefixes.some((prefix) => header[1].startsWith(prefix))) ?? null;
}

export function ownsIssuer(owner: { bank: BankId; bankName: string }, { bank, name }: SmsIssuer) {
  return owner.bank === "other" ? name.test(owner.bankName.trim()) : owner.bank === bank;
}
