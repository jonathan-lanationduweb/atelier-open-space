/* Open space : la vraie vue locale, branchée au suivi réel (flux /api/evenements), mise en page de la maquette révision 11 validée.
   Cinq parties :
     1. DONNÉES DE SCÈNE    : géométrie, palettes, bureaux, places, apparences (reprises de la maquette, sans changement visuel) ;
     2. RENDU               : salle et personnages en SVG à angles nets ;
     3. ÉTAT ET BRANCHEMENT : suivi réel, tiroir d'agent, « Ce qui t'attend », bulles d'autorisation, mode hors ligne, tableau de la carte ;
     4. RÉUNIONS ET USAGE   : panneau « Convoquer une réunion » (déplacement décoratif, local à ce navigateur), bandeau d'usage ;
     5. MISE EN PAGE        : ajustement de la scène à la fenêtre, encarts repliables, rangement des blocs selon la largeur, contrôle console.
   La logique « qui fait quoi, où » et les calculs de mise en page sont dans open-space-etat.js (purs, testés). Aucune donnée de démonstration ici. */
import {
  ROSTER, POLES, MAX_REUNION, MAX_MOTIF, MAX_INFOS, MAX_CONCL, NOTE_DECO, PHRASE_CARNET, RAPPEL_SECRET, NOTE_NON_CARNET, INACTIF,
  etatEquipe, actionsAgent, recapDemande, limiteDemande, descriptionAgent, nomAffiche, dureeDepuis, demandesEnAttente,
  carteTrello, limiteProche, peutConvoquer, messageManque, raisonNonConvocable, nouvelleReunion, appliquerReunion,
  etatReunion, texteBandeau, texteParticipants, texteHeure, infosRecues, tailleEtiquette, taillePlaque, decalerEtiquettes,
  SCENE_W, SCENE_H, calculerEchelle, reglagesEchelle, modeOrdinateur, coteTiroir, limitesTiroir, hauteurMaxReunion, largeurLegende,
  largeurReunion, agentAOuvrir, rectBadge, MARGE_ENCART, LARGEUR_ORDINATEUR, attributsEchelle, noteNonConvocable
} from "./open-space-etat.js";
import { SERVEUR_LOCAL, estDistant, baseServeur, nettoyerCle, optionsRequete, ouvrirFlux, lireCle, ecrireCle } from "./connexion.js";

/* Page en ligne (Vercel) : la page appelle le serveur local 127.0.0.1:4317 avec la clé d'appairage. Page locale : rien ne change. */
const DISTANT = estDistant(window.location);
const BASE = baseServeur(window.location);
const stockage = (() => { try { return window.localStorage; } catch { return null; } })();

/* =====================================================================================================
   1. DONNÉES DE SCÈNE
   ===================================================================================================== */
/* Tuiles 32x16, salle 48 x 33. T() décale de +8 tuiles en x la rangée du haut (y <= 10,5 et x >= 11) et le bord droit bas
   (y >= 22 et x >= 32). Le bloc du chef, l'extension de l'Atelier, le sol, les murs et les tapis sont en coordonnées finales (drapeau RAW). */
const NX = 48, NY = 33, OX = NY * 16, OY = 80, WALL = 72, DXS = 8;

/* c = [dessus, face gauche (vers +y), face droite (vers +x), contour] */
const WOOD = ["#f0dcb4", "#d9bd8a", "#c4a572", "#8a6a45"];
const WALNUT = ["#b98a58", "#9a6f40", "#80592f", "#5b3f28"];
const DARK = ["#6b6560", "#4a4440", "#3a3430", "#2a2623"];
const CREAM = ["#fbf3ea", "#e8dcc8", "#d6c8b0", "#9a8a70"];
const GREY = ["#ece6e1", "#cfc7bf", "#b9b0a7", "#7a716a"];
const SOFA = ["#e59aac", "#c97a8e", "#b36779", "#7a3f4e"];
const SRV = ["#8a7560", "#6b5846", "#58493a", "#3a2f26"];
const PAPER = ["#fffaf0", "#f6ead4", "#ead9bb", "#b88a54"];
const RED = ["#b8352b", "#992a22", "#7f221c", "#5a1812"];
const CHAIR = ["#a9845a", "#8a6a45", "#6f5336", "#5b3f28"];
const LACQ = ["#6b4a37", "#593b2b", "#47301f", "#2a1c12"];
const BIGDESK = ["#9a6f40", "#6b4a37", "#593b2b", "#2a1c12"];
const POT = ["#c9683a", "#a9532c", "#8f4524", "#5e2d14"];
const LEAF1 = ["#8fb96a", "#6f9a4e", "#5a8240", "#3f5f2c"];
const LEAF2 = ["#a5c97f", "#80a95c", "#6a9249", "#486b32"];
const SIGN = ["#c9a56e", "#fbf3ea", "#e8dcc8", "#6b4a37"];

/* Limites des blocs (coordonnées finales) : [x min, x max, y min, y max] */
const BL = {
  DIR: [1, 10, 1, 9], CHEF: [12, 18, 1, 9], MACH: [20, 26, 1, 8], BACK: [28, 44, 1, 10], FRONT: [1, 10, 12, 31],
  EQUIP: [12, 21, 12, 20], REPOS: [12, 19, 22, 29], QUAL: [23, 36, 12, 21], ATEL: [23, 37, 23, 32], JON: [40.5, 48, 23, 32]
};
const RUG = { DIR: ["#f4d7da", "#d9a9b2"], CHEF: ["#f0d6c8", "#b8352b"], MACH: ["#e3d8c4", "#b5a68c"], BACK: ["#f1e4cd", "#c9a56e"], FRONT: ["#ecdfc0", "#c9a56e"],
  EQUIP: ["#f1dcc0", "#c9a56e"], REPOS: ["#f5e0d8", "#d9a9b2"], QUAL: ["#efd9cf", "#c9a56e"], ATEL: ["#eadfc8", "#c9a56e"], JON: ["#efc9c0", "#b8352b"] };

/* Apparence fixe des 23 personnages : peau, cheveux, coupe, haut, bas, carrure, hauteur, accessoires */
function A(id, court, skin, hair, hs, top, pants, build, h, acc) { return { id, court, skin, hair, hs, top, pants, build, h, acc }; }
const AGS = [
  A("chef-atelier", "Chef d'atelier", 2, "gr", "short", "#fbf3ea", "#3a3430", "broad", 0, ["sash", "clip"]),
  A("referent-code", "Référent code", 1, "k", "short", "#6b7d3a", "#3a3430", "normal", 0, ["glasses"]),
  A("front-html-css", "HTML/CSS", 0, "au", "long", "#e0a458", "#5a4a3e", "slim", 1, ["headphones"]),
  A("front-js-ts", "JS/TS", 3, "k", "short", "#c9683a", "#3a3430", "normal", 0, ["cap"]),
  A("design-ui", "Design UI", 4, "bl", "bob", "#e59aac", "#6b6560", "slim", 2, ["beret"]),
  A("images", "Images", 2, "br", "curly", "#9fbf86", "#4a3a30", "normal", 1, ["camera"]),
  A("php-wordpress", "PHP/WP", 1, "k", "short", "#6b4a37", "#2e2a27", "broad", 0, ["bandana"]),
  A("sql-donnees", "SQL", 0, "wh", "bald", "#9a9088", "#3a3430", "normal", 2, ["tablet"]),
  A("python-outils", "Python", 4, "au", "bun", "#e8d44d", "#4a4440", "slim", 0, ["backpack"]),
  A("tests-recette", "Recette", 3, "k", "curly", "#6f6a2e", "#3a3430", "broad", 1, ["magnifier"]),
  A("audit-qualite", "Audit", 0, "gr", "short", "#4a4440", "#2e2a27", "slim", 0, ["tie", "glasses"]),
  A("securite", "Sécurité", 2, "k", "short", "#2d2926", "#1f1b19", "broad", 0, ["kepi", "stripe"]),
  A("seo", "SEO", 1, "bl", "long", "#c9b07a", "#5a4a3e", "normal", 1, ["scarf"]),
  A("rendus", "Rendus", 3, "br", "short", "#b07a6a", "#3a3430", "normal", 3, ["tube"]),
  A("tokens-budget", "Budget", 0, "k", "short", "#2f6f4e", "#3a3430", "slim", 1, ["visor"]),
  A("reserve", "Réserve", 4, "au", "bob", "#d8d0c4", "#5a4a3e", "normal", 0, ["parcel"]),
  A("skills", "Skills", 2, "k", "curly", "#e6b8a0", "#4a3a30", "slim", 2, ["book"]),
  A("soutien", "Soutien", 1, "gr", "bun", "#f3ede6", "#6b6560", "normal", 0, ["aid"]),
  A("trello", "Trello", 3, "k", "long", "#a3b18a", "#4a3a30", "normal", 0, ["kanban", "glasses"]),
  A("github", "GitHub", 2, "wh", "curly", "#8a3a4a", "#2e2a27", "slim", 1, ["branch", "beanie"]),
  A("elementor", "Elementor", 4, "k", "bob", "#9a4a3a", "#4a3a30", "slim", 0, ["blocks", "band"]),
  A("performance", "Performance", 0, "au", "short", "#c9a9a0", "#3a3430", "broad", 2, ["gauge", "helmet"]),
  A("documentation", "Docs", 1, "k", "bun", "#d0a0a8", "#5a4a3e", "normal", 0, ["folio", "pen"])
];
const AP = {};
AGS.forEach((a) => { AP[a.id] = a; });

/* Places : [bloc, x, y, coordonnées finales ?]. Chaque agent a un POSTE d'ATTACHE (POST) où il reste quand il est inactif. */
const SL = {
  chef: ["CHEF", 14.2, 3.1, 1],
  refDesk: ["DIR", 8.75, 2.1, 0],
  htmlDesk: ["FRONT", 1.75, 13.5, 0], js: ["FRONT", 1.75, 17.5, 0], designDesk: ["FRONT", 1.75, 21.5, 0], imgDesk: ["FRONT", 1.75, 25.5, 0],
  elDesk: ["FRONT", 6.25, 15.0, 0],
  php: ["BACK", 21.5, 1.7, 0], sql: ["BACK", 24.5, 1.7, 0],
  machPy: ["MACH", 14.0, 6.0, 0], gitMach: ["MACH", 16.4, 6.0, 0], M3: ["MACH", 15.2, 7.4, 0],
  queue1: ["JON", 36.0, 27.0, 0], queue2: ["JON", 33.4, 27.0, 0], Q3: ["JON", 36.0, 29.2, 0], Q4: ["JON", 33.4, 29.2, 0], Q5: ["JON", 34.7, 25.2, 0], Q6: ["JON", 34.7, 31.0, 0],
  audit: ["EQUIP", 14.1, 15.2, 0], rendus: ["EQUIP", 17.1, 15.2, 0], seo: ["EQUIP", 19.9, 15.2, 0],
  A2: ["EQUIP", 13.0, 16.9, 0], A3: ["EQUIP", 15.5, 16.9, 0], P2: ["EQUIP", 17.1, 16.9, 0], B2: ["EQUIP", 19.9, 16.9, 0],
  testsDesk: ["QUAL", 24.5, 13.2, 0], auditDesk: ["QUAL", 29.0, 13.2, 0], secDesk: ["QUAL", 33.5, 13.2, 0],
  seoDesk: ["QUAL", 24.5, 17.7, 0], perfDesk: ["QUAL", 33.5, 17.7, 0],
  rendusDesk: ["ATEL", 24.3, 24.2, 0], budgetDesk: ["ATEL", 28.3, 24.2, 0],
  reserveDesk: ["ATEL", 24.3, 27.2, 0], skillsDesk: ["ATEL", 28.3, 27.2, 0],
  soutienDesk: ["ATEL", 24.3, 30.2, 0], trelloDesk: ["ATEL", 28.3, 30.2, 0],
  gitDesk: ["ATEL", 33.1, 24.2, 1], docDesk: ["ATEL", 33.1, 27.2, 1]
};
/* Salle de réunion : 10 chaises, 5 en haut (y 4,6) et 5 en bas (y 7,5) */
const XS = [1.8, 3.725, 5.65, 7.575, 9.5];
XS.forEach((x, i) => { SL["R" + (i + 1)] = ["DIR", x, 4.6, 0]; SL["R" + (i + 6)] = ["DIR", x, 7.5, 0]; });
const SEATS = ["R1", "R6", "R2", "R7", "R3", "R8", "R4", "R9", "R5", "R10"];

const POST = {
  "chef-atelier": "chef", "referent-code": "refDesk", "front-html-css": "htmlDesk", "front-js-ts": "js", "design-ui": "designDesk",
  "images": "imgDesk", "elementor": "elDesk", "php-wordpress": "php", "sql-donnees": "sql", "python-outils": "machPy",
  "tests-recette": "testsDesk", "audit-qualite": "auditDesk", "securite": "secDesk", "seo": "seoDesk", "performance": "perfDesk",
  "rendus": "rendusDesk", "tokens-budget": "budgetDesk", "reserve": "reserveDesk", "skills": "skillsDesk", "soutien": "soutienDesk",
  "trello": "trelloDesk", "github": "gitDesk", "documentation": "docDesk"
};
/* Petite pose d'inactivité de chacun (décor : une pose n'est jamais du travail) */
const POSE = {
  "chef-atelier": "gaze", "referent-code": "read", "front-html-css": "sip", "front-js-ts": "stretch", "design-ui": "gaze",
  "images": "papers", "elementor": "relax", "php-wordpress": "sip", "sql-donnees": "stretch", "python-outils": "cup",
  "tests-recette": "read", "audit-qualite": "papers", "securite": "relax", "seo": "stretch", "performance": "read",
  "rendus": "sip", "tokens-budget": "gaze", "reserve": "read", "skills": "papers", "soutien": "relax",
  "trello": "read", "github": "sip", "documentation": "gaze"
};
const PHRASE = {
  sip: "boit un café à son bureau", read: "lit un carnet", stretch: "s'étire", gaze: "regarde par la fenêtre",
  papers: "range des papiers", relax: "se détend, les mains derrière la tête", cup: "boit un café, debout à son poste"
};
/* Lieux partagés : places dans l'ordre. Une place déjà prise par un agent inactif à son poste est sautée. */
const LIEU_PLACES = {
  archives: ["audit", "A2", "A3"], imprimante: ["rendus", "P2"], borne: ["seo", "B2"], machines: ["machPy", "gitMach", "M3"],
  file: ["queue1", "queue2", "Q3", "Q4", "Q5", "Q6"]
};

/* Bureaux : [id, x, y, vertical, devant-les-personnages, poste-libre (décor), bloc, coordonnées finales ?] */
const DESKS = [
  ["php-wordpress", 21, 2, 0, 1, 0, "BACK"], ["sql-donnees", 24, 2, 0, 1, 0, "BACK"], ["python-outils", 27, 2, 0, 0, 0, "BACK"],
  ["libre-back-1", 30, 2, 0, 0, 1, "BACK"], ["libre-back-2", 33, 2, 0, 0, 1, "BACK"],
  ["referent-code", 9.0, 1.6, 1, 1, 0, "DIR"],
  ["front-html-css", 2, 13, 1, 1, 0, "FRONT"], ["front-js-ts", 2, 17, 1, 1, 0, "FRONT"], ["design-ui", 2, 21, 1, 1, 0, "FRONT"], ["images", 2, 25, 1, 1, 0, "FRONT"],
  ["elementor", 6.5, 14.5, 1, 1, 0, "FRONT"],
  ["libre-front-2", 6.5, 19, 1, 0, 1, "FRONT"],
  ["tests-recette", 24, 13.5, 0, 1, 0, "QUAL"], ["audit-qualite", 28.5, 13.5, 0, 1, 0, "QUAL"], ["securite", 33, 13.5, 0, 1, 0, "QUAL"],
  ["seo", 24, 18, 0, 1, 0, "QUAL"], ["libre-qual-1", 28.5, 18, 0, 0, 1, "QUAL"],
  ["performance", 33, 18, 0, 1, 0, "QUAL"],
  ["rendus", 23.8, 24.5, 0, 0, 0, "ATEL"], ["tokens-budget", 27.8, 24.5, 0, 1, 0, "ATEL"], ["reserve", 23.8, 27.5, 0, 0, 0, "ATEL"],
  ["skills", 27.8, 27.5, 0, 1, 0, "ATEL"], ["soutien", 23.8, 30.5, 0, 1, 0, "ATEL"],
  ["trello", 27.8, 30.5, 0, 1, 0, "ATEL"],
  ["github", 32.6, 24.5, 0, 1, 0, "ATEL", 1],
  ["documentation", 32.6, 27.5, 0, 1, 0, "ATEL", 1]
];

/* Enseignes : [texte, x, y, z, classe, coordonnées finales ?] */
const PLAQUES = [
  ["Direction · réunion", 4.8, 1.5, 22.5, "enseigne"], ["Chef d'atelier", 15.5, 8.2, 22.5, "enseigne", true],
  ["Back et données", 28.25, 9.3, 22.5, "enseigne"], ["Front et design", 5.65, 30.2, 22.5, "enseigne"],
  ["Qualité", 28.75, 20.4, 22.5, "enseigne"], ["Atelier", 30.2, 29.6, 22.5, "enseigne"],
  ["Archives et services", 16.75, 19.2, 22.5, "enseigne"], ["Repos et café", 18.5, 23.7, 22.5, "enseigne"],
  ["Salle des machines", 14, 1.5, 52, "enseigne enseigne--petite"], ["Bureau de l'atelier", 38.2, 24.4, 34, "enseigne enseigne--atelier"]
];

/* =====================================================================================================
   2. RENDU : salle et personnages (SVG, angles nets)
   ===================================================================================================== */
let RAW = false;
function T(x, y) {
  if (y <= 10.5 && x >= 11) return x + DXS;
  if (y >= 22 && x >= 32) return x + DXS;
  return x;
}
function pp(x, y, z) {
  const xx = RAW ? x : T(x, y);
  return [Math.round(OX + (xx - y) * 16), Math.round(OY + (xx + y) * 8 - (z || 0))];
}
const P = (x, y, z) => pp(x, y, z).join(",");
function poly(pts, fill, stroke, sw) { return '<polygon points="' + pts.join(" ") + '" fill="' + fill + '"' + (stroke ? ' stroke="' + stroke + '" stroke-width="' + (sw || 1) + '"' : "") + "/>"; }
function line(a, b, col, w) { return '<line x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '" stroke="' + col + '" stroke-width="' + (w || 1) + '"/>'; }
function rect(x, y, w, h, c) { return '<rect x="' + Math.round(x) + '" y="' + Math.round(y) + '" width="' + Math.round(w) + '" height="' + Math.round(h) + '" fill="' + c + '"/>'; }
const lerp = (a, b, t) => [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t)];

