// Pictos « trait fin » : dessinés au trait (2,2 px), une couleur d'accent par picto,
// posés dans une pastille discrète. Encre = couleur du texte, accent = variable --acc (voir styles.css, .pk).
const A = 'class="a"', AF = 'class="af"', I = 'class="i"', IF = 'class="if"';
const G = {
  tir: () => `<rect x="3" y="15" width="42" height="18" rx="9" ${I}/>` + [10, 17, 24, 31].map(x => `<circle cx="${x}" cy="24" r="4.2" ${IF}/>`).join('') + `<circle cx="38" cy="24" r="3.6" ${A}/>`,
  bib: n => `<path d="M14 5h7q3 5 6 0h7l10 8.5-5 7-2.2-1.4V42a2 2 0 0 1-2 2H13a2 2 0 0 1-2-2V19.1l-2.2 1.4-5-7z" class="a t"/><rect x="16" y="22" width="16" height="13" rx="2.5" ${A}/><text x="24" y="32.6" text-anchor="middle" ${AF}>${n}</text>`,
  medal: n => `<path d="M15 3h7l4 13h-7zM33 3h-7l-4 13h7z" ${I}/><circle cx="24" cy="30" r="13" class="a t"/><text x="24" y="34.4" text-anchor="middle" ${AF}>${n}</text>`,
  fleurs: () => `<path d="M24 42 17 22M24 42V18M24 42l7-20" ${I}/><path d="M12 21q0-7 5-9 5 2 5 9-2.5 3-5 3t-5-3zM19 17q0-8 5-10 5 2 5 10-2.5 3-5 3t-5-3zM26 21q0-7 5-9 5 2 5 9-2.5 3-5 3t-5-3z" class="a t"/><path d="M15 30h18l-5 15h-8z" ${I}/>`,
  trophy: () => `<path d="M14 6h20v10a10 10 0 0 1-20 0z" class="a t"/><path d="M14 9H8v3a7 7 0 0 0 7 7M34 9h6v3a7 7 0 0 1-7 7M21 26h6l1 8h-8z" ${A}/><rect x="15" y="34" width="18" height="7" rx="2" ${I}/>`,
  globe: () => `<circle cx="24" cy="20" r="15" class="a t"/><path d="M9 20h30M24 5c-6 5-6 25 0 30M24 5c6 5 6 25 0 30" ${A} stroke-width="1.3"/><path d="M18 37h12l3 7H15z" ${I}/>`,
  crown: () => `<path d="M7 36 9 14l9 9 6-13 6 13 9-9 2 22z" class="a t"/><rect x="7" y="37" width="34" height="5" rx="1.5" ${I}/><circle cx="24" cy="9" r="2.2" ${AF}/>`,
  star: () => `<path d="M24 5l5.6 11.6 12.8 1.8-9.3 8.9 2.3 12.6L24 33.9l-11.4 6 2.3-12.6-9.3-8.9 12.8-1.8z" class="a t"/>`,
  duo: () => `<circle cx="17" cy="14" r="6" class="a t"/><path d="M5 40v-4a12 12 0 0 1 24 0v4" class="a t"/><circle cx="33" cy="16" r="5" ${I}/><path d="M31 27.5A10 10 0 0 1 43 37v3" ${I}/>`,
  swap: () => `<path d="M8 16h28l-7-7M40 32H12l7 7" ${A}/><circle cx="8" cy="16" r="2.6" ${IF}/><circle cx="40" cy="32" r="2.6" ${IF}/>`,
  aim: () => `<circle cx="24" cy="24" r="16" class="a t"/><circle cx="24" cy="24" r="6" ${A}/><path d="M24 3v8M24 37v8M3 24h8M37 24h8" ${I}/>`,
  flag: () => `<path d="M12 44V5" ${I}/><path d="M12 6h26l-5 8 5 8H12" class="a t"/>`,
};
const TONE = { tir: 'blue', bib1: 'yellow', bib2: 'silver', bib3: 'bronze', medal1: 'gold', medal2: 'silver', medal3: 'bronze', fleurs: 'pink', trophy: 'gold', globe: 'ice', crown: 'gold', star: 'gold', flag: 'blue', duo: 'blue', swap: 'ice', aim: 'pink' };
const LABEL = { bib1: 'Dossard jaune', bib2: 'Dossard argent', bib3: 'Dossard bronze', medal1: 'Médaille d\'or', medal2: 'Médaille d\'argent', medal3: 'Médaille de bronze', fleurs: 'Cérémonie des fleurs' };

// picto('bib1', { size: 30, chip: true })
export function picto(kind, { size = 24, chip = false, cls = '' } = {}) {
  const m = /^(bib|medal)([1-3])$/.exec(kind);
  const svg = `<svg viewBox="0 0 48 48" width="${size}" height="${size}" aria-hidden="true">${m ? G[m[1]](m[2]) : (G[kind] || G.star)()}</svg>`;
  const t = LABEL[kind] ? ` title="${LABEL[kind]}"` : '';
  return `<span class="pk ${TONE[kind] || ''} ${chip ? 'pk-chip' : ''} ${cls}"${t} style="--pk:${size}px">${svg}</span>`;
}
