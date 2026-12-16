/* Open space : logique d'état, pure (aucun accès au DOM, au réseau ni à l'heure sauf paramètre).
   Elle est importée par open-space.js dans le navigateur et par les tests (Node), et par le serveur pour la liste des agents.

   Règle centrale : l'état affiché est toujours vrai. Un agent n'est « au travail » que si le suivi dit « en cours » ;
   dans tous les autres cas (aucun suivi, terminé, session fermée, état inconnu) il est inactif à son poste.
   Le lieu et le texte viennent de la dernière action réellement notée par le hook de suivi.
   Un agent absent de agents.json et sans aucune note de suivi est un « poste libre » : jamais au travail. */

/* ---------- Équipe : les 23 personnages (chef d'atelier + 22 agents de agents.json), noms courts de la maquette révision 10 ---------- */
export const POLES = [
  { id: "direction", nom: "Direction (salle de réunion et bureau du chef)" },
  { id: "front", nom: "Front et design" },
  { id: "back", nom: "Back et données (codage)" },
  { id: "qualite", nom: "Qualité" },
  { id: "atelier", nom: "Atelier" }
];
export const ROSTER = [
  { id: "chef-atelier", nom: "Chef d'atelier", court: "Chef d'atelier", pole: "direction" },
  { id: "referent-code", nom: "Référent code", court: "Référent code", pole: "direction" },
  { id: "front-html-css", nom: "HTML et CSS", court: "HTML/CSS", pole: "front" },
  { id: "front-js-ts", nom: "JavaScript et TypeScript", court: "JS/TS", pole: "front" },
  { id: "design-ui", nom: "Design et direction artistique", court: "Design UI", pole: "front" },
  { id: "images", nom: "Images et visuels", court: "Images", pole: "front" },
  { id: "elementor", nom: "Elementor", court: "Elementor", pole: "front" },
  { id: "php-wordpress", nom: "PHP et WordPress", court: "PHP/WP", pole: "back" },
  { id: "sql-donnees", nom: "SQL et données", court: "SQL", pole: "back" },
  { id: "python-outils", nom: "Python et outillage", court: "Python", pole: "back" },
  { id: "tests-recette", nom: "Tests et recette", court: "Recette", pole: "qualite" },
  { id: "audit-qualite", nom: "Audit qualité", court: "Audit", pole: "qualite" },
  { id: "securite", nom: "Sécurité", court: "Sécurité", pole: "qualite" },
  { id: "seo", nom: "Référencement", court: "SEO", pole: "qualite" },
  { id: "performance", nom: "Performance", court: "Performance", pole: "qualite" },
  { id: "rendus", nom: "Rendus et aperçus", court: "Rendus", pole: "atelier" },
  { id: "tokens-budget", nom: "Usage et budget", court: "Budget", pole: "atelier" },
  { id: "reserve", nom: "Réserve et propositions", court: "Réserve", pole: "atelier" },
  { id: "skills", nom: "Skills", court: "Skills", pole: "atelier" },
  { id: "soutien", nom: "Soutien et déblocage", court: "Soutien", pole: "atelier" },
  { id: "trello", nom: "Trello", court: "Trello", pole: "atelier" },
  { id: "github", nom: "GitHub", court: "GitHub", pole: "atelier" },
  { id: "documentation", nom: "Rédacteur de documentation", court: "Docs", pole: "atelier" }
];
export const nomAffiche = (id) => { const r = ROSTER.find((x) => x.id === id); return r ? r.nom : id === "agent" ? "Agent (type non précisé)" : String(id || "agent"); };

export const ETAT_ATTENTE_LIMITE = "en attente : limite d'usage";
export const MAX_REUNION = 10, MAX_MOTIF = 120, MAX_INFOS = 1000, MAX_CONCL = 500;
export const INACTIF = "Inactif à son poste";

/* ---------- Table action -> lieu (décisions de l'atelier) ---------- */
export const LIEUX = {
  inactif: { court: "inactif", libelle: INACTIF },
  libre: { court: "poste libre", libelle: "Poste libre : agent non déclaré dans agents.json, aucun suivi" },
  bureau: { court: "au bureau", libelle: "À son bureau" },
  archives: { court: "lit", libelle: "Lit ou cherche (Read/Grep/Glob) · archives" },
  imprimante: { court: "imprime", libelle: "Sort un rendu · imprimante" },
  machines: { court: "commande", libelle: "Exécute une commande (Bash/PowerShell) · salle des machines" },
  borne: { court: "web", libelle: "Consulte le web (WebFetch/WebSearch) · borne internet" },
  delegation: { court: "délègue", libelle: "Délégation · va voir l'agent concerné" },
  file: { court: "attend", libelle: "Attend ton autorisation · file devant ton bureau" },
  nuage: { court: "échec", libelle: "Échec d'outil · nuage au-dessus de l'agent" },
  limite: { court: "en attente", libelle: "En attente : limite d'usage · à son poste, sablier au-dessus de la tête" },
  reunion: { court: "En réunion", libelle: "En réunion" }
};
const DOSSIERS_RENDU = ["rendus", "preuves", "tests", "securite", "audits"];
const EXTENSIONS_RENDU = [".png", ".pdf"];

