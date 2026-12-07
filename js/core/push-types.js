// Notifications push : les 10 types proposés aux joueurs (partagé par l'application et le robot d'envoi).
// Chaque joueur peut couper chaque type dans Mon profil › Notifications (push/{uid}/prefs/{id} = false).

export const PUSH_GROUPS = [
  { id: 'before', label: 'Avant les courses' },
  { id: 'after', label: 'Résultats et classement' },
  { id: 'game', label: 'Jeu et ligue' },
];

export const PUSH_TYPES = [
  { id: 'prono', group: 'before', emoji: '⏱', tone: 'red', label: 'Prono à faire', sub: '2 h avant le départ, si ton prono est vide' },
  { id: 'stageWinners', group: 'before', emoji: '⭐', tone: 'amber', label: 'Stage winners à choisir', sub: 'La veille de l\'étape, s\'ils manquent' },
  { id: 'team', group: 'before', emoji: '👥', tone: 'amber', label: 'Équipe incomplète', sub: 'La veille de l\'étape, s\'il te manque un biathlète' },
  { id: 'forfait', group: 'before', emoji: '🚑', tone: 'red', label: 'Forfait dans ton équipe', sub: 'Un de tes biathlètes absent de la liste de départ' },
  { id: 'mercato', group: 'before', emoji: '⇄', tone: 'blue', label: 'Mercato', sub: 'À l\'ouverture, et 3 h avant la fermeture' },
  { id: 'results', group: 'after', emoji: '🏁', tone: 'green', label: 'Résultats d\'une course', sub: 'Tes points dès que la course est publiée' },
  { id: 'recap', group: 'after', emoji: '📊', tone: 'green', label: 'Bilan de l\'étape', sub: 'Ton rang dans la ligue et ta progression' },
  { id: 'overtaken', group: 'after', emoji: '😬', tone: 'red', label: 'Quelqu\'un te double', sub: 'Quand un joueur passe devant toi' },
  { id: 'tir', group: 'game', emoji: '🎯', tone: 'navy', label: 'Tir du jour', sub: 'Le matin, quand le tir est disponible' },
  { id: 'chat', group: 'game', emoji: '💬', tone: 'blue', label: 'Discussion', sub: 'Chaque nouveau message des autres joueurs' },
  { id: 'events', group: 'game', emoji: '🎉', tone: 'amber', label: 'Événements spéciaux', sub: 'Une semaine avant (Grand-Bornand, Mondiaux…)' },
];

// Tout est activé par défaut ; tirMode : 'daily' (chaque matin) ou 'special' (jours de tir spécial seulement)
export const DEFAULT_PREFS = { ...Object.fromEntries(PUSH_TYPES.map(t => [t.id, true])), tirMode: 'daily' };
