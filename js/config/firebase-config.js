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
  apiKey: "AIzaSyCud4oP15zFjrHlo1HSaBv6ZxtlpXsJWxY",
  authDomain: "mon-petit-biathlon-3639a.firebaseapp.com",
  databaseURL: "https://mon-petit-biathlon-3639a-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "mon-petit-biathlon-3639a",
  storageBucket: "mon-petit-biathlon-3639a.firebasestorage.app",
  messagingSenderId: "463382341421",
  appId: "1:463382341421:web:894bcef1e98c563d9795a4",
};

// Notifications push : clé publique « Certificats Web Push » (console Firebase › Paramètres du projet ›
// Cloud Messaging › Configuration Web). Elle n'est pas secrète. Vide : les notifications restent désactivées.
export const vapidKey = "BIqWH3_YiK0yNSreKCpVL2roTeIx9gtOLwJIWmTtBJ0qHQJL472-jT3zKoOKghwxibw78uAkqCZyMGZdQfi88mk";