function box(x, y, dx, dy, h, c, z0) {
  z0 = z0 || 0;
  const s = c[3] || null;
  return poly([P(x, y + dy, z0), P(x + dx, y + dy, z0), P(x + dx, y + dy, z0 + h), P(x, y + dy, z0 + h)], c[1], s) +
    poly([P(x + dx, y, z0), P(x + dx, y + dy, z0), P(x + dx, y + dy, z0 + h), P(x + dx, y, z0 + h)], c[2], s) +
    poly([P(x, y, z0 + h), P(x + dx, y, z0 + h), P(x + dx, y + dy, z0 + h), P(x, y + dy, z0 + h)], c[0], s);
}
const faceY = (yy, x0, x1, z0, z1, fill) => poly([P(x0, yy, z0), P(x1, yy, z0), P(x1, yy, z1), P(x0, yy, z1)], fill);
const faceX = (xx, y0, y1, z0, z1, fill) => poly([P(xx, y0, z0), P(xx, y1, z0), P(xx, y1, z1), P(xx, y0, z1)], fill);
const flat = (x0, y0, x1, y1, fill, stroke) => poly([P(x0, y0, 0), P(x1, y0, 0), P(x1, y1, 0), P(x0, y1, 0)], fill, stroke, 2);

function deskSvg(d) {
  const x = d[1], y = d[2], v = d[3], vac = d[5];
  let s = box(x, y, v ? 1 : 2, v ? 2 : 1, 11, WALNUT);
  if (!v) {
    if (vac) {
      s += box(x + 0.7, y + 0.2, 0.7, 0.12, 8, DARK, 11) + faceY(y + 0.32, x + 0.76, x + 1.34, 13, 18.5, "#1c1a19") + faceY(y + 0.32, x + 0.8, x + 0.95, 16, 18, "#4a4440");
      s += box(x + 0.6, y + 0.5, 0.8, 0.3, 1, CREAM, 11);
    } else { s += box(x + 1.45, y + 0.15, 0.5, 0.15, 8, DARK, 11); s += box(x + 0.3, y + 0.4, 0.6, 0.3, 1, CREAM, 11); }
  } else if (vac) {
    s += box(x + 0.3, y + 0.65, 0.12, 0.7, 8, DARK, 11) + faceX(x + 0.42, y + 0.71, y + 1.29, 13, 18.5, "#1c1a19") + faceX(x + 0.42, y + 0.75, y + 0.9, 16, 18, "#4a4440");
    s += box(x + 0.45, y + 1.4, 0.3, 0.5, 1, CREAM, 11);
  } else { s += box(x + 0.35, y + 1.45, 0.15, 0.5, 8, DARK, 11); s += box(x + 0.4, y + 0.3, 0.3, 0.6, 1, CREAM, 11); }
  return s;
}
function chairSvg(d) {
  const x = d[1], y = d[2];
  if (!d[3]) return box(x + 0.1, y - 0.7, 0.8, 0.8, 6, CHAIR) + box(x + 0.1, y - 0.8, 0.8, 0.12, 20, CHAIR);
  return box(x - 0.8, y + 0.1, 0.8, 0.8, 6, CHAIR) + box(x - 0.9, y + 0.1, 0.12, 0.8, 20, CHAIR);
}
const plant = (x, y) => box(x, y, 0.6, 0.6, 5, POT) + box(x + 0.05, y + 0.05, 0.5, 0.5, 9, LEAF1, 5) + box(x - 0.05, y - 0.05, 0.7, 0.7, 7, LEAF2, 12) + box(x + 0.12, y + 0.12, 0.36, 0.36, 5, LEAF1, 19);
function sign(x, y, len, alongX) {
  if (alongX) return box(x + 0.2, y, 0.15, 0.15, 20, CHAIR) + box(x + len - 0.35, y, 0.15, 0.15, 20, CHAIR) + box(x, y, len, 0.2, 11, SIGN, 17);
  return box(x, y + 0.2, 0.15, 0.15, 20, CHAIR) + box(x, y + len - 0.35, 0.15, 0.15, 20, CHAIR) + box(x, y, 0.2, len, 11, SIGN, 17);
}
function screen(x, y, dx, dy, h) {
  let s = box(x, y, dx, dy, h, PAPER);
  if (dx > dy) {
    for (let i = 1; i < dx * 2; i++) s += line(pp(x + i * 0.5, y + dy, 2), pp(x + i * 0.5, y + dy, h - 1), "#b88a54", 1);
    s += line(pp(x, y + dy, h / 2), pp(x + dx, y + dy, h / 2), "#b88a54", 1);
  } else {
    for (let i = 1; i < dy * 2; i++) s += line(pp(x + dx, y + i * 0.5, 2), pp(x + dx, y + i * 0.5, h - 1), "#b88a54", 1);
    s += line(pp(x + dx, y, h / 2), pp(x + dx, y + dy, h / 2), "#b88a54", 1);
  }
  return s;
}

function windowSvg(side, u0, u1, id, seed) {
  const z0 = 16, z1 = 58;
  const pts = side === "R" ? [pp(u0, 0, z0), pp(u1, 0, z0), pp(u1, 0, z1), pp(u0, 0, z1)] : [pp(0, u0, z0), pp(0, u1, z0), pp(0, u1, z1), pp(0, u0, z1)];
  const str = pts.map((p) => p.join(",")).join(" ");
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const bx0 = Math.min(...xs), bx1 = Math.max(...xs), by0 = Math.min(...ys), by1 = Math.max(...ys);
  const w = bx1 - bx0, h = by1 - by0;
  let sd = seed;
  const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  let s = '<clipPath id="' + id + '"><polygon points="' + str + '"/></clipPath><polygon points="' + str + '" fill="#fde5e1"/><g clip-path="url(#' + id + ')">';
  s += rect(bx0, by0 + h * 0.15, w * 0.35, 4, "#fff4ee") + rect(bx0 + w * 0.55, by0 + h * 0.1, w * 0.3, 4, "#fff4ee") + rect(bx0, by1 - 6, w, 8, "#f6d8d2");
  s += '<polyline points="' + (bx0 - 4) + "," + (by1 + 4) + " " + Math.round(bx0 + w * 0.5) + "," + Math.round(by0 + h * 0.5) + " " + (bx1 + 4) + "," + Math.round(by0 + h * 0.25) + '" fill="none" stroke="#5a3d2e" stroke-width="5"/>';
  s += '<polyline points="' + Math.round(bx0 + w * 0.5) + "," + Math.round(by0 + h * 0.5) + " " + Math.round(bx0 + w * 0.7) + "," + Math.round(by0 + h * 0.1) + '" fill="none" stroke="#5a3d2e" stroke-width="3"/>';
  const cols = ["#f2bfca", "#e59aac", "#fbd9e0", "#f7cdd5"];
  for (let i = 0; i < 34; i++) { const sz = 4 + Math.floor(rnd() * 6); s += rect(bx0 + rnd() * (w - 2), by0 + rnd() * (h * 0.75), sz, sz - 1, cols[i % 4]); }
  s += "</g>" + line(lerp(pts[0], pts[1], 0.33), lerp(pts[3], pts[2], 0.33), "#a07444", 1) + line(lerp(pts[0], pts[1], 0.66), lerp(pts[3], pts[2], 0.66), "#a07444", 1) + line(lerp(pts[0], pts[3], 0.5), lerp(pts[1], pts[2], 0.5), "#a07444", 1);
  return s + '<polygon points="' + str + '" fill="none" stroke="#8a6038" stroke-width="2"/>';
}

/** Dessine la salle : { base, front }. « front » (au-dessus des personnages) porte les bureaux occupés et les grandes tables. */
function buildRoom() {
  let base = "", front = "";
  RAW = true;
  base += poly([P(0, 0, 0), P(NX, 0, 0), P(NX, NY, 0), P(0, NY, 0)], "#e6cd9f");
  for (let j = 0; j < NY; j += 2) base += poly([P(0, j, 0), P(NX, j, 0), P(NX, j + 1, 0), P(0, j + 1, 0)], "#e1c593");
  for (let j = 0; j < NY; j++) for (let i = 0; i < 5; i++) { const sx = (j * 7 + i * 9 + 3) % NX; base += line(pp(sx, j, 0), pp(sx, j + 1, 0), "#cfae7a", 1); }
  base += poly([P(0, NY, 0), P(NX, NY, 0), P(NX, NY, -8), P(0, NY, -8)], "#b88a54") + poly([P(NX, 0, 0), P(NX, NY, 0), P(NX, NY, -8), P(NX, 0, -8)], "#9a7143");
  base += poly([P(0, 0, 0), P(NX, 0, 0), P(NX, 0, WALL), P(0, 0, WALL)], "#f8eedd") + poly([P(0, 0, 0), P(0, NY, 0), P(0, NY, WALL), P(0, 0, WALL)], "#efe2cb");
  for (let i = 0; i <= NX; i += 2) base += line(pp(i, 0, 5), pp(i, 0, WALL - 4), "#e6d4b4", 1);
  for (let i = 0; i <= NY; i += 2) base += line(pp(0, i, 5), pp(0, i, WALL - 4), "#dccaa8", 1);
  base += line(pp(0, 0, 28), pp(NX, 0, 28), "#e6d4b4", 1) + line(pp(0, 0, 28), pp(0, NY, 28), "#dccaa8", 1);
  base += poly([P(0, 0, 0), P(NX, 0, 0), P(NX, 0, 5), P(0, 0, 5)], "#c9a56e") + poly([P(0, 0, 0), P(0, NY, 0), P(0, NY, 5), P(0, 0, 5)], "#b58f58");
  base += poly([P(0, 0, WALL - 4), P(NX, 0, WALL - 4), P(NX, 0, WALL), P(0, 0, WALL)], "#b88a54") + poly([P(0, 0, WALL - 4), P(0, NY, WALL - 4), P(0, NY, WALL), P(0, 0, WALL)], "#a07444");
  base += windowSvg("R", 12.5, 17.5, "wi", 97) + windowSvg("R", 20.5, 25.5, "wa", 11) + windowSvg("R", 28.5, 33.5, "wb", 23) + windowSvg("R", 35.5, 40.5, "wc", 37) + windowSvg("R", 42, 47, "wh", 83);
  base += windowSvg("L", 1.5, 7, "wd", 41) + windowSvg("L", 9.5, 15, "we", 53) + windowSvg("L", 17.5, 23, "wf", 67) + windowSvg("L", 25.5, 31, "wg", 71);
  base += poly([P(2.5, 0, 20), P(8.5, 0, 20), P(8.5, 0, 54), P(2.5, 0, 54)], "#fffaf0", "#8a6038", 2);
  base += line(pp(3, 0, 46), pp(5.5, 0, 46), "#b8352b", 2) + line(pp(3, 0, 40), pp(7, 0, 40), "#5a3d2e", 2) + line(pp(3, 0, 34), pp(5, 0, 34), "#5f8a45", 2) + line(pp(3, 0, 28), pp(6, 0, 28), "#5a3d2e", 2);
  base += poly([P(6.8, 0, 44), P(7.9, 0, 44), P(7.9, 0, 51), P(6.8, 0, 51)], "#f2bfca") + poly([P(6.8, 0, 31), P(7.9, 0, 31), P(7.9, 0, 38), P(6.8, 0, 38)], "#e0a458");
  Object.keys(BL).forEach((k) => { const r = BL[k]; base += flat(r[0], r[2], r[1], r[3], RUG[k][0], RUG[k][1]); });
  RAW = false;

  const items = [];
  const add = (k, s) => items.push({ k, s });

  /* Bloc du chef d'atelier (coordonnées finales) et extension de l'Atelier */
  RAW = true;
  add(8.0, box(13.8, 2.4, 0.8, 0.8, 6, CHAIR) + box(13.8, 2.3, 0.8, 0.12, 20, CHAIR));
  front += '<g data-k="22.4">' + box(13.4, 3.4, 4, 1.6, 12, BIGDESK) + box(16.0, 3.55, 0.7, 0.15, 10, DARK, 12) + box(14.0, 4.0, 0.8, 0.35, 1, CREAM, 12) + box(15.1, 4.1, 0.5, 0.4, 1, CREAM, 12) +
    box(15.9, 4.4, 0.3, 0.3, 1, RED, 12) + box(17.0, 3.6, 0.2, 0.2, 10, DARK, 12) + box(16.9, 3.5, 0.4, 0.4, 3, CREAM, 22) + faceY(5.0, 14.6, 15.8, 3, 8, "#fbf3ea") + "</g>";
  let shc = box(16.4, 1.3, 1.4, 0.6, 28, WOOD) + faceY(1.9, 16.45, 17.75, 2, 27, "#7a5a3a");
  for (let bz = 0; bz < 3; bz++) shc += faceY(1.9, 16.5, 17.7, 4 + bz * 8, 10 + bz * 8, ["#b8352b", "#e0a458", "#9fbf86"][bz]) + faceY(1.9, 16.45, 17.75, 3 + bz * 8, 4 + bz * 8, "#5b3f28");
  add(19.5, shc);
  add(19.8, screen(17.85, 1.0, 0.12, 3.0, 22));
  add(10 + 8 + 0.6, plant(12.5, 6.6));
  add(16.5 + 6.6 + 0.6, plant(16.5, 6.6));
  add(13.6 + 8.0 + 3.8 + 0.2, sign(13.6, 8.0, 3.8, true));
  [[36.2, 23.5], [36.2, 30.8]].forEach((pl) => add(pl[0] + pl[1] + 0.6, plant(pl[0], pl[1])));
  RAW = false;

  /* Bureaux, chaises et postes libres. Un bureau susceptible d'être occupé passe au premier plan, devant son agent assis. */
  DESKS.forEach((d) => {
    const dx = d[3] ? 1 : 2, dy = d[3] ? 2 : 1, x = d[1], y = d[2];
    RAW = !!d[7];
    add(x + y - 1, chairSvg(d));
    if (d[4]) front += '<g data-k="' + (x + y + dx + dy) + '">' + deskSvg(d) + "</g>";
    else add(x + y + dx + dy, deskSvg(d));
    RAW = false;
  });

  /* Feuille de lecture de Trello (affichée seulement si le suivi dit qu'il travaille ; voir majLecture) */
  front += '<g data-k="61.4" class="lecture" display="none">' + box(28.75, 31.0, 0.7, 0.4, 0.8, PAPER, 11) +
    box(28.82, 31.07, 0.55, 0.04, 0.5, DARK, 11.8) + box(28.82, 31.17, 0.55, 0.05, 0.5, ["#e0a458", "#c48a40", "#a8742f", "#6b4a37"], 11.8) + box(28.82, 31.28, 0.4, 0.04, 0.5, DARK, 11.8) + "</g>";

  /* Direction : salle de réunion, 10 chaises, grande table */
  XS.forEach((x, n) => {
    add(8.0 + n * 0.01, box(x - 0.4, 3.9, 0.8, 0.8, 6, CHAIR) + box(x - 0.4, 3.8, 0.8, 0.12, 20, CHAIR));
    add(20.0 + n * 0.01, box(x - 0.4, 6.7, 0.8, 0.8, 6, CHAIR) + box(x - 0.4, 7.5, 0.8, 0.12, 20, CHAIR));
  });
  add(18.0, box(2.2, 4.9, 7.0, 1.4, 11, WALNUT) + box(3.2, 5.3, 0.5, 0.35, 1, CREAM, 11) + box(5.2, 5.45, 0.5, 0.35, 1, CREAM, 11) +
    box(7.2, 5.3, 0.5, 0.35, 1, CREAM, 11) + box(4.4, 5.55, 0.3, 0.3, 3, DARK, 11) + box(6.4, 5.5, 0.3, 0.3, 3, DARK, 11));

  /* Salle des machines */
  let srv = box(12.5, 1.5, 3, 3, 46, SRV) + poly([P(13.5, 4.5, 0), P(14.5, 4.5, 0), P(14.5, 4.5, 34), P(13.5, 4.5, 34)], "#262321", "#3a2f26");
  const led = ["#e0a458", "#f2bfca", "#fbf3ea", "#e0a458", "#b8352b"];
  for (let l = 0; l < 5; l++) srv += faceY(4.5, 13.65 + (l % 2) * 0.4, 13.8 + (l % 2) * 0.4, 8 + l * 5, 10 + l * 5, led[l]);
  srv += faceY(4.5, 12.65, 13.35, 36, 42, "#fbf3ea") + faceY(4.5, 14.65, 15.35, 36, 42, "#fbf3ea");
  add(20.0, srv); add(19.7, plant(12.5, 6.6)); add(24.0, plant(16.8, 6.6));

  /* Cloisons basses : Back, Front, espace commun */
  add(33.1, screen(20.4, 9.5, 3.2, 0.12, 16)); add(45, screen(25.4, 9.5, 10, 0.12, 16));
  add(20.9, screen(4.6, 12.6, 0.12, 7.9, 22)); add(35.7, screen(4.6, 21.5, 0.12, 8.5, 22));
  add(25, screen(12.4, 12.4, 8.2, 0.12, 22));
  let sh = box(12.6, 13.2, 3, 1, 38, WOOD);
  const bk = ["#b8352b", "#e0a458", "#9fbf86", "#e59aac", "#6b4a37", "#c9683a", "#f3ede6", "#8c3b2f"];
  sh += faceY(14.2, 12.65, 15.55, 1, 37, "#7a5a3a");
  for (let r = 0; r < 3; r++) {
    const z = 3 + r * 11.5;
    for (let b = 0; b < 13; b++) { const bx = 12.7 + b * 0.215, bh = 6 + ((b * 7 + r * 3) % 4); sh += faceY(14.2, bx, bx + 0.17, z, z + bh, bk[(b + r * 3) % 8]); }
    sh += faceY(14.2, 12.65, 15.55, z - 1, z, "#5b3f28");
  }
  add(29.8, sh);
  add(31.4, box(16.6, 13.2, 1, 1, 10, WOOD) + box(16.7, 13.3, 0.8, 0.7, 8, GREY, 10) + box(16.8, 14.0, 0.6, 0.25, 1, CREAM, 13));
  add(34.6, box(19.4, 13.2, 1, 1, 4, DARK) + box(19.8, 13.6, 0.2, 0.2, 22, DARK, 4) + box(19.5, 13.35, 0.8, 0.25, 10, DARK, 18) + faceY(13.6, 19.55, 20.25, 19, 27, "#fde5e1"));

  /* Repos : petit coin sobre (décor : aucun agent n'y est envoyé) */
  add(34.7, screen(12.4, 22.3, 3.6, 0.12, 18));
  add(40.5, box(12.8, 22.7, 3.0, 1, 14, WOOD) + box(13.2, 22.85, 0.7, 0.55, 13, DARK, 14) + faceY(23.4, 13.3, 13.8, 19, 24, "#b8352b") + box(14.8, 23.0, 0.2, 0.2, 3, CREAM, 14) + box(15.1, 23.0, 0.2, 0.2, 3, CREAM, 14));
  add(42.2, box(14.2, 25.4, 1.2, 0.8, 7, WOOD) + box(14.6, 25.65, 0.2, 0.2, 2, CREAM, 7));
  add(49, box(13.0, 26.8, 3.0, 0.4, 20, SOFA)); add(50.2, box(13.0, 27.2, 3.0, 1.2, 9, SOFA));
  add(50.6, box(12.8, 26.8, 0.3, 1.6, 15, SOFA) + box(16.0, 26.8, 0.3, 1.6, 15, SOFA));

  /* Qualité, Atelier, bureau de l'atelier et tableau de la carte (le tableau interactif est un élément HTML posé dessus) */
  add(35.9, screen(23.4, 12.5, 0.12, 7.0, 22)); add(46.8, screen(23.2, 23.6, 0.12, 8.0, 20));
  add(71, box(38.8, 25.9, 0.8, 0.8, 6, RED) + box(39.6, 25.9, 0.12, 0.8, 20, RED));
  add(66, box(37.7, 25, 1, 3, 12, LACQ) + box(37.85, 25.3, 0.35, 0.5, 1, CREAM, 12) + box(37.9, 26.3, 0.3, 0.3, 1, RED, 12) + box(38.0, 27.3, 0.2, 0.2, 9, DARK, 12) + box(37.85, 27.15, 0.5, 0.5, 3, CREAM, 21) + faceX(38.7, 25.6, 27.4, 3, 8, "#fbf3ea"));
  add(56.1, screen(32.7, 23.4, 0.12, 8.2, 20));
  add(35.7 + 23.3 + 2.4 + 0.2, box(35.8, 23.3, 0.12, 0.12, 14, CHAIR) + box(37.9, 23.3, 0.12, 0.12, 14, CHAIR) + box(35.7, 23.3, 2.4, 0.15, 22, PAPER, 14) +
    faceY(23.45, 35.8, 38.0, 31, 34, "#b8352b") + faceY(23.45, 35.85, 37.5, 26.5, 27.5, "#b88a54") + faceY(23.45, 35.85, 37.2, 22, 23, "#b88a54") + faceY(23.45, 35.85, 37.7, 17.5, 18.5, "#b88a54"));

  [["BACK", 26, 9.1, 4.5, true], ["FRONT", 3.4, 30.0, 4.5, true], ["QUAL", 26.5, 20.2, 4.5, true], ["ATEL", 30.0, 28.8, 2.8, false], ["EQUIP", 14.5, 19.0, 4.5, true], ["REPOS", 18.4, 22.4, 2.6, false]]
    .forEach((g) => add(g[1] + g[2] + (g[4] ? g[3] : 0) + 0.2, sign(g[1], g[2], g[3], g[4])));
  [[1.1, 8.1], [9.2, 8.1], [20.5, 8.4], [35.0, 8.4], [8.8, 12.8], [8.8, 29.0], [1.4, 29.4], [12.5, 18.6], [20.0, 18.6], [17.0, 22.5], [17.8, 27.6],
    [23.5, 19.6], [35.1, 19.6], [35.1, 12.6], [29.8, 23.5], [29.8, 27.4], [33.0, 23.8], [33.0, 30.8], [38.4, 23.6], [38.6, 30.6]]
    .forEach((pl) => add(pl[0] + pl[1] + 0.6, plant(pl[0], pl[1])));

  items.sort((a, b) => a.k - b.k);
  items.forEach((it) => { base += it.s; });
  const fr = front.split('<g data-k="').slice(1).map((t) => ({ k: parseFloat(t), s: '<g data-k="' + t }));
  fr.sort((a, b) => a.k - b.k);
  return { base, front: fr.map((o) => o.s).join("") };
}