/** Vrai si le chemin est une preuve ou un rendu : dossier rendus, preuves, tests, securite ou audits, ou extension .png/.pdf. */
export function estRendu(chemin) {
  const c = String(chemin || "").trim().replace(/\\/g, "/").toLowerCase();
  if (!c) return false;
  const segments = c.split("/");
  const fichier = segments.pop();
  if (segments.some((s) => DOSSIERS_RENDU.includes(s))) return true;
  return EXTENSIONS_RENDU.some((e) => fichier.endsWith(e));
}

/** Quand l'outil n'est pas noté (anciennes notes), on le déduit du résumé écrit par le hook. */
export function deduireOutil(action) {
  const a = String(action || "").replace(/^Échec : /, "");
  if (/^Lit /.test(a)) return "Read";
  if (/^Cherche des fichiers/.test(a)) return "Glob";
  if (/^Cherche « /.test(a)) return "Grep";
  if (/^Modifie /.test(a)) return "Edit";
  if (/^Écrit /.test(a)) return "Write";
  if (/^Commande : /.test(a)) return "Bash";
  if (/^Confie à /.test(a)) return "Agent";
  if (/^Consulte /.test(a)) return "WebFetch";
  if (/^Recherche « /.test(a)) return "WebSearch";
  return null;
}
const cheminDeAction = (action) => String(action || "").replace(/^Échec : /, "").replace(/^Écrit /, "");
const cibleDeDelegation = (action) => { const m = /^(?:Échec : )?Confie à (.+?) :/.exec(String(action || "")); return m ? m[1].trim() : null; };

/** Lieu d'une action d'outil. Renvoie { lieu, court } ; `court` précise le geste (tape, démarre...). */
export function lieuDeOutil(outil, action) {
  switch (outil) {
    case "Read": case "Grep": case "Glob": case "NotebookRead": return { lieu: "archives", court: "lit" };
    case "Edit": case "MultiEdit": case "NotebookEdit": return { lieu: "bureau", court: "écrit" };
    case "Write": return estRendu(cheminDeAction(action)) ? { lieu: "imprimante", court: "imprime" } : { lieu: "bureau", court: "écrit" };
    case "Bash": case "PowerShell": return { lieu: "machines", court: "commande" };
    case "WebFetch": case "WebSearch": return { lieu: "borne", court: "web" };
    case "Agent": case "Task": return { lieu: "delegation", court: "délègue" };
    default: return { lieu: "bureau", court: "au bureau" };
  }
}

const DETAIL_INACTIF = { "terminé": " (a terminé sa mission)", "session fermée": " (session fermée)", "attend la suite": " (a fini de répondre)" };

/**
 * État d'un agent à partir de sa fiche de suivi (session.agents[x] ou session.chef) et de l'équipe (suivi.equipe).
 * Renvoie { lieu, texte, depuis, ... } : lieu parmi inactif, bureau, archives, imprimante, machines, borne, delegation, file, nuage, limite.
 * Sans fiche, le suivi ne dit rien de lui : il est inactif à son poste. Une pose d'inactivité n'est jamais du travail.
 */
/** H-b : délai (en minutes) sans nouvelle note après lequel un agent « en cours » est affiché inactif (« sans nouvelles depuis N min »). Constante unique, à changer ici. */
export const DELAI_SANS_NOUVELLES_MIN = 10;

