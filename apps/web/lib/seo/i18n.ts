import type { Hub } from "./hub-list";
import { ENDPOINT_NAMES, type RouteInfo, isIndexedRoute, isTranslatedRoute } from "./routes";

export type SeoLocale = "en" | "es" | "pt-BR" | "fr" | "ru";

export const SEO_LOCALES: readonly SeoLocale[] = ["en", "es", "pt-BR", "fr", "ru"] as const;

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

/** A hub lists one direction only, so "to" and "from" need their own words. */
interface HubText {
  title: (chain: string) => string;
  description: (chain: string) => string;
  heading: (chain: string) => string;
}

export interface HubTemplateStrings {
  to: HubText;
  from: HubText;
  routesLabel: string;
}

/** "de Base", but "d’Aptos". */
const de = (name: string) => (/^[aeiouh]/i.test(name) ? `d’${name}` : `de ${name}`);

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
      `La transferencia no se pierde. Cuando Circle la firma, cualquiera puede completarla en ${to} con el hash de la transacción.`,
    stuckStellar:
      "La transferencia no se pierde. Comprueba que la cuenta Stellar que recibe haya agregado USDC; después cualquiera puede completarla con el hash de la transacción.",
    stuckClaimed: (to) =>
      `No llega sola. Cuando Circle la firma, complétala en ${to} con el hash de la transacción.`,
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
    claimLink: "concluir",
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
    title: (from, to) => `Transférer de l'USDC ${de(from)} vers ${to}`,
    description: (from, to) =>
      `Envoyez de l'USDC natif ${de(from)} vers ${to} avec Xebra, via le CCTP de Circle. Aucun jeton enveloppé, et Xebra ne détient pas vos fonds.`,
    intro: (from, to) =>
      `Envoyez de l'USDC ${de(from)} vers ${to} avec Xebra. Circle brûle l'USDC sur ${from} et émet le même montant d'USDC natif sur ${to}.`,
    atAGlance: "En bref",
    howToSend: "Comment envoyer",
    ifStuck: "Si le transfert n'arrive pas",
    claimLink: "réclamer",
    glance: (from, to) => [
      `Origine\u00A0: ${from}`,
      `Destination\u00A0: ${to}`,
      "Devise\u00A0: USDC natif, via le CCTP de Circle",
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
  ru: {
    title: (from, to) => `Перевести USDC из ${from} в ${to}`,
    description: (from, to) =>
      `Отправьте нативные USDC из ${from} в ${to} с Xebra через CCTP от Circle. Без обёрнутых токенов, и Xebra не хранит ваши средства.`,
    intro: (from, to) =>
      `Отправьте USDC из ${from} в ${to} с Xebra. Circle сжигает их в ${from} и выпускает столько же нативных USDC в ${to}.`,
    atAGlance: "Коротко",
    howToSend: "Как отправить",
    ifStuck: "Если перевод не дошёл",
    claimLink: "завершить перевод",
    glance: (from, to) => [
      `Откуда: ${from}`,
      `Куда: ${to}`,
      "Монета: нативные USDC, через CCTP от Circle",
    ],
    steps: (from, to) => [
      `Подключите кошелёк ${from}.`,
      `Введите сумму и адрес получателя в ${to}.`,
      "Проверьте комиссии и сумму к получению, затем подпишите.",
    ],
    stuck: (to) =>
      `Перевод не потерян. Когда Circle подтвердит его, завершить перевод в ${to} может любой по хэшу транзакции.`,
    stuckStellar:
      "Перевод не потерян. Проверьте, что на счёте получателя в Stellar добавлен USDC; после этого завершить перевод может любой по хэшу транзакции.",
    stuckClaimed: (to) =>
      `Он не приходит сам. Когда Circle подтвердит его, завершите перевод в ${to} по хэшу транзакции.`,
  },
};