/* Personnages : sprites 16 px de large, ~32 px de haut */
const SK = ["#f3cfae", "#dcae84", "#bd8559", "#8d5c3b", "#f7dcc2"];
const HK = { k: "#2a2220", br: "#4a3226", au: "#7a3f26", gr: "#8c8580", bl: "#c9a45a", wh: "#e8e2da" };
const POSES_ASSISES = ["sit", "type", "sitpoint", "sip", "read", "stretch", "gaze", "papers", "relax"];

function sprite(a, pose, cloud, wait) {
  let r = "";
  const R = (x, y, w, h, c) => { r += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + c + '"/>'; };
  const tw = { slim: 6, normal: 8, broad: 10 }[a.build];
  const sit = POSES_ASSISES.includes(pose);
  const hh = a.h || 0, o = sit ? 4 + (hh >> 1) : hh;
  const tx = 8 - tw / 2, lw = (tw - 2) / 2;
  const skin = SK[a.skin], hair = HK[a.hair], top = a.top, pants = a.pants, y0 = 3 + o;
  const has = (k) => a.acc.indexOf(k) > -1;
  const legY = Math.min(23 + o, 29);
  if (has("backpack")) R(tx - 2, 14 + o, tw + 4, 8, "#6b4a37");
  if (a.hs === "long") R(3, y0 + 1, 10, 10, hair);
  R(8 - 1 - lw, legY, lw, 30 - legY, pants); R(9, legY, lw, 30 - legY, pants);
  R(8 - 1 - lw, 30, lw, 2, "#2a2623"); R(9, 30, lw, 2, "#2a2623");
  R(tx, 12 + o, tw, 11, top);
  if (has("sash")) { R(tx, 19 + o, tw, 2, "#b8352b"); R(7, 12 + o, 2, 7, "#b8352b"); }
  if (has("stripe")) R(tx, 15 + o, tw, 1, "#e0a458");
  if (pose === "type" || pose === "use" || pose === "read" || pose === "papers") {
    R(tx - 2, 13 + o, 2, 5, top); R(tx + tw, 13 + o, 2, 5, top); R(tx, 17 + o, tw, 2, top);
    R(tx + 1, 19 + o, 2, 2, skin); R(tx + tw - 3, 19 + o, 2, 2, skin);
  } else if (pose === "point" || pose === "sitpoint") {
    R(tx - 2, 13 + o, 2, 5, top); R(tx - 2, 18 + o, 2, 2, skin);
    R(tx + tw, 13 + o, 4, 2, top); R(tx + tw + 4, 13 + o, 1, 2, skin);
  } else if (pose === "cup" || pose === "sip") {
    R(tx - 2, 13 + o, 2, 5, top); R(tx - 2, 18 + o, 2, 2, skin);
    R(tx + tw, 13 + o, 2, 3, top); R(tx + tw, 11 + o, 2, 2, skin);
    R(tx + tw, 8 + o, 2, 3, "#fbf3ea"); R(tx + tw, 5 + o, 1, 2, "#fbf3ea");
  } else if (pose === "stretch") {
    R(tx - 3, 4 + o, 2, 9, top); R(tx + tw + 1, 4 + o, 2, 9, top);
    R(tx - 3, 2 + o, 2, 2, skin); R(tx + tw + 1, 2 + o, 2, 2, skin);
  } else if (pose === "relax") {
    R(tx - 3, 9 + o, 2, 5, top); R(tx + tw + 1, 9 + o, 2, 5, top);
    R(tx - 2, 7 + o, 3, 2, top); R(tx + tw - 1, 7 + o, 3, 2, top);
    R(3, y0 + 1, 2, 2, skin); R(11, y0 + 1, 2, 2, skin);
  } else if (pose === "gaze") {
    R(tx - 2, 13 + o, 2, 5, top); R(tx - 2, 18 + o, 2, 2, skin);
    R(tx + tw, 11 + o, 2, 5, top);
    R(tx + tw - 2, y0 + 7, 2, 2, skin);
  } else {
    R(tx - 2, 13 + o, 2, 5, top); R(tx + tw, 13 + o, 2, 5, top);
    R(tx - 2, 18 + o, 2, 2, skin); R(tx + tw, 18 + o, 2, 2, skin);
  }
  R(7, 11 + o, 2, 1, skin);
  R(4, y0, 8, 8, skin);
  switch (a.hs) {
    case "long": R(4, y0, 8, 3, hair); R(4, y0 + 3, 1, 7, hair); R(11, y0 + 3, 1, 7, hair); break;
    case "bob": R(4, y0, 8, 3, hair); R(4, y0 + 3, 1, 5, hair); R(11, y0 + 3, 1, 5, hair); break;
    case "bun": R(4, y0, 8, 3, hair); R(4, y0 + 3, 1, 2, hair); R(11, y0 + 3, 1, 2, hair); R(6, y0 - 2, 4, 2, hair); break;
    case "curly": R(3, y0 - 1, 10, 4, hair); R(3, y0 + 3, 2, 3, hair); R(11, y0 + 3, 2, 3, hair); break;
    case "bald": R(4, y0 + 2, 1, 3, hair); R(11, y0 + 2, 1, 3, hair); R(5, y0, 6, 1, hair); break;
    default: R(4, y0, 8, 3, hair); R(4, y0 + 3, 1, 2, hair); R(11, y0 + 3, 1, 2, hair);
  }
  if (pose === "gaze") { R(7, y0 + 4, 1, 1, "#1c1a19"); R(10, y0 + 4, 1, 1, "#1c1a19"); }
  else { R(6, y0 + 4, 1, 1, "#1c1a19"); R(9, y0 + 4, 1, 1, "#1c1a19"); }
  R(7, y0 + 6, 2, 1, "#8a4a3e");
  if (has("glasses")) { R(5, y0 + 3, 3, 3, "#2a2623"); R(8, y0 + 3, 3, 3, "#2a2623"); R(6, y0 + 4, 1, 1, "#fbf3ea"); R(9, y0 + 4, 1, 1, "#fbf3ea"); }
  if (has("headphones")) { R(3, y0 - 1, 10, 1, "#2a2623"); R(3, y0, 1, 6, "#2a2623"); R(12, y0, 1, 6, "#2a2623"); R(2, y0 + 2, 2, 4, "#e59aac"); R(12, y0 + 2, 2, 4, "#e59aac"); }
  if (has("cap")) { R(4, y0 - 1, 8, 3, "#8a3a1e"); R(4, y0 + 2, 10, 1, "#6b2a14"); }
  if (has("beret")) { R(3, y0 - 2, 9, 3, "#b8352b"); R(7, y0 - 3, 2, 1, "#b8352b"); }
  if (has("bandana")) { R(4, y0, 8, 2, "#b8352b"); R(11, y0 + 1, 2, 3, "#b8352b"); }
  if (has("kepi")) { R(4, y0 - 1, 8, 3, "#2d2926"); R(4, y0 + 2, 8, 1, "#161412"); R(7, y0, 2, 1, "#e0a458"); }
  if (has("visor")) { R(3, y0, 10, 2, "#2f6f4e"); R(3, y0 + 2, 10, 1, "#1f4a34"); }
  if (has("beanie")) { R(4, y0 - 1, 8, 3, "#8a5a3a"); R(3, y0 + 2, 10, 1, "#6b4a37"); R(7, y0 - 2, 2, 1, "#8a5a3a"); }
  if (has("band")) R(4, y0 + 1, 8, 1, "#f2bfca");
  if (has("helmet")) { R(3, y0 - 2, 10, 4, "#d8d0c4"); R(3, y0 + 2, 1, 4, "#d8d0c4"); R(12, y0 + 2, 1, 4, "#d8d0c4"); R(4, y0 - 1, 8, 1, "#b8352b"); }
  if (has("pen")) { R(11, y0 + 1, 1, 4, "#2a2623"); R(11, y0 + 1, 1, 1, "#e0a458"); }
  if (has("camera")) { R(5, 17 + o, 6, 4, "#2a2623"); R(7, 18 + o, 2, 2, "#a9a19a"); R(5, 16 + o, 6, 1, "#2a2623"); }
  if (has("tablet")) { R(4, 16 + o, 8, 5, "#2a2623"); R(5, 17 + o, 6, 3, "#fbf3ea"); }
  if (has("magnifier")) { R(tx + tw, 12 + o, 4, 4, "#2a2623"); R(tx + tw + 1, 13 + o, 2, 2, "#fdf0e8"); R(tx + tw + 1, 16 + o, 1, 4, "#6b4a37"); }
  if (has("tie")) R(7, 12 + o, 2, 8, "#b8352b");
  if (has("scarf")) { R(tx, 11 + o, tw, 2, "#b8352b"); R(tx + 1, 13 + o, 2, 5, "#b8352b"); }
  if (has("tube")) { R(tx + tw + 1, 9 + o, 2, 13, "#e9d3a8"); R(tx + tw + 1, 9 + o, 2, 1, "#b8352b"); }
  if (has("clip")) { R(tx - 4, 14 + o, 4, 7, "#8a5a3a"); R(tx - 3, 15 + o, 2, 5, "#fbf3ea"); }
  if (has("book")) { R(5, 16 + o, 6, 5, "#8c3b2f"); R(6, 17 + o, 4, 3, "#fbf3ea"); }
  if (has("parcel")) { R(4, 16 + o, 8, 5, "#c9a56e"); R(7, 16 + o, 2, 5, "#a07a45"); }
  if (has("aid")) { R(tx + 1, 14 + o, 4, 4, "#fbf3ea"); R(tx + 2, 14 + o, 2, 4, "#b8352b"); R(tx + 1, 15 + o, 4, 2, "#b8352b"); }
  if (has("backpack")) { R(tx + 1, 13 + o, 1, 7, "#6b4a37"); R(tx + tw - 2, 13 + o, 1, 7, "#6b4a37"); }
  if (has("kanban")) { R(tx + 1, 12 + o, 6, 5, "#2a2623"); R(tx + 2, 13 + o, 1, 3, "#fbf3ea"); R(tx + 4, 13 + o, 1, 2, "#e0a458"); R(tx + 6, 13 + o, 1, 3, "#f2bfca"); }
  if (has("branch")) { R(tx + 1, 13 + o, 1, 5, "#fbf3ea"); R(tx + 1, 13 + o, 2, 2, "#e0a458"); R(tx + 1, 16 + o, 2, 2, "#e0a458"); R(tx + 2, 15 + o, 2, 1, "#fbf3ea"); R(tx + 4, 14 + o, 2, 2, "#f2bfca"); }
  if (has("blocks")) { R(tx + 1, 13 + o, 2, 2, "#f2bfca"); R(tx + 3, 13 + o, 2, 2, "#e0a458"); R(tx + 1, 15 + o, 4, 2, "#fbf3ea"); }
  if (has("gauge")) { R(tx + 1, 13 + o, 5, 5, "#2a2623"); R(tx + 2, 14 + o, 3, 3, "#fbf3ea"); R(tx + 3, 14 + o, 1, 2, "#b8352b"); }
  if (has("folio")) { R(5, 16 + o, 6, 5, "#ead9bb"); R(6, 17 + o, 4, 1, "#6b4a37"); R(6, 19 + o, 3, 1, "#6b4a37"); }
  if (pose === "read") { R(4, 16 + o, 8, 4, "#8c3b2f"); R(5, 17 + o, 3, 2, "#fbf3ea"); R(8, 17 + o, 3, 2, "#fbf3ea"); }
  if (pose === "papers") { R(4, 16 + o, 8, 3, "#fffaf0"); R(5, 15 + o, 7, 1, "#ead9bb"); R(12, 12 + o, 3, 3, "#fffaf0"); R(13, 11 + o, 2, 1, "#ead9bb"); }
  if (cloud) {
    R(4, -6, 8, 3, "#6f6761"); R(2, -4, 12, 2, "#6f6761"); R(6, -8, 4, 2, "#8a827b");
    R(5, -1, 1, 3, "#fbf3ea"); R(8, 0, 1, 3, "#fbf3ea"); R(11, -1, 1, 3, "#fbf3ea"); R(8, -4, 2, 2, "#e0a458");
  }
  if (wait) {
    R(5, -8, 6, 1, "#2a2623"); R(6, -7, 4, 1, "#fbf3ea"); R(7, -7, 2, 1, "#e0a458");
    R(7, -6, 2, 1, "#fbf3ea"); R(7, -5, 2, 1, "#fbf3ea");
    R(6, -4, 4, 1, "#fbf3ea"); R(7, -4, 2, 1, "#e0a458");
    R(5, -3, 6, 1, "#2a2623");
  }
  return '<svg class="sprite" viewBox="-2 -8 20 40" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">' + r + "</svg>";
}

/* Où se place chaque personnage : { id: { s: place, slot, pose, cloud, wait } } ou null (poste libre : personne). Déplacement décoratif. */
function calculerPlaces(aff) {
  const out = {}, occupe = new Set(), differes = {};
  ROSTER.forEach((r) => {
    const e = aff[r.id];
    if (e.libre) { out[r.id] = null; return; }
    let slot, pose = "sit", cloud = false, wait = false;
    if (e.reunion) { slot = SEATS[e.siege]; }
    else switch (e.lieu) {
      case "inactif": slot = POST[r.id]; pose = POSE[r.id]; break;       // inactif : à son poste, petite pose, jamais « travail »
      case "limite": slot = POST[r.id]; wait = true; break;
      case "bureau": slot = POST[r.id]; pose = "type"; break;
      case "nuage": slot = POST[r.id]; pose = "type"; cloud = true; break;
      case "delegation": slot = POST[r.id]; pose = "sitpoint"; break;     // le chef reste assis, un trajet en pointillés montre la cible
      default: (differes[e.lieu] = differes[e.lieu] || []).push(r.id); return;
    }
    out[r.id] = { s: SL[slot], slot, pose, cloud, wait };
    occupe.add(slot);
  });
  Object.keys(differes).forEach((lieu) => {
    const liste = LIEU_PLACES[lieu];
    let ids = differes[lieu];
    if (lieu === "file") ids = ids.slice().sort((a, b) => (aff[a].rang || 99) - (aff[b].rang || 99));
    ids.forEach((id, i) => {
      let slot = liste.includes(POST[id]) && !occupe.has(POST[id]) ? POST[id] : liste.find((x) => !occupe.has(x));
      let s;
      if (slot) { s = SL[slot]; occupe.add(slot); }
      else { const b = SL[liste[liste.length - 1]]; s = [b[0], b[1] + 0.6 * (i + 1), b[2], b[3]]; slot = "debord" + i; }
      out[id] = { s, slot, pose: lieu === "file" ? "stand" : "use", cloud: false, wait: false };
    });
  });
  return out;
}