export function etatAgent(agentSuivi, equipe, maintenant = Date.now()) {
  const inactif = (detail, depuis) => ({ lieu: "inactif", court: LIEUX.inactif.court, texte: INACTIF + (detail || ""), depuis: depuis || null, action: "", outil: null, cible: null, terminal: false, nuage: false, attenteLimite: false });
  if (!agentSuivi || typeof agentSuivi !== "object") return inactif("");
  const etat = String(agentSuivi.etat || "");
  const action = String(agentSuivi.action || "");
  const info = Array.isArray(equipe) ? equipe.find((x) => x && x.nom === agentSuivi.nom) : null;
  const depuisAction = agentSuivi.debutAction || agentSuivi.vu || agentSuivi.depuis || null;
  const base = { action, outil: agentSuivi.outil || deduireOutil(action), cible: null, terminal: false, nuage: false, attenteLimite: false, modele: info ? info.modele : null };

  if (etat === ETAT_ATTENTE_LIMITE) {
    return { ...base, lieu: "limite", court: LIEUX.limite.court, depuis: agentSuivi.depuis || depuisAction, attenteLimite: true, texte: "En attente : limite d'usage · à son poste, sablier au-dessus de la tête" };
  }
  if (etat.startsWith("attend ton autorisation") || etat.startsWith("attend ta réponse")) {
    const terminal = etat.startsWith("attend ta réponse");
    return { ...base, lieu: "file", court: LIEUX.file.court, terminal, depuis: depuisAction,
      texte: (terminal ? "Attend ta réponse dans le terminal" : "Attend ton autorisation") + " · file devant ton bureau" + (action ? " - " + action : "") };
  }
  if (etat !== "en cours") return { ...base, ...inactif(DETAIL_INACTIF[etat] !== undefined ? DETAIL_INACTIF[etat] : " (état de suivi « " + etat + " »)", agentSuivi.fin || null) };

  // H-b : aucune note depuis DELAI_SANS_NOUVELLES_MIN minutes : jamais « au travail » sur une activité périmée ; une nouvelle note réelle ramène l'état normal.
  const derniere = Date.parse(agentSuivi.vu || agentSuivi.debutAction || agentSuivi.depuis || "");
  if (Number.isFinite(derniere) && maintenant - derniere >= DELAI_SANS_NOUVELLES_MIN * 60000) {
    const min = Math.floor((maintenant - derniere) / 60000);
    return { ...base, ...inactif(" (sans nouvelles depuis " + (min >= 60 ? Math.floor(min / 60) + " h " + String(min % 60).padStart(2, "0") + " min" : min + " min") + ")", agentSuivi.vu || agentSuivi.debutAction || agentSuivi.depuis), sansNouvelles: true, minutesSansNouvelles: min };
  }
  // En cours : la dernière action réelle décide du lieu.
  if (/^Échec/.test(action)) return { ...base, lieu: "nuage", court: LIEUX.nuage.court, depuis: depuisAction, nuage: true, texte: LIEUX.nuage.libelle + " - " + action };
  if (/^Refusé /.test(action)) return { ...base, lieu: "bureau", court: "au bureau", depuis: depuisAction, texte: "À son bureau : a reçu ton refus - " + action };
  if (!action || action === "Démarre") {
    const depuis = agentSuivi.debutAction || agentSuivi.depuis || null;
    // Le chef n'est pas « lancé » : sa session est ouverte, c'est tout ce que le suivi sait (recette D9).
    if (agentSuivi.nom === "chef-atelier") return { ...base, lieu: "bureau", court: "à son bureau", depuis, texte: "Session ouverte : à son bureau, aucune action notée pour l'instant" };
    return { ...base, lieu: "bureau", court: "démarre", depuis, texte: "Démarre : rejoint son bureau" };
  }
  const l = lieuDeOutil(base.outil, action);
  if (l.lieu === "delegation") {
    const cible = cibleDeDelegation(action);
    return { ...base, lieu: "delegation", court: l.court, cible, depuis: depuisAction, texte: "Délégation : va voir " + (cible ? nomAffiche(cible) : "l'agent concerné") + " - " + action };
  }
  const libelle = l.lieu === "bureau" ? (l.court === "écrit" ? "Écrit un fichier (Edit/Write) · à son bureau" : "À son bureau, en cours") : LIEUX[l.lieu].libelle;
  return { ...base, lieu: l.lieu, court: l.court, depuis: depuisAction, texte: libelle + " - " + action };
}

/* ---------- Lecture du suivi (suivi = événement « suivi » ou instantané.suivi) ---------- */
const stampDe = (a) => Date.parse(a.debutAction || a.vu || a.depuis || a.fin || "") || 0;
const poidsEtat = (a) => { const e = String(a.etat || ""); return e.startsWith("attend") || e === ETAT_ATTENTE_LIMITE ? 3 : e === "en cours" ? 2 : e === "terminé" ? 0 : 1; };

function fichesDe(suivi, id) {
  const sessions = (suivi && suivi.sessions) || [];
  const out = [];
  for (const s of sessions) {
    if (s.ouverte === false) continue;
    if (id === "chef-atelier") { if (s.chef) out.push({ ...s.chef, nom: "chef-atelier", session: s.session }); }
    else for (const a of Object.values(s.agents || {})) if (a.nom === id) out.push({ ...a, session: s.session });
  }
  return out;
}
const meilleure = (fiches) => fiches.slice().sort((a, b) => poidsEtat(b) - poidsEtat(a) || stampDe(b) - stampDe(a))[0] || null;

