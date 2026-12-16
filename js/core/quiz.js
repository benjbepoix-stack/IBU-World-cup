// Quiz de Noël : un seul quiz pendant la trêve, à faire entre le 25 décembre et le 1er janvier (heure de Paris).
// Demandé par Benjamin le 16/12/2026 : il rapporte des points Fantasy et du budget pour le mercato.
// Anti-triche (ses règles) : lancer le quiz compte comme la tentative du jour, le quitter l'annule (0 bonne réponse),
// réponses à choix multiple seulement, temps de réponse court.
// Fonctions pures : la fenêtre, la banque de questions de culture biathlon et le tirage des questions.

export const QUIZ_QUESTIONS = 10;         // questions du quiz (un seul quiz pour toute la trêve)
export const QUIZ_SECONDS = 10;           // temps pour répondre à chaque question
export const QUIZ_FROM = '2026-12-25';    // premier quiz : aucun score passé ne change

// Journée du quiz : date du jour à Paris (le quiz du jour s'ouvre à minuit).
export const quizDay = t => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t));
// Du 25 au 31 décembre, puis le 1er janvier
export const isQuizDay = day => !!day && day >= QUIZ_FROM && (day.slice(5) >= '12-25' || day.slice(5) === '01-01');
// Clé du quiz d'une trêve : l'année du 25 décembre (« 2026 » pour la trêve 2026-2027)
export const quizKey = day => String(Number(day.slice(0, 4)) - (day.slice(5, 7) === '01' ? 1 : 0));
// Rang du jour dans la trêve (0 = 25 décembre … 7 = 1er janvier)
export function quizIndex(day) {
  if (!isQuizDay(day)) return -1;
  const y = Number(day.slice(0, 4)) - (day.slice(5) === '01-01' ? 1 : 0);
  return Math.round((Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10)) - Date.UTC(y, 11, 25)) / 86400e3);
}
// Les 8 journées du quiz de la trêve qui contient (ou qui suit) ce jour
export function quizDays(day) {
  const y = Number(day.slice(0, 4)) - (day.slice(5, 7) === '01' ? 1 : 0);
  return Array.from({ length: 8 }, (_, i) => new Date(Date.UTC(y, 11, 25 + i)).toISOString().slice(0, 10));
}

