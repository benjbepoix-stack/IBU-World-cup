/*
 * Photographies (facultatif)
 * --------------------------
 * Par défaut, l'application utilise des illustrations hivernales originales (assets/illustrations).
 * Pour afficher de vraies photos, déposez vos images (dont vous avez les droits) dans assets/photos/
 * et indiquez leur chemin ci-dessous, ou une adresse https://.
 * Format conseillé : JPEG ou WebP, environ 1600 px de large pour "hero", 800 px pour les autres.
 */
export const PHOTOS = {
  hero: 'assets/photos/grand-bornand-1920.webp',  // stade du Grand-Bornand (photo fournie par l'organisateur de la ligue)
  heroMobile: 'assets/photos/grand-bornand-portrait.webp',
  // Une photo par onglet (fournies par l'organisateur de la ligue) et le cadrage sur téléphone.
  tabs: {
    equipe:     { src: 'assets/photos/tab-equipe.webp',     pos: 'center 30%' },
    mercato:    { src: 'assets/photos/tab-mercato.webp',    pos: 'center 38%' },
    pronostics: { src: 'assets/photos/tab-pronostics.webp', pos: 'center 42%' },
    calendrier: { src: 'assets/photos/tab-calendrier.webp', pos: 'center 22%' },
    resultats:  { src: 'assets/photos/tab-resultats.webp',  pos: 'center 22%' },
    classement: { src: 'assets/photos/tab-classement.webp', pos: 'center 55%' },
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