/** Demandes d'autorisation en attente, toutes sessions, dans l'ordre d'arrivée. */
export function demandesEnAttente(suivi) {
  const out = [];
  for (const s of (suivi && suivi.sessions) || []) {
    for (const d of Object.values(s.demandes || {})) if (d.statut === "attente") out.push({ ...d, session: s.session, mission: s.mission || null });
  }
  out.sort((a, b) => (Date.parse(a.date) - Date.parse(b.date)) || (a.id < b.id ? -1 : 1));
  return out.map((d, i) => ({ ...d, rang: i + 1 }));
}

/** Récapitulatif d'une demande, construit uniquement avec des faits du suivi (agent, outil, action). */
export function recapDemande(demande, nom) {
  const qui = nom || nomAffiche(demande.agent);
  const action = demande.action || "(action non détaillée par le suivi)";
  return (demande.outil ? qui + " veut utiliser " + demande.outil + " pour : " + action : qui + " demande ton accord pour : " + action) + ". Sans ton accord, il reste en attente.";
}

/** Limite de temps d'une demande. Jamais de décision à la place de l'atelier : on ne fait qu'informer. */
export function limiteDemande(demande, maintenant = Date.now()) {
  const lim = Date.parse(demande.limite), debut = Date.parse(demande.date);
  if (!Number.isFinite(lim) || !Number.isFinite(debut) || lim <= debut) return { etat: "aucune", resteS: null, texte: "Aucune limite indiquée par le suivi" };
  const resteS = Math.ceil((lim - maintenant) / 1000);
  if (resteS <= 0) return { etat: "expiree", resteS: 0, texte: "Expirée, réponds dans le terminal" };
  return { etat: "en cours", resteS, texte: "Reste " + dureeTexte(resteS) + ", expire à " + new Date(lim).toLocaleTimeString("fr-FR") };
}

export function dureeTexte(secondes) {
  const s = Math.max(0, Math.round(secondes));
  return s < 60 ? s + " s" : s < 3600 ? Math.floor(s / 60) + " min " + String(s % 60).padStart(2, "0") + " s" : Math.floor(s / 3600) + " h " + String(Math.floor((s % 3600) / 60)).padStart(2, "0") + " min";
}
export function dureeDepuis(iso, maintenant = Date.now()) { return iso && Number.isFinite(Date.parse(iso)) ? dureeTexte((maintenant - Date.parse(iso)) / 1000) : ""; }

/**
 * État de toute l'équipe. `suivi` est null quand le serveur n'est pas joignable (rien n'est alors affiché).
 * Renvoie { aucuneSession, resume, agents: {id: état + rang}, autres: [...], demandes: [...], limiteAtteinte, nbLibres }.
 * Poste libre : liste d'équipe non vide, agent absent de cette liste ET sans aucune note de suivi.
 */
export function etatEquipe(suivi, maintenant = Date.now()) {
  const sessions = (suivi && suivi.sessions) || [];
  const equipe = (suivi && suivi.equipe) || [];
  const demandes = demandesEnAttente(suivi);
  const rangs = {}, expirees = new Set();
  for (const d of demandes) {
    if (!(d.agent in rangs)) rangs[d.agent] = d.rang;
    if (limiteDemande(d, maintenant).etat === "expiree") expirees.add(d.agent);
  }
  const agents = {};
  let nbLibres = 0;
  for (const r of ROSTER) {
    const fiche = meilleure(fichesDe(suivi, r.id));
    const declare = !equipe.length || r.id === "chef-atelier" || equipe.some((x) => x && x.nom === r.id);
    if (!fiche && !declare) {
      nbLibres++;
      agents[r.id] = { lieu: "libre", court: LIEUX.libre.court, texte: LIEUX.libre.libelle, depuis: null, action: "", outil: null, cible: null, terminal: false, nuage: false, attenteLimite: false, libre: true, rang: null, expiree: false };
      continue;
    }
    const e = etatAgent(fiche, equipe, maintenant);
    const expiree = e.lieu === "file" && !e.terminal && expirees.has(r.id);
    // Recette D6 : la demande est expirée, l'agent l'est donc aussi pour la vue (même message que la bulle).
    if (expiree) e.texte = "Attend ton autorisation : demande expirée, réponds dans le terminal · file devant ton bureau" + (e.action ? " - " + e.action : "");
    agents[r.id] = { ...e, libre: false, expiree, rang: e.lieu === "file" && rangs[r.id] ? rangs[r.id] : null };
  }
  const connus = new Set(ROSTER.map((r) => r.id));
  const autres = [];
  let limiteAtteinte = null;
  for (const s of sessions) {
    if (s.ouverte === false) continue;
    if (s.limiteAtteinte && (!limiteAtteinte || s.limiteAtteinte > limiteAtteinte)) limiteAtteinte = s.limiteAtteinte;
    for (const a of Object.values(s.agents || {})) if (!connus.has(a.nom) && a.etat !== "terminé") autres.push({ nom: a.nom, ...etatAgent(a, equipe, maintenant), session: s.session });
  }
  let resume;
  if (!sessions.length) resume = "Aucune session suivie";
  else if (sessions.every((s) => s.ouverte === false)) resume = "Aucune session ouverte : tout le monde est inactif à son poste";
  else { const s = sessions.find((x) => x.ouverte !== false); resume = (s.mission ? "Mission " + s.mission + " · " : "") + "session ouverte"; }
  return { aucuneSession: !sessions.length, resume, agents, autres, demandes, limiteAtteinte, nbLibres };
}

