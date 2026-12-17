import { SITE_URL } from "../site";
import { ENDPOINT_NAMES, type RouteInfo, isIndexedRoute } from "./routes";

export type SeoLocale = "en" | "es" | "pt-BR";

export const SEO_LOCALES: readonly SeoLocale[] = ["en", "es", "pt-BR"] as const;

export interface RouteTemplateStrings {
  title: (from: string, to: string) => string;
  description: (from: string, to: string) => string;
  intro: (from: string, to: string) => string;
  atAGlance: string;
  howToSend: string;
  ifStuck: string;
  claimLink: string;
}

export interface HubTemplateStrings {
  title: (chain: string) => string;
  description: (chain: string) => string;
  heading: (chain: string) => string;
  routesLabel: string;
}

export const ROUTE_TEMPLATES: Record<SeoLocale, RouteTemplateStrings> = {
  en: {
    title: (from, to) => `Bridge USDC from ${from} to ${to}`,
    description: (from, to) =>
      `Send native USDC from ${from} to ${to} over Circle's CCTP with Xebra. No wrapped tokens, no custody.`,
    intro: (from, to) =>
      `Send USDC from ${from} to ${to} with Xebra. Circle burns it on ${from} and mints the same amount of native USDC on ${to}.`,
    atAGlance: "At a glance",
    howToSend: "How to send",
    ifStuck: "If it does not arrive",
    claimLink: "claim",
  },
  es: {
    title: (from, to) => `Enviar USDC de ${from} a ${to}`,
    description: (from, to) =>
      `Envía USDC nativo de ${from} a ${to} con Xebra sobre CCTP de Circle. Sin tokens envueltos ni custodia.`,
    intro: (from, to) =>
      `Envía USDC de ${from} a ${to} con Xebra. Circle quema el USDC en ${from} y acuña la misma cantidad de USDC nativo en ${to}.`,
    atAGlance: "De un vistazo",
    howToSend: "Cómo enviar",
    ifStuck: "Si no llega",
    claimLink: "reclamar",
  },
  "pt-BR": {
    title: (from, to) => `Enviar USDC de ${from} para ${to}`,
    description: (from, to) =>
      `Envie USDC nativo de ${from} para ${to} com a Xebra via CCTP da Circle. Sem tokens embrulhados e sem custódia.`,
    intro: (from, to) =>
      `Envie USDC de ${from} para ${to} com a Xebra. A Circle queima o USDC em ${from} e emite a mesma quantia de USDC nativo em ${to}.`,
    atAGlance: "Resumo",
    howToSend: "Como enviar",
    ifStuck: "Se não chegar",
    claimLink: "resgatar",
  },
};

export const HUB_TEMPLATES: Record<SeoLocale, HubTemplateStrings> = {
  en: {
    title: (chain) => `Bridge USDC to and from ${chain}`,
    description: (chain) => `All live Xebra routes for sending native USDC to and from ${chain}.`,
    heading: (chain) => `USDC routes for ${chain}`,
    routesLabel: "Available routes",
  },
  es: {
    title: (chain) => `Enviar USDC hacia y desde ${chain}`,
    description: (chain) => `Todas las rutas activas de Xebra para enviar USDC nativo hacia y desde ${chain}.`,
    heading: (chain) => `Rutas de USDC para ${chain}`,
    routesLabel: "Rutas disponibles",
  },
  "pt-BR": {
    title: (chain) => `Enviar USDC de e para ${chain}`,
    description: (chain) => `Todas as rotas ativas da Xebra para enviar USDC nativo de e para ${chain}.`,
    heading: (chain) => `Rotas de USDC para ${chain}`,
    routesLabel: "Rotas disponíveis",
  },
};

/** Prefix a site path for a locale (`en` stays unprefixed at the root). */
export function localePath(path: string, locale: SeoLocale): string {
  const clean = path.startsWith("/") ? path : `/${path}`;
  return locale === "en" ? clean : `/${locale}${clean}`;
}

/** Renders a route page's localized title, description, and Markdown from the locale template. */
export function renderLocalizedRoute(
  route: RouteInfo,
  locale: SeoLocale,
): { path: string; title: string; description: string; markdown: string } {
  const t = ROUTE_TEMPLATES[locale];
  const from = ENDPOINT_NAMES[route.from];
  const to = ENDPOINT_NAMES[route.to];
  const title = t.title(from, to);
  return {
    path: localePath(`/bridge/${route.slug}`, locale),
    title,
    description: t.description(from, to),
    markdown: `# ${title}\n\n${t.intro(from, to)}\n\n## ${t.atAGlance}\n\n## ${t.howToSend}\n\n## ${t.ifStuck}\n\n[${t.claimLink}](/claim)\n`,
  };
}

/**
 * Returns `hreflang` alternates ONLY for locales that have a translated page.
 * For route pages, returns an empty map if the route is not indexed (`isIndexedRoute`).
 */
export function sitemapAlternates(
  path: string,
  translatedLocales: readonly SeoLocale[],
  route?: Pick<RouteInfo, "from" | "to">,
): Record<string, string> {
  if (route && !isIndexedRoute(route)) return {};
  const alternates: Record<string, string> = {};
  for (const locale of translatedLocales) {
    if (!Object.hasOwn(ROUTE_TEMPLATES, locale)) continue;
    alternates[locale] = `${SITE_URL}${localePath(path, locale)}`;
  }
  return alternates;
}