/* =====================================================================================================
   3. ÉTAT ET BRANCHEMENT
   ===================================================================================================== */
const $ = (id) => document.getElementById(id);
function el(tag, attrs, enfants) {
  const n = document.createElement(tag);
  for (const k of Object.keys(attrs || {})) {
    const v = attrs[k];
    if (v === false || v == null) continue;
    if (k === "class") n.className = v; else if (k === "text") n.textContent = v; else n.setAttribute(k, v === true ? "" : v);
  }
  for (const c of [].concat(enfants || [])) n.append(c);
  return n;
}
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const heure = (iso) => new Date(iso).toLocaleTimeString("fr-FR");
const MAX_MESSAGE = 500;
const CLASSE_LIEU = { inactif: "e-inactif", libre: "e-libre", reunion: "e-reunion", bureau: "e-bureau", archives: "e-archives", imprimante: "e-imprimante", machines: "e-machines", borne: "e-web", delegation: "e-deleg", nuage: "e-echec", file: "e-attente", limite: "e-limite" };

const st = {
  connexion: "connexion",  // connexion | enligne | horsligne
  suivi: null, entrees: [], usage: null, eq: null, aff: null, places: null, choisi: null, retour: null, perdue: false, premiere: true, delai: 3000,
  pj: {}, li: {}, plaques: [], libres: {}, bulles: new Map(), vues: new Set(), compteur: 0, es: null, nbExp: 0, sansNouv: new Set(),
  reu: null, sel: [], form: { motif: "", infos: "", carnet: true }, conclusion: "", finMsg: "", cleReu: null, cleAlerte: "", sigCarte: null, ticks: 0,
  ech: { s: 1, fit: 1, entier: true, w: 0, h: 0 }, traitees: new Set(), attente: "",
  // Hors ligne : « serveur » (éteint ou injoignable), « appairage » (page en ligne sans clé), « cle » (clé refusée ou révoquée)
  raison: "serveur", cle: DISTANT && stockage ? lireCle(stockage) : "", dernierId: "", relance: null,
  app: { etat: null, cleMontree: "", message: "" }
};
const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
const echelle = () => st.ech.s;
const ordinateur = () => modeOrdinateur(window.innerWidth);

function annoncer(t) { const a = $("annonce"); a.textContent = ""; setTimeout(() => { a.textContent = t; }, 60); }

/* ---------- Réseau : une action = un identifiant de commande ---------- */
function nouvelId() { return (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2)).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 64); }
/** Options d'un appel au serveur : cookie en local, clé d'appairage en en-tête pour la page en ligne. */
const opts = (o = {}) => optionsRequete(DISTANT, st.cle, o);
function envoyer(url, corps) {
  return fetch(BASE + url, opts({ method: "POST", headers: { "Content-Type": "application/json", "X-Agent-Claude": "1" }, body: JSON.stringify({ ...corps, idCommande: nouvelId() }) }))
    .then((r) => r.json().catch(() => ({})).then((j) => {
      if (!r.ok) { if (DISTANT && r.status === 401) cleRefusee(); throw new Error(j.erreur || "Erreur " + r.status); }
      return j;
    }));
}
const envoyerReponse = (corps) => envoyer("/api/autorisation", corps);

/* ---------- Scène : création ---------- */
function ajouterPlaque(txt, x, y, z, cls, raw) {
  RAW = !!raw; const p = pp(x, y, z); RAW = false;
  const n = el("span", { class: "plaque" + (cls ? " " + cls : ""), "aria-hidden": "true", text: txt });
  n.style.setProperty("--x", p[0]); n.style.setProperty("--y", p[1]);
  $("scene").append(n);
  const o = { el: n, txt, cls: cls || "", x: p[0], y: p[1] };
  st.plaques.push(o);
  return o;
}
function creerScene() {
  const room = buildRoom();
  $("scene").querySelector("svg.base").innerHTML = room.base;
  $("scene").querySelector("svg.front").innerHTML = room.front;
  PLAQUES.forEach((p) => ajouterPlaque(p[0], p[1], p[2], p[3], p[4], p[5]));
  DESKS.forEach((d) => {
    if (!d[5]) return;
    if (d[3]) ajouterPlaque("Poste libre", d[1] + 0.5, d[2] + 1, 22, "libre"); else ajouterPlaque("Poste libre", d[1] + 1, d[2] + 0.5, 22, "libre");
  });
  /* Poste libre « réel » : un agent absent de la liste de l'équipe et sans aucune note de suivi (étiquette montrée seulement dans ce cas) */
  DESKS.forEach((d) => {
    if (d[5] || !AP[d[0]]) return;
    RAW = !!d[7];
    const o = d[3] ? ajouterPlaque("Poste libre", d[1] + 0.5, d[2] + 1, 22, "libre") : ajouterPlaque("Poste libre", d[1] + 1, d[2] + 0.5, 22, "libre");
    RAW = false;
    o.el.hidden = true; o.libreDe = d[0];
    st.libres[d[0]] = o;
  });
  RAW = false;
  ROSTER.forEach((r) => {
    const b = el("button", { type: "button", class: "pj", "data-agent": r.id, "aria-pressed": "false", "aria-controls": "panneau-lat", hidden: true });
    b.append(el("span", { class: "num", "aria-hidden": "true", hidden: true }), el("span", { class: "lab", "aria-hidden": "true" }, [el("span", { class: "n", text: AP[r.id].court }), el("span", { class: "e" })]));
    b.addEventListener("click", () => ouvrirPanneau(r.id, b));
    $("scene").append(b);
    st.pj[r.id] = { b, cle: "", x: 0, y: 0, tag: "", compact: false, court: AP[r.id].court };
  });
  /* Le tableau interactif de la dernière carte n'est plus dans la scène : il est dans l'encart haut droit (#carte-coin).
     Le panneau de papier derrière le bureau de l'atelier reste dans le décor dessiné, sans clic. */
}

/* ---------- Liste texte (équivalent de la scène, et seule vue sous 700 px) ---------- */
function creerListe() {
  const racine = $("liste-agents");
  POLES.forEach((pole) => {
    racine.append(el("h4", { text: pole.nom }));
    const ul = el("ul");
    ROSTER.filter((r) => r.pole === pole.id).forEach((r) => {
      const mini = el("span", { class: "mini", "aria-hidden": "true" });
      const etat = el("span", { class: "etat e-inactif" });
      const depuis = el("p", { class: "li-depuis" });
      const role = el("p", { class: "li-role" });
      const actions = el("ol", { class: "li-actions" });
      const det = el("details", { class: "li-detail" }, [
        el("summary", null, [mini, el("div", null, [el("span", { class: "nom", text: r.nom }), etat])]),
        el("div", { class: "li-corps" }, [depuis, role, el("p", { class: "li-titre", text: "Dernières actions" }), actions])
      ]);
      det.addEventListener("toggle", () => { if (det.open) rafraichirLigne(r.id); });
      ul.append(el("li", { "data-agent": r.id }, [det]));
      st.li[r.id] = { det, etat, depuis, role, actions, mini, cleMini: "" };
    });
    racine.append(ul);
  });
  racine.append(el("p", { class: "postes-libres", id: "postes-libres" }));
}
function texteLibres() {
  const decor = DESKS.filter((d) => d[5]);
  const parBloc = { BACK: "Back et données", FRONT: "Front et design", QUAL: "Qualité", ATEL: "Atelier" };
  const t = Object.keys(parBloc).map((k) => ({ k, n: decor.filter((d) => d[6] === k).length })).filter((x) => x.n).map((x) => parBloc[x.k] + " " + x.n).join(", ");
  const sans = st.eq ? ROSTER.filter((r) => st.eq.agents[r.id].libre).map((r) => AP[r.id].court) : [];
  return "Postes libres (sans agent, ordinateur éteint) : " + decor.length + " dans la salle (" + t + ")." +
    (sans.length ? " Postes libres de plus, car agents absents de la liste de l'équipe (agents.json) et sans suivi : " + sans.join(", ") + "." : "");
}

/* ---------- Mise à jour des personnages : le lieu vient de l'état réel, le déplacement est décoratif ---------- */
const tagDe = (e) => (e.lieu === "inactif" ? INACTIF : e.court);
function majPersonnages() {
  const aff = st.aff;
  st.places = aff ? calculerPlaces(aff) : null;
  ROSTER.forEach((r) => {
    const o = st.pj[r.id], b = o.b, p = st.places && st.places[r.id];
    if (!aff || !p) { b.hidden = true; return; }
    const e = aff[r.id];
    b.hidden = false;
    RAW = !!p.s[3]; const xy = pp(p.s[1], p.s[2], 0); RAW = false;
    b.style.setProperty("--x", xy[0]); b.style.setProperty("--y", xy[1]);
    o.x = xy[0]; o.y = xy[1];
    const cle = p.pose + (p.cloud ? "|n" : "") + (p.wait ? "|w" : "");
    if (cle !== o.cle) { const svg = b.querySelector("svg.sprite"); if (svg) svg.remove(); b.insertAdjacentHTML("afterbegin", sprite(AP[r.id], p.pose, p.cloud, p.wait)); o.cle = cle; }
    o.tag = tagDe(e);
    o.compact = !!e.reunion || (!!st.reu && p.s[0] === "DIR");
    b.classList.toggle("pj--compact", o.compact);
    b.dataset.lieu = e.lieu;
    b.querySelector(".e").textContent = o.tag;
    const num = b.querySelector(".num");
    num.hidden = !e.rang; num.textContent = e.rang || "";
    b.setAttribute("aria-label", descriptionAgent(r.id, e));
    b.setAttribute("aria-pressed", String(st.choisi === r.id));
  });
  ROSTER.forEach((r) => { const pl = st.libres[r.id]; if (pl) pl.el.hidden = !(aff && aff[r.id].libre); });
  majTrajet();
  majLecture();
  placerNoms();
}
/** Trajet en pointillés du chef vers l'agent à qui il confie une mission (décoratif : seulement pendant une délégation réelle). */
function majTrajet() {
  const ligne = $("trajet"), chef = st.aff && st.aff["chef-atelier"];
  const cible = chef && chef.lieu === "delegation" && chef.cible && chef.cible !== "chef-atelier" && st.places ? st.places[chef.cible] : null;
  if (!cible) { ligne.setAttribute("points", ""); return; }
  const fx = cible.s[3] ? cible.s[1] : T(cible.s[1], cible.s[2]);
  RAW = true;
  const pts = [[17.7, 5.2], [17.7, 8.8], [fx, 8.8], [fx, cible.s[2] + 0.4]].map((q) => pp(q[0], q[1], 0).join(","));
  RAW = false;
  ligne.setAttribute("points", pts.join(" "));
}
/** La feuille de lecture n'est posée sur le bureau de Trello que si le suivi dit qu'il travaille. */
function majLecture() {
  const g = $("scene").querySelector("svg.front .lecture"), e = st.aff && st.aff.trello;
  if (g) g.setAttribute("display", e && !e.libre && ["bureau", "archives", "imprimante", "machines", "borne", "nuage"].includes(e.lieu) ? "inline" : "none");
}
/** Recette D1 et D2 : aucune étiquette de nom ne recouvre une autre étiquette ni une enseigne ou un « Poste libre ». */
function placerNoms() {
  const s = echelle(), k = reglagesEchelle(s).k, items = [], obstacles = [];
  st.plaques.forEach((p) => {
    if (p.el.hidden) return;
    const t = taillePlaque(p.txt, p.cls, k);
    obstacles.push({ x: p.x * s - t.w / 2, y: p.y * s - t.h / 2, w: t.w, h: t.h });
  });
  /* Recette 2 (N3) : la pastille de file d'un personnage (haut droit de sa boîte) ne doit pas recouvrir le nom de son voisin */
  ROSTER.forEach((r) => {
    const o = st.pj[r.id];
    if (o.b.hidden || o.b.querySelector(".num").hidden) return;
    obstacles.push(rectBadge(o.x, o.y, s, o.b.querySelector(".num").textContent));
  });
  ROSTER.forEach((r) => {
    const o = st.pj[r.id];
    if (o.b.hidden) return;
    const t = tailleEtiquette(o.court, o.tag, s, o.compact);
    items.push({ id: r.id, cx: o.x * s, y: o.y * s + 1, w: t.w, h: t.h });
  });
  const dy = decalerEtiquettes(items, obstacles);
  ROSTER.forEach((r) => { st.pj[r.id].dy = dy[r.id] || 0; st.pj[r.id].b.style.setProperty("--dy", st.pj[r.id].dy + "px"); });
  eviterTiroir();
}
/** Un nom à cheval sur le bord du tiroir ouvert est décalé de côté (variable --dx) pour rester lisible en entier ; un nom entièrement sous le tiroir n'est pas touché.
    Calculé sans lire les positions animées : centre = bord gauche de la scène + x de dessin * échelle. */
function eviterTiroir() {
  const p = $("panneau-lat"), ouvert = !!p && !p.hidden && ordinateur() && p.getClientRects().length > 0;
  const r = ouvert ? p.getBoundingClientRect() : null, sc = $("scene").getBoundingClientRect(), s = echelle();
  ROSTER.forEach((q) => {
    const o = st.pj[q.id], lab = o.b.querySelector(".lab");
    let dx = 0;
    if (r && !o.b.hidden && lab && lab.offsetWidth) {
      const w = lab.offsetWidth, h = lab.offsetHeight, cx = sc.left + o.x * s, haut = sc.top + o.y * s + 1 + (o.dy || 0);
      const g = cx - w / 2, d = cx + w / 2;
      if (haut < r.bottom && haut + h > r.top && g < r.right && d > r.left && !(g >= r.left && d <= r.right)) {
        dx = g < r.left ? -(d - r.left + 4) : r.right - g + 4;   // dépasse sur le bord gauche : on le range à gauche du tiroir ; sur le bord droit : à droite
      }
    }
    o.b.style.setProperty("--dx", Math.round(dx) + "px");
  });
}

const texteDepuis = (e) => {
  if (e.libre) return "Aucune note de suivi : poste libre.";
  if (e.reunion) return "En réunion (affichage décoratif de ce navigateur).";
  if (!e.depuis) return "Aucune activité suivie.";
  return (e.lieu === "inactif" ? "Inactif depuis " : "Depuis ") + dureeDepuis(e.depuis);
};
function descriptionEquipe(id) {
  const eq = st.suivi && st.suivi.equipe && st.suivi.equipe.find((x) => x.nom === id);
  return eq && eq.description ? eq.description : "";
}
function rafraichirLigne(id) {
  const l = st.li[id], e = st.aff && st.aff[id];
  if (!l || !e) return;
  l.etat.className = "etat " + (CLASSE_LIEU[e.lieu] || "e-inactif");
  l.etat.textContent = e.texte;
  l.depuis.textContent = texteDepuis(e);
  const d = descriptionEquipe(id);
  l.role.textContent = d ? "Rôle (liste de l'équipe) : " + d : "";
  l.role.hidden = !d;
  const p = st.places && st.places[id];
  const cle = p ? p.pose + (p.cloud ? "n" : "") + (p.wait ? "w" : "") : "libre";
  if (cle !== l.cleMini) { l.mini.innerHTML = p ? sprite(AP[id], p.pose, p.cloud, p.wait) : ""; l.cleMini = cle; }
  if (l.det.open || !l.actions.childElementCount) remplirActions(l.actions, id);
}
function majListe() {
  const aff = st.aff;
  $("liste-vide").hidden = !!aff;
  ROSTER.forEach((r) => { st.li[r.id].det.closest("li").hidden = !aff; });
  document.querySelectorAll("#liste-agents h4, #liste-agents .postes-libres").forEach((n) => { n.hidden = !aff; });
  const autres = $("autres"), ul = $("autres-liste");
  ul.textContent = "";
  if (!st.eq || !st.eq.autres.length) autres.hidden = true;
  else {
    autres.hidden = false;
    st.eq.autres.forEach((a) => ul.append(el("li", null, [el("span", { class: "nom", text: nomAffiche(a.nom) + " (" + a.nom + ")" }), el("span", { class: "etat " + (CLASSE_LIEU[a.lieu] || "e-inactif"), text: a.texte })])));
  }
  $("postes-libres").textContent = texteLibres();
  if (aff) ROSTER.forEach((r) => rafraichirLigne(r.id));
}
function remplirActions(ol, id) {
  ol.textContent = "";
  const acts = actionsAgent(st.suivi, id, 5);
  if (!acts.length) { ol.append(el("li", { text: "Aucune action notée par le suivi pour cet agent." })); return; }
  acts.forEach((a) => ol.append(el("li", null, [a.action, el("span", { class: "quand", text: "il y a " + dureeDepuis(a.date) + " · " + heure(a.date) })])));
}

