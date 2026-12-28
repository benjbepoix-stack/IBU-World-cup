// Constantes et barèmes par défaut. Tous les barèmes sont modifiables depuis l'administration.

// Saisons : identifiant long « 2026-2027 » (réglage settings.season, affiché dans l'app) et court « 2026-27 »
// (fichiers du robot, archives). SEASON = première saison de l'application, valeur par défaut tant que
// l'administrateur n'a pas ouvert la suivante (Admin › Outils › Saisons).
export const SEASON = '2026-2027';
export const seasonYear = s => parseInt(String(s || SEASON), 10) || 2026;
export const seasonLong = y => `${y}-${y + 1}`;
export const seasonShort = s => { const y = seasonYear(s); return `${y}-${String((y + 1) % 100).padStart(2, '0')}`; };
export const nextSeason = s => seasonLong(seasonYear(s) + 1);
// Saison suivie par le robot selon la date : la nouvelle saison commence le 1er mai (la Coupe du monde finit en mars,
// les courses d'été de ski-roues comptent pour l'hiver qui suit).
export const seasonAt = t => { const d = new Date(t); return seasonLong(d.getUTCMonth() >= 4 ? d.getUTCFullYear() : d.getUTCFullYear() - 1); };

// Pronostics de course : le podium et les bonus (le vainqueur, le top 5 et le meilleur temps de ski
// ne sont plus demandés : la source des résultats ne publie pas les temps de ski).

// Gage du dernier au classement général en fin de saison : chaque joueur propose un gage en
// rejoignant la ligue, l'administrateur arrête le choix final après l'étape du Grand-Bornand.
export const GAGE_OPTIONS = {
  apero: 'Payer l\'apéro',
  photo: 'Photo de profil choisie par le vainqueur pendant un mois',
  fondue: 'Préparer une fondue ou une raclette pour tout le monde',
  other: 'Gage libre',
};
export const gageText = g => !g ? '' : g.choice === 'other' ? String(g.text || '').trim() : (GAGE_OPTIONS[g.choice] || '');

// Étapes pendant lesquelles le mercato reste exceptionnellement ouvert en mode automatique
// (Kontiolahti : l'application a été lancée alors que l'étape était déjà en cours).
// Ne concerne que 2026-27 (les saisons suivantes utilisent l'option « mercato ouvert » de l'étape dans l'admin).
export const MERCATO_OPEN_STAGES = ['2026-27-world-cup-kontiolahti'];

// Équipe complète obligatoire : une équipe qui n'a pas ses 5 hommes et 5 femmes au départ d'une course
// ne marque aucun point Fantasy sur cette course (les gains de pronostics restent acquis).
// Règle décidée par Benjamin le 30/11/2026, appliquée aux courses qui partent à partir du 1er décembre 2026.
export const FULL_TEAM_RULE_FROM = Date.parse('2026-12-01T00:00:00+01:00');

export const FORMATS = {
  sprint:          { label: 'Sprint',              short: 'SP',  relay: false },
  pursuit:         { label: 'Poursuite',           short: 'PU',  relay: false },
  individual:      { label: 'Individuel',          short: 'IN',  relay: false },
  shortIndividual: { label: 'Individuel court',    short: 'IC',  relay: false },
  mass:            { label: 'Mass-start',          short: 'MS',  relay: false },
  relay:           { label: 'Relais',              short: 'RL',  relay: true, legs: 4 },
  mixedRelay:      { label: 'Relais mixte',        short: 'RM',  relay: true, mixed: true, legs: 4 },
  singleMixed:     { label: 'Relais mixte simple', short: 'RMS', relay: true, mixed: true, legs: 2 },
};

export const GENDERS = { M: 'Hommes', F: 'Femmes', X: 'Mixte' };

export const STATUSES = { OK: 'Classé', DNF: 'Abandon', DNS: 'Non partant', DSQ: 'Disqualifié', LAP: 'Doublé' };

