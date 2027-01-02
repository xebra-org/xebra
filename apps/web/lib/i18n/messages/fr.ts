import type { MessageCatalog } from "./en";

/**
 * French ("vous"). Terms follow docs/i18n/glossary.md: portefeuille, réseau, frais, transfert,
 * destinataire. Typography: a non-breaking space (\u00A0) before : ; ? ! and inside « ».
 * Wording from the contributor's #537 is kept where it fits the real keys (Réclamer, Frais,
 * Transferts, Aller au contenu, Afficher plus). "Pont" for bridge is avoided (glossary). The
 * contributor's "invalide/non valide" wording is avoided too. Not yet reviewed by a native speaker.
 */
export const fr = {
  "layout.skipToContent": "Aller au contenu",
  "walletModal.title": "Connecter un portefeuille",
  "walletModal.close": "Fermer",
  "walletModal.chain": "Réseau",
  "walletModal.blurb.solanaPays":
    "Paie et signe un transfert qui part de Solana, et renseigne votre adresse Solana comme destinataire.",
  "walletModal.blurb.stellarMany": "Paie et signe un transfert qui part de Stellar.",
  "walletModal.blurb.stellar": "Paie le transfert et le signe. Nécessaire pour envoyer.",
  "walletModal.blurb.solana": "Renseigne votre adresse Solana comme destinataire.",
  "walletModal.blurb.evmMany":
    "Paie et signe un transfert qui part d’un réseau EVM, renseigne un destinataire et permet de réclamer un transfert.",
  "walletModal.blurb.evm":
    "Renseigne votre adresse Arc comme destinataire et permet de réclamer un transfert.",
  "walletModal.blurb.sui": "Paie et signe un transfert qui part de Sui.",
  "walletModal.blurb.aptos": "Paie et signe un transfert qui part d’Aptos.",
  "walletModal.connectedWith": "Connecté · {wallet}",
  "walletModal.disconnect": "Déconnecter",
  "walletModal.noneDetected":
    "Aucun portefeuille {chain} détecté dans ce navigateur. Installez-en un et rechargez la page.",
  "walletModal.checkWallet": "Vérifiez votre portefeuille…",
  "walletModal.cancel": "Annuler",
  "walletModal.connected": "Connecté",
  "walletModal.passkeyWallet": "Portefeuille passkey",
  "walletModal.detected": "Détecté",
  "walletModal.notDetected": "Non détecté · essayer quand même",
  "walletModal.get": "Obtenir {wallet}",
  "walletModal.comingSoon": "Bientôt disponible",
  "notFound.metaTitle": "Page introuvable",
  "notFound.code": "ERREUR 404",
  "notFound.title": "Il n’y a rien à cette adresse.",
  "notFound.body":
    "Le lien est peut-être ancien ou mal saisi. Une page manquante n’affecte pas vos fonds\u00A0: un transfert que vous avez lancé reste sur la blockchain, et vous pouvez le suivre depuis la page «\u00A0Réclamer\u00A0» avec son hash.",
  "notFound.openBridge": "Ouvrir le pont",
  "notFound.routes": "Routes",
  "notFound.routesNote": "Toutes les paires de réseaux entre lesquelles nous déplaçons des USDC.",
  "notFound.claim": "Réclamer un transfert",
  "notFound.claimNote": "Terminer un transfert qui n’est pas arrivé.",
  "notFound.nearIntents": "NEAR Intents",
  "notFound.nearIntentsNote": "Envoyez des USDC vers n’importe quel actif NEAR Intents.",
  "notFound.docs": "Docs",
  "notFound.docsNote": "API, SDK et preuves sur le mainnet.",
  "notFound.contract": "Contrat Stellar",
  "error.title": "Un problème est survenu",
  "error.body":
    "Quelque chose a échoué sur cette page. Les USDC que vous avez déjà brûlés sont en sécurité sur la blockchain.",
  "error.retry": "Réessayer",
  "error.findTransfer": "Retrouver mon transfert",
  "nav.howItWorks": "Comment ça marche",
  "nav.fees": "Frais",
  "nav.security": "Sécurité",
  "nav.transfers": "Transferts",
  "nav.claim": "Réclamer",
  "nav.docs": "Docs",
  "nav.claimTransfer": "Réclamer un transfert",
  "nav.stuck": "Bloqué\u00A0?",
  "nav.home": "Accueil Xebra",
  "nav.site": "Site",
  "nav.send": "Envoyer",
  "menu.open": "Menu",
  "menu.close": "Fermer",
  "theme.label": "Thème",
  "theme.system": "système",
  "theme.light": "clair",
  "theme.dark": "sombre",
  "theme.switchToLight": "Passer au thème clair",
  "theme.switchToDark": "Passer au thème sombre",
  "topBar.manageWallets": "Gérer les portefeuilles connectés",
  "topBar.connectedWallet": "Portefeuille {chain} connecté ",
  "topBar.connect": "Connecter",
  "topBar.loading": "Chargement",
  "footer.contract": "Contrat Stellar",
  "footer.moveMoney": "Déplacer de l’argent",
  "footer.destinations": "Où vous pouvez envoyer",
  "footer.understand": "Comprendre",
  "footer.guides": "Guides",
  "footer.build": "Développer",
  "footer.sendUsdc": "Envoyer des USDC",
  "footer.claimTransfer": "Réclamer un transfert",
  "footer.transfers": "Transferts",
  "footer.toStellar": "Vers Stellar",
  "footer.toSui": "Vers Sui",
  "footer.toHyperevm": "Vers HyperEVM",
  "footer.stellarToBase": "De Stellar vers Base",
  "footer.stellarToSolana": "De Stellar vers Solana",
  "footer.allNetworks": "Tous les réseaux",
  "footer.howItWorks": "Comment ça marche",
  "footer.fees": "Frais",
  "footer.security": "Sécurité",
  "footer.questions": "Questions",
  "footer.fromStellar": "USDC depuis Stellar",
  "footer.fromSui": "USDC depuis Sui",
  "footer.fromSolana": "USDC depuis Solana",
  "footer.fromAptos": "USDC depuis Aptos",
  "footer.fromPharos": "USDC depuis Pharos",
  "footer.usdt0": "USDT0 sur Stellar",
  "footer.nearIntents": "NEAR Intents",
  "footer.docs": "Docs",
  "footer.api": "API",
  "footer.sdk": "SDK",
  "footer.sourceCode": "Code source",
  "footer.testnetDemo": "Démo sur Testnet",
  "footer.circleDocs": "Documentation Circle",
  "footer.stuckTitle": "Transfert bloqué\u00A0?",
  "footer.stuckBody": "Une fois signé par Circle, tout le monde peut le terminer. Vous aussi.",
  "footer.claim": "Réclamer un transfert",
  "footer.tagline": "Déplace de vrais USDC entre réseaux. Xebra ne garde jamais votre argent.",
  "footer.onX": "Xebra sur X",
  "footer.onGitHub": "Xebra sur GitHub",
  "footer.email": "Écrire à Xebra",
  "footer.nav": "Pied de page",
  "footer.copyright": "© 2026 Xebra",
  "footer.terms": "Conditions",
  "footer.privacy": "Confidentialité",
  "send.youSend": "Vous envoyez",
  "send.balance": "Solde {amount}",
  "send.max": "Max",
  "amount.bothMarks":
    "Voulez-vous dire des milliers ou des décimales\u00A0? Utilisez une seule marque décimale et aucun séparateur de milliers.",
  "amount.useDot": "Écrivez les décimales avec un point (par exemple 12.50) et sans virgule.",
  "amount.oneComma":
    "Utilisez une seule virgule pour les décimales et aucun séparateur de milliers.",
  "amount.askComma":
    "Voulez-vous écrire {thousands} ou {decimals}\u00A0? Retirez la virgule pour des milliers, ou ajoutez un chiffre pour des décimales.",
  "amount.askDot":
    "Voulez-vous écrire {thousands} ou {decimals}\u00A0? Retirez le point pour des milliers, ou ajoutez un chiffre pour des décimales.",
  "camera.blocked":
    "L’accès à la caméra a été bloqué. Autorisez la caméra dans les réglages du navigateur pour scanner un QR code.",
  "camera.none": "Aucune caméra n’a été trouvée sur cet appareil.",
  "camera.inUse": "La caméra est déjà utilisée par une autre application. Fermez-la et réessayez.",
  "camera.failed": "Impossible d’ouvrir la caméra. Vous pouvez toujours coller l’adresse.",
  "send.scanQr": "Scanner un QR",
  "send.scanQrTitle": "Scanner le QR de l’adresse",
  "send.close": "Fermer",
  "send.paste": "Coller",
  "send.theyGetAbout": "Ils reçoivent environ",
  "send.notPaidYet": "Rien n’est encore payé. Xebra ne garde jamais votre argent.",
  "review.noUndo": "Vous ne pouvez pas annuler après avoir payé.",
  "review.neverSent": "Vous n’avez jamais envoyé à cette adresse.",
  "review.back": "Retour",
  "review.title": "Vérifier",
  "review.to": "Vers",
  "review.toSentBefore": "Vers · déjà utilisée",
  "review.toNewAddress": "Vers · nouvelle adresse",
  "review.memo": "Mémo {memo}",
  "review.neverSentHere": "Vous n’avez jamais envoyé ici. Vérifiez avec la personne.",
  "review.fromPrefix": "De ",
  "review.toPrefix": "vers ",
  "review.checked": "Ce que nous avons vérifié",
  "copy.address": "Copier l’adresse",
  "copy.copied": "Copié",
  "copy.failed": "Copie impossible",
  "copy.copy": "Copier",
  "moving.title": "En route",
  "moving.approve": "Vous approuvez",
  "moving.leaves": "Départ",
  "moving.receive": "Ils reçoivent",
  "moving.progress": "Progression",
  "moving.stuck": "En cas de blocage",
  "share.note":
    "Partager envoie un court message et un lien qui montre le montant et l’adresse du destinataire.",
  "share.name":
    "Partager\u00A0: envoie un court message et un lien qui montre le montant et l’adresse du destinataire",
  "share.failed": "Partage impossible",
  "share.share": "Partager",
  "pass.arrivedTitle": "C’est arrivé",
  "pass.arrived": "Arrivé",
  "pass.nameGotIt": "{name} l’a reçu",
  "pass.theyGot": "Ils ont reçu",
  "pass.nameGot": "{name} a reçu",
  "pass.boardingPass": "Carte d’embarquement",
  "pass.from": "De",
  "pass.notRecorded": "Non enregistré",
  "pass.youPaid": "Vous avez payé",
  "pass.fees": "Frais",
  "pass.date": "Date",
  "pass.sendAgain": "Renvoyer",
  "route.from": "De",
  "route.to": "Vers",
  "route.sendFrom": "Envoyer depuis",
  "route.sendTo": "Envoyer vers",
  "route.search": "Rechercher un réseau",
  "route.noMatch": "Aucun réseau avec ce nom.",
  "route.swapsWithTo": "Échange avec Vers",
  "route.swapsWithFrom": "Échange avec De",
  "send.usdcAmount": "{amount} USDC",
  "send.coin": "Jeton que vous envoyez",
  "saved.edit": "Modifier",
  "saved.receivers": "Destinataires enregistrés",
  "saved.group": "Destinataires enregistrés",
  "saved.editName": "Modifier les destinataires enregistrés",
  "saved.none": "Aucun destinataire enregistré pour l’instant.",
  "saved.removed": "{name} a été retiré.",
  "saved.undo": "Annuler",
  "saved.keptHere": "Conservé uniquement sur cet appareil.",
  "saved.nameFor": "Nom pour {address}",
  "saved.addName": "Ajouter un nom",
  "saved.removeName": "Retirer {name}",
  "saved.remove": "Retirer",
  "receiver.sendingTo": "Envoi vers {chain}.",
  "receiver.change": "Changer",
  "receiver.switchTo": "Passer à {chain}",
  "receiver.pickChain": "Choisissez le réseau",
  "receiver.newAddress": "Nouvelle adresse.",
  "receiver.newAddressNote":
    "Vous n’avez jamais envoyé ici. Vérifiez avec la personne\u00A0: un envoi ne peut pas être annulé.",
  "saved.savedAs": "Enregistré sous {name}",
  "saved.save": "Enregistrer le destinataire",
  "saved.saved": "Enregistré",
  "saved.saveThis": "Enregistrer ce destinataire",
  "saved.isSaved": "{name} est enregistré",
  "saved.nextTime": "La prochaine fois, touchez {name} au-dessus de l’adresse.",
  "saved.done": "Terminé",
  "saved.name": "Nom",
  "saved.theirName": "Son nom",
  "saved.saveButton": "Enregistrer",
  "saved.savedHere": "Enregistré uniquement sur cet appareil.",
  "sync.connectOffer": "Connectez un wallet pour les avoir sur tous vos appareils.",
  "sync.connect": "Connecter un wallet",
  "sync.pitch":
    "Gardez-les avec votre wallet pour les avoir sur tous vos appareils. Vous signez une fois et aucun argent ne bouge. Votre signature verrouille la liste, nous ne pouvons donc pas la lire.",
  "sync.keepWith": "Garder avec {wallet} {address}",
  "sync.waiting": "Regardez votre wallet…",
  "sync.on":
    "Gardés avec votre wallet {chain} {address}. Signez avec lui sur un autre appareil pour les y voir.",
  "sync.stop": "Arrêter sur cet appareil",
  "sync.delete": "Supprimer la copie enregistrée",
  "sync.deleted": "Copie supprimée. Ces noms sont maintenant sur cet appareil uniquement.",
  "sync.behind":
    "Nous n’avons pas pu enregistrer vos derniers changements. Ils sont en sécurité sur cet appareil, et cette page continue d’essayer.",
  "sync.failed": "Cela n’a pas fonctionné, donc rien n’a changé. Réessayez dans une minute.",
  "sync.declined": "Vous n’avez pas signé, donc rien n’a changé.",
  "sync.cannot": "Ce wallet ne convient pas pour cela. Vos destinataires restent sur cet appareil.",
  "sync.savedWith": "Enregistré avec votre wallet, pour tous vos appareils.",
  "memo.add": "Ajouter un mémo (nécessaire pour les plateformes d’échange)",
  "memo.label": "Mémo (nécessaire pour les plateformes d’échange)",
  "memo.placeholder": "Fourni par la plateforme",
  "receiver.checking": "Vérification de l’adresse…",
  "receiver.canReceive": "Peut recevoir des USDC",
  "receiver.noUsdcAccount":
    "Ce portefeuille n’a pas encore de compte USDC. Circle en ouvre un lors de la livraison, et les frais affichés l’incluent.",
  "receiver.solanaUnchecked":
    "Nous n’avons pas pu vérifier cette adresse Solana à l’instant{reason}. L’envoi attend qu’elle puisse l’être\u00A0; il réessaie tout seul.",
  "recent.title": "Transferts récents",
  "recent.connectPrompt": "Connectez votre portefeuille pour voir vos transferts.",
  "recent.connect": "Connecter le portefeuille",
  "recent.empty": "Aucun transfert pour l’instant. Ce que vous envoyez apparaît ici.",
  "recent.showMore": "Afficher plus ({count} restants)",
  "recent.to": "vers {name}",
  "recent.route": "{from} vers {to}",
  "receiver.uncheckedStellar":
    "Nous n’avons pas pu vérifier cette adresse à l’instant. Elle est revérifiée avant tout envoi.",
  "receiver.copyMessage": "Copier un message pour la personne",
  "transfers.metaTitle": "Transferts",
  "transfers.metaDescription":
    "Chaque transfert Xebra que nous pouvons prouver sur la blockchain, lu directement sur les réseaux. Chaque ligne renvoie à ses transactions sur les explorateurs propres à chaque réseau.",
  "transfers.proof.layerzero": "Envoyé via LayerZero",
  "transfers.proof.contract": "Contrat de Xebra",
  "transfers.proof.feeInBurn": "Frais dans la même transaction",
  "transfers.proof.relayed": "Livré par Xebra",
  "transfers.proof.listed": "Transfert ancien",
  "transfers.proof.tagged": "Paiement de frais balisé",
  "transfers.proof.fee": "Paiement de frais",
  "transfers.count.transferOne": "{count} transfert",
  "transfers.count.transferFew": "{count} transferts",
  "transfers.count.transferMany": "{count} transferts",
  "transfers.count.chainOne": "{count} réseau",
  "transfers.count.chainFew": "{count} réseaux",
  "transfers.count.chainMany": "{count} réseaux",
  "transfers.heading": "{transfers} sur {chains}",
  "transfers.headingEmpty": "Transferts Xebra, sur la blockchain",
  "transfers.intro":
    "Chaque transfert effectué avec Xebra que nous pouvons prouver sur la blockchain, y compris ceux de l’équipe. Chaque ligne s’ouvre sur l’explorateur du réseau, pour que vous puissiez vérifier sans faire confiance à cette page.",
  "transfers.lookup.form": "Retrouver un transfert par le hash de sa transaction",
  "transfers.lookup.label": "Hash de la transaction",
  "transfers.lookup.placeholder":
    "Collez un hash de transaction Stellar, EVM, Solana, Sui ou Aptos",
  "transfers.lookup.submit": "Voir le reçu",
  "transfers.lookup.missing": "Ce hash de transaction n’est pas encore dans le registre public. ",
  "transfers.lookup.unreadable": "Le registre n’a pas pu être lu à l’instant. ",
  "transfers.lookup.claim": "Vérifiez-le ou réclamez-le sur /claim",
  "transfers.unreadable":
    "Le registre n’a pas pu être lu à l’instant. Réessayez dans quelques minutes.",
  "transfers.stat.transfers": "Transferts",
  "transfers.stat.moved": "USDC déplacés",
  "transfers.stat.chains": "Réseaux",
  "transfers.stat.routes": "Routes",
  "transfers.empty":
    "Aucun transfert enregistré pour l’instant. Un transfert apparaît ici à la prochaine mise à jour, qui peut prendre quelques heures.",
  "transfers.counted.listedOne":
    "Les contrats Xebra sur {chain} ont compté {transfers}\u00A0; {listed} figure dans cette liste.",
  "transfers.counted.listedFew":
    "Les contrats Xebra sur {chain} ont compté {transfers}\u00A0; {listed} figurent dans cette liste.",
  "transfers.counted.listedMany":
    "Les contrats Xebra sur {chain} ont compté {transfers}\u00A0; {listed} figurent dans cette liste.",
  "transfers.counted.otherOne":
    "L’autre a été envoyé depuis un portefeuille que cette liste ne sait pas encore consulter.",
  "transfers.counted.otherFew":
    "Les {count} autres ont été envoyés depuis des portefeuilles que cette liste ne sait pas encore consulter.",
  "transfers.counted.otherMany":
    "Les {count} autres ont été envoyés depuis des portefeuilles que cette liste ne sait pas encore consulter.",
  "transfers.coverage":
    "Les transferts {chain} antérieurs au {date} UTC ne figurent pas encore dans cette liste.",
  "transfers.lastRead": "Dernière lecture des réseaux\u00A0: {date} UTC.",
  "transfers.proofHeading": "Comment une ligne prouve qu’il s’agit de Xebra",
  "transfers.explain.contractTerm": "Contrat de Xebra\u00A0:",
  "transfers.explain.contract":
    "depuis Stellar et Arc, le transfert passe par le contrat de Xebra lui-même, qui l’enregistre.",
  "transfers.explain.feeInBurnTerm": "Frais dans la même transaction\u00A0:",
  "transfers.explain.feeInBurn":
    "depuis Solana et Sui, la destruction côté Circle et les frais de Xebra forment une seule transaction. Celle de Solana porte aussi la note {note}.",
  "transfers.explain.taggedTerm": "Paiement de frais balisé\u00A0:",
  "transfers.explain.tagged":
    "depuis les autres réseaux EVM, les frais sont payés dans leur propre transaction, marquée du code de Xebra. Un expéditeur qui refuse ce paiement n’apparaît pas ici.",
  "transfers.explain.relayedTerm": "Livré par Xebra\u00A0:",
  "transfers.explain.relayed":
    "vers Stellar, le compte de Xebra lui-même a signé la transaction qui a livré les USDC. La ligne relie l’envoi et la livraison.",
  "transfers.explain.listedTerm": "Transfert ancien\u00A0:",
  "transfers.explain.listed":
    "envoyé avant que la route ait un contrat ou des frais Xebra. Le registre de Circle le confirme, et la ligne relie l’envoi et la livraison pour que vous puissiez vérifier les deux.",
  "transfers.source":
    "La liste est lue sur les réseaux par {code} et est aussi disponible {file}. Les frais sont expliqués sur {fees}.",
  "transfers.source.code": "du code open source",
  "transfers.source.file": "sous forme de fichier",
  "transfers.source.fees": "la page des frais",
  "transfers.stellarContract": "Contrat Stellar",
  "transfers.unrecorded":
    "Cette liste n’enregistre pas toutes les livraisons, donc une ligne avec une seule transaction a peut-être déjà abouti. Sinon, le lien «\u00A0{finish}\u00A0» ouvre la page qui la termine depuis votre propre portefeuille\u00A0: une fois qu’un transfert est signé par Circle, tout le monde peut le terminer. S’il est déjà arrivé, cette page le dit avant que vous signiez quoi que ce soit.",
  "transfers.finish": "Terminez-le vous-même",
  "transfers.column.when": "Quand (UTC)",
  "transfers.column.route": "Route",
  "transfers.column.sent": "Envoyé",
  "transfers.column.fee": "Frais Xebra",
  "transfers.column.proof": "Preuve",
  "transfers.column.transactions": "Transactions",
  "transfers.noAmount": "Montant absent de la blockchain",
  "transfers.amount": "{amount} {coin}",
  "transfers.fee": ", frais {amount}",
  "transfers.rowMeta": "{date} UTC. {proof}.",
  "transfers.route": "{from} vers {to}",
  "transfers.routeFrom": "Depuis {from}",
  "transfers.then": "puis",
  "receipt.all": "Tous les transferts",
  "receipt.sourceTx": "Transaction d’origine {tx}",
  "receipt.deliveryTx": "Transaction de livraison",
  "receipt.fees": "Frais",
  "receipt.date": "Date",
  "receipt.arrival": "Arrivée",
  "receipt.title": "Reçu du transfert",
  "receipt.sent": "Envoyé",
  "receipt.arrived": "Arrivé",
  "receipt.sendUsdc": "Envoyer des USDC",
  "receipt.shareText": "Un transfert d’USDC fait avec Xebra.",
  "receipt.needsFinishing": "À terminer",
  "receipt.onTheWay": "En route",
  "receipt.checking": "Vérification auprès de Circle…",
  "receipt.failed":
    "Circle n’a pas pu le livrer. N’importe qui peut le terminer depuis son propre portefeuille.",
  "receipt.signed": "Circle l’a signé. S’il n’est pas arrivé, n’importe qui peut le terminer.",
  "receipt.cannotAsk": "Circle ne peut pas être interrogé ici sur les transferts de ce réseau.",
  "receipt.checkFailed": "Nous n’avons pas pu vérifier la livraison à l’instant.",
  "receipt.lede": "{sent}depuis {from}, envoyé le {date}.",
  "receipt.ledeTo": "{sent}depuis {from} vers {to}, envoyé le {date}.",
  "receipt.step.approve": "Vous approuvez",
  "receipt.step.leaves": "Quitte {chain}",
  "receipt.step.receive": "Ils reçoivent",
  "receipt.stuck":
    "Vos USDC ne sont pas perdus. Une fois qu’un transfert est signé par Circle, tout le monde peut le terminer depuis son propre portefeuille\u00A0; la page «\u00A0Réclamer\u00A0» vérifie d’abord et le dit s’il est déjà arrivé.",
  "receipt.finish": "Terminez-le vous-même",
  "receipt.retry": "Réessayer",
  "receipt.details": "Détails",
  "veil.which": "Quel solde Veil envoyer",
  "veil.walletBalance": "Solde du portefeuille",
  "veil.spendingAccount": "Compte de dépenses",
  "veil.spendingDetail": "Votre adresse G…",
  "veil.walletNote":
    "Envoie les USDC détenus par l’adresse de votre portefeuille Veil (C…), affichés dans Veil comme fonds de votre portefeuille de contrat.",
  "veil.addressLabel": "Votre adresse de dépenses",
  "veil.checking": "Vérification de ce compte…",
  "veil.holds": "Ce compte détient {holds} USDC. Ce navigateur retient l’adresse.",
  "veil.howTo":
    "Dans Veil, ouvrez Receive et copiez l’adresse de dépenses (Spending). Elle commence par G. Ce navigateur la retient.",
  "userError.sendAgain": "Renvoyez.",
  "userError.tryAgain": "Réessayez.",
  "userError.yourWallet": "votre portefeuille",
  "userError.askForHelp":
    "Si cela continue, copiez les détails techniques ci-dessous et écrivez-nous.",
  "userError.supportLabel": "écrivez-nous sur X",
  "userError.checkActivity": "Vérifiez l’activité de {wallet} pour ce transfert.",
  "userError.sendAgainIfMissing":
    "Ne renvoyez que s’il n’y figure pas, pour ne pas payer deux fois.",
  "userError.cancelled.title": "Vous avez annulé dans {wallet}",
  "userError.cancelled.body": "Rien n’a été signé.",
  "userError.cancelled.step": "Renvoyez quand vous voulez.",
  "userError.pending.title": "{Wallet} a déjà une demande ouverte",
  "userError.pending.body":
    "{Wallet} attend encore une demande précédente et n’a donc pas pu afficher celle-ci.",
  "userError.pending.step": "Ouvrez {wallet} et approuvez ou refusez la demande en attente.",
  "userError.wrongNetwork.title": "{Wallet} est sur le mauvais réseau",
  "userError.wrongNetwork.body":
    "Ce transfert se fait sur {chain} Mainnet, et {wallet} est réglé sur un autre réseau.",
  "userError.wrongNetwork.bodyNoChain":
    "{Wallet} est réglé sur un autre réseau que celui de ce transfert.",
  "userError.wrongNetwork.step": "Passez {wallet} sur {chain} Mainnet.",
  "userError.wrongNetwork.stepNoChain": "Passez {wallet} sur Mainnet.",
  "userError.funds.title": "Pas assez dans votre portefeuille",
  "userError.funds.body":
    "Le portefeuille doit contenir les USDC que vous envoyez, plus un petit montant en {token} pour payer les frais de réseau.",
  "userError.funds.bodyNoToken":
    "Le portefeuille doit contenir les USDC que vous envoyez, plus un peu du jeton propre au réseau pour payer les frais de réseau.",
  "userError.funds.step": "Ajoutez des fonds au portefeuille, ou envoyez un montant plus petit.",
  "userError.onchain.title": "Le réseau a refusé ce transfert",
  "userError.onchain.body":
    "Le réseau a vérifié le transfert et l’a refusé avant que quoi que ce soit ne bouge.",
  "userError.onchain.step": "Attendez une minute, puis renvoyez.",
  "userError.network.title": "Nous avons perdu la connexion avant la confirmation",
  "userError.network.body":
    "Nous n’avons pas eu de réponse du réseau et ne pouvons donc pas encore dire si le transfert est parti.",
  "userError.timeout.title": "Nous n’avons pas pu confirmer le transfert à temps",
  "userError.timeout.body":
    "Le réseau met plus de temps que d’habitude à répondre\u00A0; le transfert peut donc encore aboutir.",
  "userError.default.title": "Le transfert n’a pas abouti",
  "userError.default.body": "Un imprévu l’a arrêté avant la fin.",
  "userError.unsure.title": "Nous n’avons pas pu confirmer l’envoi du transfert",
  "userError.unsure.body":
    "Il a été signé et remis au réseau, mais nous avons perdu le contact avant la réponse du réseau.",
  "userError.unsure.stepWithTx":
    "Vérifiez la transaction ci-dessous avant de faire quoi que ce soit d’autre.",
  "userError.unsure.stepNever":
    "Ne renvoyez que s’il n’est jamais arrivé, pour ne pas payer deux fois.",
  "userError.notConnected.title": "{Wallet} n’est pas connecté",
  "userError.notConnected.body": "Nous n’avons pas pu joindre {wallet}, donc rien n’a été signé.",
  "userError.notConnected.step1": "Ouvrez {wallet} et déverrouillez l’accès.",
  "userError.notConnected.step2": "Si {wallet} le demande, autorisez ce site à se connecter.",
  "userError.notSent.title": "Le transfert n’a pas été envoyé",
  "userError.oft.thisCoin": "ce jeton",
  "userError.oft.thatNetwork": "ce réseau",
  "userError.oft.theNetworkCoin": "la monnaie du réseau",
  "userError.oft.paused.title": "{coin}\u00A0: envois suspendus",
  "userError.oft.paused.body":
    "L’entreprise derrière {coin} a suspendu son envoi entre réseaux. Rien n’a quitté votre portefeuille.",
  "userError.oft.paused.step": "Réessayez plus tard, ou envoyez des USDC à la place.",
  "userError.oft.sendLimit.title": "Ce montant dépasse ce qui peut être envoyé maintenant",
  "userError.oft.sendLimit.body":
    "{coin} limite le montant accepté en un envoi, et ce montant sort de cette limite. Rien n’a quitté votre portefeuille.",
  "userError.oft.sendLimit.step": "Saisissez un autre montant et réessayez.",
  "userError.oft.insufficientFee.title": "Solde {feeToken} insuffisant pour les frais de livraison",
  "userError.oft.insufficientFee.body":
    "Cet envoi comporte des frais de livraison, payés en {feeToken}, en plus du montant. Rien n’a quitté votre portefeuille.",
  "userError.oft.insufficientFee.step":
    "Ajoutez un petit montant en {feeToken} à votre portefeuille.",
  "userError.oft.cannotReceive.title": "Le destinataire ne peut pas encore recevoir {coin}",
  "userError.oft.cannotReceive.body":
    "L’adresse saisie n’est pas prête à recevoir {coin}, le transfert n’arriverait donc pas. Rien n’a quitté votre portefeuille.",
  "userError.oft.cannotReceive.step":
    "Demandez au destinataire d’ajouter {coin} à son portefeuille, ou de créer le compte.",
  "userError.oft.badRecipient.title": "Cette adresse ne fonctionne pas ici",
  "userError.oft.badRecipient.body":
    "Cette adresse ne peut pas recevoir sur {to}. Rien n’a quitté votre portefeuille.",
  "userError.oft.badRecipient.step":
    "Vérifiez l’adresse, ou demandez au destinataire de la copier à nouveau.",
  "userError.oft.noRoute.title": "{coin} ne peut pas aller vers {to}",
  "userError.oft.noRoute.body":
    "Envoyer {coin} vers {to} n’est pas proposé. Rien n’a quitté votre portefeuille.",
  "userError.oft.noRoute.step": "Choisissez un autre réseau, ou un autre jeton.",
  "userError.oft.insufficientBalance.title": "Solde {coin} insuffisant dans votre portefeuille",
  "userError.oft.insufficientBalance.body":
    "Le montant demandé dépasse le solde {coin} du portefeuille. Rien n’a quitté votre portefeuille.",
  "userError.oft.insufficientBalance.step": "Saisissez un montant plus petit, ou ajoutez-en.",
  "userError.oft.badAmount.title": "Vérifiez le montant",
  "userError.oft.badAmount.body":
    "Le montant doit être supérieur à zéro, avec au plus 6 décimales. Rien n’a quitté votre portefeuille.",
  "userError.oft.badAmount.step": "Modifiez le montant et réessayez.",
  "userError.oft.quoteFailed.title": "Prix indisponible pour {coin}",
  "userError.oft.quoteFailed.body":
    "Le contrat qui envoie {coin} n’a pas donné de prix pour le moment. Rien n’a quitté votre portefeuille.",
  "userError.oft.quoteFailed.step": "Attendez un instant et renvoyez.",
  "address.mismatchEvm": "Cela ressemble à une adresse pour Base, Arbitrum ou un réseau semblable.",
  "address.mismatchHex64": "Cela ressemble à une adresse Sui ou Aptos.",
  "address.mismatchSame":
    "Cela ressemble à une adresse {named}, et vous envoyez depuis {named}. Collez son adresse {to}.",
  "address.mismatchNotOffered":
    "Cela ressemble à une adresse {named}. {from} n’envoie pas encore vers {named} ici.",
  "address.mismatchPlain": "Cela ressemble à une adresse {named}.",
  "address.secretKey":
    "C’est une clé secrète, pas une adresse. Ne la partagez jamais. Demandez l’adresse qui commence par G ou M.",
  "address.contract":
    "C’est l’adresse d’un contrat (elle commence par C), pas le portefeuille de quelqu’un. Demandez l’adresse qui commence par G ou M.",
  "address.issuer": "Cette adresse émet des USDC. Ce n’est pas le portefeuille de quelqu’un.",
  "address.empty": "C’est l’adresse vide. L’argent envoyé là-bas est perdu pour toujours.",
  "address.typo":
    "Cette adresse contient une faute de frappe quelque part. Copiez-la à nouveau depuis son portefeuille.",
  "address.incomplete":
    "Ce n’est pas une adresse {chain} complète. Copiez-la à nouveau depuis son portefeuille, en entier.",
  "memo.textRefused":
    "Cette plateforme d’échange exige un mémo texte. Xebra ne peut pas encore ajouter de mémo texte\u00A0; utilisez donc une adresse de dépôt de la plateforme qui commence par M, ou envoyez d’abord vers votre propre portefeuille.",
  "memo.noCarry":
    "Cet itinéraire ne peut pas transporter de mémo. Envoyez d’abord vers votre propre portefeuille Stellar, puis vers la plateforme.",
  "memo.alreadyMuxed":
    "Cette adresse commence par M, elle contient donc déjà le mémo de la plateforme. Laissez le mémo vide.",
  "memo.pasteFirst": "Collez d’abord l’adresse Stellar de la plateforme, puis le mémo.",
  "memo.tooLong":
    "Ce mémo est plus long qu’un identifiant de mémo ne peut l’être. Comparez-le avec celui de la plateforme.",
  "receive.can": "Peut recevoir {token}",
  "receive.inactive":
    "Cette adresse Stellar n’est pas encore active. Demandez à la personne d’activer d’abord son portefeuille.",
  "receive.switchedOff":
    "Cette adresse Stellar ne peut pas recevoir {token} pour le moment\u00A0: l’émetteur a désactivé {token} pour cette adresse.",
  "receive.limit":
    "Cette adresse Stellar a une limite {token} trop basse pour ce montant. Envoyez moins, ou demandez à la personne de la relever.",
  "receive.noTrustline":
    "Cette adresse Stellar ne peut pas encore recevoir {token}. Demandez à la personne d’ajouter d’abord {token} dans son portefeuille.",
  "receive.askXlm":
    "Bonjour, activez votre portefeuille Stellar (il a besoin d’un peu de XLM) pour que je puisse vous envoyer de l’argent avec Xebra.",
  "receive.askActivateAdd":
    "Bonjour, activez votre portefeuille Stellar (il a besoin d’un peu de XLM) et ajoutez {token} pour que je puisse vous envoyer de l’argent avec Xebra.",
  "receive.askAdd":
    "Bonjour, ajoutez {token} à votre portefeuille Stellar pour que je puisse vous envoyer de l’argent avec Xebra.",
  "stellarFinish.stillWaiting": "Le transfert attend toujours d’être terminé sur Stellar.",
  "stellarFinish.step": "Terminez-le quand vous voulez.",
  "stellarFinish.title": "Impossible de le terminer sur Stellar",
  "recover.title": "Récupérer un transfert bloqué",
  "recover.lede":
    "Pour un transfert CCTP brûlé vers une adresse de portefeuille au lieu d’un compte de jeton. Collez une transaction produite par {script}, signez-la avec le portefeuille propriétaire de l’adresse bloquée, puis envoyez-la.",
  "recover.wallet": "Portefeuille",
  "recover.connect": "Connecter Phantom",
  "recover.noPhantom": "Phantom non détecté",
  "recover.openInPhantom":
    "Ouvrez cette page dans le navigateur de Phantom ou installez l’extension.",
  "recover.payloadLabel": "Transaction (base64)",
  "recover.payloadPlaceholder": "Collez le base64 affiché par le script de récupération",
  "recover.cancelled": "Demande au portefeuille annulée",
  "recover.failed": "L’opération n’a pas abouti",
  "recover.submitted": "Envoyée",
  "recover.viewSolscan": "Voir sur Solscan",
  "recover.confirm": "Confirmez dans votre portefeuille…",
  "recover.waiting": "En attente du réseau…",
  "recover.submit": "Signer et envoyer",
  "recover.note":
    "Le script de récupération a déjà signé pour les frais et le loyer. Votre portefeuille ajoute seulement la signature de l’adresse bloquée. En cas d’échec, aucun fonds ne bouge\u00A0; le loyer est remboursé à la fermeture du compte temporaire à la dernière étape.",
  "claim.title": "Réclamez vous-même un transfert",
  "claim.intro":
    "L’attestation de Circle pour une destruction est publique\u00A0: toute personne qui la détient peut terminer l’émission, vous compris, y compris pour des transferts qui ne sont pas les vôtres. Utilisez-la quand la livraison automatique de Circle a échoué.",
  "claim.how.heading": "Comment réclamer un transfert",
  "claim.how.step1":
    "Choisissez le réseau sur lequel la destruction a eu lieu et collez le hash de sa transaction.",
  "claim.how.step2": "La page demande à Circle l’attestation de la destruction, qui est publique.",
  "claim.how.step3":
    "Connectez un portefeuille sur le réseau de destination et soumettez l’émission. Vous payez le gas de ce réseau\u00A0; les USDC vont à la personne désignée par la destruction.",
  "claim.how.solanaNote":
    "Sur Solana, ce sont les frais de la transaction plus environ 0,0007 SOL de loyer permanent, et environ 0,0015 SOL de plus si le compte USDC du destinataire doit d’abord être ouvert. Si la page indique « déjà émis », Circle l’a livré et il n’y a rien à réclamer.",
  "claim.stellarContract": "Contrat Stellar",
  "claim.circleUnavailable":
    "Le service de Circle ne répond pas pour le moment. Votre transfert n’est pas perdu\u00A0; réessayez dans quelques minutes.",
  "claim.notUnderstood":
    "Cette demande n’a pas été comprise. Vérifiez le hash de la transaction et réessayez.",
  "claim.notFound": "Circle n’a aucun message pour cette transaction.",
  "claim.badSuiDigest":
    "Ce n’est pas un digest de transaction Sui. Copiez-le depuis votre portefeuille ou un explorateur Sui.",
  "claim.badSolanaSignature":
    "Ce n’est pas une signature de transaction Solana. Copiez-la depuis votre portefeuille ou Solscan.",
  "claim.looksEvm":
    "Cela ressemble à une transaction sur un réseau EVM. Choisissez ci-dessus le réseau sur lequel la destruction a eu lieu.",
  "claim.badStellarHash":
    "Ce n’est pas un hash de transaction Stellar\u00A0: 64 caractères hexadécimaux sont attendus.",
  "claim.badEvmHash":
    "Ce n’est pas un hash de transaction {chain}\u00A0: 0x suivi de 64 caractères hexadécimaux est attendu.",
  "claim.asking": "Demande de l’attestation à Circle…",
  "claim.burnedOn": "Détruit sur",
  "claim.burnTx": "Transaction de destruction",
  "claim.ph.stellar": "64 caractères hexadécimaux",
  "claim.ph.sui": "Digest de la transaction Sui",
  "claim.ph.solana": "Signature de la transaction Solana",
  "claim.ph.evm": "0x et 64 caractères hexadécimaux",
  "claim.lookUp": "Rechercher",
  "claim.pending.title": "Circle ne l’a pas encore signé",
  "claim.pending.body":
    "L’attestation arrive en général quelques minutes après la destruction, et peut prendre environ une demi-heure pour un transfert Standard depuis certains réseaux. Il n’y a aucun problème et rien n’est perdu\u00A0: réessayez dans un instant.",
  "claim.unknown.title": "Aucun transfert CCTP trouvé",
  "claim.unavailable.title": "Circle ne répond pas pour le moment",
  "claim.unsupported.title": "Cette page ne peut pas réclamer sur ce réseau",
  "claim.unsupported.body":
    "Circle a attesté ce transfert pour une destination (domaine CCTP {domain}) à laquelle cette page ne soumet pas. L’attestation reste valable et peut être soumise avec n’importe quel outil CCTP.",
  "claim.alreadyMinted.title": "Déjà émis",
  "claim.alreadyMinted.body":
    "Circle a déjà livré ce transfert, très probablement grâce à son service de réacheminement. Rien n’est dû et il n’y a rien à réclamer.",
  "claim.minted": "Émis",
  "claim.payingWallet": "Portefeuille payeur",
  "claim.claimIt": "Réclamer",
  "claim.cancelled.body":
    "Vous avez annulé. Vos USDC attendent toujours d’être réclamés\u00A0; réessayez quand vous voulez.",
  "claim.maybeSent.title": "Impossible de confirmer que le transfert a été réclamé",
  "claim.maybeSent.bodyStatus":
    "Votre demande est peut-être déjà partie. Vérifiez votre portefeuille ou l’état du transfert avant de réessayer.",
  "claim.maybeSent.bodyExplorer":
    "Votre demande est peut-être déjà partie. Vérifiez votre portefeuille ou l’explorateur avant de réessayer.",
  "claim.building": "Préparation de la transaction…",
  "claim.buildingMint": "Préparation de l’émission…",
  "claim.step.openAccount": "Ouverture du compte USDC (1 sur 2)",
  "claim.step.mintTwo": "Émission (2 sur 2)",
  "claim.step.mint": "Émission",
  "claim.step.confirm": "{step}\u00A0: confirmez dans votre portefeuille…",
  "claim.step.submitting": "{step}\u00A0: envoi…",
  "claim.step.waitingSolana": "{step}\u00A0: attente de Solana…",
  "claim.solana.ready.title": "Attesté et réclamable",
  "claim.solana.ready.body":
    "Les fonds attendent. Soumettre l’émission vous coûte les frais de Solana et environ 0,0007 SOL de loyer du compte, que personne ne peut récupérer\u00A0; c’est le coût que couvrent normalement les frais de livraison de Circle. Si le destinataire n’a pas encore de compte USDC, en ouvrir un est une demande distincte au portefeuille, d’abord, et environ 0,0015 SOL de plus.",
  "claim.solana.payerNote":
    "Ce portefeuille paie le gas. Les USDC vont à la personne désignée par la destruction, qui peut être quelqu’un d’autre\u00A0; c’est ainsi qu’un tiers peut débloquer un transfert bloqué.",
  "claim.whoReceives.title": "Qui le reçoit\u00A0?",
  "claim.whoReceives.body":
    "{reason}. L’adresse est vérifiée par rapport à la destruction avant toute signature.",
  "claim.ph.destWallet": "Portefeuille Solana de destination",
  "claim.switching": "Passage à {chain}…",
  "claim.checking": "Vérification du transfert…",
  "claim.wouldFail": "{chain} indique que cette émission échouerait\u00A0: {reason}",
  "claim.confirmWallet": "Confirmez dans votre portefeuille…",
  "claim.waitingFor": "En attente\u00A0: {chain}…",
  "claim.reverted": "la transaction {hash} a échoué sur le réseau",
  "claim.askingResign": "Demande à Circle de signer à nouveau…",
  "claim.reattestRefused": "Circle n’a pas accepté la demande\u00A0: {reason}.",
  "claim.viewExplorer": "Voir sur l’explorateur {chain}",
  "claim.confirming.title": "Votre demande a été envoyée et attend encore sa confirmation",
  "claim.expired.title": "Cette attestation a expiré",
  "claim.expired.body":
    "Il s’agissait d’un transfert Rapide, et la signature de Circle sur un tel transfert reste valable environ un jour. Rien n’est perdu\u00A0: les USDC sont toujours détruits et toujours dus. Circle signe à nouveau sur demande, et la nouvelle signature peut être utilisée ici comme d’habitude.",
  "claim.expired.asked":
    "Circle a été sollicitée. Une nouvelle attestation prend en général une ou deux minutes\u00A0; recherchez à nouveau la transaction quand elle sera prête.",
  "claim.askFresh": "Demander une nouvelle attestation à Circle",
  "claim.cannotAsk.title": "Impossible de la demander d’ici",
  "claim.cannotAsk.body":
    "Circle n’a pas indiqué l’identifiant qui permet de demander une nouvelle attestation. Recherchez à nouveau la transaction dans un instant.",
  "claim.evm.ready.title": "Attesté et réclamable sur {chain}",
  "claim.evm.ready.body":
    "Les fonds attendent. Soumettre l’émission vous coûte du gas sur {chain}\u00A0: {cost}. C’est le coût que couvrent normalement les frais de livraison de Circle.",
  "claim.connectWallet": "Connecter le portefeuille",
  "claim.evm.payerNote":
    "Ce portefeuille paie le gas et a besoin d’un petit montant en {symbol} sur {chain} pour cela. Les USDC vont à la personne désignée par la destruction, qui peut être quelqu’un d’autre\u00A0; c’est ainsi qu’un tiers peut débloquer un transfert bloqué.",
  "claim.stellar.noRoute.title": "Cette page ne peut pas terminer ce transfert sur Stellar",
  "claim.stellar.noRoute.body":
    "Circle a signé ce transfert vers Stellar, mais il a été envoyé depuis un réseau pour lequel cette page ne termine pas les transferts vers Stellar. Le transfert attend toujours et rien n’est perdu.",
  "claim.stellar.already.title": "Déjà terminé",
  "claim.stellar.already.body":
    "Ce transfert est déjà sur son compte Stellar. Rien n’est dû et il n’y a rien à terminer.",
  "claim.stellar.finished.title": "Terminé sur Stellar",
  "claim.stellar.finished.body": "Les USDC sont sur le compte Stellar du destinataire.",
  "claim.viewStellarExpert": "Voir sur stellar.expert",
  "claim.stellar.ready.title": "Prêt à terminer sur Stellar",
  "claim.stellar.ready.body":
    "Circle a signé ce transfert vers Stellar. Une transaction Stellar le termine. Vous payez les petits frais de réseau de Stellar en XLM, en général quelques centièmes de XLM, et rien d’autre. Les USDC vont sur le compte Stellar désigné par le transfert, quelle que soit la personne qui signe.",
  "claim.connectStellar": "Connecter un portefeuille Stellar",
  "claim.stellar.payerNote":
    "Ce portefeuille paie les frais en XLM. Il a besoin d’un peu de XLM. De cette façon, n’importe qui peut terminer un transfert pour quelqu’un d’autre.",
  "claim.stellar.busy": "Confirmez dans votre portefeuille, puis attendez Stellar…",
  "claim.stellar.finish": "Terminer sur Stellar",
  "claim.stellar.connectToFinish": "Connectez un portefeuille Stellar pour terminer",
  "claim.sui.relaying": "Xebra le termine sur Sui…",
  "claim.sui.relayFailedReason":
    "{reason} Vous pouvez encore le terminer avec votre propre portefeuille Sui, ci-dessous.",
  "claim.sui.relayFailed":
    "Xebra n’a pas pu terminer ce transfert. Vous pouvez encore le terminer avec votre propre portefeuille Sui, ci-dessous.",
  "claim.sui.unreachable": "Xebra n’a pas pu joindre Sui à l’instant. Réessayez dans un moment.",
  "claim.serverAnswered": "le serveur a répondu {status}",
  "claim.recipientMismatch":
    "le destinataire du transfert ne correspond pas à ce que cette page a affiché",
  "claim.sui.already": "Ce transfert est déjà sur Sui. Rien n’est dû et il n’y a rien à réclamer.",
  "claim.viewSuiscan": "Voir sur Suiscan",
  "claim.sui.ready.title": "Prêt à réclamer sur Sui",
  "claim.sui.ready.body":
    "{amount} USDC attendent {recipient}. Circle ne livre pas sur Sui par elle-même\u00A0; une transaction Sui le termine. Cela coûte un peu de SUI de gas, en général moins de 0,01 SUI.",
  "claim.sui.relayButton": "Laisser Xebra le terminer et payer le gas",
  "claim.sui.relayNote":
    "Gratuit, rien à signer. Ou réclamez-le avec votre propre portefeuille Sui\u00A0:",
  "claim.connectSui": "Connecter un portefeuille Sui",
  "claim.sui.payerNote":
    "Ce portefeuille paie le gas. Les USDC vont à l’adresse ci-dessus, quel que soit le portefeuille qui signe\u00A0; n’importe qui peut donc terminer un transfert pour quelqu’un d’autre.",
  "claim.sui.claimWithMine": "Réclamer avec mon portefeuille Sui",
  "claim.sui.claim": "Réclamer sur Sui",
  "form.heading": "Envoyer des USDC depuis {from} vers {to}",
  "form.noWallet": "Aucun portefeuille connecté",
  "form.addressOk": "L’adresse est correcte",
  "form.nativeUsdc": "USDC natif",
  "form.destinationChain": "Réseau de destination",
  "form.theirAddress": "Son adresse {chain}",
  "form.suiPlaceholder": "0x… ou name.sui",
  "form.amountZero": "Saisissez un montant supérieur à zéro.",
  "form.connectToContinue": "Connectez votre portefeuille pour continuer",
  "form.continue": "Continuer",
  "form.connectEvm": "Connecter un portefeuille EVM",
  "form.working": "En cours…",
  "form.pay": "Payer {amount} USDC",
  "form.confirmTransfer": "Confirmez le transfert dans votre portefeuille",
  "form.youPay": "Vous payez",
  "form.minusUsdc": "− {amount} USDC",
  "form.networkFee": "Frais de réseau",
  "form.networkFeeValue": "Un petit montant en {coin}, dans votre portefeuille",
  "form.deliveryFee": "Frais de livraison",
  "form.fastTransfer": "Transfert rapide",
  "form.xebraFee": "Frais Xebra",
  "form.onChain": "Sur {chain}",
  "form.noPrice": "Impossible de calculer le prix de ce transfert",
  "form.ready": "Prêt à envoyer",
  "form.circleMoves": "Circle l’achemine vers {chain}.",
  "form.circleMovesRest": "Circle l’achemine vers {chain}. Vous n’avez rien à faire.",
  "form.delivering": "Circle livre vers {chain}",
  "form.deliveringSentence": "Circle livre vers {chain}.",
  "form.claimPage": "page «\u00A0Réclamer\u00A0»",
  "form.track": "Vous pouvez suivre ou terminer le transfert sur la {claim}.",
  "form.cantReach": "service de suivi injoignable",
  "form.cantReachBody":
    "Nous ne pouvons pas joindre le service de suivi pour l’instant. Votre transfert n’est pas affecté\u00A0; cherchez les USDC sur {chain} ou réessayez bientôt.",
  "form.stillWaiting": "Livraison toujours en attente",
  "form.transactionHash": "hash de transaction",
  "form.chainTransaction": "Transaction {chain} {hash}",
  "form.shareText": "USDC envoyés depuis {from} vers {to} avec Xebra.",
  "form.theyGotAbout": "Ils ont reçu environ",
  "form.notEnough": "Pas assez d’USDC",
  "form.circleDown": "Circle ne livre pas vers {chain} pour l’instant",
  "form.paused":
    "Les envois sont en pause pour que vos USDC ne soient pas brûlés dans un transfert que personne ne pourrait terminer. Cette page revérifie chaque minute.",
  "form.degraded": "{reason}. Vous pouvez tout de même envoyer.",
  "form.noDeliveryFee":
    "Nous n’avons pas pu obtenir les frais de livraison de Circle à l’instant. Réessayez dans un moment.",
  "form.nothingSent": "{reason} Rien n’a été envoyé.",
  "form.feeChanged": "Les frais ont changé pendant votre vérification",
  "stellarForm.noSpendingAddress": "Pas encore d’adresse de dépenses",
  "stellarForm.enterSpending": "Saisissez votre adresse de dépenses",
  "stellarForm.waiting": "En attente de la confirmation de Stellar",
  "stellarForm.confirming": "Stellar confirme votre paiement.",
  "stellarForm.burnFailed":
    "Stellar n’a pas accepté la destruction. Aucun USDC n’a quitté votre portefeuille. Seuls les frais de réseau ont été dépensés.",
  "stellarForm.burnExpired":
    "Stellar n’a pas confirmé la destruction avant l’expiration de son délai, elle n’a donc pas été envoyée. Aucun USDC n’a quitté votre portefeuille. Vous pouvez réessayer sans risque.",
  "stellarForm.burnUnconfirmed":
    "Nous n’avons pas pu confirmer auprès de Stellar si la destruction a été envoyée\u00A0: elle a peut-être abouti. Vérifiez-la sur stellar.expert avant de réessayer\u00A0: si elle est passée, un nouvel envoi déplacerait vos USDC deux fois.",
  "stellarForm.burnFailedTitle": "Stellar n’a pas accepté la destruction",
  "stellarForm.burnUnconfirmedTitle": "Impossible de confirmer la destruction",
  "stellarForm.burnNotSentTitle": "La destruction n’a pas été envoyée",
  "stellarForm.viewTransaction": "Voir la transaction sur stellar.expert",
  "stellarForm.checkExpert": "La vérifier sur stellar.expert",
  "stellarForm.checkAgain": "Interroger Stellar à nouveau",
  "stellarForm.startOver": "Recommencer",
  "stellarForm.suiClaimIntro":
    "Circle signe le transfert en quelques minutes. Circle ne livre pas vers Sui d’elle-même\u00A0: une fois signé, le lien ci-dessous le termine avec n’importe quel portefeuille Sui, pour un peu de SUI en frais de réseau. D’ici là, vos USDC sont en sécurité et restent à vous.",
  "stellarForm.suiRelayedIntro":
    "Circle signe le transfert en quelques minutes, puis Xebra le termine sur Sui et paie les frais de réseau. Rien d’autre à faire. Si Xebra ne peut pas le terminer, le lien ci-dessous permet à n’importe quel portefeuille Sui de le faire, et d’ici là vos USDC sont en sécurité et restent à vous.",
  "stellarForm.pathForwarded":
    "Le contrat demanderait à Circle de livrer vers {chain}, ce que Circle ne fait pas.",
  "stellarForm.pathNotForwarded":
    "La livraison automatique vers {chain} n’est pas disponible pour ce transfert pour l’instant.",
  "stellarForm.refusedTitle": "Stellar n’a pas accepté le transfert",
  "stellarForm.refusedBody": "Stellar a vérifié le transfert et l’a refusé avant tout mouvement.",
  "stellarForm.settingsUnread":
    "Nous n’avons pas pu lire les réglages du contrat à l’instant. Cette page réessaie chaque minute.",
  "stellarForm.notCommitted":
    "Le contrat n’envoie pas encore vers {chain}, rien ne peut donc y être envoyé.",
  "stellarForm.notSendingTitle": "Pas d’envoi vers {chain} pour l’instant",
  "stellarForm.minimum":
    "Le plus petit transfert vers {chain} est actuellement d’environ {minimum} USDC. Les frais de livraison de Circle sont de {fee} USDC et ne peuvent pas dépasser un dixième du montant envoyé.",
  "stellarForm.cantSendNow": "Ce transfert ne peut pas être envoyé pour l’instant",
  "stellarForm.bridgeUnread":
    "Nous n’avons pas pu lire les réglages du contrat à l’instant, rien n’a donc été envoyé.",
  "stellarForm.bridgeUnreadTitle": "Nous n’avons pas pu vérifier le contrat à l’instant",
  "stellarForm.waitThenSend": "Attendez une minute, puis renvoyez.",
  "stellarForm.chainOff":
    "Le contrat n’envoie pas vers {chain} pour l’instant, rien n’a donc été envoyé.",
  "stellarForm.chainOffTitle": "{chain} n’est pas disponible pour l’instant",
  "stellarForm.chooseOther": "Choisissez une autre destination ou réessayez plus tard.",
  "stellarForm.spendingCantTitle": "Votre compte de dépenses ne peut pas encore envoyer ceci",
  "stellarForm.circleCant":
    "Circle ne peut pas livrer vers {chain} pour l’instant, rien n’a donc été envoyé.",
  "stellarForm.circleCantTitle": "Circle ne peut pas livrer vers {chain} pour l’instant",
  "stellarForm.tryLater": "Réessayez plus tard. Cette page vérifie chaque minute.",
  "stellarForm.noFeeNothingSent":
    "Nous n’avons pas pu obtenir les frais de livraison de Circle à l’instant, rien n’a donc été envoyé.",
  "stellarForm.noFeeTitle": "Nous n’avons pas pu obtenir les frais de livraison",
  "stellarForm.feeUnread": "Les frais de livraison de Circle n’ont pas pu être lus.",
  "stellarForm.feeRising":
    "Les frais de livraison de Circle viennent de passer à {fee} USDC. Rien n’a été envoyé. Le nouveau total s’affichera ici d’ici une minute, et vous pourrez alors envoyer.",
  "stellarForm.feeRisingTitle": "Les frais sont en train de changer",
  "stellarForm.feeMoved":
    "Les frais de livraison de Circle ont changé pendant votre vérification\u00A0: ils sont maintenant de {fee} USDC, contre {before} avant. Rien n’a été envoyé. Vérifiez le nouveau total et confirmez à nouveau.",
  "stellarForm.approveVeil": "Approuvez le transfert dans la fenêtre de Veil",
  "stellarForm.checkingVeil": "Vérification de votre solde Veil",
  "stellarForm.stuck":
    "Vos USDC ne sont pas perdus. Une fois signé par Circle, tout le monde peut terminer le transfert sur la {claim}.",
  "stellarForm.trackOrFinish": "Vous pouvez le suivre ou le terminer sur la {claim}.",
  "stellarForm.safeToClose":
    "Vous pouvez fermer cet onglet sans risque. Revenez dans le même navigateur et tout reprend où vous en étiez.",
  "stellarForm.notSaved":
    "Ce navigateur n’a pas pu enregistrer votre transfert. Conservez ce hash pour le retrouver\u00A0: {hash} {copy}",
  "stellarForm.staysInWallet": "Reste dans votre portefeuille",
  "stellarForm.theyClaim": "Le destinataire le réclame, avec un peu de frais de réseau",
  "stellarForm.checking": "Vérification du transfert…",
  "stellarForm.refresh": "Touchez pour actualiser le prix",
  "stellarForm.veilWatchingTitle": "Nous vérifions que rien n’a quitté votre compte",
  "stellarForm.veilWatching":
    "La fenêtre de Veil s’est fermée sans résultat. Un transfert déjà envoyé peut encore aboutir pendant environ 2 minutes, nous surveillons donc votre solde. Gardez cette page ouverte et ne renvoyez pas encore.",
  "stellarForm.shortWallet":
    "Ce portefeuille détient {balance} USDC, et ce transfert en demande {needed} frais compris\u00A0: il manque {short}.",
  "stellarForm.shortSpending":
    "Votre compte de dépenses détient {balance} USDC, et ce transfert en demande {needed} frais compris\u00A0: il manque {short}.",
  "stellarForm.secretKey":
    "C’était une clé secrète, nous l’avons donc effacée. Ne collez jamais une clé secrète sur un site web. Collez l’adresse de dépenses, qui commence par G.",
  "evmForm.contractUnreadRetry":
    "Nous n’avons pas pu lire le contrat de Xebra sur {chain} à l’instant. Réessayez dans un moment.",
  "evmForm.contractUnread": "Nous n’avons pas pu lire le contrat de Xebra sur {chain} à l’instant.",
  "evmForm.circleCant": "Circle ne peut pas livrer vers {chain} pour l’instant.",
  "evmForm.noFast":
    "Circle ne propose pas l’option rapide sur cette route pour l’instant. Choisissez l’option standard ou réessayez bientôt.",
  "evmForm.noDeliveryFee":
    "Nous n’avons pas pu obtenir les frais de livraison de Circle à l’instant.",
  "evmForm.feeMoved":
    "Les frais ont changé pendant votre vérification\u00A0: ils sont maintenant de {fee} USDC, contre {before} avant. Rien n’a été envoyé. Vérifiez le nouveau total et confirmez à nouveau.",
  "evmForm.nothingBurned":
    "{reason} Rien n’a été brûlé\u00A0; l’approbation est toujours en place. Renvoyez.",
  "evmForm.etaFast": "Un transfert rapide arrive généralement en moins d’une minute.",
  "evmForm.etaStandard": "Un transfert standard depuis {chain} prend généralement {eta}.",
  "evmForm.claimable": "Circle a attesté ce transfert mais ne l’a pas livré vers {chain}.",
  "evmForm.switching": "Passage à {chain}…",
  "evmForm.switchWallet": "Passer le portefeuille sur {chain}",
  "evmForm.short":
    "Ce portefeuille détient {balance} USDC sur {chain}. Ce transfert en demande {needed}.",
  "evmForm.shortArc":
    "Ce portefeuille détient {balance} USDC sur {chain}, dont {spendable} peuvent être envoyés une fois les frais de réseau réservés. Ce transfert en demande {needed}.",
  "evmForm.notSent": "Non envoyé",
  "evmForm.revertedTitle": "Le transfert a échoué sur {chain}",
  "evmForm.reverted":
    "La transaction a été incluse dans un bloc et a échoué\u00A0: rien n’a été brûlé et vos USDC n’ont pas quitté votre portefeuille. Ses frais de réseau ont été dépensés.",
  "evmForm.startAgain": "Recommencer",
  "evmForm.needsClaiming": "{done}. Il reste à le réclamer",
  "evmForm.couldNotDeliver": "Circle n’a pas pu livrer ceci vers {chain}",
  "evmForm.statusUnread": "Nous ne pouvons pas lire le statut de Circle pour l’instant",
  "evmForm.stuck":
    "{lead} {claim}. Si vous l’avez accéléré ou annulé dans votre portefeuille, cherchez-y le nouveau hash de transaction.",
  "evmForm.track":
    "Vous pouvez suivre ou terminer le transfert sur la {claim}. Si vous l’avez accéléré ou annulé dans votre portefeuille, cherchez le nouveau hash de transaction sur la page «\u00A0Réclamer\u00A0».",
  "evmForm.safeToClose":
    "Vous pouvez fermer cet onglet sans risque\u00A0: Circle livre sans cette page. Pour vérifier plus tard, cherchez la transaction ci-dessus sur la page «\u00A0Réclamer\u00A0».",
  "evmForm.usuallyTakes": "Durée habituelle",
  "evmForm.underMinute": "moins d’une minute",
  "evmForm.twoPrompts":
    "Deux demandes dans votre portefeuille\u00A0: une approbation, puis le transfert.",
  "evmForm.arcGas": "Arc prélève les frais de réseau en USDC, donc {amount} est mis de côté.",
  "evmForm.recipientWallet": "Portefeuille du destinataire",
  "evmForm.speed": "Vitesse",
  "evmForm.fastDetail": "Moins d’une minute · +{amount} USDC",
  "evmForm.fastDetailUnknown": "Moins d’une minute · petits frais en plus",
  "evmForm.standardDetail": "{eta} · sans frais en plus",
  "evmPanel.eta":
    "Circle l’atteste une fois que {from} a finalisé la destruction ({eta}), puis Xebra termine l’émission sur {to}.",
  "evmPanel.etaRest":
    "Circle l’atteste une fois que {from} a finalisé la destruction ({eta}), puis Xebra termine l’émission sur {to}. Vous n’avez rien à faire.",
  "evmPanel.noRelayer":
    "Le service de livraison de Xebra n’est pas actif ici, l’émission sur {chain} se fait donc à la main.",
  "evmPanel.mintFailed": "L’émission n’a pas pu être terminée.",
  "evmPanel.switchWallet": "Passez votre portefeuille sur {chain}",
  "evmPanel.preparing": "Préparation du transfert",
  "evmPanel.unexpected": "Transaction inattendue pour un portefeuille EVM.",
  "evmPanel.approveAmount": "Approuvez le montant dans votre portefeuille",
  "evmPanel.waitingApproval": "En attente de la confirmation de l’approbation par {chain}",
  "evmPanel.approvalReverted": "L’approbation a échoué sur {chain}. Rien n’a été brûlé.",
  "evmPanel.confirmFee": "Confirmez les frais de Xebra dans votre portefeuille",
  "evmPanel.claimLede":
    "Il est vérifié une fois que {from} a finalisé la destruction ({eta}). Circle ne livre pas vers {to}, le destinataire le réclame donc là-bas, pour {cost}.",
  "evmPanel.theyClaimOn": "Le destinataire le réclame sur {chain}",
  "evmPanel.claimOn": "Le réclamer sur {chain}",
  "evmPanel.claimSafeToClose":
    "Vous pouvez fermer cet onglet sans risque\u00A0: rien sur cette page ne le termine. Le destinataire le réclame sur {chain} depuis la page «\u00A0Réclamer\u00A0» quand il le souhaite, avec la transaction ci-dessus.",
  "evmPanel.finishing": "Xebra le termine sur {chain}",
  "evmPanel.needsHand": "L’émission a besoin d’un coup de main",
  "evmPanel.keepOpen":
    "Gardez cet onglet ouvert jusqu’à l’arrivée\u00A0: c’est cette page qui demande à Xebra de le terminer sur {chain}. Si vous le fermez, les USDC ne sont pas perdus\u00A0: terminez-le sur la {claim} avec votre propre portefeuille {chain}, à l’aide de la transaction ci-dessus.",
  "evmPanel.stuckSui":
    "{reason} Les USDC ne sont pas perdus\u00A0: le destinataire peut les émettre avec n’importe quel portefeuille Sui, pour un peu de SUI en frais de réseau.",
  "evmPanel.stuckStellar":
    "{reason} Les USDC ne sont pas perdus\u00A0: toute personne disposant de l’attestation de Circle peut terminer l’émission, et vous pouvez le faire depuis un portefeuille Stellar pour quelques centièmes de XLM.",
  "evmPanel.completeStellar": "Le terminer depuis votre portefeuille Stellar",
  "evmPanel.connectStellar": "Connectez un portefeuille Stellar pour le terminer",
  "evmPanel.couldNotSend": "Envoi impossible",
  "evmPanel.theyClaimFor": "Le destinataire le réclame, pour {cost}",
  "evmPanel.theyClaimThere":
    "Circle ne livre pas vers {chain}, le destinataire le réclame donc là-bas.",
  "evmPanel.threePrompts":
    "Votre portefeuille demande jusqu’à trois fois\u00A0: une approbation, le transfert, puis les frais de Xebra.",
  "evmPanel.amountRule": "Saisissez un montant supérieur à zéro, avec 6 décimales au plus.",
  "evmPanel.noUsdc": "Vous n’avez pas d’USDC sur {chain}.",
  "evmPanel.overBalance": "Vous avez {amount} USDC. Envoyez ce montant ou moins.",
  "evmPanel.minimum": "Les frais de Xebra en sont déduits. Au moins {minimum} USDC vers {chain}.",
  "evmPanel.badAddress": "Ce n’est pas une adresse {chain}.",
  "evmPanel.badSuiAddress": "Ce n’est ni une adresse Sui (0x et 64 caractères) ni un nom .sui.",
  "evmPanel.anyAddress":
    "N’importe quelle adresse {chain}. Vérifiez-la bien\u00A0: un transfert CCTP est irréversible.",
  "evmPanel.suiAddress":
    "Une adresse Sui (0x et 64 caractères) ou un nom .sui. Pas une adresse EVM\u00A0: un transfert CCTP est irréversible.",
  "evmPanel.pointsTo": "{name} renvoie à {address}",
  "evmPanel.cannotPrice": "Calcul du prix impossible",
  "form.preparing": "Préparation",
  "form.confirmInWallet": "Confirmez dans votre portefeuille",
  "form.sendTo": "Envoyer vers",
  "form.upTo": "Jusqu’à {max} USDC par transfert.",
  "form.limit": "La limite est de {max} USDC par transfert.",
  "form.amountFormat": "Saisissez un montant en USDC, avec 6\u00A0décimales au maximum.",
  "form.badAddress": "Cette adresse n’est pas correcte.",
  "form.theirSolanaWallet": "Son portefeuille Solana",
  "form.noneIntoStellar": "Gratuit vers Stellar",
  "form.xebraFinishes": "Xebra le termine pour le destinataire",
  "form.youFinish":
    "Vous le terminez depuis un portefeuille Stellar, pour quelques centièmes de XLM",
  "form.circleDelivers": "Circle le livre. Le destinataire n’a aucun {coin} à prévoir",
  "form.arrivesIn": "Arrive en",
  "form.fewMinutes": "Quelques minutes",
  "form.etaMinutes": "Cela prend généralement quelques minutes.",
  "form.checkedXebra": "Il est vérifié, puis Xebra le termine sur Stellar.",
  "form.checkedYou": "Il est vérifié, puis vous le terminez sur Stellar.",
  "form.checkedXebraRest":
    "Il est vérifié, puis Xebra le termine sur Stellar. Vous n’avez rien à faire.",
  "form.cannotDeliver":
    "Circle ne peut pas livrer depuis {from} vers {to} pour le moment. Rien n’a été brûlé. Réessayez dans un instant.",
  "form.cannotDeliverBecause":
    "Circle ne peut pas livrer depuis {from} vers {to} pour le moment\u00A0: {reason}. Rien n’a été brûlé. Réessayez dans un instant.",
  "form.statusDown": "Le service de suivi est injoignable pour le moment",
  "form.safeOnChain":
    "Votre transfert est en sécurité sur la blockchain\u00A0; cette page continue d’essayer.",
  "form.prepareFailed": "Impossible de préparer le transfert.",
  "form.nothingWasSent": "Rien n’a été envoyé.",
  "form.fastTransferFee": "Frais de transfert rapide",
  "form.couldNotDeliverIt": "Circle n’a pas pu le livrer sur {chain}",
  "form.couldntDeliverTitle": "Circle n’a pas pu le livrer",
  "form.readyToClaim": "Prêt à réclamer sur {chain}",
  "form.ledeEta": "Circle l’achemine vers {chain}. {eta} Vous n’avez rien à faire.",
  "form.openClaim": "Ouvrir la page «\u00A0Réclamer\u00A0»",
  "form.useMyAddress": "Utiliser ma propre adresse {chain} ({address})",
  "solanaForm.networkFee": "environ 0.0035 SOL, dans votre portefeuille",
  "solanaForm.minStellar": "Envoyez au moins {amount} USDC vers Stellar.",
  "solanaForm.notAddress": "Ce n’est pas une adresse {chain}.",
  "solanaForm.waiting": "En attente de Solana",
  "solanaForm.aMinute": "Une à deux minutes",
  "solanaForm.eta": "Cela prend généralement une à deux minutes.",
  "solanaForm.refused": "Le message de Circle a été refusé\u00A0: {reason}.",
  "aptosForm.walletGone": "Votre portefeuille Aptos n’est plus disponible. Reconnectez-le.",
  "aptosForm.wrongNetwork":
    "{wallet} n’est pas sur le réseau principal d’Aptos. Passez au réseau principal, puis renvoyez.",
  "aptosForm.maybeSent":
    "Ce transfert a peut-être été envoyé. Vérifiez votre portefeuille avant de réessayer.",
  "aptosForm.didNotGo": "Le transfert n’est pas parti. Rien n’a été envoyé.",
  "aptosForm.prepareFailedSafe":
    "Impossible de préparer le transfert. Rien n’a été envoyé. Réessayez.",
  "aptosForm.walletAsks": "Votre portefeuille demande",
  "aptosForm.twice": "Deux fois\u00A0: la destruction, puis les frais de Xebra",
  "aptosForm.stellarRelayed":
    "Xebra le termine à partir de 1.02 USDC\u00A0; en dessous, vous le terminez depuis un portefeuille Stellar",
  "aptosForm.checked": "Il est vérifié, puis terminé sur Stellar.",
  "aptosForm.cannotComplete": "Cette destruction ne peut pas être terminée sur Stellar ({reason}).",
  "hlForm.unreachable":
    "Xebra est injoignable pour le moment. Rien n’a été envoyé. Réessayez dans un instant.",
  "hlForm.noSignature": "Le portefeuille n’a renvoyé aucune signature.",
  "hlForm.noPrice": "Xebra est injoignable pour le moment, il n’y a donc pas encore de prix.",
  "hlForm.limit": "La limite est pour l’instant de {max} USDC par retrait.",
  "hlForm.canWithdraw": "Votre compte Hyperliquid peut retirer {amount} USDC pour le moment.",
  "hlForm.notStarted": "Le retrait n’a pas commencé",
  "hlForm.unrecognised":
    "Xebra a renvoyé une réponse que cette page ne reconnaît pas. Rien n’a été envoyé.",
  "hlForm.refused": "Hyperliquid a refusé le retrait",
  "hlForm.lost": "Nous avons perdu la trace du retrait",
  "hlForm.lostBody": "Il est peut-être arrivé chez Hyperliquid.",
  "hlForm.lostStep1": "Vérifiez votre solde Hyperliquid et son historique avant de renvoyer.",
  "hlForm.lostStep2": "Si les USDC sont partis, ils sont en route via Circle.",
  "hlForm.prepareFailed": "Xebra n’a pas pu préparer le retrait. Rien n’a été envoyé. Réessayez.",
  "hlForm.closedTitle": "Les retraits depuis Hyperliquid ne sont pas encore ouverts",
  "hlForm.closedReason": "Cette route est désactivée pour le moment.",
  "hlForm.closedBody":
    "{reason} Vos USDC restent sur Hyperliquid tant que vous ne les déplacez pas.",
  "hlForm.sign1": "Signez le retrait (1 sur 2)",
  "hlForm.sign2": "Signez les frais de Xebra (2 sur 2)",
  "hlForm.sending": "Envoi à Hyperliquid",
  "hlForm.activation": "Frais du premier retrait",
  "hlForm.noNetworkFee": "Gratuit\u00A0: deux signatures sans gas",
  "hlForm.activationNote": "Prélevés par Hyperliquid, une fois par compte",
  "hlForm.cannotPrice": "Impossible de calculer le prix de ce retrait",
  "hlForm.connectFoot":
    "Connectez le portefeuille avec lequel vous tradez sur Hyperliquid, pas un portefeuille API ou agent. Rien n’est encore payé.",
  "hlForm.heading": "Retirer des USDC de Hyperliquid vers {to}",
  "hlForm.youSign": "Vous signez",
  "hlForm.handing": "Hyperliquid le transmet à Circle",
  "hlForm.stuck":
    "Vos USDC ne sont pas perdus. Si Circle ne peut pas les livrer, cette page renvoie à la page «\u00A0Réclamer\u00A0», où n’importe qui peut terminer le transfert.",
  "hlForm.unheardTitle": "Hyperliquid n’a pas répondu",
  "hlForm.unheardBody":
    "Le retrait est peut-être passé, ou non. Cette page le surveille\u00A0; vérifiez votre solde Hyperliquid avant de renvoyer.",
  "hlForm.safe": "Votre retrait est en sécurité\u00A0; cette page continue d’essayer.",
  "hlForm.notSaved":
    "Ce navigateur n’a pas pu enregistrer votre retrait. Conservez ceci pour le retrouver\u00A0: {id} {copy}",
  "hlForm.idLabel": "identifiant du retrait",
  "suiForm.titleStellar": "Envoyer des USDC de Sui vers Stellar",
  "suiForm.title": "Envoyer des USDC depuis Sui",
  "suiForm.lede":
    "Brûlez des USDC natifs sur Sui avec le CCTP de Circle\u00A0: ils sont émis sur {where} à l’adresse de votre choix. Aucun jeton enveloppé, et Xebra ne détient jamais vos fonds.",
  "suiForm.either": "{first} ou {second}",
  "suiForm.orChosen": "Stellar ou le réseau de votre choix",
  "suiForm.pilot": "Pilote sur le réseau principal",
  "suiForm.pilotBody":
    "USDC réels. Vérifiez deux fois l’adresse du destinataire\u00A0: l’émission va uniquement à l’adresse saisie, et une destruction est irréversible.",
  "suiForm.pilotBodyCapped":
    "USDC réels, jusqu’à {max} par transfert. Vérifiez deux fois l’adresse du destinataire\u00A0: l’émission va uniquement à l’adresse saisie, et une destruction est irréversible.",
  "suiForm.checkingSui": "Vérification sur Sui",
  "suiForm.moreThanFee": "Envoyez plus que les frais Xebra de {fee} USDC.",
  "suiForm.details": "Détails du transfert",
  "suiForm.cancelled": "Demande du portefeuille annulée",
  "suiForm.reported":
    "Le portefeuille a indiqué\u00A0: {text} Si vous n’avez pas annulé vous-même, la fenêtre du portefeuille a peut-être été bloquée ou fermée. Autorisez les fenêtres pop-up pour ce site, puis réessayez.",
  "suiForm.wallet": "Portefeuille Sui\u00A0: {wallet} {address}",
  "suiForm.stepFailed": "La dernière étape sur Stellar n’a pas abouti",
  "suiForm.readyClaim": "Prêt à être réclamé par vous sur Stellar",
  "suiForm.doneFinishing": "{done}. Finalisation sur Stellar",
  "suiForm.ledeSelf":
    "Il est vérifié, puis vous le terminez depuis n’importe quel portefeuille Stellar.",
  "suiForm.stuck":
    "Vos USDC ne sont pas perdus. La vérification de Circle est publique\u00A0: la dernière étape peut encore être faite depuis n’importe quel portefeuille Stellar, ici sur cette page.",
  "suiForm.mintTitle": "L’émission n’a pas abouti",
  "suiForm.mintBody":
    "{reason} Vos USDC ne sont pas perdus. L’attestation de Circle est publique\u00A0: l’émission peut encore être terminée et le même transfert peut être retenté.",
  "suiForm.claimTitle": "Réclamez-le sur Stellar",
  "suiForm.claimBody":
    "Circle a attesté la destruction\u00A0: les USDC sont prêts à être émis. Terminez depuis votre propre portefeuille Stellar\u00A0: vous signez une fois et payez les frais de réseau, quelques centièmes de XLM. N’importe quel portefeuille Stellar convient, pas forcément celui du destinataire.",
  "suiForm.claimBodyTo":
    "Circle a attesté la destruction\u00A0: les USDC sont prêts à être émis vers {address}. Terminez depuis votre propre portefeuille Stellar\u00A0: vous signez une fois et payez les frais de réseau, quelques centièmes de XLM. N’importe quel portefeuille Stellar convient, pas forcément celui du destinataire.",
  "suiForm.claim": "Réclamer sur Stellar",
  "suiForm.connectStellar": "Connecter un portefeuille Stellar",
  "suiForm.burnTo": "{transaction} vers {address}",
  "suiForm.safeHere":
    "Vous pouvez fermer cet onglet sans risque. Revenez sur cette page dans le même navigateur et tout reprend où vous en étiez.",
  "suiForm.recoveredTitle": "Votre transfert est bien passé",
  "suiForm.recoveredBody":
    "Votre portefeuille a signalé une erreur, mais la destruction est bien sur Sui. Ne le renvoyez pas\u00A0: il est en route ci-dessous.",
  "suiForm.checkingCircle": "Vérification auprès de Circle",
  "hlForm.badAddress": "Cette adresse ne convient pas à ce réseau.",
  "aptosForm.walletLoading": "Le portefeuille Stellar est encore en cours de chargement.",
  "receipt.loadFailed.title": "Nous n’avons pas pu charger ce reçu à l’instant",
  "receipt.loadFailed.body":
    "Le registre des transferts n’a pas répondu à temps. Cela ne dit rien du transfert\u00A0: les USDC envoyés sont en sécurité sur la blockchain. Réessayez dans un moment.",
  "receipt.loadFailed.lookUp": "Le chercher sur la page «\u00A0Réclamer\u00A0»",
} as const satisfies MessageCatalog;