/* ---------- Panneau d'un personnage : fermé par défaut ; « Fermer le détail », Échap, retour du focus (recette D3) ---------- */
/** Ouvre le tiroir sur un agent. avecFocus : le focus va au titre du tiroir (clic ou clavier de l'utilisateur) ; l'ouverture automatique ne prend pas le focus. */
function ouvrirPanneau(id, depuis, avecFocus = true) {
  st.choisi = id; st.retour = depuis || null;
  ROSTER.forEach((r) => st.pj[r.id].b.setAttribute("aria-pressed", String(r.id === id)));
  majPanneau();
  majBullesChoix();
  placerPanneau(true);
  $("panneau-lat").scrollTop = 0;
  if (avecFocus) $("p-nom").focus();
  const e = st.aff && st.aff[id];
  if (e && avecFocus) annoncer(nomAffiche(id) + " : " + e.texte);
}
/** Fermeture par le bouton ou Échap : le focus revient au personnage (sinon à l'élément qui avait ouvert le tiroir). */
function fermerPanneau(rendreFocus) {
  const id = st.choisi, ouvreur = st.retour, pj = id ? st.pj[id] : null;
  st.choisi = null; st.retour = null;
  ROSTER.forEach((r) => st.pj[r.id].b.setAttribute("aria-pressed", "false"));
  majPanneau();
  majBullesChoix();
  eviterTiroir();
  if (rendreFocus) {
    const ok = (n) => n && document.body.contains(n) && !n.hidden && n.getClientRects().length > 0;
    const b = pj && ok(pj.b) ? pj.b : ok(ouvreur) ? ouvreur : null;
    if (b) b.focus();
  }
}
/** Place le tiroir du côté opposé au personnage affiché, entre les deux encarts de ce côté (pur : coteTiroir et limitesTiroir). */
function placerPanneau(recalculerCote) {
  const p = $("panneau-lat");
  if (!p || p.hidden || !ordinateur()) return;
  let cote = p.getAttribute("data-cote") || "droite";
  if (recalculerCote !== false) {
    const o = st.choisi ? st.pj[st.choisi] : null;
    if (o && o.b.getClientRects().length) { const r = o.b.getBoundingClientRect(); cote = coteTiroir(r.left + r.width / 2, window.innerWidth); }
    p.setAttribute("data-cote", cote);
  }
  const haut = $(cote === "gauche" ? "coin-hg" : "coin-hd"), bas = $(cote === "gauche" ? "coin-bg" : "coin-bd");
  const vu = (n) => n && n.getClientRects().length > 0;
  const l = limitesTiroir(window.innerHeight, vu(haut) ? haut.getBoundingClientRect().bottom : null, vu(bas) ? bas.getBoundingClientRect().top : null);
  /* D-a : avec une demande d'autorisation à traiter, le tiroir prend toute la hauteur (8 px de marge) pour que Autoriser / Refuser restent visibles */
  const avecDemande = !!st.choisi && Array.from(st.bulles.values()).some((o) => o.demande.agent === st.choisi);
  if (avecDemande) { l.top = 8; l.bottom = 8; }
  p.style.top = l.top + "px"; p.style.bottom = l.bottom + "px";
  p.classList.toggle("avec-demande", avecDemande);
  eviterTiroir();
}
function majPanneau() {
  const aff = st.aff, id = st.choisi, e = aff && id ? aff[id] : null;
  const ouvert = !!e && !e.libre;
  $("panneau-lat").hidden = !ouvert;
  if (!ouvert) { if (id && !e) { st.choisi = null; st.retour = null; ROSTER.forEach((r) => st.pj[r.id].b.setAttribute("aria-pressed", "false")); } return; }
  const r = ROSTER.find((x) => x.id === id);
  const p = st.places && st.places[id];
  $("p-nom").textContent = r.nom;
  $("p-pole").textContent = "Pôle : " + POLES.find((q) => q.id === r.pole).nom + " (" + id + ")";
  $("p-quoi").textContent = e.texte + (e.lieu === "inactif" && p && PHRASE[p.pose] ? " (pose décorative : " + PHRASE[p.pose] + ")" : "") + (e.reunion ? ". " + NOTE_DECO : "");
  $("p-depuis").textContent = texteDepuis(e);
  $("p-reu-bloc").hidden = !(e.reunion && st.reu);
  if (e.reunion && st.reu) {
    $("p-objet").textContent = st.reu.motif + " · convoquée à " + st.reu.heure;
    $("p-infos").textContent = infosRecues(st.reu);
  }
  const d = descriptionEquipe(id);
  $("p-role-bloc").hidden = !d; $("p-role").textContent = d;
  remplirActions($("p-actions"), id);
}

/* ---------- Tableau « Dernière mise à jour de la carte » : lu dans le journal réel, jamais inventé ---------- */
function creerCarte(c, uid) {
  const titre = el("span", { class: "tc-titre", text: "Dernière mise à jour de la carte" });
  const meta = el("span", { class: "tc-meta" });
  const lignes = el("ul", { class: "tc-lignes" });
  const ouvrir = el("span", { class: "tc-ouvrir", text: "Ouvrir le détail" });
  const btn = el("button", { type: "button", class: "tc-btn", "aria-expanded": "false", "aria-controls": uid }, [titre, meta, lignes, ouvrir]);
  const det = el("div", { class: "tc-detail", id: uid, hidden: true });
  c.append(btn, det);
  btn.addEventListener("click", () => {
    const ouv = btn.getAttribute("aria-expanded") === "true";
    btn.setAttribute("aria-expanded", String(!ouv)); det.hidden = ouv; ouvrir.textContent = ouv ? "Ouvrir le détail" : "Fermer le détail";
    placerPanneau(false);
  });
  c._r = { meta, lignes, det };
}
function majCarte() {
  const c = carteTrello(st.entrees), sig = JSON.stringify(c);
  if (sig === st.sigCarte) return;
  st.sigCarte = sig;
  document.querySelectorAll(".tableau-carte").forEach((conteneur) => {
    if (!conteneur._r) return;
    const { meta, lignes, det } = conteneur._r;
    lignes.textContent = ""; det.textContent = "";
    if (!c) {
      meta.textContent = "Journal de l'atelier";
      lignes.append(el("li", { text: "Aucune mise à jour pour l'instant" }));
      det.append(el("h4", { text: "Dernière mise à jour de la carte" }), el("p", { text: "Aucune mise à jour pour l'instant. Une note du journal dont le titre commence par « Mise à jour Trello » s'affichera ici." }));
      return;
    }
    const quand = new Date(c.date).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
    meta.textContent = (c.mission ? c.mission + " · " : "") + quand;
    c.lignes.forEach((l) => lignes.append(el("li", { text: l })));
    const ol = el("ol");
    c.lignes.forEach((l) => ol.append(el("li", { text: l })));
    det.append(el("h4", { text: "Dernière mise à jour de la carte" }), el("p", null, [el("strong", { text: "Mise à jour Trello" }), " · " + meta.textContent]), ol);
    if (c.coupees) det.append(el("p", { class: "tc-note", text: "Au-delà de 5 lignes, " + c.coupees + (c.coupees > 1 ? " lignes ne sont" : " ligne n'est") + " pas affichée" + (c.coupees > 1 ? "s" : "") + "." }));
  });
}

/* ---------- Demandes d'autorisation : file d'attente dans l'ordre d'arrivée ---------- */
function creerBulle(d) {
  const n = ++st.compteur, nom = nomAffiche(d.agent);
  const rang = el("span", { class: "rang", "aria-hidden": "true" });
  const retour = el("p", { class: "retour", role: "status" });
  const limite = el("dd", { class: "limite" });
  const ok = el("button", { type: "button", class: "btn btn--ok", text: "Autoriser" });
  const non = el("button", { type: "button", class: "btn btn--non", "aria-expanded": "false", "aria-controls": "r" + n, text: "Refuser" });
  const txt = el("textarea", { id: "r" + n + "-txt", maxlength: String(MAX_MESSAGE), rows: "3", placeholder: "Exemple : fais plutôt une version plus courte." });
  const compte = el("span", { class: "refus-compte", "aria-hidden": "true", text: "0 / " + MAX_MESSAGE });
  const envoi = el("button", { type: "button", class: "btn btn--envoi", text: "Envoyer le refus" });
  const refus = el("div", { class: "refus", id: "r" + n, hidden: true }, [
    el("label", { for: "r" + n + "-txt", text: "Précise ce que tu attends à la place" }), txt, compte,
    el("p", { class: "refus-note", text: "Facultatif, 500 caractères au plus. Ton message est écrit dans le journal de l'atelier. Pour l'instant, le hook de suivi ne le transmet pas à l'agent : il reçoit seulement un refus simple, signalé comme venant de l'interface." }),
    envoi
  ]);
  const faits = [["Agent", nom],["Outil", d.outil || "non précisé par le suivi"], ["Action complète", el("code", { text: d.action || "non détaillée par le suivi" })]];
  if (d.mission) faits.push(["Mission", d.mission]);
  faits.push(["Demandée à", heure(d.date)]);
  const dl = el("dl");
  faits.forEach((f) => dl.append(el("dt", { text: f[0] }), el("dd", null, [f[1]])));
  dl.append(el("dt", { text: "Limite de temps" }), limite);
  const art = el("article", { class: "bulle", "aria-labelledby": "b" + n + "-t", "data-demande": d.id, "data-session": d.session, "data-agent": d.agent }, [
    rang,
    el("h4", { id: "b" + n + "-t" }, [nom + " demande ton accord"]),
    el("div", { class: "recap" }, [el("h5", { text: "Pourquoi j'ai besoin de ton accord" }), el("p", { text: recapDemande(d, nom) })]),
    dl, el("p", { class: "portee", text: "Autoriser vaut pour cette seule action." }),
    el("div", { class: "actions" }, [ok, non]), refus, retour
  ]);
  const o = { art, rang, limite, ok, non, envoi, txt, retour, refus, demande: d, envoye: false, expiree: false };
  const poster = (decision, message) => {
    if (o.envoye) return;
    /* G1 : le bouton cliqué va être désactivé ; le focus passe d'abord au message de retour de la bulle (jamais sur body) */
    const surBulle = art.contains(document.activeElement);
    retour.setAttribute("tabindex", "-1");
    o.envoye = true; [ok, non, envoi].forEach((b) => { b.disabled = true; }); retour.textContent = "Envoi…";
    if (surBulle) retour.focus();
    const corps = { session: d.session, demande: d.id, decision };
    if (decision === "deny" && message) corps.message = message;
    envoyerReponse(corps).then((r) => {
      if (r && r.dejaTraitee) {
        /* Déjà traitée ailleurs : on affiche la décision réellement enregistrée, ou un message neutre. */
        const vraie = r.decision === "allow" ? "autorisée" : r.decision === "deny" ? "refusée" : null;
        retour.textContent = vraie ? "Cette demande était déjà " + vraie + ". En attente de la confirmation du suivi." : "Cette demande était déjà traitée. En attente de la confirmation du suivi.";
        annoncer(vraie ? "Déjà " + vraie + "." : "Déjà traitée.");
        return;
      }
      retour.textContent = decision === "allow" ? "Autorisé, pour cette seule action. En attente de la confirmation du suivi." : "Refus envoyé. En attente de la confirmation du suivi.";
      annoncer(decision === "allow" ? "Autorisé." : "Refusé.");
    }, (e) => { o.envoye = false; retour.textContent = "Pas envoyé : " + e.message; majDelai(o); });
  };
  ok.addEventListener("click", () => poster("allow"));
  non.addEventListener("click", () => { const ouvert = non.getAttribute("aria-expanded") === "true"; non.setAttribute("aria-expanded", String(!ouvert)); refus.hidden = ouvert; if (!ouvert) txt.focus(); });
  txt.addEventListener("input", () => { compte.textContent = txt.value.length + " / " + MAX_MESSAGE; });
  envoi.addEventListener("click", () => poster("deny", txt.value.trim().slice(0, MAX_MESSAGE)));
  return o;
}
/** Limite de temps : on informe seulement. Aucune fermeture automatique, aucune décision à la place de l'atelier. */
function majDelai(o) {
  const l = limiteDemande(o.demande, Date.now());
  o.limite.textContent = l.texte;
  const expire = l.etat === "expiree";
  o.art.classList.toggle("bulle--expiree", expire);
  if (expire && !o.expiree) { o.retour.textContent = "Expirée, réponds dans le terminal."; annoncer("Demande expirée : " + nomAffiche(o.demande.agent) + ". Réponds dans le terminal."); }
  o.expiree = expire;
  [o.ok, o.non, o.envoi].forEach((b) => { b.disabled = expire || o.envoye; });
}
function majDemandes() {
  const liste = st.eq ? st.eq.demandes : [];
  const conteneur = $("bulles"), ids = new Set(liste.map((d) => d.session + "/" + d.id));
  for (const [cle, o] of st.bulles) {
    if (ids.has(cle)) continue;
    if (o.art.contains(document.activeElement)) (ordinateur() && st.choisi ? $("p-nom") : $("t-dem")).focus();
    o.art.remove(); st.bulles.delete(cle);
  }
  liste.forEach((d, i) => {
    const cle = d.session + "/" + d.id;
    let o = st.bulles.get(cle);
    if (!o) {
      o = creerBulle(d); st.bulles.set(cle, o);
      if (!st.vues.has(cle)) { st.vues.add(cle); if (!st.premiere) annoncer("Autorisation demandée : " + nomAffiche(d.agent) + ", " + (d.outil || "outil non précisé") + ", " + d.action); }
    }
    o.rang.textContent = d.rang;
    // On ne déplace une bulle que si elle n'est pas à sa place : déplacer un élément fait perdre le focus au champ de refus en cours de saisie.
    if (conteneur.children[i] !== o.art) conteneur.insertBefore(o.art, conteneur.children[i] || null);
    majDelai(o);
  });
  if (st.premiere && st.eq && liste.length) annoncer(liste.length + (liste.length > 1 ? " demandes d'autorisation en attente." : " demande d'autorisation en attente."));
  $("n-dem").textContent = String(liste.length);
  $("n-dem").setAttribute("aria-label", liste.length + (liste.length > 1 ? " demandes" : " demande"));
  $("dem-vide").hidden = !!liste.length;
  majBullesChoix();
  majAttente(liste);
  ouvertureAuto(liste);
}
/** Ordinateur : le tiroir ne montre que la bulle de l'agent affiché (le titre « de cet agent » remplace le titre de la liste). Téléphone : toutes les bulles. */
function majBullesChoix() {
  const bureau = ordinateur();
  let a = 0;
  st.bulles.forEach((o) => {
    const hors = bureau && o.demande.agent !== st.choisi;
    o.art.classList.toggle("bulle--hors-choix", hors);
    if (!hors) a++;
  });
  $("demandes").classList.toggle("demandes--aucune", bureau && a === 0);
  $("t-dem-txt").textContent = bureau ? "Demande d'autorisation de cet agent" : "Demandes d'autorisation en attente";
}
/** « Ce qui t'attend » (encart bas gauche) : la vraie file d'autorisations, dans l'ordre d'arrivée. Un clic ouvre la demande dans le tiroir. */
function majAttente(liste) {
  const ul = $("attend-liste"), enLigne = !!st.eq;
  const cle = enLigne ? liste.map((d) => d.session + "/" + d.id + "/" + d.rang + "/" + d.outil + "/" + d.action).join("|") : "-";
  $("attend-compte").textContent = String(liste.length);
  $("attend-compte").setAttribute("aria-label", liste.length + (liste.length > 1 ? " demandes" : " demande"));
  $("attend-vide").hidden = !!liste.length;
  $("attend-vide").textContent = enLigne ? "Rien n'attend ton accord pour l'instant." : "Atelier hors ligne : la file d'autorisations n'est pas lisible.";
  $("attend-aide").hidden = !liste.length;
  ul.hidden = !liste.length;
  if (cle === st.attente) return;
  st.attente = cle;
  ul.textContent = "";
  liste.forEach((d) => {
    const nom = nomAffiche(d.agent), detail = (d.outil || "outil non précisé") + " · " + (d.action || "action non détaillée");
    const contenu = [el("span", { class: "attend-rang", "aria-hidden": "true", text: String(d.rang) }), el("span", { class: "attend-nom", text: nom + " demande ton accord" }), el("span", { class: "attend-detail", text: detail })];
    if (!st.pj[d.agent]) { ul.append(el("li", null, [el("div", { class: "attend-item", "aria-label": "Demande " + d.rang + " : " + nom + ", " + detail }, contenu)])); return; }
    const b = el("button", { type: "button", class: "attend-item", "data-agent": d.agent, "aria-controls": "panneau-lat", "aria-label": "Demande " + d.rang + " : " + nom + ", outil " + (d.outil || "non précisé") + ". Ouvrir la demande dans le panneau." }, contenu);
    b.addEventListener("click", () => ouvrirPanneau(d.agent, b));
    ul.append(el("li", null, [b]));
  });
}
/** Fermé par défaut ; s'ouvre tout seul, une seule fois par demande, sur l'agent en attente d'autorisation (sans prendre le focus). */
function ouvertureAuto(liste) {
  if (!ordinateur() || !st.eq) return;
  const r = agentAOuvrir(liste, st.traitees, st.choisi, ROSTER.map((x) => x.id));
  r.cles.forEach((c) => st.traitees.add(c));
  if (r.agent && st.aff && st.aff[r.agent] && !st.aff[r.agent].libre) ouvrirPanneau(r.agent, null, false);
}

/* ---------- Connexion : « En direct » ou « Hors ligne », jamais d'agents qui travaillent hors ligne ---------- */
/** Textes « hors ligne » selon la raison. Page locale : textes d'origine, inchangés. */
function texteHorsLigne() {
  if (DISTANT && st.raison === "appairage") return { indic: "Non appairée", bandeau: "Page non appairée : colle la clé d'appairage", titre: "Page non appairée", texte: "Crée une clé d'appairage dans la page locale de ce PC (Réunion et réglages, puis Page en ligne), puis colle-la dans le cadre « Appairage de cette page »." };
  if (DISTANT && st.raison === "cle") return { indic: "Clé refusée", bandeau: "Clé d'appairage refusée ou révoquée : colle une nouvelle clé", titre: "Clé refusée", texte: "Le serveur local a refusé la clé (révoquée ou remplacée). Crée une nouvelle clé dans la page locale de ce PC et colle-la dans le cadre « Appairage de cette page »." };
  if (DISTANT) return { indic: "Hors ligne", bandeau: "", titre: "Aucun agent à afficher", texte: "Le serveur local de ce PC ne répond pas : lance demarrer.cmd. S'il tourne déjà, vérifie que l'adresse de cette page est inscrite dans reglages.local.json (originesAutorisees) et que le navigateur a le droit d'accéder au réseau local." };
  return { indic: "Hors ligne", bandeau: "", titre: "Aucun agent à afficher", texte: "Le suivi de l'atelier n'est pas joignable. La salle reste vide tant qu'il n'est pas relancé. Si le serveur tourne déjà, rouvre l'adresse affichée au démarrage (elle contient ta clé de session)." };
}
/** Bandeau : « Atelier hors ligne : lance demarrer.cmd » quand le serveur ne répond pas (texte d'origine), sinon la raison précise. */
function majBandeau(t) {
  const span = $("bandeau-texte");
  const voulu = t.bandeau || "serveur";
  if (span.dataset.texte === voulu) return;
  span.dataset.texte = voulu;
  span.textContent = "";
  if (t.bandeau) span.textContent = t.bandeau;
  else span.append("Atelier hors ligne : lance ", el("code", { text: "demarrer.cmd" }));
}
function majConnexion() {
  const c = st.connexion, t = texteHorsLigne();
  document.querySelectorAll(".indicateur").forEach((n) => { n.dataset.etat = c; });
  document.querySelectorAll(".indicateur-texte").forEach((n) => { n.textContent = c === "enligne" ? "En direct" : c === "horsligne" ? t.indic : "Connexion…"; });
  $("bandeau").hidden = c !== "horsligne";
  majBandeau(t);
  $("carte-off").hidden = c === "enligne";
  $("carte-off-titre").textContent = c === "horsligne" ? t.titre : "Connexion à l'atelier…";
  $("carte-off-texte").textContent = c === "horsligne" ? t.texte : "La salle reste vide tant que le suivi n'a pas répondu.";
  $("scene").classList.toggle("stage--off", c !== "enligne");
  $("scene").setAttribute("aria-label", c === "enligne" ? "Scène : salle isométrique avec vingt-trois personnages. Même contenu en texte dans la liste des agents." : "Scène : salle vide, atelier " + (c === "horsligne" ? "hors ligne" : "en cours de connexion") + ".");
  $("liste-vide").textContent = c === "enligne" ? "" : "Aucun agent à afficher tant que le suivi n'est pas joignable.";
  document.querySelectorAll(".tableau-carte").forEach((n) => { n.hidden = c !== "enligne"; });
  $("coin-hd").hidden = c !== "enligne";
}
function rendre() {
  const enLigne = st.connexion === "enligne";
  st.eq = enLigne ? etatEquipe(st.suivi) : null;
  st.aff = st.eq ? (st.reu ? appliquerReunion(st.eq.agents, st.reu) : st.eq.agents) : null;
  /* H-b : un agent qui passe « sans nouvelles » est annoncé aux lecteurs d'écran (le libellé de son personnage change aussi, mouvement réduit ou non) */
  const sn = new Set(st.eq ? Object.keys(st.eq.agents).filter((i) => st.eq.agents[i].sansNouvelles) : []);
  if (!st.premiere) sn.forEach((i) => { if (!st.sansNouv.has(i)) annoncer(nomAffiche(i) + " : " + st.eq.agents[i].texte + "."); });
  st.sansNouv = sn;
  st.nbExp = st.eq ? st.eq.demandes.filter((d) => limiteDemande(d, Date.now()).etat === "expiree").length : 0;
  if (!enLigne) { st.choisi = null; st.retour = null; }
  majConnexion();
  majPersonnages();
  majListe();
  majDemandes();
  majPanneau();
  majCarte();
  majAlerte();
  majReunion();
  majBandeauReunion();
  majDescription();
  majAppairage();
  placerPanneau(false);
  eviterTiroir();
  reserverBasGauche();
  $("resume").textContent = st.eq ? st.eq.resume : "";
  $("msg-reunion").textContent = st.finMsg; $("msg-reunion").hidden = !st.finMsg || !enLigne;
  if (enLigne) st.premiere = false;
}
function passer(etat, suivi) {
  const avant = st.connexion;
  st.connexion = etat;
  if (suivi !== undefined) st.suivi = suivi;
  if (etat !== "enligne") { st.suivi = null; st.entrees = []; st.usage = null; st.sigCarte = null; st.bulles.forEach((o) => o.art.remove()); st.bulles.clear(); }
  rendre();
  if (avant !== etat && avant !== "connexion") annoncer(etat === "enligne" ? "Atelier en direct." : (texteHorsLigne().bandeau || "Atelier hors ligne : lance demarrer.cmd"));
}

