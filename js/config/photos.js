/*
 * Photographies (facultatif)
 * --------------------------
 * Sans photo pour un format de course, l'application affiche un emblème dessiné (ui.js, raceImg).
 * Pour afficher de vraies photos, déposez vos images (dont vous avez les droits) dans assets/photos/
 * et indiquez leur chemin ci-dessous, ou une adresse https://.
 * Format conseillé : JPEG ou WebP, environ 1600 px de large pour "hero", 800 px pour les autres.
 */
export const PHOTOS = {
  hero: 'assets/photos/grand-bornand-1920.webp',  // stade du Grand-Bornand (photo fournie par l'organisateur de la ligue)
  heroMobile: 'assets/photos/grand-bornand-portrait.webp',
  // Une photo par onglet (fournies par l'organisateur de la ligue) et le cadrage par défaut (horizontal % vertical %).
  // L'administrateur peut recadrer chaque photo dans Administration › Contenu › Photos des onglets (sauf l'accueil).
  // Photos d'étape (accueil + pop-up, par stade) : Administration › Contenu › Photos des étapes ; elles remplacent
  // la photo de l'accueil et de la pop-up pendant la semaine de l'étape.
  tabs: {
    accueil:    { src: 'assets/photos/grand-bornand-portrait.webp', pos: '42% 50%', label: 'Accueil' },
    aujourdhui: { src: 'assets/photos/grand-bornand-1920.webp', pos: '50% 40%', label: 'Pop-up · 1re page' },
    equipe:     { src: 'assets/photos/tab-equipe.webp',     pos: '50% 30%', label: 'Équipe' },
    mercato:    { src: 'assets/photos/tab-mercato.webp',    pos: '50% 38%', label: 'Mercato' },
    pronostics: { src: 'assets/photos/tab-pronostics.webp', pos: '50% 42%', label: 'Pronos' },
    calendrier: { src: 'assets/photos/tab-calendrier.webp', pos: '50% 22%', label: 'Calendrier' },
    resultats:  { src: 'assets/photos/tab-resultats.webp',  pos: '50% 50%', label: 'Résultats' },
    classement: { src: 'assets/photos/tab-classement.webp', pos: '50% 55%', label: 'Classement' },
    discussion: { src: 'assets/photos/grand-bornand-1920.webp', pos: '50% 60%', label: 'Discussion' },
    trophees:   { src: 'assets/photos/tab-equipe.webp',     pos: '50% 30%', label: 'Trophées' },
    admin:      { src: 'assets/photos/grand-bornand-1920.webp', pos: '50% 40%', label: 'Administration' },
    // Page de connexion : visible avant de se connecter, donc enregistrée dans public/loginPhoto (lisible par tous)
    connexion:  { src: 'assets/photos/grand-bornand-portrait.webp', pos: '42% 50%', label: 'Connexion' },
  },
  sprint: '',
  pursuit: '',
  individual: '',
  shortIndividual: '',
  mass: '',
  relay: '',
  mixedRelay: '',
  singleMixed: '',
};