/** Dernières actions réelles d'un agent (fil du suivi filtré sur lui), de la plus récente à la plus ancienne. */
export function actionsAgent(suivi, id, n = 5) {
  const out = [];
  for (const s of (suivi && suivi.sessions) || []) {
    for (const f of s.fil || []) if (f.agent === id && f.action) out.push({ date: f.date, action: f.action, evenement: f.evenement, outil: f.outil || deduireOutil(f.action), session: s.session });
  }
  out.sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  return out.slice(0, n);
}

/** Description lue par les lecteurs d'écran : nom + état. */
export function descriptionAgent(id, etat) {
  return nomAffiche(id) + ". " + etat.texte + (etat.rang ? ". Numéro " + etat.rang + " dans la file" : "") + ". Ouvrir le détail.";
}

/* ---------- Tableau « Dernière mise à jour de la carte » : lu dans le journal réel, jamais inventé ---------- */
export const TITRE_TRELLO = "Mise à jour Trello";
export const LIGNES_CARTE_MAX = 5;
/**
 * Dernière note du journal dont le titre commence par « Mise à jour Trello ».
 * Renvoie { mission, date, lignes (5 au plus, une par ligne du texte), coupees } ou null si aucune note.
 * Le serveur masque déjà titre et texte à la lecture du journal ; aucun lien n'est ajouté.
 */
