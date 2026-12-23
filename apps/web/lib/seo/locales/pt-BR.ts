import { FEES } from "../facts";
import type { Faq } from "../faq";
import { guideUrl } from "./guides";

/**
 * Brazilian Portuguese (`pt-BR`) copy for the written SEO pages and route/hub templates:
 * FAQ, fees, how it works, security, route template, and hub template.
 */
export const PT_BR_LOCALE = "pt-BR" as const;

export const ptBrFaq: Faq[] = [
  {
    q: "O USDC recebido é nativo ou embrulhado?",
    a: "É USDC nativo emitido pela Circle. A Circle queima o USDC na rede de origem e emite a mesma quantia na rede de destino via CCTP.",
  },
  {
    q: "Quanto custa uma transferência?",
    a: `A taxa da Xebra é de ${FEES.bps / 100}% do valor, no mínimo ${FEES.minFeeUsdc} USDC. A taxa de entrega da Circle é paga a partir dessa taxa nas rotas com contrato da Xebra, sem cobrança extra por cima.`,
  },
  {
    q: "Quanto tempo leva para chegar?",
    a: "Normalmente alguns minutos: o tempo para a rede de origem finalizar, a Circle atestar a queima e o serviço de entrega concluir a emissão no destino.",
  },
  {
    q: "E se a entrega falhar ou ficar travada?",
    a: `Seus fundos não se perdem. Assim que a Circle atesta a queima, qualquer pessoa pode concluir a emissão em /claim usando o hash da transação e pagando o gás da rede de destino. Guias: [Minha transferência travou](${guideUrl("pt", "my-transfer-is-stuck")}) e [Resgate uma transferência travada](${guideUrl("pt", "claim-a-stuck-transfer")}).`,
  },
  {
    q: "A Xebra fica com a custódia dos meus fundos?",
    a: "Não. Os contratos da Xebra têm código aberto e nunca mantêm a custódia do valor principal entre as redes.",
  },
];

export const ptBrPages = {
  fees: {
    title: "Taxas para transferir USDC",
    description: `Quanto custa uma transferência na Xebra: ${FEES.bps / 100}% do valor (mínimo ${FEES.minFeeUsdc} USDC), com a taxa de entrega da Circle incluída.`,
    markdown: `# Taxas para transferir USDC com a Xebra

A ponte sempre mostra exatamente quanto o destinatário vai receber antes de você assinar, lido ao vivo dos contratos e da Circle.

## A partir da Stellar

A taxa da Xebra é de **${FEES.bps / 100}% do valor, no mínimo ${FEES.minFeeUsdc} USDC**. A taxa de entrega da Circle é paga **a partir** da taxa da Xebra, não somada por cima. Cada transferência vai de ${FEES.minTransferUsdc} a ${FEES.stellarMaxTransferUsdc} USDC (em ${FEES.asOf}).

## Taxa de entrega da Circle

O serviço de entrega da Circle cobra para enviar a emissão na rede de destino e pagar o gás local. A Xebra lê a cotação ao vivo da Circle e recusa taxas acima dos limites definidos nos contratos.
`,
  },
  howItWorks: {
    title: "Como o USDC se move entre redes",
    description:
      "Como funciona uma transferência na Xebra: a Circle queima USDC na origem, atesta e emite USDC nativo no destino.",
    markdown: `# Como a Xebra move USDC entre redes

1. **Queima.** Você envia USDC para o contrato da Circle na rede de origem indicando o destinatário.
2. **Atestado.** A Circle aguarda a finalização da rede de origem e assina um atestado.
3. **Emissão.** O serviço de entrega da Circle envia o atestado no destino e emite USDC nativo para o destinatário.

Se a entrega falhar, abra [resgatar](/claim), cole o hash da transação e conclua a emissão pela sua carteira. Se demorar mais que o normal, leia [Minha transferência travou](${guideUrl("pt", "my-transfer-is-stuck")}).
`,
  },
  security: {
    title: "Segurança, contratos e custódia",
    description:
      "Contratos da Xebra, custódia, limites de transferência, governança de 48 horas e status de auditoria.",
    markdown: `# Segurança, contratos e custódia

- **Sem custódia:** a queima, o atestado e a emissão acontecem nos contratos da Circle.
- **Limites:** ${FEES.minTransferUsdc} a ${FEES.stellarMaxTransferUsdc} USDC na Stellar e ${FEES.minTransferUsdc} a ${FEES.arcMaxTransferUsdc} USDC na Arc (em ${FEES.asOf}).
- **Governança:** um pausador pode interromper novas transferências na hora; qualquer aumento de taxa ou limite exige aviso público de 48 horas.
- **Auditorias:** os contratos ainda **não passaram por auditoria externa**.
`,
  },
  routeTemplate: {
    title: (from: string, to: string) => `Enviar USDC de ${from} para ${to}`,
    description: (from: string, to: string) =>
      `Envie USDC nativo de ${from} para ${to} com a Xebra via CCTP da Circle. Sem tokens embrulhados e sem custódia.`,
    atAGlance: "Resumo",
    howToSend: "Como enviar",
    ifStuck: "Se não chegar",
  },
  hubTemplate: {
    title: (chain: string) => `Enviar USDC de e para ${chain}`,
    description: (chain: string) =>
      `Todas as rotas ativas da Xebra para enviar USDC nativo de e para ${chain}.`,
    heading: (chain: string) => `Rotas de USDC para ${chain}`,
  },
} as const;