// Barème IBU Coupe du monde (1er à 40e), utilisé par défaut comme base du classement final.
export const IBU_POINTS = [90, 75, 60, 50, 45, 40, 36, 34, 32, 31, 30, 29, 28, 27, 26, 25, 24, 23, 22, 21,
  20, 19, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1];

export const DEFAULT_SETTINGS = {
  leagueName: 'Ligue Fantasy Biathlon',
  season: SEASON,
  initialBudget: 100,           // millions
  maxMen: 5,
  maxWomen: 5,
  mercatoMode: 'auto',          // auto | open | closed | periods
  mercatoBufferHours: 12,       // en mode auto : fermeture prolongée après la dernière course d'une étape
  maxTransfers: 3,              // biathlètes de l'équipe de l'étape précédente remplaçables par mercato (revenir en arrière ne compte pas), 0 = illimité ; libres pendant une ouverture exceptionnelle
  generalPredictionWeight: 10,  // classement général = points Fantasy + gains pronostics (M) × ce coefficient
  priceAutoEnabled: true,
  priceAutoFactor: 0.08,        // variation relative par tranche de 100 points d'écart à la moyenne (équilibrage du 29/11 : 0,1 → 0,08)
  priceAutoMaxPct: 10,          // variation maximale par course (%) (15 → 10)
  priceMin: 2,
  priceSurgeRank: 3,            // bond de forme (04/12/2026) : déclenché par un podium
  priceSurgeFactor: 0.24,       // valeur visée = points Fantasy de la course × 0,24 M (plafonnée au prix max)
  priceSurgePull: 0.5,          // part du chemin vers la valeur visée faite d'un coup
  priceSurgeKeepRank: 15,       // le bonus de forme reste entier tant que le biathlète finit dans ce top
  priceSurgeFade: 0.25,         // sinon il perd 25 % par course
  priceMax: 26,                 // (30 → 26) : la meilleure équipe devient abordable vers les Mondiaux, pas avant
  championshipCoef: 1.5,        // Championnats du monde : points Fantasy multipliés
  championshipPredCoef: 2,      // Championnats du monde : gains de pronostics multipliés
  summerBonusFirst: 3, summerBonusStep: 0.25, summerBonusMin: 0.5,   // Mode été : bonus de budget pour l'hiver suivant (1er, en moins par place, minimum)
  hostNationCoef: 1.5,          // Nation à domicile : sur chaque étape, points Fantasy des biathlètes du pays hôte multipliés (hors Grand-Bornand, où les Français valent homeStageCoef)
  homeStageCoef: 2,             // Étape à domicile (Le Grand-Bornand) : points Fantasy des biathlètes français multipliés
  finalePredCoef: 2,            // Finale de saison (Holmenkollen) : gains de pronostics multipliés
  gageFinal: '',                // gage du dernier, arrêté par l'administrateur après le Grand-Bornand
};

