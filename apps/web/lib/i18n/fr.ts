/**
 * French (`fr`) translations for the app: send flow, errors, site chrome, `/claim`, `/recover`,
 * and `/transfers`. Uses French typography (non-breaking space `\u00A0` before `:`, `?`, `!`).
 */
export const FR_LOCALE = "fr" as const;

export const frApp = {
  sendFlow: {
    from: "De",
    to: "Vers",
    amount: "Montant",
    max: "Max",
    recipient: "Destinataire",
    useMyWallet: "Mon portefeuille",
    connectWallet: "Connecter",
    review: "Vérifier",
    send: "Envoyer",
    sending: "Envoi…",
    back: "Retour",
    cancel: "Annuler",
    copy: "Copier",
    copied: "Copié",
    share: "Partager",
    sendAgain: "Renvoyer",
    onTheWay: "En route",
    arrived: "Arrivé",
    steps: ["Approbation", "Départ", "Circle confirme", "Arrivée"] as const,
    ifStuck: "En cas de blocage",
    newAddressCaution: "Nouvelle adresse\u00A0: vérifiez-la avant d'envoyer.",
  },
  errors: {
    invalid_amount: "Saisissez un montant valide.",
    amount_below_minimum: "Le montant est inférieur au minimum pour cette route.",
    amount_above_maximum: "Le montant dépasse le maximum autorisé.",
    invalid_recipient: "L'adresse de destination n'est pas valide pour ce réseau.",
    insufficient_balance: "Solde USDC insuffisant pour cet envoi.",
    transaction_rejected: "Signature annulée dans votre portefeuille.",
    route_unavailable: "Cette route n'est pas disponible pour le moment.",
    already_delivered: "Ce transfert a déjà été livré.",
    internal_error: "Une erreur inattendue s'est produite\u00A0!",
  },
  chrome: {
    skipToContent: "Aller au contenu",
    bridge: "Pont",
    transfers: "Transferts",
    claim: "Réclamer",
    fees: "Frais",
    routes: "Routes",
    disconnect: "Déconnecter",
  },
  claim: {
    heading: "Réclamer un transfert",
    howHeading: "Comment ça marche\u00A0?",
    submit: "Finaliser l'émission",
  },
  recover: {
    heading: "Récupérer une émission Solana",
    connectPhantom: "Connecter Phantom",
    signAndSubmit: "Signer et envoyer",
  },
  transfers: {
    heading: "Transferts sur la chaîne",
    showMore: "Afficher plus",
    findButton: "Voir le reçu",
    notFound: "Cette transaction n'est pas encore dans le registre public.",
  },
} as const;
