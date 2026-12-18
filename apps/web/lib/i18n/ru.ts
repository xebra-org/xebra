/**
 * Russian (`ru`) translations for the app.
 * Russian plural forms are resolved via `Intl.PluralRules("ru")` (never `n === 1`).
 */
export const RU_LOCALE = "ru" as const;

const ruPluralRules = new Intl.PluralRules("ru");

export function ruPlural(
  n: number,
  forms: { one: string; few: string; many: string },
): string {
  const cat = ruPluralRules.select(n);
  if (cat === "one") return `${n} ${forms.one}`;
  if (cat === "few") return `${n} ${forms.few}`;
  return `${n} ${forms.many}`;
}

export const ruApp = {
  sendFlow: {
    from: "Откуда",
    to: "Куда",
    amount: "Сумма",
    max: "Макс.",
    recipient: "Получатель",
    useMyWallet: "Мой кошелёк",
    connectWallet: "Подключить",
    review: "Проверить",
    send: "Отправить",
    sending: "Отправка…",
    back: "Назад",
    cancel: "Отмена",
    copy: "Копировать",
    copied: "Скопировано",
    share: "Поделиться",
    sendAgain: "Отправить ещё",
    onTheWay: "В пути",
    arrived: "Доставлено",
    steps: ["Подтверждение", "Отправка", "Circle подтверждает", "Получение"] as const,
    ifStuck: "Если перевод завис",
  },
  errors: {
    invalid_amount: "Введите корректную сумму.",
    amount_below_minimum: "Сумма меньше минимальной для этого маршрута.",
    amount_above_maximum: "Сумма превышает максимум для одного перевода.",
    invalid_recipient: "Неверный адрес получателя для этой сети.",
    insufficient_balance: "Недостаточно USDC для отправки.",
    transaction_rejected: "Подпись отменена в кошельке.",
    route_unavailable: "Этот маршрут сейчас недоступен.",
    already_delivered: "Этот перевод уже доставлен.",
    internal_error: "Произошла непредвиденная ошибка. Попробуйте снова.",
  },
  chrome: {
    skipToContent: "Перейти к содержимому",
    bridge: "Мост",
    transfers: "Переводы",
    claim: "Получить",
    fees: "Комиссии",
    routes: "Маршруты",
    disconnect: "Отключить",
  },
  claim: {
    heading: "Завершить перевод вручную",
    howHeading: "Как это работает",
    submit: "Завершить выпуск",
  },
  recover: {
    heading: "Восстановление выпуска Solana",
    connectPhantom: "Подключить Phantom",
    signAndSubmit: "Подписать и отправить",
  },
  transfers: {
    heading: "Переводы в блокчейне",
    showMore: "Показать ещё",
    findButton: "Найти чек",
    notFound: "Этой транзакции пока нет в публичном реестре.",
    countTransfers: (n: number) =>
      ruPlural(n, { one: "перевод", few: "перевода", many: "переводов" }),
    countChains: (n: number) =>
      ruPlural(n, { one: "сеть", few: "сети", many: "сетей" }),
  },
} as const;
