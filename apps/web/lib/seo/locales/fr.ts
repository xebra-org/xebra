import { FEES } from "../facts";
import type { Faq } from "../faq";

/**
 * French (`fr`) content pages: FAQ, fees, how it works, security, route and hub templates.
 * Every numeric figure is interpolated from `FEES`.
 */
export const FR_SEO_LOCALE = "fr" as const;

export const frFaq: Faq[] = [
  {
    q: "L'USDC reçu est-il natif ou enveloppé\u00A0?",
    a: "C'est de l'USDC natif émis par Circle. Circle brûle l'USDC sur le réseau source et émet le même montant sur le réseau de destination via CCTP.",
  },
  {
    q: "Combien coûte un transfert\u00A0?",
    a: `Les frais de Xebra sont de ${FEES.bps / 100}\u00A0% du montant, au minimum ${FEES.minFeeUsdc} USDC. Les frais de livraison de Circle sont inclus sur les routes utilisant un contrat Xebra.`,
  },
  {
    q: "Combien de temps prend la livraison\u00A0?",
    a: "Généralement quelques minutes\u00A0: le temps que le réseau source finalise, que Circle atteste la combustion et que le service de livraison émette l'USDC à destination.",
  },
  {
    q: "Que faire si la livraison échoue\u00A0?",
    a: "Rien n'est perdu. Une fois l'attestation publiée par Circle, n'importe qui peut finaliser l'émission sur /claim en payant le gaz du réseau de destination.",
  },
];

export const frPages = {
  fees: {
    title: "Frais pour transférer de l'USDC",
    description: `Combien coûte un transfert Xebra\u00A0: ${FEES.bps / 100}\u00A0% du montant (minimum ${FEES.minFeeUsdc} USDC), frais de livraison Circle inclus.`,
    markdown: `# Frais pour transférer de l'USDC avec Xebra

Le pont affiche toujours exactement ce que le destinataire recevra avant votre signature, lu en direct sur les contrats et chez Circle.

## Depuis Stellar

Les frais de Xebra sont de **${FEES.bps / 100}\u00A0% du montant, au minimum ${FEES.minFeeUsdc} USDC**. Chaque transfert va de ${FEES.minTransferUsdc} à ${FEES.stellarMaxTransferUsdc} USDC (au ${FEES.asOf}).
`,
  },
  howItWorks: {
    title: "Comment l'USDC circule entre réseaux",
    description:
      "Comment fonctionne un transfert Xebra\u00A0: Circle brûle l'USDC à la source, atteste et émet de l'USDC natif à destination.",
    markdown: `# Comment Xebra déplace l'USDC entre réseaux

1. **Combustion.** Vous envoyez de l'USDC au contrat Circle sur le réseau source.
2. **Attestation.** Circle attend la finalité et signe une attestation publique.
3. **Émission.** Le service de livraison de Circle soumet l'attestation et émet de l'USDC natif au destinataire.
`,
  },
  security: {
    title: "Sécurité, contrats et conservation",
    description:
      "Contrats Xebra, absence de conservation, plafonds par transfert, gouvernance à 48 heures et statut d'audit.",
    markdown: `# Sécurité, contrats et conservation

- **Sans conservation\u00A0:** la combustion, l'attestation et l'émission passent par les contrats de Circle.
- **Plafonds\u00A0:** ${FEES.minTransferUsdc} à ${FEES.stellarMaxTransferUsdc} USDC depuis Stellar et ${FEES.minTransferUsdc} à ${FEES.arcMaxTransferUsdc} USDC depuis Arc (au ${FEES.asOf}).
- **Audits\u00A0:** les contrats n'ont **pas encore fait l'objet d'un audit externe**.
`,
  },
  routeTemplate: {
    title: (from: string, to: string) => `Transférer de l'USDC de ${from} vers ${to}`,
    description: (from: string, to: string) =>
      `Envoyez de l'USDC natif de ${from} vers ${to} avec Xebra via CCTP de Circle.`,
    atAGlance: "En bref",
    howToSend: "Comment envoyer",
    ifStuck: "En cas de blocage",
  },
  hubTemplate: {
    title: (chain: string) => `Transférer de l'USDC depuis et vers ${chain}`,
    description: (chain: string) =>
      `Toutes les routes actives de Xebra pour envoyer de l'USDC natif depuis et vers ${chain}.`,
    heading: (chain: string) => `Routes USDC pour ${chain}`,
  },
} as const;
