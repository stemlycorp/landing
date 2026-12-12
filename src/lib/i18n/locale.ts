export const locales = ["en", "ko"] as const;

export type Locale = (typeof locales)[number];

export const localeForPath = (path: string): Locale =>
  path.split("/")[1] === "ko" ? "ko" : "en";

export const normalizePath = (path: string) => {
  if (!path) return "/";
  const prefixed = path.startsWith("/") ? path : `/${path}`;
  return prefixed.replace(/\/{2,}/g, "/");
};

export const prefixForLang = (lang: Locale) => (lang === "ko" ? "/ko" : "/en");

export const hrefForLang = (lang: Locale, path: string) =>
  path === "/" ? prefixForLang(lang) : normalizePath(`${prefixForLang(lang)}/${path}`);

export const otherLocale = (lang: Locale): Locale => (lang === "ko" ? "en" : "ko");