export const HUB_TEMPLATES: Record<SeoLocale, HubTemplateStrings> = {
  en: {
    to: {
      title: (chain) => `Send USDC to ${chain}`,
      description: (chain) => `All live Xebra routes for sending native USDC to ${chain}.`,
      heading: (chain) => `USDC routes to ${chain}`,
    },
    from: {
      title: (chain) => `Send USDC from ${chain}`,
      description: (chain) => `All live Xebra routes for sending native USDC from ${chain}.`,
      heading: (chain) => `USDC routes from ${chain}`,
    },
    routesLabel: "Available routes",
  },
  es: {
    to: {
      title: (chain) => `Enviar USDC a ${chain}`,
      description: (chain) =>
        `Todas las rutas activas de Xebra para enviar USDC nativo a ${chain}.`,
      heading: (chain) => `Rutas de USDC hacia ${chain}`,
    },
    from: {
      title: (chain) => `Enviar USDC desde ${chain}`,
      description: (chain) =>
        `Todas las rutas activas de Xebra para enviar USDC nativo desde ${chain}.`,
      heading: (chain) => `Rutas de USDC desde ${chain}`,
    },
    routesLabel: "Rutas disponibles",
  },
  "pt-BR": {
    to: {
      title: (chain) => `Enviar USDC para ${chain}`,
      description: (chain) =>
        `Todas as rotas ativas da Xebra para enviar USDC nativo para ${chain}.`,
      heading: (chain) => `Rotas de USDC para ${chain}`,
    },
    from: {
      title: (chain) => `Enviar USDC de ${chain}`,
      description: (chain) => `Todas as rotas ativas da Xebra para enviar USDC nativo de ${chain}.`,
      heading: (chain) => `Rotas de USDC saindo de ${chain}`,
    },
    routesLabel: "Rotas disponíveis",
  },
  fr: {
    to: {
      title: (chain) => `Envoyer des USDC vers ${chain}`,
      description: (chain) =>
        `Toutes les routes actives de Xebra pour envoyer des USDC natifs vers ${chain}.`,
      heading: (chain) => `Routes USDC vers ${chain}`,
    },
    from: {
      title: (chain) => `Envoyer des USDC depuis ${chain}`,
      description: (chain) =>
        `Toutes les routes actives de Xebra pour envoyer des USDC natifs depuis ${chain}.`,
      heading: (chain) => `Routes USDC depuis ${chain}`,
    },
    routesLabel: "Routes disponibles",
  },
  ru: {
    to: {
      title: (chain) => `Отправить USDC в ${chain}`,
      description: (chain) =>
        `Все работающие маршруты Xebra для отправки нативных USDC в ${chain}.`,
      heading: (chain) => `Маршруты USDC в ${chain}`,
    },
    from: {
      title: (chain) => `Отправить USDC из ${chain}`,
      description: (chain) =>
        `Все работающие маршруты Xebra для отправки нативных USDC из ${chain}.`,
      heading: (chain) => `Маршруты USDC из ${chain}`,
    },
    routesLabel: "Доступные маршруты",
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
  const text = t[hub.end];
  const chain = ENDPOINT_NAMES[hub.chain];
  const matching = routes.filter((r) => r[hub.end] === hub.chain);
  // Not every route into an EVM chain is translated: those link to the English page.
  const links = matching.map((r) => {
    const path = `/bridge/${r.slug}`;
    const href = isTranslatedRoute(r) ? localePath(path, locale) : path;
    return `- [${ENDPOINT_NAMES[r.from]} → ${ENDPOINT_NAMES[r.to]}](${href})`;
  });
  const title = text.title(chain);
  const markdown = [
    `# ${text.heading(chain)}`,
    text.description(chain),
    `## ${t.routesLabel}`,
    links.join("\n"),
  ].join("\n\n");
  return {
    path: localePath(hub.path, locale),
    title,
    description: text.description(chain),
    markdown: `${markdown}\n`,
  };
}
