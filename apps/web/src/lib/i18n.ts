export const SUPPORTED_LOCALES = ["en", "hi", "es"] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];
export type MessageKey = keyof typeof EN_MESSAGES;

export const LOCALE_STORAGE_KEY = "hms-locale";
export const DEFAULT_LOCALE: Locale = "en";

export const EN_MESSAGES = {
  language: "Language",
  signOut: "Sign out",
  dashboardTitle: "Dashboard",
  dashboardSubtitle:
    "Your hostel at a glance — occupancy, pending gate passes, open complaints and fees due will appear here as each module lands. Use the sidebar to reach the areas your role can access.",
  welcomeUser: "Welcome, {name}",
} as const;

export type MessageCatalog = Record<MessageKey, string>;

const HI_MESSAGES: MessageCatalog = {
  language: "भाषा",
  signOut: "साइन आउट करें",
  dashboardTitle: "डैशबोर्ड",
  dashboardSubtitle:
    "एक नजर में आपका छात्रावास — ऑक्यूपेंसी, लंबित गेट पास, खुली शिकायतें और देय शुल्क यहाँ दिखाई देंगे। अपनी भूमिका के अनुसार क्षेत्रों तक पहुँचने के लिए साइडबार का उपयोग करें।",
  welcomeUser: "स्वागत है, {name}",
};

const ES_MESSAGES: MessageCatalog = {
  language: "Idioma",
  signOut: "Cerrar sesión",
  dashboardTitle: "Panel",
  dashboardSubtitle:
    "Tu residencia de un vistazo: ocupación, pases pendientes, reclamaciones abiertas y cuotas aparecerán aquí. Usa la barra lateral para acceder a las áreas de tu rol.",
  welcomeUser: "Bienvenido, {name}",
};

export const CATALOGS: Record<Locale, MessageCatalog> = {
  en: EN_MESSAGES,
  hi: HI_MESSAGES,
  es: ES_MESSAGES,
};

export function isSupportedLocale(value: string | null | undefined): value is Locale {
  return (
    value !== null &&
    value !== undefined &&
    (SUPPORTED_LOCALES as readonly string[]).includes(value)
  );
}

/** Exact locale, then language prefix (`hi-IN` → `hi`), then English. */
export function resolveLocale(candidate: string | null | undefined): Locale {
  if (candidate && isSupportedLocale(candidate)) return candidate;
  const prefix = candidate?.split("-")[0]?.toLowerCase();
  return prefix && isSupportedLocale(prefix) ? prefix : DEFAULT_LOCALE;
}

/**
 * Translates a key in the requested locale, falling back to English for
 * missing entries, then interpolates `{param}` placeholders.
 */
export function translate(
  locale: Locale,
  key: MessageKey,
  params: Record<string, string> = {},
): string {
  const template = CATALOGS[locale][key] ?? EN_MESSAGES[key];
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? (params[name] ?? match) : match,
  );
}
