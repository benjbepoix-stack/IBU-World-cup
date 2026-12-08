// Versionne les fichiers CSS et JavaScript dans index.html pour que les navigateurs
// (Safari sur iPhone notamment) chargent toujours la dernière version publiée.
// La version est une empreinte du contenu : relancer le script sans changement ne modifie rien.
// Usage : node scripts/bump-version.mjs (à lancer avant chaque commit qui touche css/ ou js/).
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const walk = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = [...walk('js').filter(f => f.endsWith('.js')), 'css/styles.css', 'css/maison.css'].sort();
const hash = createHash('sha1');
for (const f of files) hash.update(f).update(readFileSync(f));
const v = hash.digest('hex').slice(0, 8);

const map = { imports: Object.fromEntries(files.filter(f => f.endsWith('.js')).map(f => [`./${f}`, `./${f}?v=${v}`])) };
let html = readFileSync('index.html', 'utf8');
html = html.replace(/\s*<script type="importmap">[\s\S]*?<\/script>/, '');
html = html.replace(/href="css\/styles\.css(\?v=[^"]*)?"/, `href="css/styles.css?v=${v}"`);
html = html.replace(/href="css\/maison\.css(\?v=[^"]*)?"/, `href="css/maison.css?v=${v}"`);
html = html.replace(/<script type="module" src="js\/app\.js(\?v=[^"]*)?"><\/script>/,
  `<script type="importmap">${JSON.stringify(map)}</script>\n  <script type="module" src="js/app.js?v=${v}"></script>`);
writeFileSync('index.html', html);
// Lu par l'application ouverte pour se mettre à jour toute seule (voir checkUpdate dans js/app.js)
writeFileSync('version.json', JSON.stringify({ v }) + '\n');
console.log('Version', v);
