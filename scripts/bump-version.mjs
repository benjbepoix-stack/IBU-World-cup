// Versionne les fichiers CSS et JavaScript dans index.html pour que les navigateurs
// (Safari sur iPhone notamment) chargent toujours la dernière version publiée.
// La version est une empreinte du contenu : relancer le script sans changement ne modifie rien.
// Usage : node scripts/bump-version.mjs (à lancer avant chaque commit qui touche css/ ou js/).
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const walk = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = [...walk('js').filter(f => f.endsWith('.js')), 'css/styles.css'].sort();
const hash = createHash('sha1');
for (const f of files) hash.update(f).update(readFileSync(f));
const v = hash.digest('hex').slice(0, 8);

// Chaque fichier a sa propre empreinte : après une mise à jour, seuls les fichiers modifiés sont retéléchargés
// (le service worker garde les autres). app.js porte la version globale, lue pour la mise à jour automatique.
const own = f => createHash('sha1').update(readFileSync(f)).digest('hex').slice(0, 8);
const map = { imports: Object.fromEntries(files.filter(f => f.endsWith('.js')).map(f => [`./${f}`, `./${f}?v=${f === 'js/app.js' ? v : own(f)}`])) };
let html = readFileSync('index.html', 'utf8');
html = html.replace(/\s*<script type="importmap">[\s\S]*?<\/script>/, '');
html = html.replace(/href="css\/styles\.css(\?v=[^"]*)?"/, `href="css/styles.css?v=${own('css/styles.css')}"`);
html = html.replace(/<script type="module" src="js\/app\.js(\?v=[^"]*)?"><\/script>/, `<script type="module" src="js/app.js?v=${v}"></script>`);
// Lancement plus rapide : le navigateur télécharge tous les modules d'un coup (au lieu de les découvrir import par import)
// et le SDK Firebase en même temps que l'app, au lieu d'attendre qu'elle ait démarré.
const fbVersion = readFileSync('js/core/backend.js', 'utf8').match(/FIREBASE_VERSION = '([^']+)'/)[1];
const dbURL = (readFileSync('js/config/firebase-config.js', 'utf8').match(/databaseURL:\s*["']([^"']+)["']/) || [])[1];
const preload = [
  '<!-- preload:start (écrit par scripts/bump-version.mjs) -->',
  // La table des versions doit précéder tout chargement de module (préchargements compris), sinon le navigateur l'ignore
  `<script type="importmap">${JSON.stringify(map)}</script>`,
  ...(dbURL && /^https:/.test(dbURL) ? [`<link rel="preconnect" href="${new URL(dbURL).origin}">`] : []),
  '<link rel="preconnect" href="https://securetoken.googleapis.com">',
  ...['app', 'auth', 'database'].map(m => `<link rel="modulepreload" href="https://www.gstatic.com/firebasejs/${fbVersion}/firebase-${m}.js">`),
  ...Object.values(map.imports).map(u => `<link rel="modulepreload" href="${u}">`),
  '<!-- preload:end -->',
].join('\n  ');
html = html.replace(/\s*<!-- preload:start[\s\S]*?<!-- preload:end -->/, '');
html = html.replace(/(\n\s*)(<link rel="stylesheet" href="css\/styles\.css)/, `$1${preload}$1$2`);
writeFileSync('index.html', html);
// Lu par l'application ouverte pour se mettre à jour toute seule (voir checkUpdate dans js/app.js)
writeFileSync('version.json', JSON.stringify({ v }) + '\n');
console.log('Version', v);