export function carteTrello(entrees) {
  let meilleure = null;
  for (const e of Array.isArray(entrees) ? entrees : []) {
    if (!e || typeof e.titre !== "string" || !e.titre.trim().startsWith(TITRE_TRELLO)) continue;
    const t = Date.parse(e.date);
    if (!Number.isFinite(t)) continue;
    if (!meilleure || t >= meilleure.t) meilleure = { t, e };
  }
  if (!meilleure) return null;
  const toutes = String(meilleure.e.texte || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  return { mission: meilleure.e.mission || "", date: meilleure.e.date, lignes: toutes.slice(0, LIGNES_CARTE_MAX).map((l) => l.slice(0, 240)), coupees: Math.max(0, toutes.length - LIGNES_CARTE_MAX) };
}

/* ---------- Limite d'usage : strictement conditionnelle ---------- */
/**
 * « Limite d'usage proche » seulement si : signal confirmé par l'atelier ET disponible ET relevé récent (ancien === false)
 * ET un pourcentage réel au-dessus du seuil. Sinon null : aucun bandeau, aucun pourcentage par défaut.
 */
export function limiteProche(usage) {
  if (!usage || usage.confirme !== true || usage.disponible !== true || usage.ancien !== false) return null;
  if (typeof usage.seuil !== "number" || !Number.isFinite(usage.seuil)) return null;
  let pire = null;
  for (const [nom, f] of [["5 heures", usage.cinq_heures], ["7 jours", usage.sept_jours]]) {
    if (f && typeof f.pourcent === "number" && Number.isFinite(f.pourcent) && f.pourcent >= usage.seuil && (!pire || f.pourcent > pire.pourcent)) pire = { fenetre: nom, pourcent: f.pourcent };
  }
  return pire ? { ...pire, seuil: usage.seuil } : null;
}

/* ---------- Réunion : règles de convocation et textes (affichage ; aucun agent n'est réellement mobilisé) ---------- */
export const NOTE_DECO = "Déplacement décoratif : les agents ne sont pas réellement mobilisés.";
export const PHRASE_CARNET = "Le motif, les participants et ces informations sont écrits dans le carnet partagé. Les agents les reçoivent quand le chef d'atelier les lance pour cette réunion ; ils ne sont pas mobilisés tout seuls.";
export const NOTE_NON_CARNET = "La réunion n'est pas ajoutée au carnet : les agents ne recevront ni le motif ni ces informations par ce canal.";
export const RAPPEL_SECRET = "Ne colle jamais de mot de passe ni de clé ici.";

export function peutConvoquer(motif, ids, infos) {
  const m = (motif || "").trim(), manque = [];
  if (!m) manque.push("le motif de la réunion");
  if (!ids || !ids.length) manque.push("au moins un agent coché");
  if (m.length > MAX_MOTIF) manque.push("un motif de " + MAX_MOTIF + " caractères au plus");
  if ((infos || "").length > MAX_INFOS) manque.push("des informations de " + MAX_INFOS + " caractères au plus");
  return { ok: manque.length === 0, manque };
}
export const messageManque = (res) => (res.ok ? "Prêt à convoquer." : "Pour convoquer, il manque : " + res.manque.join(" et ") + ".");

/** Pourquoi un agent ne peut pas être convoqué (texte), ou "" s'il est inactif à son poste donc convocable. */
export function raisonNonConvocable(e) {
  if (!e) return "état inconnu";
  switch (e.lieu) {
    case "inactif": return "";
    case "libre": return "poste libre, agent non déclaré";
    case "file": return "attend ton autorisation";
    case "limite": return "en attente : limite d'usage";
    case "delegation": return "en pleine délégation";
    default: return "travaille en ce moment (suivi : en cours)";
  }
}

/** Note affichée à côté d'une case de convocation : une seule fois la parenthèse du texte de la raison, jamais de parenthèse en plus autour. */
export const noteNonConvocable = (raison) => (raison ? " : non convocable, " + raison : "");

export function nouvelleReunion(ids, f, maintenant = new Date()) {
  return {
    ids: ROSTER.filter((r) => ids.includes(r.id)).map((r) => r.id).slice(0, MAX_REUNION),
    motif: (f.motif || "").trim(), infos: f.infos || "", carnet: f.carnet === true, ajouteAuCarnet: f.ajouteAuCarnet === true,
    heure: maintenant.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })
  };
}
export const etatReunion = (r) => "En réunion (convoquée par l'atelier) · objet : " + r.motif;
export const texteBandeau = (r) => "Réunion en cours : " + r.motif;
export const texteParticipants = (r) => "Participants : " + r.ids.map((id) => ROSTER.find((x) => x.id === id).court).join(", ") + ".";
export const texteHeure = (r) => "Convoquée par l'atelier à " + r.heure + ".";
export function infosRecues(r) {
  if (!r.carnet) return "Non transmises : la réunion n'a pas été ajoutée au carnet.";
  if (!r.ajouteAuCarnet) return "Pas écrites dans le carnet : le serveur n'a pas confirmé l'ajout.";
  if (!r.infos.trim()) return "Le motif est transmis au chef d'atelier via le carnet (aucune autre information ajoutée). L'agent le lit quand il est lancé.";
  return "Transmises au chef d'atelier via le carnet. L'agent les lit quand il est lancé.";
}

/**
 * Applique une réunion (décorative, locale au navigateur) sur les états réels : seuls les agents inactifs à leur poste
 * vont s'asseoir. Un agent convoqué qui travaille (le suivi dit « en cours », file, limite...) garde son vrai état.
 */
export function appliquerReunion(agents, r) {
  const out = {};
  let siege = 0;
  for (const id of Object.keys(agents)) {
    const e = agents[id];
    if (r && r.ids.includes(id) && e.lieu === "inactif" && siege < MAX_REUNION) {
      out[id] = { ...e, lieu: "reunion", court: "En réunion", texte: etatReunion(r), siege: siege++, reunion: true };
    } else out[id] = e;
  }
  return out;
}

/* ---------- Géométrie des étiquettes de noms (recette D1 et D2) ---------- */
/**
 * Taille estimée d'une étiquette de nom, en pixels d'écran, à l'échelle s (décimale depuis la révision 11).
 * Police du nom : max(10, 5,5 x s) px (même règle que reglagesEchelle). Sous ×1,8 : le nom seul, sans ligne d'état.
 */