/** Relit l'état complet (suivi et journal) : au retour après une coupure, la reprise du flux ne renvoie pas le suivi. */
function rafraichir() {
  const lire = (u) => fetch(BASE + u, opts()).then((r) => { if (!r.ok) throw Object.assign(new Error("HTTP " + r.status), { statut: r.status }); return r.json(); });
  return Promise.all([lire("/api/suivi"), lire("/api/etat")]).then(([s, e]) => { st.raison = "serveur"; st.entrees = e.entrees || []; passer("enligne", s); lireUsage(); if (!DISTANT) lireAppairage(); });
}
/* Événements du flux : mêmes traitements pour EventSource (page locale) et pour le flux lu par fetch (page en ligne). */
const SUR_FLUX = {
  instantane(d) { st.perdue = false; st.raison = "serveur"; st.entrees = d.entrees || []; passer("enligne", d.suivi || { equipe: [], sessions: [] }); lireUsage(); if (!DISTANT) lireAppairage(); },
  suivi(d) { if (st.connexion !== "enligne") st.connexion = "enligne"; passer("enligne", d); },
  entree(e) { if (!st.entrees.some((x) => x.id === e.id)) { st.entrees.push(e); majCarte(); } }
};
function connecter() {
  if (st.es) st.es.close();
  clearTimeout(st.relance);
  if (DISTANT) return connecterDistant();
  const es = new EventSource("/api/evenements");
  st.es = es;
  es.addEventListener("instantane", (ev) => SUR_FLUX.instantane(JSON.parse(ev.data)));
  es.addEventListener("suivi", (ev) => SUR_FLUX.suivi(JSON.parse(ev.data)));
  es.addEventListener("entree", (ev) => SUR_FLUX.entree(JSON.parse(ev.data)));
  es.onopen = () => { st.delai = 3000; if (st.perdue) rafraichir().then(() => { st.perdue = false; }, () => passer("horsligne")); };
  // Hors ligne : on referme nous-mêmes et on réessaie avec un délai croissant (3 s, 6 s... 30 s), pour ne pas multiplier les erreurs réseau dans la console (recette D8).
  es.onerror = () => {
    st.perdue = true;
    if (st.connexion !== "horsligne") passer("horsligne");
    es.close();
    st.relance = setTimeout(connecter, st.delai);
    st.delai = Math.min(30000, st.delai * 2);
  };
}

/** Page en ligne : flux lu par fetch (EventSource ne sait pas envoyer la clé). Reprise par « depuis » (dernier identifiant reçu). */
function connecterDistant() {
  if (!st.cle) { st.es = null; st.raison = "appairage"; passer("horsligne"); return; }
  const url = BASE + "/api/evenements" + (st.dernierId ? "?depuis=" + encodeURIComponent(st.dernierId) : "");
  const flux = ouvrirFlux(url, opts(), {
    surOuverture: () => { st.delai = 3000; if (st.perdue) rafraichir().then(() => { st.perdue = false; }, () => passer("horsligne")); },
    surEvenement: (e) => {
      if (e.id) st.dernierId = e.id;
      if (!SUR_FLUX[e.evenement]) return;
      let d; try { d = JSON.parse(e.donnees); } catch { return; }
      SUR_FLUX[e.evenement](d);
    },
    surErreur: ({ statut }) => {
      st.perdue = true;
      if (statut === 401) { cleRefusee(); return; }   // pas de relance : il faut une nouvelle clé
      st.raison = "serveur";
      passer("horsligne");
      st.relance = setTimeout(connecter, st.delai);
      st.delai = Math.min(30000, st.delai * 2);
    }
  });
  st.es = { close: () => flux.fermer() };
}
/** Clé refusée (401) : elle est effacée de ce navigateur, le flux s'arrête, le cadre d'appairage le dit. Jamais d'agents affichés. */
function cleRefusee() {
  if (!DISTANT) return;
  if (st.es) { st.es.close(); st.es = null; }
  clearTimeout(st.relance);
  st.cle = ""; st.dernierId = "";
  if (stockage) ecrireCle(stockage, "");
  st.raison = "cle";
  passer("horsligne");
}

/* ---------- Appairage de la page en ligne ----------
   Page locale  : « Page en ligne (Vercel) » dans Réunion et réglages : créer, remplacer ou révoquer la clé (montrée une seule fois).
   Page en ligne : « Appairage de cette page » : coller la clé (gardée dans localStorage), la révoquer. */
function lireAppairage() {
  return fetch(BASE + "/api/appairage", opts()).then((r) => (r.ok ? r.json() : null)).then((e) => { st.app.etat = e; majAppairage(); }, () => {});
}
function actionAppairage(chemin) {
  return fetch(BASE + chemin, opts({ method: "POST", headers: { "Content-Type": "application/json", "X-Agent-Claude": "1" }, body: "{}" }))
    .then((r) => r.json().catch(() => ({})).then((j) => { if (!r.ok) throw Object.assign(new Error(j.erreur || "Erreur " + r.status), { statut: r.status }); return j; }));
}
const dateHeure = (iso) => (iso && Number.isFinite(Date.parse(iso)) ? new Date(iso).toLocaleString("fr-FR") : "date inconnue");
let sigApp = null;
function majAppairage() {
  const box = $("appairage"), enLigne = st.connexion === "enligne";
  const sig = JSON.stringify([enLigne, !!st.cle, st.raison, st.app.etat, st.app.cleMontree, st.app.message]);
  if (sig === sigApp) return;
  sigApp = sig;
  const focus = document.activeElement && box.contains(document.activeElement) ? document.activeElement.id : "";
  box.textContent = "";
  if (DISTANT) construireDistant(box, enLigne); else construireLocal(box, enLigne);
  /* Le formulaire est reconstruit : si l'élément qui avait le focus n'existe plus, le focus va à l'élément logique suivant (jamais sur body). */
  const cible = focus ? ($(focus) || $("app-revoquer") || $("app-cle") || $("app-nouvelle") || $("t-app")) : null;
  if (cible) { if (!cible.matches("button, input, a")) cible.setAttribute("tabindex", "-1"); cible.focus(); }
}
function messageApp(t, transitoire) { st.app.message = t; st.app.transitoire = !!transitoire; majAppairage(); if (t) annoncer(t); }

function construireDistant(box, enLigne) {
  box.hidden = false;
  box.append(el("h3", { id: "t-app", text: "Appairage de cette page" }));
  if (st.cle) {
    box.append(el("p", { text: enLigne ? "Page appairée : la clé est gardée dans ce navigateur seulement." : "Clé gardée dans ce navigateur : elle servira dès que l'atelier répondra." }));
    const b = el("button", { type: "button", class: "lien", id: "app-revoquer", text: "Révoquer la clé" });
    b.addEventListener("click", revoquerDistant);
    box.append(b);
  } else {
    box.append(el("p", { id: "app-aide", text: "Colle la clé créée dans la page locale de ce PC (Réunion et réglages, puis Page en ligne). Elle reste dans ce navigateur et n'est envoyée qu'au serveur local 127.0.0.1." }));
    const inp = el("input", { id: "app-cle", type: "password", autocomplete: "off", spellcheck: "false", "aria-describedby": "app-aide app-msg" });
    const f = el("form", { id: "app-form", class: "app-form" }, [el("label", { for: "app-cle", text: "Clé d'appairage" }), inp, el("button", { type: "submit", class: "btn btn--ok", id: "app-ok", text: "Appairer" })]);
    f.addEventListener("submit", (ev) => { ev.preventDefault(); appairer(inp.value); });
    box.append(f);
  }
  /* Le message « Connexion à l'atelier… » ne reste pas affiché une fois la page en direct. */
  box.append(el("p", { id: "app-msg", class: "app-msg", text: enLigne && st.app.transitoire ? "" : st.app.message }));
}
function appairer(brut) {
  const cle = nettoyerCle(brut);
  if (!cle) { messageApp("Ce n'est pas une clé d'appairage : elle commence par ac1_ et compte 47 caractères."); return; }
  const garde = stockage ? ecrireCle(stockage, cle) : false;
  st.cle = cle; st.dernierId = ""; st.raison = "serveur"; st.delai = 3000; st.perdue = false;
  st.connexion = "connexion";
  messageApp(garde ? "Clé enregistrée dans ce navigateur. Connexion à l'atelier…" : "Ce navigateur refuse de garder la clé (stockage local bloqué) : elle ne vaut que jusqu'à la fermeture de l'onglet.", garde);
  rendre();
  rafraichir().catch((e) => { if (e && e.statut === 401) cleRefusee(); });
  connecter();
}
function revoquerDistant() {
  if (st.es) { st.es.close(); st.es = null; }
  clearTimeout(st.relance);
  const fin = (msg) => { st.cle = ""; st.dernierId = ""; if (stockage) ecrireCle(stockage, ""); st.raison = "appairage"; passer("horsligne"); messageApp(msg); };
  actionAppairage("/api/appairage/revoquer").then(
    () => fin("Clé révoquée sur le serveur local et effacée de ce navigateur."),
    () => fin("Clé effacée de ce navigateur. Le serveur local n'a pas confirmé : pour la révoquer aussi, lance « node outils/appairage.mjs revoquer » sur ce PC, ou crée une nouvelle clé dans la page locale.")
  );
}