// Hasard reproductible (même tirage pour une graine donnée)
export function seeded(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}
export function shuffled(list, seed) {
  const rnd = seeded(seed), a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// Culture biathlon : la bonne réponse est toujours la première (les choix sont mélangés à l'affichage).
export const QUIZ_BANK = [
  { id: 'g01', q: 'À quelle distance se trouvent les cibles au pas de tir ?', a: ['50 m', '25 m', '75 m', '100 m'] },
  { id: 'g02', q: 'Combien de cibles faut-il blanchir à chaque tir ?', a: ['5', '4', '6', '10'] },
  { id: 'g03', q: 'Quelle est la longueur d\'un tour de pénalité ?', a: ['150 m', '100 m', '200 m', '250 m'] },
  { id: 'g04', q: 'À l\'individuel, que coûte chaque cible manquée ?', a: ['1 minute de pénalité', 'Un tour de 150 m', '30 secondes', '2 minutes'] },
  { id: 'g05', q: 'Quelle est la distance de l\'individuel hommes ?', a: ['20 km', '15 km', '12,5 km', '25 km'] },
  { id: 'g06', q: 'Quelle est la distance du sprint femmes ?', a: ['7,5 km', '10 km', '6 km', '12,5 km'] },
  { id: 'g07', q: 'Combien de biathlètes prennent le départ d\'une mass-start de Coupe du monde ?', a: ['30', '40', '50', '60'] },
  { id: 'g08', q: 'Quel est le diamètre de la cible au tir couché ?', a: ['45 mm', '115 mm', '30 mm', '80 mm'] },
  { id: 'g09', q: 'Quel est le diamètre de la cible au tir debout ?', a: ['115 mm', '45 mm', '150 mm', '90 mm'] },
  { id: 'g10', q: 'Combien de tirs compte un sprint ?', a: ['2', '3', '4', '1'] },
  { id: 'g11', q: 'Combien de tirs compte une poursuite ?', a: ['4', '2', '3', '5'] },
  { id: 'g12', q: 'En relais, combien de balles de pioche a-t-on à chaque tir ?', a: ['3', '2', '5', 'Aucune'] },
  { id: 'g13', q: 'Quel est le calibre des carabines de biathlon ?', a: ['22 Long Rifle', '9 mm', '7,62 mm', '12 mm'] },
  { id: 'g14', q: 'Quel est le poids minimum d\'une carabine de biathlon ?', a: ['3,5 kg', '2 kg', '5 kg', '1,5 kg'] },
  { id: 'g15', q: 'Combien de gros globes de cristal Martin Fourcade a-t-il gagnés ?', a: ['7', '5', '6', '8'] },
  { id: 'g16', q: 'Combien de titres olympiques Martin Fourcade a-t-il remportés ?', a: ['5', '3', '4', '7'] },
  { id: 'g17', q: 'Combien de titres olympiques Ole Einar Bjørndalen a-t-il remportés ?', a: ['8', '6', '10', '5'] },
  { id: 'g18', q: 'Combien de gros globes Raphaël Poirée a-t-il gagnés ?', a: ['4', '2', '3', '6'] },
  { id: 'g19', q: 'De quel pays vient Magdalena Neuner ?', a: ['Allemagne', 'Autriche', 'Suisse', 'Norvège'] },
  { id: 'g20', q: 'Quelle station française accueille la Coupe du monde de biathlon ?', a: ['Le Grand-Bornand', 'Les Saisies', 'Chamonix', 'Bessans'] },
  { id: 'g21', q: 'Où se sont disputées les épreuves de biathlon des JO 2026 ?', a: ['Antholz-Anterselva', 'Cortina d\'Ampezzo', 'Livigno', 'Bormio'] },
  { id: 'g22', q: 'Quelle saison Julia Simon a-t-elle remporté le gros globe ?', a: ['2022-2023', '2020-2021', '2021-2022', '2023-2024'] },
  { id: 'g23', q: 'Quelle saison Quentin Fillon Maillet a-t-il remporté le gros globe ?', a: ['2021-2022', '2019-2020', '2022-2023', '2018-2019'] },
  { id: 'g24', q: 'Quel titre olympique Justine Braisaz-Bouchet a-t-elle gagné à Pékin en 2022 ?', a: ['La mass-start', 'Le sprint', 'L\'individuel', 'La poursuite'] },
  { id: 'g25', q: 'Dans quelle ville se court traditionnellement la finale de la Coupe du monde ?', a: ['Oslo (Holmenkollen)', 'Östersund', 'Ruhpolding', 'Hochfilzen'] },
  { id: 'g26', q: 'Comment se compose une équipe de relais mixte ?', a: ['2 hommes et 2 femmes', '3 hommes et 1 femme', '1 homme et 1 femme', '2 hommes et 1 femme'] },
  { id: 'g27', q: 'Comment se compose une équipe de relais mixte simple ?', a: ['1 homme et 1 femme', '2 hommes et 2 femmes', '1 homme et 2 femmes', '2 femmes'] },
  { id: 'g28', q: 'Dans quel ordre se suivent les tirs de l\'individuel ?', a: ['Couché, debout, couché, debout', 'Couché, couché, debout, debout', 'Debout, couché, debout, couché', 'Debout, debout, couché, couché'] },
  { id: 'g29', q: 'Dans quel ordre se suivent les tirs d\'une mass-start ?', a: ['Couché, couché, debout, debout', 'Couché, debout, couché, debout', 'Debout, debout, couché, couché', 'Debout, couché, debout, couché'] },
  { id: 'g30', q: 'Qu\'est-ce qui décide de l\'ordre de départ d\'une poursuite ?', a: ['Les écarts du sprint', 'Le classement général', 'Un tirage au sort', 'Le classement de l\'individuel'] },
  { id: 'g31', q: 'De quelle couleur est le dossard du leader du classement général ?', a: ['Jaune', 'Rouge', 'Bleu', 'Vert'] },
  { id: 'g32', q: 'Que signale le dossard rouge ?', a: ['Le leader d\'une discipline', 'Le leader du général', 'Le plus jeune', 'Le champion du monde'] },
  { id: 'g33', q: 'Quel Français a été sacré champion olympique du sprint à Vancouver en 2010 ?', a: ['Vincent Jay', 'Martin Fourcade', 'Simon Fourcade', 'Vincent Defrasne'] },
  { id: 'g34', q: 'Où se sont déroulées les épreuves de biathlon des JO d\'Albertville en 1992 ?', a: ['Les Saisies', 'Le Grand-Bornand', 'Courchevel', 'Val d\'Isère'] },
  { id: 'g35', q: 'Que coûte chaque cible manquée à l\'individuel court ?', a: ['45 secondes', '1 minute', '30 secondes', 'Un tour de 150 m'] },
  { id: 'g36', q: 'Quelle est la distance de la poursuite hommes ?', a: ['12,5 km', '10 km', '15 km', '20 km'] },
  { id: 'g37', q: 'Quelle est la distance de la mass-start hommes ?', a: ['15 km', '12,5 km', '20 km', '10 km'] },
  { id: 'g38', q: 'De quel pays vient Dorothea Wierer ?', a: ['Italie', 'Autriche', 'Allemagne', 'Suisse'] },
  { id: 'g39', q: 'De quel pays vient Kaisa Mäkäräinen ?', a: ['Finlande', 'Suède', 'Norvège', 'Estonie'] },
  { id: 'g40', q: 'Combien de relayeurs compte une équipe de relais classique ?', a: ['4', '3', '5', '2'] },
  { id: 'g41', q: 'Combien de tirs fait chaque relayeur pendant son relais ?', a: ['2', '1', '3', '4'] },
  { id: 'g42', q: 'Quel titre la France a-t-elle gagné aux JO de Pyeongchang 2018 avec Anaïs Bescond, Marie Dorin-Habert, Simon Desthieux et Martin Fourcade ?', a: ['Le relais mixte', 'Le relais hommes', 'Le relais femmes', 'Le relais mixte simple'] },
];
export const bankQuestion = id => QUIZ_BANK.find(x => x.id === id) || null;
