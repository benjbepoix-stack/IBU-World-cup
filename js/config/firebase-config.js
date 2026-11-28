/*
 * Configuration Firebase
 * ----------------------
 * Remplacez les valeurs ci-dessous par celles de votre projet Firebase
 * (Console Firebase > Paramètres du projet > Vos applications > Application Web).
 *
 * Tant que ces valeurs ne sont pas renseignées, l'application fonctionne en
 * « mode local » : les données sont enregistrées uniquement dans ce navigateur,
 * ce qui permet de tester toutes les fonctionnalités avant la mise en ligne.
 *
 * Ces clés ne sont pas secrètes : la sécurité repose sur les règles de la base
 * (fichier database.rules.json).
 */
export const firebaseConfig = {
  apiKey: "VOTRE_API_KEY",
  authDomain: "votre-projet.firebaseapp.com",
  databaseURL: "https://votre-projet-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "votre-projet",
  storageBucket: "votre-projet.appspot.com",
  messagingSenderId: "000000000000",
  appId: "1:000000000000:web:0000000000000000",
};