export const DEFAULT_SCORING = {
  rankPoints: IBU_POINTS,
  relayRankPoints: [60, 50, 42, 36, 30, 26, 22, 18, 15, 12, 10, 8, 6, 4, 2, 1],
  bonusWin: 20,          // palier le plus haut atteint uniquement (non cumulatif)
  bonusPodium: 10,
  bonusTop10: 5,
  bonusTop20: 2,
  bonusClean: 8,         // 0 faute au tir
  penaltyMiss: -2,       // par faute
  bonusBestSki: 8,       // meilleur temps de ski
  bonusBestShooter: 5,   // meilleur tireur
  bonusWinClean: 10,     // performance exceptionnelle : victoire sans faute
  bonusSkiAndShoot: 10,  // performance exceptionnelle : meilleur skieur ET meilleur tireur
  bonusPursuitGain: 10,  // performance exceptionnelle : remontée en poursuite
  pursuitGainThreshold: 10,
  penaltyDNF: -5,
  penaltyDNS: 0,
  relayBonusClean: 6,    // relais sans tour de pénalité
  relayPenaltyLoop: -3,  // par tour de pénalité de l'équipe
  relayPenaltySpare: -1, // par balle de pioche de l'équipe
  globeExact: 150,       // Gros globe (top 10, fin de saison) : place exacte au général (50 → 150)
  globePresence: 40,     // dans le top 10 mais mal placé (20 → 40)
  globePerfect: 300,     // top 3 exact (par classement) (100 → 300)
  worldsMedalExact: 30,  // Mondiaux : nation à la bonne place du tableau des médailles (top 3)
  worldsMedalPresence: 10, // Mondiaux : nation dans le top 3 du tableau mais mal placée
  stageWinnerCoef: 2,    // Stage winner : points du biathlète choisi multipliés sur l'étape
  minigameHit: 1,       // Tir du jour : points par cible touchée (depuis TIR_PER_HIT_FROM)
  minigameBonus: 2,     // Tir du jour : bonus pour un 5/5 (5 × 1 + 2 = 7 pts)
  minigameWin: 5,       // Tir du jour, ancien barème (avant TIR_PER_HIT_FROM) : points pour un 5/5, rien sinon
  minigameRecord: 200,  // Tir du jour : meilleur chrono de la saison sur un 5/5, attribué en fin de saison
  quizRight: 4,         // Quiz de Noël (un quiz, du 25/12 au 01/01) : points par bonne réponse (10 × 4 + bonus 10 = 50 pts max)
  quizPerfect: 10,      // Quiz de Noël : bonus pour 10 bonnes réponses sur 10
  coef: { sprint: 1, pursuit: 1, individual: 1.1, shortIndividual: 1, mass: 1.1, relay: 0.6, mixedRelay: 0.6, singleMixed: 0.7 },
};

// Gains de budget (en millions) pour les bons pronostics.
export const DEFAULT_REWARDS = {
  podiumExact: 1,
  podiumPresence: 0.4,
  perfectPodium: 2,
  bestShooter: 1.5,
  winnerMisses: 1,
  frenchTop10: 1,
  bestComeback: 2,     // poursuite : plus grosse remontée
  coupDeCoeur: 2,      // coup de cœur (hors 15 plus chers) dans le top 10
  worstShooter: 2.5,   // prono du perdant : le biathlète qui fait le plus de fautes au tir
  yeLeader: 2,         // Pronos de fin d'année : leader du général après Antholz (par sexe)
  yeFirstFr: 3,        // premier Français vainqueur d'une course individuelle en 2027
  yePodiums: 3,        // nombre exact de podiums français en janvier
  yePodiumsNear: 1,    // à un podium près
  yeNation: 2,         // nation qui gagne le plus de courses en janvier
  yePlayer: 2,         // joueur en tête du Petit Globe fin janvier
  quizBudget: 0.5,     // (10 × 0,5 = 5 M max) Quiz de Noël : budget gagné par bonne réponse (s'ajoute au budget, pas au classement des pronos)
};
export const COUP_DE_COEUR_EXCLUDED = 15;   // les 15 biathlètes les plus chers (par sexe) ne peuvent pas être « coup de cœur »
export const COUP_DE_COEUR_TOP_PERF = 10;   // ni les 10 qui ont marqué le plus de points Fantasy cette saison
// Revérifié au départ de la course : s'il est entré dans ces listes entre-temps, le choix reste mais ne rapporte rien.
// Appliqué aux courses qui partent à partir du 1er décembre 2026 (décision de Benjamin du 01/12/2026).
export const COUP_DE_COEUR_RECHECK_FROM = Date.parse('2026-12-01T00:00:00+01:00');
// Pronostic « meilleur tireur » : tous les biathlètes ex-aequo au plus petit nombre de fautes sont vainqueurs
// (ex. plusieurs 0 faute : chacun fait gagner le prono). Décision de Benjamin du 04/12/2026, courses à partir de cette date.
// Le bonus Fantasy « Meilleur tireur » reste attribué à un seul biathlète (le mieux classé des ex-aequo).
export const BEST_SHOOTER_TIES_FROM = Date.parse('2026-12-04T00:00:00+01:00');
// Prono du perdant (demandé par Benjamin le 08/12/2026) : deviner le biathlète qui fait le plus de fautes au tir
// (parmi les classés). Tous les ex-aequo au plus grand nombre de fautes font gagner le prono. Pas en relais.
// Ouvert pour les étapes après le Grand-Bornand (courses à partir du 21/12/2026, soit Pokljuka et la suite).
export const LOSER_PREDICTION_FROM = Date.parse('2026-12-21T00:00:00+01:00');
export const loserPredictionOpen = race => !!race && (race.start || 0) >= LOSER_PREDICTION_FROM && !FORMATS[race.format]?.relay;