export function tailleEtiquette(nom, tag, s, compact) {
  const police = Math.max(10, 5.5 * s), petit = s < 1.8, pas = police * 0.58;
  let w = String(nom).length * pas + (petit ? 8 : 12), h = police * 1.25 + (petit ? 2 : 4);
  if (tag && !compact && !petit) {
    const pasTag = 5.8 * (police / 11), lignes = Math.max(1, Math.ceil(String(tag).length * pasTag / 76));
    w = Math.max(w, Math.min(76, String(tag).length * pasTag) + 12);
    h += lignes * 12.5 * (police / 11);
  }
  return { w: Math.ceil(w), h: Math.ceil(h) };
}
/** Taille estimée d'une plaque (enseigne ou « Poste libre »), en pixels d'écran. k = facteur de police de reglagesEchelle (1 à l'échelle ×2). */
export function taillePlaque(texte, classe, k = 1) {
  const enseigne = /enseigne/.test(classe || "") && !/petite/.test(classe || "");
  const pas = (enseigne ? 7.2 : 5.6) * k;
  return { w: Math.ceil(String(texte).length * pas + (enseigne ? 20 : 14)), h: Math.ceil((enseigne ? 23 : 17) * (0.6 + 0.4 * k)) };
}
/**
 * Rectangle de la pastille de file (numéro) d'un personnage, dans le repère de la scène en pixels d'écran.
 * La pastille est collée en haut à droite de la boîte du personnage (20 x 40 unités de dessin) : droite = bord droit + 6 px, haut = haut de la boîte.
 * (x, y) = pieds du personnage en unités de dessin ; s = échelle ; texte = numéro affiché.
 */
export function rectBadge(x, y, s, texte) {
  const w = Math.max(18, String(texte).length * 8 + 6), h = 18;
  return { x: (x + 10) * s + 6 - w, y: (y - 40) * s, w, h };
}
const chevauche = (a, b, marge) => a.x < b.x + b.w + marge && b.x < a.x + a.w + marge && a.y < b.y + b.h + marge && b.y < a.y + a.h + marge;
/**
 * Décale vers le bas les étiquettes qui se recouvrent entre elles ou qui recouvrent une plaque (enseigne, poste libre).
 * items : [{ id, cx, y, w, h }] (cx = centre horizontal, y = haut de l'étiquette) ; obstacles : [{ x, y, w, h }].
 * Renvoie { id: décalage en pixels }. Les étiquettes sont traitées du haut vers le bas pour que le résultat soit stable.
 */
export function decalerEtiquettes(items, obstacles, marge = 2) {
  const fixes = (obstacles || []).slice(), res = {};
  const tries = items.slice().sort((a, b) => a.y - b.y || a.cx - b.cx || (a.id < b.id ? -1 : 1));
  for (const it of tries) {
    const r = { x: it.cx - it.w / 2, y: it.y, w: it.w, h: it.h };
    for (let n = 0; n < 40; n++) {
      const o = fixes.find((f) => chevauche(r, f, marge));
      if (!o) break;
      r.y = o.y + o.h + marge;
    }
    res[it.id] = Math.round(r.y - it.y);
    fixes.push(r);
  }
  return res;
}

/* ---------- Mise en page pleine fenêtre (révision 11) : calculs purs, testés sans navigateur ---------- */
export const SCENE_W = 1296, SCENE_H = 736;         // salle de 48 x 33 tuiles à l'échelle 1
export const SEUIL_ENTIER = 0.06;                    // entier gardé quand l'ajustement le dépasse de moins de 0,06
export const LARGEUR_ORDINATEUR = 700;               // à partir de cette largeur : page pleine fenêtre ; en dessous : liste verticale
export const LIEN_ACCUEIL = "/";                     // accueil actuel de l'interface (index.html servi à la racine)
export const MARGE_ENCART = 8;                       // marge des encarts fixes aux bords de la fenêtre, et entre deux encarts
export const HAUTEUR_TIROIR_MIN = 240;               // sous cette hauteur utile, le tiroir recouvre les encarts de son côté
export const LARGEUR_LEGENDE_MAX = 460, LARGEUR_LEGENDE_MIN = 280, LARGEUR_REUNION_MAX = 440;

export const modeOrdinateur = (largeurFenetre) => Number(largeurFenetre) >= LARGEUR_ORDINATEUR;

/**
 * Échelle de la scène pour une fenêtre W x H : fit = min(W / 1296, H / 736). Si fit est un entier ou le dépasse de moins de 0,06,
 * on prend cet entier (pixels nets) ; sinon le décimal arrondi vers le bas au millième (la scène ne déborde jamais).
 */
