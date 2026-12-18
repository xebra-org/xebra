/**
 * Spanish (`es`) copy for site chrome, `/claim`, `/recover`, `/transfers`, and the wallet modal.
 * Short labels are kept concise to avoid overflow on 390 px viewports.
 */
export const esChrome = {
  skipToContent: "Ir al contenido",
  nav: {
    bridge: "Puente",
    transfers: "Transferencias",
    claim: "Reclamar",
    fees: "Comisiones",
    routes: "Rutas",
    docs: "Docs",
  },
  footer: {
    security: "Seguridad",
    howItWorks: "Cómo funciona",
    faq: "Preguntas",
    terms: "Términos",
    privacy: "Privacidad",
    stellarContract: "Contrato Stellar",
  },
  walletModal: {
    title: "Conectar billetera",
    disconnect: "Desconectar",
    notInstalled: "No instalada",
    install: "Instalar",
    connecting: "Conectando…",
    close: "Cerrar",
  },
  claim: {
    heading: "Reclama una transferencia",
    intro:
      "La atestación de Circle es pública: cualquiera puede completar el acuñado si la entrega automática falló.",
    howHeading: "Cómo funciona",
    txPlaceholder: "Hash de la transacción de quema",
    checkButton: "Buscar",
    submitButton: "Completar acuñado",
  },
  recover: {
    heading: "Recuperar acuñado en Solana",
    connectPhantom: "Conectar Phantom",
    payloadLabel: "Transacción en base64",
    signAndSubmit: "Firmar y enviar",
    signing: "Firmando…",
    confirming: "Confirmando…",
  },
  transfers: {
    heading: "Transferencias en cadena",
    allTransfers: "Todas las transferencias",
    recentTransfers: "Transferencias recientes",
    showMore: "Ver más",
    findPlaceholder: "Pega un hash de transacción",
    findButton: "Buscar recibo",
    notFound: "Esa transacción aún no aparece en el registro público.",
    receiptTitle: "Recibo de transferencia",
  },
} as const;