// Événements spéciaux de la saison (choisis par Benjamin le 01/12/2026).
// Ils ne s'appliquent qu'à partir de cette date : aucun score passé ne change.
// Relais : moitié des points sur le résultat de l'équipe, moitié sur le relais de chacun (temps de son relais + son tir), dès Hochfilzen
export const RELAY_LEGS_FROM = Date.parse('2026-12-06T00:00:00+01:00');
export const SEASON_EVENTS_FROM = Date.parse('2026-12-02T00:00:00+01:00');
// Nation à domicile (choisie par Benjamin le 07/12/2026) : à partir de cette date, sur chaque étape
// les biathlètes du pays organisateur rapportent hostNationCoef fois leurs points Fantasy (scores passés inchangés).
export const HOST_NATION_FROM = Date.parse('2026-12-08T00:00:00+01:00');
export const HOME_NATION = 'FRA';            // étape à domicile = étape organisée en France (Le Grand-Bornand cette saison)
// Tir du jour : depuis cette journée (demandé par Benjamin le 28/12/2026), chaque cible touchée rapporte des points,
// avec un bonus pour un 5/5. Les tirs des jours précédents gardent l'ancien barème (5/5 ou rien).
export const TIR_PER_HIT_FROM = '2026-12-28';
export const TIR_NOTE_UNTIL = '2027-01-04';   // note « Les points changent » sur la page du tir, jusqu'à cette journée comprise
// Tir du jour « spécial » : cibles plus petites, points doublés.
// Dates fixes, plus le 1er jour de course du Grand-Bornand et des Mondiaux et le dernier jour de la finale.
export const TIR_SPECIAL_FIXED = { '12-25': 'Noël', '01-01': 'Nouvel An' };   // mois-jour, chaque année
export const TIR_SPECIAL_COEF = 2;           // points du tir du jour multipliés
export const TIR_SPECIAL_SCALE = 0.75;       // taille des cibles (et de la zone de touche)

export const SCORING_LABELS = {
  bonusWin: 'Bonus victoire', bonusPodium: 'Bonus podium (2e-3e)', bonusTop10: 'Bonus top 10', bonusTop20: 'Bonus top 20',
  bonusClean: 'Bonus 0 faute', penaltyMiss: 'Pénalité par faute', bonusBestSki: 'Meilleur temps de ski',
  bonusBestShooter: 'Meilleur tireur', bonusWinClean: 'Exceptionnel : victoire sans faute',
  bonusSkiAndShoot: 'Exceptionnel : meilleur skieur + tireur', bonusPursuitGain: 'Exceptionnel : remontée en poursuite',
  pursuitGainThreshold: 'Places gagnées requises (poursuite)', penaltyDNF: 'Abandon / disqualification', penaltyDNS: 'Non partant',
  relayBonusClean: 'Relais : 0 tour de pénalité', relayPenaltyLoop: 'Relais : par tour de pénalité', relayPenaltySpare: 'Relais : par balle de pioche',
  globeExact: 'Globes : place exacte au général (pts)', globePresence: 'Globes : dans le top 10 mais mal placé (pts)', globePerfect: 'Globes : top 3 exact (pts)',
  worldsMedalExact: 'Mondiaux : nation bien placée au tableau des médailles (pts)', worldsMedalPresence: 'Mondiaux : nation dans le top 3 mais mal placée (pts)',
  stageWinnerCoef: 'Stage winner : coefficient des points',
  minigameHit: 'Tir du jour : points par cible touchée',
  minigameBonus: 'Tir du jour : bonus 5/5 (pts)',
  minigameWin: 'Tir du jour : points pour 5/5 avant le 28/12/2026 (ancien barème)',
  minigameRecord: 'Tir du jour : record de la saison (meilleur chrono)',
  quizRight: 'Quiz de Noël : points par bonne réponse',
  quizPerfect: 'Quiz de Noël : bonus 10/10 (pts)',
};

