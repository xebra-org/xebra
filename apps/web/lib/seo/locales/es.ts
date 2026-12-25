import { FEES } from "../facts";
import type { Faq } from "../faq";
import { guideUrl } from "./guides";

/**
 * Spanish (`es`) copy for the written SEO pages and route/hub templates:
 * FAQ, fees, how it works, security, route template, and hub template.
 * Every numeric figure is interpolated from `FEES`, never hardcoded.
 */
export const ES_SEO_LOCALE = "es" as const;

export const esFaq: Faq[] = [
  {
    q: "¿El USDC que llega es nativo o envuelto?",
    a: "Es USDC nativo emitido por Circle. Circle quema el USDC en la red de origen y acuña la misma cantidad en la red de destino mediante CCTP.",
  },
  {
    q: "¿Cuánto cuesta una transferencia?",
    a: `La comisión de Xebra es del ${FEES.bps / 100}% del monto, con un mínimo de ${FEES.minFeeUsdc} USDC. La comisión de entrega de Circle se paga dentro de esa comisión en las rutas con contrato de Xebra.`,
  },
  {
    q: "¿Cuánto tarda en llegar?",
    a: "Normalmente unos minutos: el tiempo que tarda la red de origen en finalizar, Circle en emitir la atestación y el servicio de entrega en completar el acuñado.",
  },
  {
    q: "¿Qué pasa si la entrega falla o se detiene?",
    a: `Tus fondos no se pierden. Una vez que Circle atesta la quema, cualquiera puede completar el acuñado en /claim pegando el hash de la transacción y pagando el gas de destino. Guías: [Mi transferencia está atascada](${guideUrl("es", "my-transfer-is-stuck")}) y [Reclama una transferencia atascada](${guideUrl("es", "claim-a-stuck-transfer")}).`,
  },
  {
    q: "¿Xebra custodia mis fondos?",
    a: "No. Los contratos de Xebra son de código abierto y nunca custodian el capital entre redes.",
  },
];

export const esPages = {
  fees: {
    title: "Comisiones por transferir USDC",
    description: `Cuánto cuesta una transferencia con Xebra: ${FEES.bps / 100}% del monto (mínimo ${FEES.minFeeUsdc} USDC), con la comisión de entrega de Circle incluida.`,
    markdown: `# Comisiones por transferir USDC con Xebra

El puente siempre muestra exactamente cuánto recibirá el destinatario antes de firmar, leído en vivo de los contratos y de Circle.

## Desde Stellar

La comisión de Xebra es del **${FEES.bps / 100}% del monto, mínimo ${FEES.minFeeUsdc} USDC**. La comisión de entrega de Circle se paga **dentro** de la comisión de Xebra, no encima. Cada transferencia va de ${FEES.minTransferUsdc} a ${FEES.stellarMaxTransferUsdc} USDC (al ${FEES.asOf}).

## Comisión de entrega de Circle

El servicio de entrega de Circle cobra por enviar el acuñado en la red de destino y pagar el gas allí. Xebra lee la cotización en vivo y rechaza comisiones por encima de los límites del contrato.
`,
  },
  howItWorks: {
    title: "Cómo se mueve USDC entre redes",
    description:
      "Cómo funciona una transferencia con Xebra: Circle quema USDC en el origen, atesta y acuña USDC nativo en el destino.",
    markdown: `# Cómo mueve Xebra USDC entre redes

1. **Quema.** Envías USDC al contrato de Circle en la red de origen indicando el destinatario.
2. **Atestación.** Circle espera la finalidad de la red de origen y firma una atestación.
3. **Acuñado.** El servicio de entrega de Circle envía la atestación en el destino y acuña USDC nativo para el destinatario.

Si la entrega falla, abre [reclamar](/claim), pega el hash de la transacción y completa el acuñado desde tu billetera. Si tarda más de lo normal, lee [Mi transferencia está atascada](${guideUrl("es", "my-transfer-is-stuck")}).
`,
  },
  security: {
    title: "Seguridad, contratos y custodia",
    description:
      "Contratos de Xebra, custodia, límites por transferencia, gobernanza de 48 horas y estado de auditoría.",
    markdown: `# Seguridad, contratos y custodia

- **Sin custodia:** la quema, la atestación y el acuñado ocurren en los contratos de Circle.
- **Límites:** ${FEES.minTransferUsdc} a ${FEES.stellarMaxTransferUsdc} USDC desde Stellar y ${FEES.minTransferUsdc} a ${FEES.arcMaxTransferUsdc} USDC desde Arc (al ${FEES.asOf}).
- **Gobernanza:** un pausador puede detener nuevas transferencias de inmediato; cualquier aumento de comisiones o límites requiere un aviso público de 48 horas.
- **Auditorías:** los contratos aún **no tienen auditoría externa**.
`,
  },
  routeTemplate: {
    title: (from: string, to: string) => `Enviar USDC de ${from} a ${to}`,
    description: (from: string, to: string) =>
      `Envía USDC nativo de ${from} a ${to} con Xebra sobre CCTP de Circle. Sin tokens envueltos ni custodia.`,
    atAGlance: "De un vistazo",
    howToSend: "Cómo enviar",
    ifStuck: "Si no llega",
  },
  hubTemplate: {
    title: (chain: string) => `Enviar USDC hacia y desde ${chain}`,
    description: (chain: string) =>
      `Todas las rutas activas de Xebra para enviar USDC nativo hacia y desde ${chain}.`,
    heading: (chain: string) => `Rutas de USDC para ${chain}`,
  },
} as const;
