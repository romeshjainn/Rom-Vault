import type {
  BankAccount,
  Contact,
  Credential,
  CredentialCategory,
  CreditCard,
  DebitCard,
  DocumentTypeId,
  Holding,
  NoteItem,
  Reminder,
  Vehicle,
  VaultDocument,
} from "@/lib/types";
import { localDateIso } from "@/lib/format";
import { CASH_ID } from "@/lib/money";
import type { Collections } from "@/lib/vault-store-core";

export type SampleData = Omit<Collections, "shares" | "transactions" | "debts">;

const SAMPLE_NOTE = "Sample login. Replace it with your own details.";

type SampleDocument = {
  key: string;
  type: DocumentTypeId;
  title: string;
  number?: string;
  issuer?: string;
  issuedOn?: string;
  expiresOn?: string;
  values?: Record<string, string>;
  label?: string;
  set?: string;
};

type SampleLogin = [key: string, name: string, url: string, username: string, category: CredentialCategory];

const logins: SampleLogin[] = [
  ["instagram-personal", "Instagram (Personal)", "https://www.instagram.com", "sample.personal", "social"],
  ["instagram-business", "Instagram (Business)", "https://www.instagram.com", "sample.business", "social"],
  ["instagram-creator", "Instagram (Creator)", "https://www.instagram.com", "sample.creator", "social"],
  ["facebook-personal", "Facebook (Personal)", "https://www.facebook.com", "sample.personal@example.com", "social"],
  ["facebook-page", "Facebook (Page)", "https://www.facebook.com", "sample.business@example.com", "social"],
  ["x", "X", "https://x.com", "sample_personal", "social"],
  ["linkedin", "LinkedIn", "https://www.linkedin.com", "sample.work@example.com", "social"],
  ["snapchat", "Snapchat", "https://www.snapchat.com", "sample.snap", "social"],
  ["reddit", "Reddit", "https://www.reddit.com", "sample_reader", "social"],
  ["discord", "Discord", "https://discord.com", "sample.gamer", "social"],
  ["pinterest", "Pinterest", "https://www.pinterest.com", "sample.boards", "social"],
  ["gmail-personal", "Gmail (Personal)", "https://mail.google.com", "sample.personal@example.com", "email"],
  ["gmail-work", "Gmail (Work)", "https://mail.google.com", "sample.work@example.com", "email"],
  ["gmail-backup", "Gmail (Backup)", "https://mail.google.com", "sample.backup@example.com", "email"],
  ["outlook", "Outlook", "https://outlook.live.com", "sample.outlook@example.com", "email"],
  ["yahoo", "Yahoo Mail", "https://mail.yahoo.com", "sample.yahoo@example.com", "email"],
  ["github-personal", "GitHub (Personal)", "https://github.com", "sample-personal", "work"],
  ["github-work", "GitHub (Work)", "https://github.com", "sample-work", "work"],
  ["gitlab", "GitLab", "https://gitlab.com", "sample-dev", "work"],
  ["microsoft", "Microsoft 365", "https://www.office.com", "sample.work@example.com", "work"],
  ["slack", "Slack", "https://slack.com", "sample.work@example.com", "work"],
  ["notion", "Notion", "https://www.notion.so", "sample.work@example.com", "work"],
  ["figma", "Figma", "https://www.figma.com", "sample.work@example.com", "work"],
  ["naukri", "Naukri", "https://www.naukri.com", "sample.personal@example.com", "work"],
  ["hdfc", "HDFC NetBanking", "https://netbanking.hdfcbank.com", "50000001", "banking"],
  ["sbi", "SBI YONO", "https://www.onlinesbi.sbi", "sample.sbi", "banking"],
  ["icici", "ICICI Net Banking", "https://www.icicibank.com", "sample.icici", "banking"],
  ["zerodha", "Zerodha Kite", "https://kite.zerodha.com", "AB0000", "banking"],
  ["groww", "Groww", "https://groww.in", "sample.personal@example.com", "banking"],
  ["paytm", "Paytm", "https://paytm.com", "9000000001", "banking"],
  ["amazon", "Amazon", "https://www.amazon.in", "sample.personal@example.com", "shopping"],
  ["flipkart", "Flipkart", "https://www.flipkart.com", "9000000001", "shopping"],
  ["myntra", "Myntra", "https://www.myntra.com", "9000000001", "shopping"],
  ["swiggy", "Swiggy", "https://www.swiggy.com", "9000000001", "shopping"],
  ["zomato", "Zomato", "https://www.zomato.com", "sample.personal@example.com", "shopping"],
  ["bigbasket", "BigBasket", "https://www.bigbasket.com", "9000000002", "shopping"],
  ["irctc", "IRCTC", "https://www.irctc.co.in", "sampletraveller", "custom"],
  ["digilocker", "DigiLocker", "https://www.digilocker.gov.in", "9000000001", "custom"],
  ["income-tax", "Income Tax e-Filing", "https://www.incometax.gov.in", "ABCPS1234F", "custom"],
  ["epfo", "EPFO (UAN)", "https://unifiedportal-mem.epfindia.gov.in", "100000000001", "custom"],
  ["parivahan", "Parivahan", "https://parivahan.gov.in", "9000000001", "custom"],
  ["netflix", "Netflix", "https://www.netflix.com", "sample.personal@example.com", "custom"],
  ["prime-video", "Prime Video", "https://www.primevideo.com", "sample.personal@example.com", "custom"],
  ["hotstar", "JioHotstar", "https://www.hotstar.com", "9000000001", "custom"],
  ["spotify", "Spotify", "https://open.spotify.com", "sample.personal@example.com", "custom"],
  ["jio", "MyJio", "https://www.jio.com", "9000000001", "custom"],
  ["airtel", "Airtel Thanks", "https://www.airtel.in", "9000000002", "custom"],
];