export const REWARD_LABELS = {
  podiumExact: 'Podium : place exacte (par athlète)', podiumPresence: 'Podium : présent mais mal placé',
  perfectPodium: 'Bonus podium parfait', bestShooter: 'Meilleur tireur', winnerMisses: 'Fautes du vainqueur exactes',
  frenchTop10: 'Nombre de Français dans le top 10',
  bestComeback: 'Poursuite : plus grosse remontée', coupDeCoeur: 'Coup de cœur dans le top 10',
  worstShooter: 'Prono du perdant (le plus de fautes au tir)',
  yeLeader: 'Fin d\'année : leader du général après Antholz (par sexe)', yeFirstFr: 'Fin d\'année : premier Français vainqueur en 2027',
  yePodiums: 'Fin d\'année : podiums français en janvier (exact)', yePodiumsNear: 'Fin d\'année : podiums français à 1 près',
  yeNation: 'Fin d\'année : nation qui gagne le plus en janvier', yePlayer: 'Fin d\'année : en tête du Petit Globe fin janvier',
  quizBudget: 'Quiz de Noël : budget par bonne réponse',
};

export const NATIONS = {
  FRA: 'France', NOR: 'Norvège', GER: 'Allemagne', SWE: 'Suède', ITA: 'Italie', AUT: 'Autriche', SUI: 'Suisse',
  FIN: 'Finlande', USA: 'États-Unis', CAN: 'Canada', CZE: 'Tchéquie', SVK: 'Slovaquie', SLO: 'Slovénie',
  POL: 'Pologne', UKR: 'Ukraine', EST: 'Estonie', LAT: 'Lettonie', LTU: 'Lituanie', BEL: 'Belgique', BUL: 'Bulgarie',
  KAZ: 'Kazakhstan', JPN: 'Japon', CHN: 'Chine', KOR: 'Corée du Sud', ROU: 'Roumanie', GBR: 'Grande-Bretagne',
  MDA: 'Moldavie', CRO: 'Croatie', NED: 'Pays-Bas', AUS: 'Australie', SRB: 'Serbie', BLR: 'Biélorussie', RUS: 'Russie',
};

const ISO2 = {
  FRA: 'FR', NOR: 'NO', GER: 'DE', SWE: 'SE', ITA: 'IT', AUT: 'AT', SUI: 'CH', FIN: 'FI', USA: 'US', CAN: 'CA', CZE: 'CZ',
  SVK: 'SK', SLO: 'SI', POL: 'PL', UKR: 'UA', EST: 'EE', LAT: 'LV', LTU: 'LT', BEL: 'BE', BUL: 'BG', KAZ: 'KZ', JPN: 'JP',
  CHN: 'CN', KOR: 'KR', ROU: 'RO', GBR: 'GB', MDA: 'MD', CRO: 'HR', NED: 'NL', AUS: 'AU', SRB: 'RS', BLR: 'BY', RUS: 'RU',
};

export function flagEmoji(code) {
  const iso = ISO2[code];
  if (!iso) return '🏳️';
  return String.fromCodePoint(...[...iso].map(c => 0x1F1E6 + c.charCodeAt(0) - 65));
}
