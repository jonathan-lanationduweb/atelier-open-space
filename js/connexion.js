/* Connexion de la page « Open space » au serveur local de l'atelier.
   Deux modes :
     - local      : page servie par le serveur lui-même (127.0.0.1:4317) ; mêmes origines, cookie de session ;
     - page en ligne (Vercel) : la page appelle directement http://127.0.0.1:4317 depuis le navigateur, avec la clé
       d'appairage en en-tête Authorization (gardée dans localStorage, jamais envoyée ailleurs). Pas de cookie.
   EventSource ne sait pas envoyer d'en-tête : en mode page en ligne, le flux SSE est lu par fetch en continu.
   Importé par open-space.js (navigateur) et par les tests (Node). Aucune donnée, aucun service tiers. */

export const SERVEUR_LOCAL = "http://127.0.0.1:4317";
export const CLE_STOCKAGE = "agent-claude.cle-appairage";
export const FORMAT_CLE = /^ac1_[A-Za-z0-9_-]{43}$/;
/** Sans aucune donnée pendant ce délai (le serveur envoie un battement toutes les 15 s), le flux est considéré comme coupé. */
export const SILENCE_MAX_MS = 45000;
const HOTES_LOCAUX = ["127.0.0.1", "localhost", "[::1]"];

/** Vrai si la page n'est pas servie par le serveur local (page en ligne). */
export function estDistant(loc) { return !HOTES_LOCAUX.includes(String((loc && loc.hostname) || "").toLowerCase()); }
/** Base des appels : vide en local (même origine), le serveur local sinon. */
export function baseServeur(loc) { return estDistant(loc) ? SERVEUR_LOCAL : ""; }
/** Clé collée par l'utilisateur : espaces retirés, format vérifié. Chaîne vide si le format ne convient pas. */
export function nettoyerCle(brut) { const c = String(brut == null ? "" : brut).trim(); return FORMAT_CLE.test(c) ? c : ""; }

/** Options fetch : cookie seulement en local ; clé en en-tête seulement pour la page en ligne. */
export function optionsRequete(distant, cle, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  if (distant && cle) headers.Authorization = "Bearer " + cle;
  return { ...opts, headers, credentials: distant ? "omit" : "same-origin", cache: "no-store" };
}

/** Découpe un tampon SSE en événements complets ; « reste » garde la fin incomplète. Les commentaires (« : battement ») sont ignorés. */
export function analyserSSE(tampon) {
  const blocs = String(tampon).replace(/\r\n?/g, "\n").split("\n\n");
  const reste = blocs.pop();
  const evenements = [];
  for (const bloc of blocs) {
    let evenement = "message", id = null, aDesDonnees = false;
    const donnees = [];
    for (const ligne of bloc.split("\n")) {
      if (!ligne || ligne.startsWith(":")) continue;
      const i = ligne.indexOf(":");
      const champ = i < 0 ? ligne : ligne.slice(0, i);
      let valeur = i < 0 ? "" : ligne.slice(i + 1);
      if (valeur.startsWith(" ")) valeur = valeur.slice(1);
      if (champ === "event") evenement = valeur;
      else if (champ === "data") { donnees.push(valeur); aDesDonnees = true; }
      else if (champ === "id") id = valeur;
    }
    if (aDesDonnees) evenements.push({ evenement, donnees: donnees.join("\n"), id });
  }
  return { evenements, reste };
}

/**
 * Ouvre le flux /api/evenements par fetch (page en ligne). Rappels :
 *   surOuverture(), surEvenement({ evenement, donnees, id }), surErreur({ statut }) — statut 0 = réseau ou flux coupé.
 * Retourne { fermer() }. Aucune relance automatique : l'appelant décide (délai croissant, ou arrêt si la clé est refusée).
 */
export function ouvrirFlux(url, options, rappels, faireFetch = (u, o) => fetch(u, o)) {
  const ctrl = new AbortController();
  let ferme = false, silence = null;
  const erreur = (statut) => { if (ferme) return; ferme = true; clearTimeout(silence); ctrl.abort(); rappels.surErreur({ statut }); };
  const veiller = () => { clearTimeout(silence); silence = setTimeout(() => erreur(0), SILENCE_MAX_MS); };
  (async () => {
    let r;
    try { r = await faireFetch(url, { ...options, signal: ctrl.signal }); } catch { return erreur(0); }
    if (!r.ok || !r.body) return erreur(r.status || 0);
    if (ferme) return;
    if (rappels.surOuverture) rappels.surOuverture();
    veiller();
    const lecteur = r.body.getReader(), dec = new TextDecoder();
    let tampon = "";
    try {
      for (;;) {
        const { value, done } = await lecteur.read();
        if (done || ferme) break;
        veiller();
        tampon += dec.decode(value, { stream: true });
        const { evenements, reste } = analyserSSE(tampon);
        tampon = reste;
        for (const e of evenements) if (!ferme) rappels.surEvenement(e);
      }
    } catch { /* coupure : signalée juste après */ }
    erreur(0);
  })();
  return { fermer() { ferme = true; clearTimeout(silence); ctrl.abort(); } };
}

/** Lecture et écriture de la clé dans ce navigateur (localStorage peut être indisponible : navigation privée stricte). */
export function lireCle(stockage) { try { return nettoyerCle(stockage.getItem(CLE_STOCKAGE)); } catch { return ""; } }
export function ecrireCle(stockage, cle) { try { if (cle) stockage.setItem(CLE_STOCKAGE, cle); else stockage.removeItem(CLE_STOCKAGE); return true; } catch { return false; } }