export function buildSampleData(holder: string, now = new Date()): SampleData {
  const at = now.toISOString();
  const day = (offset: number) => {
    const date = new Date(now);
    date.setDate(date.getDate() + offset);
    return localDateIso(date);
  };
  const cardExpiry = (years: number) => `08/${String((now.getFullYear() + years) % 100).padStart(2, "0")}`;

  const documentSpecs: SampleDocument[] = [
    { key: "aadhaar", type: "aadhaar", title: "Aadhaar Card", number: "9999 9999 0019", issuer: "UIDAI", values: { dob: "1995-01-01", gender: "Male", mobile: "+91 90000 00001", address: "Flat 101, Sample Street, Bengaluru 560001" } },
    { key: "pan", type: "pan", title: "PAN Card", number: "ABCPS1234F", issuer: "Income Tax Department", issuedOn: "2014-06-10", values: { fatherName: "Sample Father", dob: "1995-01-01", category: "Individual" } },
    { key: "passport", type: "passport", title: "Passport", number: "A0000001", issuer: "Bengaluru", issuedOn: day(-1200), expiresOn: day(2452), values: { nationality: "Indian", fileNumber: "BN0000000000001", dob: "1995-01-01", placeOfBirth: "Bengaluru" } },
    { key: "driving-licence", type: "driving-license", title: "Driving Licence", number: "KA01 20150000001", issuer: "RTO Bengaluru Central", issuedOn: "2015-03-15", expiresOn: day(3000), values: { classes: "LMV, MCWG", dob: "1995-01-01", bloodGroup: "O+" } },
    { key: "voter-id", type: "voter-id", title: "Voter ID", number: "ABC0000001", issuer: "Election Commission of India", issuedOn: "2014-01-25", values: { constituency: "Shivajinagar", part: "100", dob: "1995-01-01" } },
    { key: "ration-card", type: "custom", label: "Ration card", title: "Ration Card", number: "000000000001", issuer: "Food & Civil Supplies Department" },
    { key: "abha", type: "custom", label: "ABHA health ID", title: "ABHA Health Card", number: "00-0000-0000-0001", issuer: "National Health Authority" },
    { key: "ayushman", type: "custom", label: "Ayushman card", title: "Ayushman Bharat Card", number: "P00000001", issuer: "National Health Authority" },
    { key: "uan", type: "custom", label: "EPF / UAN", title: "EPF UAN Card", number: "100000000001", issuer: "EPFO" },
    { key: "pran", type: "custom", label: "NPS PRAN", title: "NPS PRAN Card", number: "110000000001", issuer: "Protean CRA" },
    { key: "eshram", type: "custom", label: "e-Shram card", title: "e-Shram Card", number: "000000000002", issuer: "Ministry of Labour" },
    { key: "gst", type: "custom", label: "GST certificate", title: "GST Registration", number: "29ABCPS1234F1Z0", issuer: "GSTN" },
    { key: "property", type: "custom", label: "Property paper", title: "House Sale Deed", number: "SAMPLE/2020/0001", issuer: "Sub-Registrar Office", issuedOn: "2020-08-20" },
    { key: "rent", type: "custom", label: "Rent agreement", title: "Rent Agreement", number: "SAMPLE-RENT-01", issuer: "Sample Landlord", issuedOn: day(-300), expiresOn: day(40) },
    { key: "birth", type: "certificate", title: "Birth Certificate", number: "B-1995-000001", issuer: "Municipal Corporation", issuedOn: "1995-01-10", values: { course: "Birth registration", year: "1995" } },
    { key: "caste", type: "certificate", title: "Caste Certificate", number: "RD0000000001", issuer: "Tahsildar Office", issuedOn: "2012-06-01", values: { course: "Caste certificate", year: "2012" } },
    { key: "income", type: "certificate", title: "Income Certificate", number: "RD0000000002", issuer: "Tahsildar Office", issuedOn: day(-200), values: { course: "Income certificate" } },
    { key: "domicile", type: "certificate", title: "Domicile Certificate", number: "RD0000000003", issuer: "Tahsildar Office", issuedOn: "2012-06-01", values: { course: "Domicile certificate", year: "2012" } },
    { key: "marriage", type: "certificate", title: "Marriage Certificate", number: "M-2022-000001", issuer: "Registrar of Marriages", issuedOn: "2022-02-14", values: { course: "Marriage registration", year: "2022" } },
    { key: "degree", type: "certificate", title: "Degree Certificate", number: "DEG000001", issuer: "Sample University", issuedOn: "2017-08-01", set: "Education", values: { course: "B.Tech, Computer Science", grade: "First class", year: "2017" } },
    { key: "marks-10", type: "marksheet", title: "Class 10 Marksheet", number: "1000001", issuer: "CBSE", set: "Education", values: { exam: "Class X (AISSE)", score: "88%", year: "2011" } },
    { key: "marks-12", type: "marksheet", title: "Class 12 Marksheet", number: "1200001", issuer: "CBSE", set: "Education", values: { exam: "Class XII (AISSCE)", score: "85%", year: "2013" } },
    { key: "covid", type: "medical", title: "COVID Vaccine Certificate", number: "00000000001", issuer: "CoWIN", issuedOn: "2021-07-15" },
    { key: "health-insurance", type: "insurance", title: "Health Insurance", number: "HLT00000001", issuer: "Star Health", issuedOn: day(-340), expiresOn: day(25), values: { cover: "5,00,000" } },
    { key: "life-insurance", type: "insurance", title: "LIC Policy", number: "000000001", issuer: "LIC", issuedOn: "2019-04-01", expiresOn: day(4500), values: { cover: "10,00,000" } },
  ];
  const documents = documentSpecs.map(
    ({ key, label, set, ...doc }): VaultDocument => ({
      number: "",
      issuer: "",
      values: {},
      ...doc,
      id: `sample-doc-${key}`,
      holder,
      customFields: [],
      files: [],
      tags: ["sample"],
      updatedAt: at,
      ...(label ? { customTypeLabel: label } : {}),
      ...(set ? { set } : {}),
    })
  );

  const contact = (key: string, kind: Contact["kind"], value: string, label: string): Contact => ({
    id: `sample-ct-${key}`,
    kind,
    value,
    label,
    note: "Sample contact",
    addedOn: day(0),
  });
  const contacts = [
    contact("personal-email", "email", "sample.personal@example.com", "Personal"),
    contact("work-email", "email", "sample.work@example.com", "Work"),
    contact("backup-email", "email", "sample.backup@example.com", "Backup"),
    contact("business-email", "email", "sample.business@example.com", "Business"),
    contact("primary-phone", "phone", "+91 90000 00001", "Personal (Jio)"),
    contact("second-phone", "phone", "+91 90000 00002", "Second SIM (Airtel)"),
  ];
  const contactIds = new Map(contacts.map((item) => [item.value, item.id]));

  const credentials = logins.map(([key, name, url, username, category], index): Credential => {
    const contactId = contactIds.get(username);
    return {
      id: `sample-pw-${key}`,
      name,
      url,
      username,
      password: `Sample#${key}-${4271 + index * 37}`,
      category,
      favorite: key === "instagram-personal" || key === "gmail-personal",
      notes: SAMPLE_NOTE,
      customFields: [],
      createdAt: at,
      updatedAt: at,
      passwordChangedAt: at,
      ...(contactId ? { contactId } : {}),
    };
  });

  const account = (
    key: string,
    bank: BankAccount["bank"],
    bankName: string,
    type: BankAccount["type"],
    accountNumber: string,
    ifsc: string,
    balance: number
  ): BankAccount => ({
    id: `sample-acc-${key}`,
    bank,
    bankName,
    nickname: `Sample ${bankName}`,
    type,
    holder,
    accountNumber,
    ifsc,
    branch: "Sample Branch",
    customerId: "00000001",
    upiId: `sample.${key}@upi`,
    nominee: "Sample Nominee",
    openedOn: "2018-04-01",
    balance,
    balanceUpdatedOn: at,
    mobileId: "sample-ct-primary-phone",
    emailId: "sample-ct-personal-email",
    customFields: [],
  });
  const bankAccounts = [
    account("hdfc", "hdfc", "HDFC Bank", "Salary", "50100000000001", "HDFC0000000", 85000),
    account("sbi", "sbi", "State Bank of India", "Savings", "30000000001", "SBIN0000000", 42000),
    account("icici", "icici", "ICICI Bank", "Savings", "000000000001", "ICIC0000000", 27500),
    account("axis", "axis", "Axis Bank", "Savings", "900000000000001", "UTIB0000000", 15000),
    account("kotak", "kotak", "Kotak Mahindra Bank", "Current", "1000000001", "KKBK0000000", 60000),
    account("pnb", "other", "Punjab National Bank", "Savings", "1000000000000001", "PUNB0000000", 12000),
  ];

  const debit = (key: string, number: string, network: DebitCard["network"], tier: string): DebitCard => ({
    id: `sample-card-${key}`,
    accountId: `sample-acc-${key}`,
    nickname: `Sample ${key.toUpperCase()} debit`,
    number,
    expiry: cardExpiry(3),
    network,
    tier,
    contactless: true,
    atmLimit: 50000,
    posLimit: 100000,
    customFields: [],
  });
  const debitCards = [
    debit("hdfc", "4111111111111111", "visa", "Platinum"),
    debit("sbi", "6074820000000009", "rupay", "Classic"),
    debit("icici", "5105105105105100", "mastercard", "Gold"),
  ];

  const credit = (
    key: string,
    nickname: string,
    bank: CreditCard["bank"],
    bankName: string,
    number: string,
    network: CreditCard["network"],
    creditLimit: number,
    outstanding: number
  ): CreditCard => ({
    id: `sample-cc-${key}`,
    nickname,
    bank,
    bankName,
    holder,
    number,
    expiry: cardExpiry(4),
    network,
    tier: "Platinum",
    contactless: true,
    creditLimit,
    outstanding,
    minimumDue: Math.round(outstanding * 0.05),
    balanceUpdatedOn: at,
    statementDay: 5,
    dueDay: 25,
    autopay: false,
    notes: "Sample card",
    customFields: [],
  });
  const creditCards = [
    credit("hdfc", "Sample HDFC credit", "hdfc", "HDFC Bank", "5555555555554444", "mastercard", 200000, 18500),
    credit("icici", "Sample ICICI credit", "icici", "ICICI Bank", "4012888888881881", "visa", 300000, 9200),
    credit("amex", "Sample Amex", "other", "American Express", "378282246310005", "amex", 250000, 0),
  ];

  const vehicle = (
    key: string,
    base: Pick<Vehicle, "type" | "tone" | "make" | "model" | "variant" | "fuel" | "colour" | "registrationNumber" | "specs">,
    codes: { chassisNumber: string; engineNumber: string; vehicleClass: string }
  ): Vehicle => ({
    ...base,
    id: `sample-veh-${key}`,
    nickname: `Sample ${base.model}`,
    year: 2021,
    registration: { rto: "RTO Bengaluru Central", registeredOn: "2021-05-10", validTill: "2036-05-09", ...codes },
    ownership: { owner: holder, serial: "First owner", purchasedOn: "2021-05-01", dealer: "Sample Motors" },
    insurance: {
      provider: "ICICI Lombard",
      policyNumber: `SAMPLE-${key.toUpperCase()}-01`,
      plan: "Comprehensive",
      idv: base.type === "car" ? "₹8,50,000" : "₹65,000",
      premium: base.type === "car" ? "₹18,000" : "₹1,800",
      ncb: "20%",
      validTill: day(120),
    },
    ...(base.fuel === "Electric" ? {} : { puc: { certificateNumber: "KA000000001", centre: "Sample PUC Centre", validTill: day(60) } }),
    service: { odometerKm: 24500, lastServiceOn: day(-90), nextServiceOn: day(90), workshop: "Sample Service Centre" },
    customFields: [],
    documents: [],
    updatedAt: at,
  });
  const vehicles = [
    vehicle(
      "car",
      { type: "car", tone: "blue", make: "Hyundai", model: "Creta", variant: "SX", fuel: "Petrol", colour: "White", registrationNumber: "KA 01 AA 0001", specs: { body: "SUV", transmission: "Automatic", seating: "5", engine: "1497 cc" } },
      { chassisNumber: "MAH00000000000001", engineNumber: "G4F000001", vehicleClass: "LMV" }
    ),
    vehicle(
      "bike",
      { type: "motorcycle", tone: "amber", make: "Royal Enfield", model: "Classic 350", variant: "Signals", fuel: "Petrol", colour: "Black", registrationNumber: "KA 01 AB 0002", specs: { transmission: "5-speed manual", abs: "Dual-channel", engine: "349 cc" } },
      { chassisNumber: "ME300000000000002", engineNumber: "J1A000002", vehicleClass: "MCWG" }
    ),
    vehicle(
      "scooter",
      { type: "scooter", tone: "teal", make: "Ather", model: "450X", variant: "Pro", fuel: "Electric", colour: "Grey", registrationNumber: "KA 01 AC 0003", specs: { storage: "22 L", abs: "Front disc, CBS", battery: "3.7 kWh", range: "110 km" } },
      { chassisNumber: "MB800000000000003", engineNumber: "EV000003", vehicleClass: "MCWG" }
    ),
  ];

  const note = (key: string, title: string, extra: Partial<NoteItem>): NoteItem => ({
    id: `sample-nt-${key}`,
    type: "note",
    title,
    tags: ["sample"],
    pinned: false,
    createdAt: at,
    updatedAt: at,
    ...extra,
  });
  const notes = [
    note("wifi", "Home Wi-Fi", { content: "Network: Sample_Home\nPassword: sample-wifi-pass", category: "Home", pinned: true }),
    note("emergency", "Emergency numbers", { content: "Emergency: 112\nAmbulance: 108\nFire: 101\nCyber fraud helpline: 1930", category: "Family" }),
    note("travel", "Travel checklist", {
      category: "Travel",
      checklist: ["Aadhaar", "Tickets", "Charger", "Medicines"].map((text, index) => ({ id: `sample-ck-${index}`, text, done: false })),
    }),
    note("gas", "Gas connection", { content: "Consumer number: 0000000001\nDistributor: Sample Gas Agency", category: "Home" }),
    note("electricity", "Electricity account", { content: "Account ID: 0000000002\nProvider: BESCOM", category: "Home" }),
    note("digilocker", "DigiLocker", { type: "link", url: "https://www.digilocker.gov.in/", siteName: "DigiLocker" }),
    note("uidai", "myAadhaar portal", { type: "link", url: "https://myaadhaar.uidai.gov.in/", siteName: "UIDAI" }),
  ];

  const holding = (key: string, kind: Holding["kind"], name: string, amount: number, invested?: number): Holding => ({
    id: kind === "cash" ? CASH_ID : `sample-hold-${key}`,
    kind,
    name,
    amount,
    balanceUpdatedOn: at,
    ...(invested === undefined ? {} : { invested }),
  });
  const holdings = [
    holding("cash", "cash", "Cash", 3500),
    holding("paytm", "wallet", "Sample Paytm wallet", 1200),
    holding("amazon-pay", "wallet", "Sample Amazon Pay", 800),
    holding("mf", "mutual-fund", "Sample Nifty 50 index fund", 125000, 100000),
    holding("stock-reliance", "stock", "Sample Reliance Industries", 28000, 25000),
    holding("stock-tcs", "stock", "Sample TCS", 36000, 38000),
  ];

  const reminder = (key: string, title: string, date: string, extra: Partial<Reminder> = {}): Reminder => ({
    id: `sample-rem-${key}`,
    title,
    date,
    note: "Sample date",
    files: [],
    urls: [],
    notify: false,
    createdAt: at,
    updatedAt: at,
    ...extra,
  });
  const monthly = (date: string): Partial<Reminder> => ({ repeat: { every: "monthly", day: Number(date.slice(8)) } });
  const reminders = [
    reminder("electricity", "Electricity bill", day(8), { bill: { amount: 1850 }, ...monthly(day(8)) }),
    reminder("broadband", "Broadband bill", day(12), { bill: { amount: 999 }, ...monthly(day(12)) }),
    reminder("rent", "House rent", day(15), { bill: { amount: 18000 }, ...monthly(day(15)) }),
    reminder("lic", "LIC premium", day(35), { bill: { amount: 12500 }, repeat: { every: "yearly", day: Number(day(35).slice(8)) } }),
    reminder("itr", "File income tax return", `${now.getFullYear() + 1}-07-31`),
    reminder("passport", "Check passport renewal", day(200)),
  ];

  return { contacts, documents, vehicles, bankAccounts, debitCards, creditCards, credentials, notes, holdings, reminders };
}

const SAMPLE_KEYS = [
  "contacts",
  "documents",
  "vehicles",
  "bankAccounts",
  "debitCards",
  "creditCards",
  "credentials",
  "notes",
  "holdings",
  "reminders",
] as const satisfies (keyof SampleData)[];

type Save = <K extends keyof SampleData>(key: K, item: SampleData[K][number]) => void;

export function addSampleData(existing: SampleData, sample: SampleData, save: Save) {
  let added = 0;
  function addMissing<K extends keyof SampleData>(key: K) {
    const ids = new Set(existing[key].map((item) => item.id));
    for (const item of sample[key]) {
      if (ids.has(item.id)) continue;
      save(key, item);
      added++;
    }
  }
  SAMPLE_KEYS.forEach((key) => addMissing(key));
  return added;
}