export function calculerEchelle(W, H) {
  const fit = Math.min(W / SCENE_W, H / SCENE_H);
  if (!(fit > 0) || !Number.isFinite(fit)) return { s: 1, fit: 1, entier: true };
  const n = Math.floor(fit + 1e-9);
  if (n >= 1 && fit - n < SEUIL_ENTIER) return { s: n, fit, entier: true };
  return { s: Math.floor(fit * 1000) / 1000, fit, entier: false };
}
/** Réglages dérivés de l'échelle : police des noms (10 px au minimum), facteur des enseignes, palier d'affichage des étiquettes. */
export function reglagesEchelle(s) {
  const k = Math.max(0.85, Math.min(1.15, 0.5 + s * 0.25));
  return { lab: Math.max(10, 5.5 * s), k, palier: s >= 1.8 ? "2" : s >= 0.85 ? "1" : "0" };
}
/** Attributs posés sur #ajuste : data-scale = l'échelle réelle, décimale (ex. « 1.467 ») ; data-palier = palier d'affichage « 0 », « 1 » ou « 2 » (utilisé par le CSS). */
export function attributsEchelle(s) { return { scale: String(s), palier: reglagesEchelle(s).palier }; }

/** Côté d'ouverture du tiroir : l'opposé du personnage cliqué (personnage dans la moitié droite : tiroir à gauche, et inversement). */
export function coteTiroir(centreX, largeurFenetre) { return centreX > largeurFenetre / 2 ? "gauche" : "droite"; }
/**
 * Haut et bas du tiroir, entre les deux encarts de son côté. hautBas = bord bas de l'encart du haut (ou null), basHaut = bord haut de l'encart du bas (ou null).
 * Si la hauteur utile est inférieure à 240 px, le tiroir recouvre ces encarts (8 px de marge aux bords).
 */
export function limitesTiroir(H, hautBas, basHaut, minimum = HAUTEUR_TIROIR_MIN) {
  let top = hautBas == null ? MARGE_ENCART : hautBas + MARGE_ENCART;
  let bottom = basHaut == null ? MARGE_ENCART : H - basHaut + MARGE_ENCART;
  if (H - top - bottom < minimum) { top = MARGE_ENCART; bottom = MARGE_ENCART; }
  return { top: Math.round(top), bottom: Math.round(bottom) };
}
/**
 * Hauteur maximale du panneau de convocation : il s'arrête au-dessus de l'encart bas gauche (« Ce qui t'attend »).
 * hCoinBas = hauteur mesurée de cet encart ; réserve = 8 px en haut + 8 px en bas de la fenêtre + marge entre le panneau et l'encart (8 px au moins).
 */
export function hauteurMaxReunion(H, hCoinBas, marge = MARGE_ENCART) {
  return Math.max(0, Math.floor(H - 2 * MARGE_ENCART - Math.ceil(Number(hCoinBas) || 0) - Math.max(MARGE_ENCART, marge)));
}
/** Largeur du panneau de convocation (fixe, en haut à gauche). */
export const largeurReunion = (vw) => Math.min(LARGEUR_REUNION_MAX, vw - 2 * MARGE_ENCART);
/**
 * Largeur de la légende dépliée (bas droit). Avec le panneau de convocation ouvert, elle se réduit pour ne pas le recouvrir (8 px d'écart) ;
 * 0 = pas assez de place (moins de 280 px) : la légende doit rester repliée tant que le panneau est ouvert.
 */
export function largeurLegende(vw, reunionOuverte) {
  const base = Math.min(LARGEUR_LEGENDE_MAX, vw - 2 * MARGE_ENCART);
  if (!reunionOuverte) return base;
  const place = vw - 3 * MARGE_ENCART - largeurReunion(vw);
  const w = Math.min(base, place);
  return w >= LARGEUR_LEGENDE_MIN ? w : 0;
}

/**
 * Agent sur lequel le tiroir doit s'ouvrir tout seul : le premier (plus petit rang) des agents en attente d'une autorisation dont la demande
 * n'a pas encore été traitée, et seulement si aucun détail n'est déjà ouvert. Une demande n'ouvre le tiroir qu'une fois (fermé par l'atelier, il reste fermé).
 * demandes = demandes en attente (avec session, id, agent, rang) ; traitees = Set de clés « session/id » ; idsConnus = agents qui ont un personnage.
 */
export function agentAOuvrir(demandes, traitees, choisi, idsConnus) {
  const cles = (demandes || []).map((d) => d.session + "/" + d.id);
  const nouvelles = (demandes || []).filter((d, i) => !traitees.has(cles[i]) && (!idsConnus || idsConnus.includes(d.agent)));
  nouvelles.sort((a, b) => (a.rang || 99) - (b.rang || 99));
  return { agent: !choisi && nouvelles.length ? nouvelles[0].agent : null, cles };
}
