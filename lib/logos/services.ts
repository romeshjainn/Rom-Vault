import type { BrandIconKey } from "@/lib/logos/icons";

export type ServiceCategory =
  | "social"
  | "google"
  | "microsoft"
  | "apple"
  | "shopping"
  | "banking"
  | "payments"
  | "government"
  | "developer"
  | "entertainment"
  | "travel"
  | "telecom"
  | "productivity"
  | "security"
  | "education";

export type ServiceBrand = {
  id: string;
  name: string;
  category: ServiceCategory;
  domains: string[];
  aliases?: string[];
  icon: BrandIconKey | null;
  exact?: boolean;
};

const s = (
  id: string,
  name: string,
  category: ServiceCategory,
  icon: BrandIconKey | null,
  domains: string[],
  aliases: string[] = [],
  exact = false
): ServiceBrand => ({ id, name, category, icon, domains, aliases, exact: exact || undefined });

export const serviceBrands: ServiceBrand[] = [
  s("instagram", "Instagram", "social", "instagram", ["instagram.com", "instagr.am"], ["insta"]),
  s("facebook", "Facebook", "social", "facebook", ["facebook.com", "fb.com", "fb.me"], ["fb"]),
  s("whatsapp", "WhatsApp", "social", "whatsapp", ["whatsapp.com", "whatsapp.net", "wa.me"], ["whats app"]),
  s("x", "X (Twitter)", "social", "x", ["x.com", "twitter.com"], ["x", "twitter", "twitter x"]),
  s("linkedin", "LinkedIn", "social", null, ["linkedin.com", "lnkd.in"], ["linked in"]),
  s("youtube", "YouTube", "social", "youtube", ["youtube.com", "youtu.be"], ["yt"]),
  s("reddit", "Reddit", "social", "reddit", ["reddit.com", "redd.it"]),
  s("pinterest", "Pinterest", "social", "pinterest", ["pinterest.com"]),
  s("snapchat", "Snapchat", "social", "snapchat", ["snapchat.com"], []),
  s("tiktok", "TikTok", "social", "tiktok", ["tiktok.com"]),
  s("telegram", "Telegram", "social", "telegram", ["telegram.org", "telegram.me", "t.me"]),
  s("discord", "Discord", "social", "discord", ["discord.com", "discord.gg", "discordapp.com"]),
  s("twitch", "Twitch", "social", "twitch", ["twitch.tv"]),
  s("quora", "Quora", "social", "quora", ["quora.com"]),
  s("tumblr", "Tumblr", "social", "tumblr", ["tumblr.com"], [], true),
  s("medium", "Medium", "social", "medium", ["medium.com"], [], true),
  s("tinder", "Tinder", "social", "tinder", ["tinder.com", "gotinder.com"]),

  s("google", "Google", "google", "google", ["google.com", "google.co.in", "google.co.uk", "google.ca", "google.com.au"], ["google account"]),
  s("gmail", "Gmail", "google", "gmail", ["gmail.com", "googlemail.com", "mail.google.com"], ["google mail"]),
  s("googledrive", "Google Drive", "google", "googledrive", ["drive.google.com"]),
  s("googlesites", "Google Sites", "google", null, ["sites.google.com"]),
  s("googlemaps", "Google Maps", "google", "googlemaps", ["maps.google.com"]),
  s("googlepay", "Google Pay", "payments", "googlepay", ["pay.google.com"], ["gpay", "g pay"]),
  s("gemini", "Google Gemini", "google", "googlegemini", ["gemini.google.com"], ["gemini"]),
  s("firebase", "Firebase", "developer", "firebase", ["firebase.google.com", "firebase.com"]),
  s("youtubemusic", "YouTube Music", "entertainment", "youtubemusic", ["music.youtube.com"]),

  s("microsoft", "Microsoft", "microsoft", null, ["microsoft.com", "live.com", "office.com", "microsoftonline.com", "windows.com", "azure.com"], ["microsoft account", "ms account"]),
  s("outlook", "Outlook", "microsoft", null, ["outlook.com", "hotmail.com", "outlook.live.com"], ["hotmail"]),
  s("onedrive", "OneDrive", "microsoft", null, ["onedrive.live.com", "onedrive.com"]),
  s("skype", "Skype", "microsoft", null, ["skype.com"]),
  s("xbox", "Xbox", "microsoft", null, ["xbox.com"]),

  s("apple", "Apple", "apple", "apple", ["apple.com"], ["apple id", "appleid"]),
  s("icloud", "iCloud", "apple", "icloud", ["icloud.com"]),
  s("applemusic", "Apple Music", "entertainment", "applemusic", ["music.apple.com"]),
  s("appletv", "Apple TV", "entertainment", "appletv", ["tv.apple.com"], ["apple tv plus"]),

  s("amazon", "Amazon", "shopping", null, ["amazon.com", "amazon.in", "amazon.co.uk", "amazon.ca", "amazon.de", "amazon.ae", "amazon.sg", "amazon.co.jp", "amazon.com.au", "amzn.in", "amzn.to"]),
  s("primevideo", "Prime Video", "entertainment", null, ["primevideo.com"], ["amazon prime", "amazon prime video"]),
  s("aws", "Amazon Web Services", "developer", null, ["aws.amazon.com", "amazonaws.com"], ["aws"]),
  s("audible", "Audible", "entertainment", "audible", ["audible.com", "audible.in"]),
  s("flipkart", "Flipkart", "shopping", null, ["flipkart.com", "fkrt.it"]),
  s("myntra", "Myntra", "shopping", null, ["myntra.com"]),
  s("meesho", "Meesho", "shopping", null, ["meesho.com"]),
  s("ajio", "Ajio", "shopping", null, ["ajio.com"]),
  s("nykaa", "Nykaa", "shopping", null, ["nykaa.com"]),
  s("bigbasket", "BigBasket", "shopping", "bigbasket", ["bigbasket.com"], ["big basket"]),
  s("blinkit", "Blinkit", "shopping", null, ["blinkit.com"]),
  s("swiggy", "Swiggy", "shopping", "swiggy", ["swiggy.com", "swiggy.in"]),
  s("zomato", "Zomato", "shopping", "zomato", ["zomato.com"]),
  s("ebay", "eBay", "shopping", "ebay", ["ebay.com", "ebay.in", "ebay.co.uk"]),
  s("etsy", "Etsy", "shopping", "etsy", ["etsy.com"]),
  s("aliexpress", "AliExpress", "shopping", "aliexpress", ["aliexpress.com"]),
  s("alibaba", "Alibaba.com", "shopping", "alibaba", ["alibaba.com"]),
  s("shopify", "Shopify", "shopping", "shopify", ["shopify.com"]),

  s("uber", "Uber", "travel", "uber", ["uber.com"]),
  s("ola", "Ola", "travel", null, ["olacabs.com"], ["ola cabs"]),
  s("airbnb", "Airbnb", "travel", "airbnb", ["airbnb.com", "airbnb.co.in"]),
  s("booking", "Booking.com", "travel", "booking", ["booking.com"], ["booking"]),
  s("expedia", "Expedia", "travel", "expedia", ["expedia.com"]),
  s("makemytrip", "MakeMyTrip", "travel", null, ["makemytrip.com"], ["mmt"]),
  s("irctc", "IRCTC", "government", null, ["irctc.co.in"], ["irctc rail connect"]),
  s("bookmyshow", "BookMyShow", "entertainment", "bookmyshow", ["bookmyshow.com"], []),

  s("jio", "Jio", "telecom", "jio", ["jio.com"], ["reliance jio", "myjio"]),
  s("airtel", "Airtel", "telecom", "airtel", ["airtel.in", "airtel.com"], ["airtel thanks"]),
  s("vi", "Vi (Vodafone Idea)", "telecom", null, ["myvi.in"], ["vi", "vodafone idea"]),
  s("vodafone", "Vodafone", "telecom", "vodafone", ["vodafone.com"]),
  s("bsnl", "BSNL", "telecom", null, ["bsnl.co.in"]),

  s("paytm", "Paytm", "payments", "paytm", ["paytm.com"]),
  s("phonepe", "PhonePe", "payments", "phonepe", ["phonepe.com"], ["phone pe"]),
  s("razorpay", "Razorpay", "payments", "razorpay", ["razorpay.com"]),
  s("paypal", "PayPal", "payments", "paypal", ["paypal.com"]),
  s("stripe", "Stripe", "payments", "stripe", ["stripe.com"]),
  s("wise", "Wise", "payments", "wise", ["wise.com"], ["transferwise"]),
  s("revolut", "Revolut", "payments", "revolut", ["revolut.com"]),
  s("cred", "CRED", "payments", null, ["cred.club"]),
  s("bhim", "BHIM UPI", "payments", null, ["bhimupi.org.in"], ["bhim", "bhim upi"]),
  s("mobikwik", "MobiKwik", "payments", null, ["mobikwik.com"]),
  s("zerodha", "Zerodha", "payments", "zerodha", ["zerodha.com"], []),
  s("groww", "Groww", "payments", null, ["groww.in"]),
  s("upstox", "Upstox", "payments", null, ["upstox.com"]),
  s("coinbase", "Coinbase", "payments", "coinbase", ["coinbase.com"]),
  s("binance", "Binance", "payments", "binance", ["binance.com"]),

  s("hdfc", "HDFC Bank", "banking", "hdfcbank", ["hdfcbank.com"], ["hdfc", "hdfc netbanking"]),
  s("icici", "ICICI Bank", "banking", "icicibank", ["icicibank.com"], ["icici", "icici netbanking"]),
  s("axis", "Axis Bank", "banking", "axisbank", ["axisbank.com"], ["axis", "axis netbanking"]),
  s("sbi", "State Bank of India", "banking", null, ["sbi.co.in", "onlinesbi.sbi", "onlinesbi.com"], ["sbi", "sbi yono", "yono sbi"]),
  s("kotak", "Kotak Mahindra Bank", "banking", null, ["kotak.com"], ["kotak", "kotak 811"]),
  s("au", "AU Small Finance Bank", "banking", null, ["aubank.in"], ["au bank", "au small finance"]),
  s("yes", "YES Bank", "banking", null, ["yesbank.in"], ["yes bank"]),
  s("indusind", "IndusInd Bank", "banking", null, ["indusind.com"], ["indusind"]),
  s("idfc", "IDFC FIRST Bank", "banking", null, ["idfcfirstbank.com"], ["idfc", "idfc first"]),
  s("pnb", "Punjab National Bank", "banking", null, ["pnbindia.in"], ["pnb"]),
  s("bob", "Bank of Baroda", "banking", null, ["bankofbaroda.in", "bankofbaroda.com"], ["bank of baroda", "baroda"]),
  s("canara", "Canara Bank", "banking", null, ["canarabank.com"], ["canara"]),
  s("union", "Union Bank of India", "banking", null, ["unionbankofindia.co.in"], ["union bank", "union bank of india"]),
  s("federal", "Federal Bank", "banking", null, ["federalbank.co.in"], ["federal"]),
  s("idbi", "IDBI Bank", "banking", null, ["idbibank.in"], ["idbi"]),
  s("hsbc", "HSBC", "banking", "hsbc", ["hsbc.com", "hsbc.co.in"]),
  s("chase", "Chase", "banking", "chase", ["chase.com"], ["jpmorgan chase"]),
  s("bankofamerica", "Bank of America", "banking", "bankofamerica", ["bankofamerica.com"], ["bofa"]),
  s("wellsfargo", "Wells Fargo", "banking", "wellsfargo", ["wellsfargo.com"]),
  s("barclays", "Barclays", "banking", "barclays", ["barclays.com", "barclays.co.uk"]),
  s("amex", "American Express", "banking", "americanexpress", ["americanexpress.com", "amex.com", "americanexpress.co.in"], ["amex"]),

  s("incometax", "Income Tax India", "government", null, ["incometax.gov.in", "incometaxindiaefiling.gov.in"], ["income tax", "income tax efiling"]),
  s("uidai", "Aadhaar (UIDAI)", "government", null, ["uidai.gov.in"], ["aadhaar", "aadhar", "uidai"]),
  s("digilocker", "DigiLocker", "government", null, ["digilocker.gov.in"], ["digi locker"]),
  s("epfo", "EPFO", "government", null, ["epfindia.gov.in", "unifiedportal-mem.epfindia.gov.in"], ["epfo", "epf", "pf portal"]),
  s("passport", "Passport Seva", "government", null, ["passportindia.gov.in"], ["passport seva", "passport india"]),
  s("parivahan", "Parivahan (Transport)", "government", null, ["parivahan.gov.in"], ["parivahan", "sarathi", "vahan"]),
  s("gst", "GST Portal", "government", null, ["gst.gov.in"], ["gst"]),
  s("umang", "UMANG", "government", null, ["umang.gov.in"], ["umang"]),

  s("netflix", "Netflix", "entertainment", "netflix", ["netflix.com"]),
  s("spotify", "Spotify", "entertainment", "spotify", ["spotify.com"]),
  s("hbo", "HBO", "entertainment", "hbo", ["hbo.com"], ["hbo max"]),
  s("paramountplus", "Paramount+", "entertainment", "paramountplus", ["paramountplus.com"], ["paramount plus"]),
  s("crunchyroll", "Crunchyroll", "entertainment", "crunchyroll", ["crunchyroll.com"]),
  s("hotstar", "JioHotstar", "entertainment", null, ["hotstar.com", "jiohotstar.com", "disneyplus.com"], ["hotstar", "disney hotstar", "disney plus hotstar", "disney plus", "disney+"]),
  s("sonyliv", "SonyLIV", "entertainment", null, ["sonyliv.com"], ["sony liv"]),
  s("zee5", "ZEE5", "entertainment", null, ["zee5.com"]),
  s("hulu", "Hulu", "entertainment", null, ["hulu.com"]),
  s("steam", "Steam", "entertainment", "steam", ["steampowered.com", "steamcommunity.com"]),
  s("epicgames", "Epic Games", "entertainment", "epicgames", ["epicgames.com"], []),
  s("playstation", "PlayStation", "entertainment", "playstation", ["playstation.com"], ["psn"]),
  s("ubisoft", "Ubisoft", "entertainment", "ubisoft", ["ubisoft.com"]),
  s("soundcloud", "SoundCloud", "entertainment", "soundcloud", ["soundcloud.com"]),
  s("deezer", "Deezer", "entertainment", "deezer", ["deezer.com"]),
  s("tidal", "TIDAL", "entertainment", "tidal", ["tidal.com"]),
  s("vimeo", "Vimeo", "entertainment", "vimeo", ["vimeo.com"]),
  s("goodreads", "Goodreads", "entertainment", "goodreads", ["goodreads.com"]),

  s("github", "GitHub", "developer", "github", ["github.com"], ["git hub"]),
  s("gitlab", "GitLab", "developer", "gitlab", ["gitlab.com"]),
  s("bitbucket", "Bitbucket", "developer", "bitbucket", ["bitbucket.org"]),
  s("vercel", "Vercel", "developer", "vercel", ["vercel.com"]),
  s("netlify", "Netlify", "developer", "netlify", ["netlify.com"]),
  s("cloudflare", "Cloudflare", "developer", "cloudflare", ["cloudflare.com"]),
  s("npm", "npm", "developer", "npm", ["npmjs.com"], ["npmjs"]),
  s("docker", "Docker", "developer", "docker", ["docker.com", "docker.io"]),
  s("stackoverflow", "Stack Overflow", "developer", "stackoverflow", ["stackoverflow.com"], ["stack overflow"]),
  s("supabase", "Supabase", "developer", "supabase", ["supabase.com", "supabase.io"]),
  s("postman", "Postman", "developer", "postman", ["postman.com"]),
  s("jetbrains", "JetBrains", "developer", "jetbrains", ["jetbrains.com"]),
  s("digitalocean", "DigitalOcean", "developer", "digitalocean", ["digitalocean.com"], ["digital ocean"]),
  s("sentry", "Sentry", "developer", "sentry", ["sentry.io"]),
  s("huggingface", "Hugging Face", "developer", "huggingface", ["huggingface.co"]),
  s("kaggle", "Kaggle", "developer", "kaggle", ["kaggle.com"]),
  s("leetcode", "LeetCode", "developer", "leetcode", ["leetcode.com"]),
  s("anthropic", "Anthropic", "developer", "anthropic", ["anthropic.com"]),
  s("claude", "Claude", "developer", "claude", ["claude.ai"]),
  s("openai", "OpenAI", "developer", null, ["openai.com", "chatgpt.com"], ["chatgpt", "chat gpt"]),
  s("wordpress", "WordPress", "developer", "wordpress", ["wordpress.com", "wordpress.org"], [], true),

  s("figma", "Figma", "productivity", "figma", ["figma.com"]),
  s("notion", "Notion", "productivity", "notion", ["notion.so", "notion.com"]),
  s("atlassian", "Atlassian", "productivity", "atlassian", ["atlassian.com", "atlassian.net"], ["jira", "confluence"]),
  s("trello", "Trello", "productivity", "trello", ["trello.com"]),
  s("asana", "Asana", "productivity", "asana", ["asana.com"]),
  s("linear", "Linear", "productivity", "linear", ["linear.app"]),
  s("evernote", "Evernote", "productivity", "evernote", ["evernote.com"]),
  s("dropbox", "Dropbox", "productivity", "dropbox", ["dropbox.com"]),
  s("zoom", "Zoom", "productivity", "zoom", ["zoom.us"]),
  s("webex", "Webex", "productivity", "webex", ["webex.com"]),
  s("slack", "Slack", "productivity", null, ["slack.com"]),
  s("canva", "Canva", "productivity", null, ["canva.com"]),
  s("adobe", "Adobe", "productivity", null, ["adobe.com"]),
  s("yahoo", "Yahoo", "productivity", null, ["yahoo.com", "ymail.com"], ["yahoo mail"]),
  s("protonmail", "Proton Mail", "productivity", "protonmail", ["protonmail.com", "mail.proton.me"], ["proton mail"]),
  s("proton", "Proton", "productivity", "proton", ["proton.me"]),

  s("1password", "1Password", "security", "1password", ["1password.com"], ["one password"]),
  s("lastpass", "LastPass", "security", "lastpass", ["lastpass.com"]),
  s("bitwarden", "Bitwarden", "security", "bitwarden", ["bitwarden.com"]),
  s("dashlane", "Dashlane", "security", "dashlane", ["dashlane.com"]),

  s("coursera", "Coursera", "education", "coursera", ["coursera.org"]),
  s("udemy", "Udemy", "education", "udemy", ["udemy.com"]),
  s("duolingo", "Duolingo", "education", "duolingo", ["duolingo.com"]),
];
