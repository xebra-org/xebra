import type { Hub } from "./hub-list";
import { ENDPOINT_NAMES, type RouteInfo, isIndexedRoute } from "./routes";

export type SeoLocale = "en" | "es" | "pt-BR" | "fr";

export const SEO_LOCALES: readonly SeoLocale[] = ["en", "es", "pt-BR", "fr"] as const;

export interface RouteTemplateStrings {
  title: (from: string, to: string) => string;
  description: (from: string, to: string) => string;
  intro: (from: string, to: string) => string;
  atAGlance: string;
  howToSend: string;
  ifStuck: string;
  claimLink: string;
  /** The "At a glance" lines. */
  glance: (from: string, to: string) => string[];
  /** The "How to send" steps. */
  steps: (from: string, to: string) => string[];
  /** What to say when a delivery does not arrive: the usual case, into Stellar, and claim-only routes. */
  stuck: (to: string) => string;
  stuckStellar: string;
  stuckClaimed: (to: string) => string;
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
    glance: (from, to) => [`From: ${from}`, `To: ${to}`, "Coin: native USDC, over Circle's CCTP"],
    steps: (from, to) => [
      `Connect your ${from} wallet.`,
      `Enter the amount and the receiver's ${to} address.`,
      "Check the fees and what arrives, then sign.",
    ],
    stuck: (to) =>
      `The transfer is not lost. Once Circle has attested it, anyone can finish it on ${to} with the transaction hash.`,
    stuckStellar:
      "The transfer is not lost. Check that the receiving Stellar account has added USDC, then anyone can finish it with the transaction hash.",
    stuckClaimed: (to) =>
      `It does not arrive by itself. Once Circle has attested it, finish it on ${to} with the transaction hash.`,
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
    glance: (from, to) => [
      `Origen: ${from}`,
      `Destino: ${to}`,
      "Moneda: USDC nativo, sobre CCTP de Circle",
    ],
    steps: (from, to) => [
      `Conecta tu billetera de ${from}.`,
      `Escribe el monto y la dirección de ${to} del destinatario.`,
      "Revisa las comisiones y lo que llega, y firma.",
    ],
    stuck: (to) =>
      `La transferencia no se pierde. Cuando Circle la atestigua, cualquiera puede completarla en ${to} con el hash de la transacción.`,
    stuckStellar:
      "La transferencia no se pierde. Comprueba que la cuenta Stellar que recibe haya agregado USDC; después cualquiera puede completarla con el hash de la transacción.",
    stuckClaimed: (to) =>
      `No llega sola. Cuando Circle la atestigua, complétala en ${to} con el hash de la transacción.`,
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
    glance: (from, to) => [
      `Origem: ${from}`,
      `Destino: ${to}`,
      "Moeda: USDC nativo, via CCTP da Circle",
    ],
    steps: (from, to) => [
      `Conecte sua carteira da rede ${from}.`,
      `Informe o valor e o endereço do destinatário na rede ${to}.`,
      "Confira as taxas e o que chega, e assine.",
    ],
    stuck: (to) =>
      `A transferência não se perde. Depois que a Circle a atesta, qualquer pessoa pode concluí-la na rede ${to} com o hash da transação.`,
    stuckStellar:
      "A transferência não se perde. Confira se a conta Stellar que recebe adicionou USDC; depois qualquer pessoa pode concluí-la com o hash da transação.",
    stuckClaimed: (to) =>
      `Ela não chega sozinha. Depois que a Circle a atesta, conclua na rede ${to} com o hash da transação.`,
  },
  fr: {
    title: (from, to) => `Transférer de l'USDC de ${from} vers ${to}`,
    description: (from, to) =>
      `Envoyez de l'USDC natif de ${from} vers ${to} avec Xebra via CCTP de Circle. Sans jeton enveloppé et sans conservation.`,
    intro: (from, to) =>
      `Envoyez de l'USDC de ${from} vers ${to} avec Xebra. Circle brûle l'USDC sur ${from} et émet le même montant d'USDC natif sur ${to}.`,
    atAGlance: "En bref",
    howToSend: "Comment envoyer",
    ifStuck: "Si le transfert n'arrive pas",
    claimLink: "réclamer",
    glance: (from, to) => [
      `Origine\u00A0: ${from}`,
      `Destination\u00A0: ${to}`,
      "Devise\u00A0: USDC natif, via CCTP de Circle",
    ],
    steps: (from, to) => [
      `Connectez votre portefeuille ${from}.`,
      `Saisissez le montant et l'adresse ${to} du destinataire.`,
      "Vérifiez les frais et le montant reçu, puis signez.",
    ],
    stuck: (to) =>
      `Le transfert n'est pas perdu. Une fois attesté par Circle, n'importe qui peut le finaliser sur ${to} avec le hash de la transaction.`,
    stuckStellar:
      "Le transfert n'est pas perdu. Vérifiez que le compte Stellar destinataire a ajouté l'USDC, puis n'importe qui peut le finaliser avec le hash de la transaction.",
    stuckClaimed: (to) =>
      `Il n'arrive pas automatiquement. Une fois attesté par Circle, finalisez-le sur ${to} avec le hash de la transaction.`,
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
    description: (chain) =>
      `Todas las rutas activas de Xebra para enviar USDC nativo hacia y desde ${chain}.`,
    heading: (chain) => `Rutas de USDC para ${chain}`,
    routesLabel: "Rutas disponibles",
  },
  "pt-BR": {
    title: (chain) => `Enviar USDC de e para ${chain}`,
    description: (chain) =>
      `Todas as rotas ativas da Xebra para enviar USDC nativo de e para ${chain}.`,
    heading: (chain) => `Rotas de USDC para ${chain}`,
    routesLabel: "Rotas disponíveis",
  },
  fr: {
    title: (chain) => `Transférer de l'USDC depuis et vers ${chain}`,
    description: (chain) =>
      `Toutes les routes actives de Xebra pour envoyer de l'USDC natif depuis et vers ${chain}.`,
    heading: (chain) => `Routes USDC pour ${chain}`,
    routesLabel: "Routes disponibles",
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
  const stuck =
    route.to === "stellar"
      ? t.stuckStellar
      : route.via === "claimed"
        ? t.stuckClaimed(to)
        : t.stuck(to);
  const markdown = [
    `# ${title}`,
    t.intro(from, to),
    `## ${t.atAGlance}`,
    t
      .glance(from, to)
      .map((line) => `- ${line}`)
      .join("\n"),
    `## ${t.howToSend}`,
    t
      .steps(from, to)
      .map((step, i) => `${i + 1}. ${step}`)
      .join("\n"),
    `## ${t.ifStuck}`,
    `${stuck} [${t.claimLink}](/claim)`,
  ].join("\n\n");
  return {
    path: localePath(`/bridge/${route.slug}`, locale),
    title,
    description: t.description(from, to),
    markdown: `${markdown}\n`,
  };
}

/** Renders a hub page's localized title, description, and Markdown from the locale template. */
export function renderLocalizedHub(
  hub: Hub,
  routes: readonly RouteInfo[],
  locale: SeoLocale,
): { path: string; title: string; description: string; markdown: string } {
  const t = HUB_TEMPLATES[locale];
  const chain = ENDPOINT_NAMES[hub.chain];
  const matching = routes.filter((r) => r[hub.end] === hub.chain);
  const links = matching.map(
    (r) =>
      `- [${ENDPOINT_NAMES[r.from]} → ${ENDPOINT_NAMES[r.to]}](${localePath(`/bridge/${r.slug}`, locale)})`,
  );
  const title = t.title(chain);
  const markdown = [
    `# ${t.heading(chain)}`,
    t.description(chain),
    `## ${t.routesLabel}`,
    links.join("\n"),
  ].join("\n\n");
  return {
    path: localePath(hub.path, locale),
    title,
    description: t.description(chain),
    markdown: `${markdown}\n`,
  };
}

