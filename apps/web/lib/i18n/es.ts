/**
 * Spanish (`es`) copy for the send flow and user-facing error messages.
 * Button labels and short headings are kept concise to avoid overflow on 390 px viewports.
 */
export const ES_LOCALE = "es" as const;

export const esSendFlow = {
  from: "Desde",
  to: "Hacia",
  amount: "Monto",
  max: "Máx.",
  recipient: "Destinatario",
  recipientPlaceholder: "Dirección de destino",
  useMyWallet: "Usar mi billetera",
  connectWallet: "Conectar billetera",
  review: "Revisar",
  send: "Enviar",
  sending: "Enviando…",
  back: "Volver",
  cancel: "Cancelar",
  close: "Cerrar",
  copy: "Copiar",
  copied: "Copiado",
  share: "Compartir",
  sendAgain: "Enviar de nuevo",
  youPay: "Pagas",
  fees: "Comisiones",
  theyGet: "Recibe",
  arrivalTime: "Tiempo estimado",
  networkFee: "Comisión de red",
  onTheWay: "En camino",
  arrived: "Llegó",
  boardingPass: "Comprobante",
  steps: ["Apruebas", "Sale", "Circle confirma", "Llega"] as const,
  ifStuck: "Si se detiene",
  claimYourself: "Reclámalo tú mismo en /claim",
  newAddressCaution: "Dirección nueva: revísala antes de enviar.",
} as const;

export const esErrors = {
  invalid_amount: "Ingresa un monto válido.",
  amount_below_minimum: "El monto está por debajo del mínimo para esta ruta.",
  amount_above_maximum: "El monto supera el máximo permitido por transferencia.",
  invalid_recipient: "La dirección de destino no es válida para esta red.",
  insufficient_balance: "Saldo insuficiente de USDC para completar el envío.",
  fee_above_limit: "La comisión de entrega supera el límite de seguridad; intenta más tarde.",
  route_unavailable: "Esta ruta no está disponible en este momento.",
  transaction_rejected: "Cancelaste la firma en tu billetera.",
  not_found: "No encontramos esa transferencia.",
  not_ready: "La confirmación aún está en proceso; intenta en unos segundos.",
  already_delivered: "Esta transferencia ya fue entregada.",
  rate_limited: "Demasiadas solicitudes; espera un momento e intenta de nuevo.",
  upstream_unavailable: "El servicio de red no responde ahora; intenta de nuevo.",
  unauthorized: "No autorizado para esta acción.",
  invalid_request: "La solicitud no es válida.",
  internal_error: "Ocurrió un error inesperado. Intenta de nuevo.",
} as const;