function construireLocal(box, enLigne) {
  box.hidden = !enLigne;
  if (!enLigne) return;
  const e = st.app.etat;
  box.append(el("h3", { id: "t-app", text: "Page en ligne (Vercel)" }));
  if (!e) { box.append(el("p", { text: "Lecture de l'appairage…" })); return; }
  box.append(el("p", { text: e.origines && e.origines.length ? "Adresse inscrite : " + e.origines.join(", ") : "Aucune adresse inscrite dans reglages.local.json (originesAutorisees) : la page en ligne sera refusée." }));
  if (e.originesRefusees) box.append(el("p", { text: e.originesRefusees + " adresse(s) ignorée(s) : https exact, sans chemin, sans barre finale, sans joker." }));
  box.append(el("p", { text: e.active ? "Clé d'appairage active, créée le " + dateHeure(e.creee) + "." : "Aucune clé d'appairage active." }));
  if (st.app.cleMontree) {
    const inp = el("input", { id: "app-nouvelle", type: "text", readonly: true, value: st.app.cleMontree, spellcheck: "false", autocomplete: "off" });
    inp.addEventListener("focus", () => inp.select());
    const copier = el("button", { type: "button", class: "lien", id: "app-copier", text: "Copier la clé" });
    copier.addEventListener("click", () => {
      const ok = () => annoncer("Clé copiée."), repli = () => { inp.focus(); inp.select(); annoncer("Copie impossible ici : la clé est sélectionnée, fais Ctrl+C."); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(st.app.cleMontree).then(ok, repli); else repli();
    });
    const cacher = el("button", { type: "button", class: "lien", id: "app-masquer", text: "J'ai collé la clé : la masquer" });
    cacher.addEventListener("click", () => { st.app.cleMontree = ""; messageApp("Clé masquée. Elle ne sera plus affichée."); });
    box.append(el("label", { for: "app-nouvelle", text: "Nouvelle clé (affichée une seule fois)" }), inp, copier, cacher);
  }
  const creer = el("button", { type: "button", class: "lien", id: "app-creer", text: e.active ? "Remplacer la clé d'appairage" : "Créer une clé d'appairage" });
  creer.addEventListener("click", creerCle);
  box.append(creer);
  if (e.active) {
    const rev = el("button", { type: "button", class: "lien", id: "app-revoquer", text: "Révoquer la clé" });
    rev.addEventListener("click", () => actionAppairage("/api/appairage/revoquer").then(() => { st.app.cleMontree = ""; st.app.message = "Clé révoquée : la page en ligne ne peut plus rien lire ni envoyer."; annoncer(st.app.message); return lireAppairage(); }, (err) => messageApp(err.message)));
    box.append(rev);
  }
  box.append(el("p", { id: "app-msg", class: "app-msg", text: st.app.message }));
}
function creerCle() {
  if (st.app.etat && st.app.etat.active && !window.confirm("Remplacer la clé ? L'ancienne cessera aussitôt de marcher sur la page en ligne.")) return;
  actionAppairage("/api/appairage").then((r) => {
    st.app.cleMontree = r.cle;
    st.app.message = "Clé créée. Copie-la et colle-la dans la page en ligne : elle ne sera plus affichée ensuite.";
    annoncer(st.app.message);
    return lireAppairage();
  }, (err) => messageApp(err.message));
}

/* =====================================================================================================
   4. USAGE ET RÉUNIONS
   ===================================================================================================== */
function lireUsage() {
  return fetch(BASE + "/api/usage", opts()).then((r) => (r.ok ? r.json() : null)).then((u) => { st.usage = u; majAlerte(); }, () => { st.usage = null; majAlerte(); });
}
const ORDRE_PRIORITE = ["Finir ce qui est déjà commencé.", "Puis la mission dont l'échéance est la plus proche.", "Puis la sécurité.", "Trello en dernier."];
/** Bandeau d'usage : « atteinte » seulement avec une note LimiteAtteinte du hook ; « proche » seulement signal confirmé, disponible, récent et au-dessus du seuil. */
function majAlerte() {
  const box = $("alerte-usage"), note = $("usage-note");
  const enLigne = !!st.eq;
  const atteinte = enLigne ? st.eq.limiteAtteinte : null;
  const proche = enLigne && !atteinte ? limiteProche(st.usage) : null;
  const cle = atteinte ? "A" + atteinte : proche ? "P" + proche.fenetre + proche.pourcent : "";
  const ancien = enLigne && st.usage && st.usage.confirme === true && st.usage.disponible === true && st.usage.ancien === true;
  note.hidden = !ancien;
  if (ancien) note.textContent = "Usage : le dernier relevé date de plus de 15 minutes, aucune alerte n'est affichée.";
  box.hidden = !cle;
  if (cle === st.cleAlerte) return;
  st.cleAlerte = cle;
  box.textContent = "";
  if (!cle) return;
  const enAttente = ROSTER.filter((r) => st.aff && st.aff[r.id].lieu === "limite").map((r) => AP[r.id].court);
  const titre = atteinte ? "Limite d'usage atteinte" : "Limite d'usage proche";
  box.append(el("h3", { id: "alerte-usage-titre", text: titre }));
  if (atteinte) {
    box.append(el("p", { text: "Le hook de suivi a noté une limite atteinte à " + heure(atteinte) + "." }));
    box.append(el("p", { class: "mention-signal", text: "Signal : note « LimiteAtteinte » du suivi de l'atelier." }));
    box.append(el("p", { text: enAttente.length ? "Agents notés en attente à leur poste (sablier) : " + enAttente.join(", ") + "." : "Aucun agent n'est noté en attente par le suivi pour l'instant." }));
  } else {
    box.append(el("p", { text: "Fenêtre de " + proche.fenetre + " : " + String(proche.pourcent).replace(".", ",") + " % de l'usage (seuil d'alerte : " + proche.seuil + " %)." }));
    box.append(el("p", { class: "mention-signal", text: "Signal confirmé par l'atelier (relevé de la statusline, de moins de 15 minutes)." }));
  }
  const det = el("details", null, [el("summary", { text: "Ordre de priorité décidé par l'atelier pour continuer" })]);
  const ol = el("ol");
  ORDRE_PRIORITE.forEach((t) => ol.append(el("li", { text: t })));
  det.append(ol);
  box.append(det, el("p", null, ["Cette vue n'arrête ni ne relance aucun agent. ", el("a", { class: "lien-liste", href: "#ecran-liste", text: "Voir la liste des agents" })]));
  annoncer(titre + ".");
}

/* ---------- Réunion : panneau « Convoquer une réunion » ---------- */
let dlgInfo = null, dlgFin = null, retourDlg = null;
function ouvrirDlg(dlg, depuis) {
  retourDlg = depuis || document.activeElement;
  if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
}
function fermerDlg(dlg) { if (dlg.close) dlg.close(); else { dlg.removeAttribute("open"); rendreFocusDlg(); } }
function rendreFocusDlg() {
  const c = retourDlg && document.body.contains(retourDlg) && !retourDlg.hidden ? retourDlg : document.querySelector(".btn-reunion");
  if (c && c.focus) c.focus();
}
const dlgOuvert = () => (dlgInfo && dlgInfo.open) || (dlgFin && dlgFin.open);

function majReunion() {
  const z = $("reunion-zone");
  if (!z.querySelector(".btn-reunion")) return;
  const enLigne = !!st.aff, bt = z.querySelector(".btn-reunion");
  bt.disabled = !enLigne;
  bt.textContent = st.reu ? "Réunion (en cours)" : "Réunion";
  if (!enLigne) { fermerReunion(false); return; }
  // Un agent qui s'est mis à travailler depuis la coche n'est plus convocable : il est décoché (et la case grisée avec la raison).
  const raison = (id) => (st.reu && st.reu.ids.includes(id) ? "" : raisonNonConvocable(st.eq.agents[id]));
  st.sel = st.sel.filter((id) => !raison(id));
  const res = peutConvoquer(st.form.motif, st.sel, st.form.infos), msg = messageManque(res);
  const n = st.sel.length;
  z.querySelectorAll(".rp-liste input[type=checkbox]").forEach((cb) => {
    const r = raison(cb.value), coche = st.sel.includes(cb.value);
    cb.checked = coche;
    cb.disabled = !!r || !!st.reu || (!coche && n >= MAX_REUNION);
    const note = cb.parentNode.querySelector(".rp-raison");
    if (note) note.textContent = noteNonConvocable(r);
  });
  const m = z.querySelector(".rp-motif"), t = z.querySelector(".rp-infos"), k = z.querySelector(".rp-carnet input");
  if (m.value !== st.form.motif) m.value = st.form.motif;
  if (t.value !== st.form.infos) t.value = st.form.infos;
  k.checked = st.form.carnet;
  m.disabled = t.disabled = k.disabled = !!st.reu;
  z.querySelector(".rp-cpt-motif").textContent = st.form.motif.length + " / " + MAX_MOTIF + " caractères";
  z.querySelector(".rp-cpt-infos").textContent = st.form.infos.length + " / " + MAX_INFOS + " caractères";
  z.querySelector(".rp-compte").textContent = n + (n > 1 ? " agents cochés" : " agent coché") + " sur " + MAX_REUNION + " places" + (n >= MAX_REUNION ? " : la salle est pleine" : "");
  const mq2 = z.querySelector(".rp-manque");
  if (!mq2.dataset.erreur) { mq2.textContent = st.reu ? "Une réunion est en cours : termine-la avant d'en convoquer une autre." : msg; mq2.className = "rp-manque" + (res.ok && !st.reu ? " rp-pret" : ""); }
  z.querySelector(".rp-convoquer").disabled = !res.ok || !!st.reu || !!z.dataset.envoi;
  z.querySelector(".rp-fin").hidden = !st.reu;
}
function fermerReunion(retour) {
  const z = $("reunion-zone"), p = z.querySelector(".reunion-panel"), bt = z.querySelector(".btn-reunion");
  if (!p) return;
  p.hidden = true;
  bt.setAttribute("aria-expanded", "false");
  reserverBasGauche();
  if (retour) bt.focus();
}
function initReunion() {
  const z = $("reunion-zone");
  let h = "";
  POLES.forEach((pole) => {
    h += '<fieldset class="rp-groupe"><legend>' + esc(pole.nom) + "</legend>";
    ROSTER.filter((r) => r.pole === pole.id).forEach((r) => {
      h += '<label class="rp-ligne"><input type="checkbox" value="' + r.id + '"> <span>' + esc(AP[r.id].court) + '</span><span class="rp-raison"></span></label>';
    });
    h += "</fieldset>";
  });
  z.innerHTML =
    '<button type="button" class="btn-reunion" aria-expanded="false" aria-controls="rp-panel">Réunion</button>' +
    '<section class="reunion-panel" id="rp-panel" aria-labelledby="rph" hidden>' +
    '<div class="rp-corps"><h3 id="rph">Convoquer une réunion</h3>' +
    '<p class="rp-note">' + esc(NOTE_DECO) + " Seuls les agents inactifs à leur poste peuvent être convoqués : un agent en réunion ne travaille pas. La salle de réunion a " + MAX_REUNION + " places.</p>" +
    '<div class="rp-champ"><label for="rm">Motif de la réunion <span class="rp-oblig">(obligatoire)</span></label>' +
    '<input id="rm" class="rp-motif" type="text" maxlength="' + MAX_MOTIF + '" required aria-required="true" autocomplete="off" aria-describedby="rmc rmh">' +
    '<p id="rmh" class="rp-aide">Une ligne : pourquoi les agents sont convoqués.</p>' +
    '<p id="rmc" class="rp-cpt rp-cpt-motif">0 / ' + MAX_MOTIF + " caractères</p></div>" +
    '<h4 class="rp-titre">Participants</h4><div class="rp-liste">' + h + "</div>" +
    '<p class="rp-compte"></p>' +
    '<div class="rp-champ"><label for="ri">Informations pour les participants <span class="rp-fac">(facultatif)</span></label>' +
    '<textarea id="ri" class="rp-infos" rows="5" maxlength="' + MAX_INFOS + '" aria-describedby="ric rih"></textarea>' +
    '<p id="rih" class="rp-aide">Contexte, fichiers ou carte Trello concernés, questions, décisions attendues. <strong>' + esc(RAPPEL_SECRET) + "</strong></p>" +
    '<p id="ric" class="rp-cpt rp-cpt-infos">0 / ' + MAX_INFOS + " caractères</p></div>" +
    '<div class="rp-champ"><label class="rp-carnet"><input type="checkbox" checked aria-describedby="rkd"> <span>Ajouter la réunion au carnet</span></label>' +
    '<p id="rkd" class="rp-aide">' + esc(PHRASE_CARNET) + "</p></div>" +
    '<p class="rp-manque" id="rpm" role="status"></p></div>' +
    '<div class="actions"><button type="button" class="btn rp-convoquer" disabled aria-describedby="rpm">Convoquer</button>' +
    '<button type="button" class="btn rp-annuler">Annuler</button>' +
    '<button type="button" class="btn rp-fin" hidden>Réunion terminée</button></div></section>';
  const bt = z.querySelector(".btn-reunion"), pan = z.querySelector(".reunion-panel"), mq2 = z.querySelector(".rp-manque");
  const brouillon = (r) => { st.sel = r.ids.slice(); st.form = { motif: r.motif, infos: r.infos, carnet: r.carnet }; };
  bt.addEventListener("click", () => {
    if (bt.getAttribute("aria-expanded") === "true") { fermerReunion(false); return; }
    if (st.reu) brouillon(st.reu);
    delete mq2.dataset.erreur;
    majReunion();
    pan.hidden = false;
    bt.setAttribute("aria-expanded", "true");
    reserverBasGauche();
    z.querySelector(".rp-motif").focus();
  });
  z.querySelector(".rp-motif").addEventListener("input", (ev) => { st.form.motif = ev.target.value; delete mq2.dataset.erreur; majReunion(); });
  z.querySelector(".rp-infos").addEventListener("input", (ev) => { st.form.infos = ev.target.value; delete mq2.dataset.erreur; majReunion(); });
  z.querySelector(".rp-carnet input").addEventListener("change", (ev) => { st.form.carnet = ev.target.checked; majReunion(); });
  z.querySelectorAll(".rp-liste input[type=checkbox]").forEach((cb) => {
    cb.addEventListener("change", () => {
      const i = st.sel.indexOf(cb.value);
      if (cb.checked && i < 0 && st.sel.length < MAX_REUNION) st.sel.push(cb.value);
      if (!cb.checked && i > -1) st.sel.splice(i, 1);
      delete mq2.dataset.erreur;
      majReunion();
    });
  });
  z.querySelector(".rp-convoquer").addEventListener("click", () => convoquer(z, mq2));
  z.querySelector(".rp-annuler").addEventListener("click", () => {
    if (st.reu) brouillon(st.reu); else { st.sel = []; st.form = { motif: "", infos: "", carnet: true }; }
    delete mq2.dataset.erreur;
    majReunion();
    fermerReunion(true);
  });
  z.querySelector(".rp-fin").addEventListener("click", (ev) => ouvrirFin(ev.currentTarget));
  /* Échap ferme le panneau sans rien perdre (le brouillon reste) */
  pan.addEventListener("keydown", (ev) => { if (ev.key === "Escape") { ev.stopPropagation(); fermerReunion(true); } });
}
/** Convoque : si la case carnet est cochée, le serveur doit confirmer l'écriture. S'il refuse, la réunion n'est PAS convoquée et rien n'est dit « ajouté ». */
function convoquer(z, mq2) {
  if (!peutConvoquer(st.form.motif, st.sel, st.form.infos).ok || st.reu) { majReunion(); return; }
  const ids = st.sel.slice(), f = { motif: st.form.motif, infos: st.form.infos, carnet: st.form.carnet };
  const demarrer = (ajoute) => {
    st.reu = nouvelleReunion(ids, { ...f, ajouteAuCarnet: ajoute });
    st.finMsg = ""; st.conclusion = "";
    delete z.dataset.envoi; delete mq2.dataset.erreur;
    fermerReunion(false);
    rendre();
    z.querySelector(".btn-reunion").focus();
    annoncer("Réunion convoquée : " + st.reu.motif + ". " + NOTE_DECO);
  };
  if (!f.carnet) { demarrer(false); return; }
  z.dataset.envoi = "1"; mq2.dataset.erreur = "1"; mq2.className = "rp-manque"; mq2.textContent = "Écriture dans le carnet…";
  majReunion();
  envoyer("/api/reunion", { action: "convoquer", motif: f.motif.trim(), informations: f.infos, participants: ids, ajouterCarnet: true }).then((rep) => {
    if (!rep.ajouteAuCarnet) throw new Error("le serveur n'a pas confirmé l'écriture");
    demarrer(true);
  }, (e) => {
    delete z.dataset.envoi;
    mq2.dataset.erreur = "1"; mq2.className = "rp-manque rp-erreur";
    mq2.textContent = "Pas ajouté au carnet : " + e.message + " La réunion n'est pas convoquée. Corrige le texte, ou décoche « Ajouter la réunion au carnet ».";
    majReunion();
  });
}
function majBandeauReunion() {
  const bn = $("bandeau-reunion"), cle = st.reu && st.aff ? st.reu : null;
  if (cle === st.cleReu) return;
  st.cleReu = cle;
  bn.textContent = "";
  bn.hidden = !cle;
  if (!cle) return;
  const r = st.reu;
  bn.append(el("p", { class: "br-titre" }, [el("strong", { text: texteBandeau(r) })]), el("p", { class: "br-ligne", text: texteParticipants(r) }), el("p", { class: "br-ligne", text: texteHeure(r) + " " + NOTE_DECO }));
  const b1 = el("button", { type: "button", class: "btn br-info", "aria-haspopup": "dialog", text: "Voir les informations" });
  const b2 = el("button", { type: "button", class: "btn br-fin", "aria-haspopup": "dialog", text: "Réunion terminée" });
  b1.addEventListener("click", () => ouvrirInfos(b1)); b2.addEventListener("click", () => ouvrirFin(b2));
  bn.append(el("div", { class: "actions" }, [b1, b2]));
}
function ouvrirInfos(depuis) {
  const r = st.reu;
  if (!r) return;
  const c = dlgInfo.querySelector(".dlg-corps");
  c.textContent = "";
  c.append(el("h2", { id: "dlg-info-titre", text: "Informations de la réunion" }));
  const dl = el("dl", { class: "dlg-dl" });
  const ligne = (t, v) => { dl.append(el("dt", { text: t })); dl.append(typeof v === "string" ? el("dd", { text: v }) : v); };
  ligne("Motif", r.motif);
  ligne("Convoquée par", "l'atelier, à " + r.heure);
  const dp = el("dd");
  POLES.forEach((pole) => {
    const n = ROSTER.filter((x) => x.pole === pole.id && r.ids.includes(x.id)).map((x) => AP[x.id].court);
    if (n.length) dp.append(el("p", { class: "dlg-pole" }, [el("strong", { text: pole.nom + " : " }), n.join(", ")]));
  });
  ligne("Participants (" + r.ids.length + ")", dp);
  ligne("Informations pour les participants", el("dd", { class: "dlg-infos", text: r.infos.trim() ? r.infos : "Aucune information ajoutée." }));
  ligne("Carnet", r.carnet ? infosRecues(r) + " " + PHRASE_CARNET : NOTE_NON_CARNET);
  c.append(dl, el("p", { class: "dlg-note", text: "Affichage seulement. " + NOTE_DECO }));
  ouvrirDlg(dlgInfo, depuis);
}
function ouvrirFin(depuis) {
  const r = st.reu;
  if (!r) return;
  const t = dlgFin.querySelector(".dlg-concl");
  dlgFin.querySelector(".dlg-motif").textContent = "Réunion : " + r.motif + ". Les agents retournent à leur poste (affichage décoratif).";
  t.value = st.conclusion;
  dlgFin.querySelector(".dlg-cpt").textContent = t.value.length + " / " + MAX_CONCL + " caractères";
  dlgFin.querySelector(".dlg-carnet").textContent = r.ajouteAuCarnet
    ? "La conclusion sera aussi ajoutée au carnet partagé, avec le motif."
    : "La réunion n'est pas dans le carnet : la conclusion ne sera pas écrite dans le carnet.";
  dlgFin.querySelector(".dlg-erreur").hidden = true;
  dlgFin.querySelector(".dlg-sans").hidden = true;
  ouvrirDlg(dlgFin, depuis);
}
function finaliser(message) {
  const r = st.reu;
  st.finMsg = "Réunion terminée : " + r.motif + ". Les agents sont retournés à leur poste (affichage décoratif)." + message;
  st.reu = null; st.sel = []; st.conclusion = ""; st.form = { motif: "", infos: "", carnet: true };
  retourDlg = document.querySelector(".btn-reunion");
  fermerDlg(dlgFin);
  rendre();
  rendreFocusDlg();
  annoncer("Réunion terminée.");
}
function terminerReunion(sansCarnet) {
  const r = st.reu, concl = dlgFin.querySelector(".dlg-concl").value.trim();
  const conc = concl ? " Conclusion : " + concl + "." : " Aucune conclusion saisie.";
  if (!r.ajouteAuCarnet) { finaliser(conc + " Réunion non ajoutée au carnet : rien n'est écrit."); return; }
  if (sansCarnet) { finaliser(conc + " La conclusion n'a pas été ajoutée au carnet."); return; }
  const btn = dlgFin.querySelector(".dlg-confirmer");
  btn.disabled = true;
  envoyer("/api/reunion", { action: "terminer", motif: r.motif, participants: r.ids, conclusion: concl, ajouterCarnet: true }).then((rep) => {
    btn.disabled = false;
    if (!rep.ajouteAuCarnet) throw new Error("le serveur n'a pas confirmé l'écriture");
    finaliser(conc + " Ajoutée au carnet partagé.");
  }, (e) => {
    btn.disabled = false;
    const er = dlgFin.querySelector(".dlg-erreur");
    er.textContent = "Pas écrit dans le carnet : " + e.message + " La réunion n'est pas terminée. Tu peux réessayer, ou la terminer sans écrire la conclusion.";
    er.hidden = false;
    dlgFin.querySelector(".dlg-sans").hidden = false;
  });
}
function initDialogues() {
  dlgInfo = el("dialog", { class: "dlg", "aria-labelledby": "dlg-info-titre" });
  dlgInfo.innerHTML = '<div class="dlg-corps"></div><div class="actions"><button type="button" class="btn dlg-fermer" autofocus>Fermer</button></div>';
  dlgFin = el("dialog", { class: "dlg", "aria-labelledby": "dlg-fin-titre" });
  dlgFin.innerHTML =
    '<div class="dlg-corps"><h2 id="dlg-fin-titre">Terminer la réunion ?</h2><p class="dlg-motif"></p>' +
    '<label for="dlg-concl">Conclusion / décisions <span class="rp-fac">(facultatif)</span></label>' +
    '<textarea id="dlg-concl" class="dlg-concl" rows="4" maxlength="' + MAX_CONCL + '" aria-describedby="dlg-cpt dlg-carnet"></textarea>' +
    '<p id="dlg-cpt" class="rp-cpt dlg-cpt"></p><p id="dlg-carnet" class="rp-aide dlg-carnet"></p><p class="dlg-erreur" role="alert" hidden></p></div>' +
    '<div class="actions"><button type="button" class="btn dlg-confirmer">Terminer la réunion</button>' +
    '<button type="button" class="btn dlg-sans" hidden>Terminer sans écrire au carnet</button>' +
    '<button type="button" class="btn dlg-garder">Garder la réunion</button></div>';
  document.body.append(dlgInfo, dlgFin);
  dlgInfo.querySelector(".dlg-fermer").addEventListener("click", () => fermerDlg(dlgInfo));
  dlgInfo.addEventListener("close", rendreFocusDlg);
  const t = dlgFin.querySelector(".dlg-concl"), n = dlgFin.querySelector(".dlg-cpt");
  t.addEventListener("input", () => { st.conclusion = t.value; n.textContent = t.value.length + " / " + MAX_CONCL + " caractères"; });
  dlgFin.querySelector(".dlg-confirmer").addEventListener("click", () => terminerReunion(false));
  dlgFin.querySelector(".dlg-sans").addEventListener("click", () => terminerReunion(true));
  /* refus de la confirmation (bouton ou Échap) : la réunion continue, la conclusion saisie est conservée */
  dlgFin.querySelector(".dlg-garder").addEventListener("click", () => fermerDlg(dlgFin));
  dlgFin.addEventListener("close", () => { if (st.reu) rendreFocusDlg(); });
}

/* ---------- Échelle, mouvements, clavier, minuteur ---------- */
/* =====================================================================================================
   5. MISE EN PAGE : échelle, encarts, rangement des blocs, contrôle console
   ===================================================================================================== */
/** Ajuste la scène à la fenêtre (ordinateur). Les personnages ne glissent pas pendant le recalcul (classe « fige »). */
function ajusterEchelle() {
  const W = window.innerWidth, H = window.innerHeight, c = calculerEchelle(W, H), g = reglagesEchelle(c.s), a = $("ajuste");
  a.classList.add("fige");
  a.style.setProperty("--s", String(c.s));
  a.style.setProperty("--lab", g.lab.toFixed(2) + "px");
  a.style.setProperty("--k", g.k.toFixed(3));
  const at = attributsEchelle(c.s);
  a.setAttribute("data-scale", at.scale);     // valeur réelle (décimale)
  a.setAttribute("data-palier", at.palier);   // palier d'affichage lu par le CSS
  st.ech = { s: c.s, fit: c.fit, entier: c.entier, w: W, h: H };
  placerNoms();
  requestAnimationFrame(() => requestAnimationFrame(() => a.classList.remove("fige")));
}

/* Blocs qui changent de place selon la largeur : ce sont les mêmes éléments, déplacés (ordinateur : dans les encarts ; téléphone : dans la page). */
const MOBILES = [["bandeau", "notices-bg"], ["bandeau-reunion", "notices-bg"], ["msg-reunion", "notices-bg"], ["alerte-usage", "notices-bg"], ["usage-note", "notices-bg"],
  ["reunion-zone", "slot-reunion"], ["demandes", "slot-demandes"],
  // Appairage : page en ligne, dans les notices du coin bas gauche (toujours visible) ; page locale, dans « Réunion et réglages ».
  ["appairage", DISTANT ? "notices-bg" : "slot-appairage"]].map(([id, slot]) => ({ el: $(id), slot, ancre: null }));
function rangerBlocs() {
  const bureau = ordinateur();
  MOBILES.forEach((m) => {
    if (!m.ancre) { m.ancre = document.createComment("ancre " + m.el.id); m.el.before(m.ancre); }
    if (bureau) $(m.slot).append(m.el); else m.ancre.after(m.el);
  });
  majBullesChoix();
  if (!bureau) { fermerReunion(false); }
}

/** Fenêtre étroite : le panneau de convocation passe à DROITE (sous le coin haut droit, au-dessus du coin bas droit) pour ne pas masquer les noms de la partie gauche de la scène. */
const reunionADroite = () => window.innerWidth < 1100;
/** Réserve la place du panneau de convocation : à gauche, sous l'encart haut gauche et au-dessus du coin bas gauche (E1) ; à droite en fenêtre étroite. */
function reserverBasGauche() {
  const bg = $("coin-bg"), p = $("reunion-zone").querySelector(".reunion-panel"), ouvert = !!p && !p.hidden && ordinateur();
  const droite = reunionADroite();
  document.body.classList.toggle("reunion-ouverte", ouvert);
  document.body.classList.toggle("reunion-droite", ouvert && droite);
  const h = Math.ceil(bg.getBoundingClientRect().height);
  document.documentElement.style.setProperty("--bg-h", h + "px");
  const vu = (n) => n && n.getClientRects().length > 0;
  const haut = $(droite ? "coin-hd" : "coin-hg"), bas = $(droite ? "coin-bd" : "coin-bg");
  const top = vu(haut) ? Math.ceil(haut.getBoundingClientRect().bottom) + 8 : 8;
  const hBas = droite ? (vu(bas) ? Math.ceil(bas.getBoundingClientRect().height) : 0) : h;
  document.documentElement.style.setProperty("--rp-top", top + "px");
  document.documentElement.style.setProperty("--rp-max", Math.max(0, hauteurMaxReunion(window.innerHeight, hBas) - (top - 8)) + "px");
  appliquerLegende();
}
/** La légende dépliée ne recouvre jamais le panneau de convocation (largeur réduite ; repliée s'il n'y a pas la place). */
function appliquerLegende() {
  const bt = $("bascule-bd"), coin = $("coin-bd"), ouvert = bt.getAttribute("aria-expanded") === "true";
  const w = document.body.classList.contains("reunion-droite") ? 0 : largeurLegende(window.innerWidth, document.body.classList.contains("reunion-ouverte"));
  if (ouvert && w === 0) { basculer(bt, false); return; }
  document.documentElement.style.setProperty("--leg-w", Math.max(w, 0) + "px");
  coin.classList.toggle("est-ouvert", ouvert);
}
function basculer(bt, ouvrir) {
  const cible = $(bt.getAttribute("aria-controls"));
  bt.setAttribute("aria-expanded", String(ouvrir));
  cible.hidden = !ouvrir;
  if (bt.id === "bascule-bd") $("coin-bd").classList.toggle("est-ouvert", ouvrir);
}
function initCoins() {
  const compact = window.innerWidth < 1100 || window.innerHeight < 760;
  document.querySelectorAll(".coin-bascule").forEach((bt) => {
    if (bt.id === "bascule-hd" && compact) basculer(bt, false);   // tableau Trello replié d'office sur une petite fenêtre
    bt.addEventListener("click", () => {
      const ouvrir = bt.getAttribute("aria-expanded") !== "true";
      if (bt.id === "bascule-hg" && !ouvrir) fermerReunion(false);   // le panneau de convocation est dans ce coin : on le ferme avec lui (brouillon conservé)
      if (bt.id === "bascule-bd" && ouvrir && document.body.classList.contains("reunion-ouverte") && (reunionADroite() || largeurLegende(window.innerWidth, true) === 0)) fermerReunion(false);
      basculer(bt, ouvrir);
      reserverBasGauche();
      placerPanneau(false);
    });
  });
}
function initFenetre() {
  let attente = null;
  const mqBureau = window.matchMedia("(min-width: " + LARGEUR_ORDINATEUR + "px)");
  const recalcul = () => { if (ordinateur()) { ajusterEchelle(); reserverBasGauche(); placerPanneau(true); } };
  window.addEventListener("resize", () => {
    recalcul();
    clearTimeout(attente);
    attente = setTimeout(() => { if (ordinateur()) verifierSuperpositions(); }, 400);
  });
  mqBureau.addEventListener("change", () => { rangerBlocs(); recalcul(); });
  if (window.ResizeObserver) { const ro = new ResizeObserver(reserverBasGauche); ["coin-bg", "coin-hg", "coin-hd", "coin-bd"].forEach((i) => ro.observe($(i))); }
}

/** Description de la scène lue par les lecteurs d'écran : postes libres et agents suivis hors équipe (la liste texte n'est pas affichée sur ordinateur). */
function majDescription() {
  const autres = st.eq && st.eq.autres.length ? " Autres agents suivis, hors des 23 personnages : " + st.eq.autres.map((a) => nomAffiche(a.nom) + " (" + a.texte + ")").join(", ") + "." : "";
  $("desc-vivante").textContent = st.eq ? (st.eq.resume + ". " + texteLibres() + autres) : "";
}

function initMouvement() {
  const bs = document.querySelectorAll(".b-mouvement");
  let moins = false;
  try { moins = sessionStorage.getItem("open-space-moins-anim") === "1"; } catch { /* stockage indisponible : sans importance */ }
  const appliquer = () => { document.body.classList.toggle("moins-anim", moins || mq.matches); bs.forEach((b) => b.setAttribute("aria-pressed", String(moins))); };
  bs.forEach((b) => b.addEventListener("click", () => { moins = !moins; try { sessionStorage.setItem("open-space-moins-anim", moins ? "1" : "0"); } catch { /* idem */ } appliquer(); }));
  mq.addEventListener("change", appliquer);
  appliquer();
}
function initClavier() {
  $("p-fermer").addEventListener("click", () => fermerPanneau(true));
  /* Recette 4 (défaut 4) : après Autoriser / Refuser, le focus est sur le message de retour, dernier élément du tiroir ; sans cela le Tab suivant
     sortait du tiroir et repartait en début de page. Tab en avant depuis le dernier arrêt du tiroir (ou depuis le message de retour) revient à « Fermer le détail ».
     Ce n'est pas un piège : Maj+Tab et Échap sortent du tiroir comme avant. */
  $("panneau-lat").addEventListener("keydown", (ev) => {
    if (ev.key !== "Tab" || ev.shiftKey || ev.ctrlKey || ev.altKey || ev.metaKey) return;
    const arrets = Array.from($("panneau-lat").querySelectorAll('button, [href], input, select, textarea, [tabindex]')).filter((n) => !n.disabled && n.tabIndex >= 0 && n.getClientRects().length > 0);
    const a = document.activeElement;
    if (!arrets.length || !$("panneau-lat").contains(a)) return;
    const dernier = arrets[arrets.length - 1];
    const apresDernier = a !== dernier && !!(a.compareDocumentPosition(dernier) & Node.DOCUMENT_POSITION_FOLLOWING) === false;
    if (a === dernier || apresDernier) { ev.preventDefault(); arrets[0].focus(); }
  });
  /* Échap ferme le tiroir (focus dedans, sur un personnage ou nulle part en particulier ; jamais pendant un dialogue ; le panneau de convocation garde son propre Échap) */
  document.addEventListener("keydown", (ev) => {
    if (ev.key !== "Escape" || ev.defaultPrevented || dlgOuvert() || $("panneau-lat").hidden) return;
    const a = document.activeElement;
    if (a === document.body || $("panneau-lat").contains(a) || (a && a.classList && (a.classList.contains("pj") || a.classList.contains("attend-item")))) fermerPanneau(true);
  });
}

/* Contrôle console : verifierSuperpositions() mesure les rectangles réels (ordinateur) : page sans défilement, scène dans la fenêtre et qui la remplit,
   aucun recouvrement entre encarts, tiroir, panneau de convocation, légende, scène ; personnages et noms masqués par chaque encart ; pastilles de file sur un nom.
   Ne modifie rien. Renvoie { erreurs, avertissements, infos } ; relancé 0,4 s après chaque redimensionnement. */
function verifierSuperpositions() {
  const err = [], warn = [], info = [], lignes = [], W = window.innerWidth, H = window.innerHeight, de = document.documentElement, TOL = 0.5;
  if (!ordinateur()) { info.push("Largeur " + W + " px : affichage téléphone (liste verticale, défilement normal). Contrôle sans objet."); return { erreurs: err, avertissements: warn, infos: info }; }
  const vis = (e) => !!e && e.getClientRects().length > 0;
  const chev = (a, b) => a.left < b.right - TOL && b.left < a.right - TOL && a.top < b.bottom - TOL && b.top < a.bottom - TOL;
  const nom = (id) => nomAffiche(id);
  if (de.scrollHeight > H + 1 || de.scrollWidth > W + 1) err.push("la page défile (" + de.scrollWidth + " x " + de.scrollHeight + " pour une fenêtre " + W + " x " + H + ")");
  if (getComputedStyle(document.body).overflow !== "hidden" || getComputedStyle(de).overflow !== "hidden") err.push("overflow de html/body n'est pas hidden");
  const sr = $("scene").getBoundingClientRect();
  if (sr.left < -TOL || sr.top < -TOL || sr.right > W + TOL || sr.bottom > H + TOL) err.push("la scène déborde de la fenêtre");
  const remplit = Math.max(sr.width / W, sr.height / H);
  if (remplit < 0.93) err.push("la scène ne remplit pas la fenêtre (" + Math.round(remplit * 100) + " %)");
  info.push("fenêtre " + W + " x " + H + " ; échelle " + st.ech.s + (st.ech.entier ? " (entière)" : " (décimale, fit " + st.ech.fit.toFixed(3) + ")") + " ; scène " + Math.round(sr.width) + " x " + Math.round(sr.height) + " ; remplissage " + Math.round(remplit * 100) + " %");
  const sur = Array.from(document.querySelectorAll(".coin")).filter(vis).map((e) => ({ nom: e.id, e, kind: "coin" }));
  if (vis($("panneau-lat"))) sur.push({ nom: "tiroir d'agent (" + (st.choisi || "?") + ", côté " + $("panneau-lat").getAttribute("data-cote") + ")", e: $("panneau-lat"), kind: "tiroir" });
  const rp = $("reunion-zone").querySelector(".reunion-panel");
  if (vis(rp)) sur.push({ nom: "panneau de convocation", e: rp, kind: "convocation" });
  const pjs = Array.from(document.querySelectorAll(".pj")).filter(vis).map((b) => ({ id: b.dataset.agent, sp: (b.querySelector(".sprite") || b).getBoundingClientRect(), lab: vis(b.querySelector(".lab")) ? b.querySelector(".lab").getBoundingClientRect() : null, num: vis(b.querySelector(".num")) ? b.querySelector(".num").getBoundingClientRect() : null }));
  sur.forEach((o, i) => {
    const r = o.e.getBoundingClientRect(), perso = pjs.filter((p) => chev(r, p.sp)).map((p) => nom(p.id)), noms = pjs.filter((p) => p.lab && chev(r, p.lab)).map((p) => nom(p.id));
    if (r.left < -TOL || r.top < -TOL || r.right > W + TOL || r.bottom > H + TOL) err.push(o.nom + " déborde de la fenêtre");
    for (let j = i + 1; j < sur.length; j++) {
      if (!chev(r, sur[j].e.getBoundingClientRect())) continue;
      const m = o.nom + " chevauche " + sur[j].nom;
      if (o.kind === "tiroir" || sur[j].kind === "tiroir") warn.push(m + " (le tiroir passe par-dessus ; ferme-le pour voir l'encart)"); else err.push(m);
    }
    lignes.push({ element: o.nom, x: Math.round(r.left), y: Math.round(r.top), largeur: Math.round(r.width), hauteur: Math.round(r.height), personnages_masques: perso.join(", ") || "aucun", noms_masques: noms.join(", ") || "aucun" });
    if (o.kind === "coin" && (perso.length || noms.length)) warn.push(o.nom + " masque : " + perso.concat(noms).join(", "));
    if (o.kind === "tiroir" && st.choisi) { const c = pjs.find((p) => p.id === st.choisi); if (c && chev(r, c.sp)) err.push("le tiroir cache le personnage dont il montre le détail (" + nom(st.choisi) + ")"); }
  });
  const bg = $("coin-bg");
  if (vis(rp)) {
    const pr = rp.getBoundingClientRect();
    const bas = reunionADroite() ? $("coin-bd") : bg, nb = reunionADroite() ? "droit" : "gauche";
    if (vis(bas) && chev(pr, bas.getBoundingClientRect())) err.push("le panneau de convocation recouvre le coin bas " + nb);
    if (vis(bas) && bas.getBoundingClientRect().top - pr.bottom < MARGE_ENCART - TOL) err.push("moins de 8 px entre le panneau de convocation et le coin bas " + nb);
    pjs.forEach((q) => { if (q.lab && chev(pr, q.lab)) warn.push("le panneau de convocation masque le nom de " + nom(q.id)); });
    rp.querySelectorAll(".actions .btn").forEach((b) => { if (!vis(b)) return; const br = b.getBoundingClientRect(); if (br.left < pr.left - TOL || br.right > pr.right + TOL || br.top < pr.top - TOL || br.bottom > pr.bottom + TOL || br.bottom > H + TOL) err.push("bouton d'action « " + b.textContent + " » coupé ou hors de la fenêtre"); });
    rp.querySelectorAll(".rp-ligne").forEach((l) => { const i = l.querySelector("input"), t = l.querySelector("span:not(.rp-raison)"); if (i && t && vis(t) && t.getBoundingClientRect().left < i.getBoundingClientRect().right - TOL) err.push("libellé de case à gauche de sa case : " + t.textContent); });
  }
  pjs.forEach((p) => { if (!p.num) return; pjs.forEach((q) => { if (q !== p && q.lab && chev(p.num, q.lab)) err.push("la pastille de file de " + nom(p.id) + " recouvre le nom de " + nom(q.id)); }); });
  const touches = [];
  for (let a = 0; a < pjs.length; a++) for (let b = a + 1; b < pjs.length; b++) if (pjs[a].lab && pjs[b].lab && chev(pjs[a].lab, pjs[b].lab)) touches.push(nom(pjs[a].id) + " / " + nom(pjs[b].id));
  if (touches.length) warn.push(touches.length + " paire(s) de noms qui se chevauchent : " + touches.slice(0, 12).join(" ; "));
  if (window.console) {
    console.group("Contrôle des superpositions (" + W + " x " + H + ")");
    info.forEach((t) => console.info(t));
    if (lignes.length && console.table) console.table(lignes);
    warn.forEach((t) => console.warn("À regarder à l'œil : " + t));
    if (err.length) console.error("ERREURS : " + err.join(" | ")); else console.info("Aucune erreur de superposition mesurée.");
    console.groupEnd();
  }
  return { erreurs: err, avertissements: warn, infos: info };
}
window.verifierSuperpositions = verifierSuperpositions;
function tic() {
  if (st.connexion !== "enligne") return;
  st.bulles.forEach(majDelai);
  // Une demande vient d'expirer : l'état de l'agent dans la file doit le dire comme la bulle (recette D6)
  const exp = demandesEnAttente(st.suivi).filter((d) => limiteDemande(d, Date.now()).etat === "expiree").length;
  if (exp !== st.nbExp) rendre();
  // H-b : le délai « sans nouvelles » se franchit avec le temps, sans événement du suivi : on relit l'état toutes les 15 s
  if (st.ticks % 15 === 0 && st.eq) { const e2 = etatEquipe(st.suivi); if (Object.keys(e2.agents).some((i) => !!e2.agents[i].sansNouvelles !== st.sansNouv.has(i))) rendre(); }
  if (st.choisi && st.aff && st.aff[st.choisi]) $("p-depuis").textContent = texteDepuis(st.aff[st.choisi]);
  ROSTER.forEach((r) => { const l = st.li[r.id]; if (l.det.open && st.aff) l.depuis.textContent = texteDepuis(st.aff[r.id]); });
  if (++st.ticks % 60 === 0) lireUsage();
}

/* Page en ligne : le retour à l'accueil mène à l'accueil local de ce PC ; le pied de page dit d'où viennent les données. */
if (DISTANT) {
  document.querySelectorAll(".lien-accueil").forEach((a) => a.setAttribute("href", SERVEUR_LOCAL + "/"));
  const pied = "Page en ligne : ton navigateur lit le suivi réel directement sur ce PC (serveur 127.0.0.1:4317). Rien n'est envoyé au site qui héberge la page. Aucune donnée de démonstration, aucune analytique, aucun service tiers. Polices Shippori Mincho et Zen Kaku Gothic New (licence OFL).";
  [$("pied-texte"), $("pied-legende")].forEach((n) => { if (n) n.textContent = pied; });
}
creerScene();
creerListe();
document.querySelectorAll(".tableau-carte").forEach((c, i) => creerCarte(c, "tcd" + i));
initMouvement();
initDialogues();
initReunion();
initClavier();
initCoins();
rangerBlocs();
initFenetre();
if (ordinateur()) { ajusterEchelle(); reserverBasGauche(); }
rendre();
if (ordinateur()) setTimeout(verifierSuperpositions, 400);
/* Recette 2 (N2) : « Connexion… » ne dépend plus seulement du premier événement du flux : on lit aussi l'état tout de suite (la première réponse gagne). */
/* Page en ligne sans clé : aucun appel au serveur, le cadre d'appairage s'affiche. */
if (!DISTANT || st.cle) rafraichir().catch((e) => { /* le flux dira « Hors ligne » si le serveur ne répond pas */ if (DISTANT && e && e.statut === 401) cleRefusee(); });
connecter();
setInterval(tic, 1000);
