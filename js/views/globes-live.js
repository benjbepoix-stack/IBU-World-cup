// Finale de saison : révélation des globes de cristal en direct.
// - Avant le départ de la dernière course : « tes globes si la saison s'arrêtait maintenant » (les pronostics des autres restent cachés).
// - Après le départ de la dernière course : pronostics de tous révélés, classement projeté avec les globes, mis à jour avec le général IBU.
// - Classement final IBU publié : révélation définitive (points attribués).
import { esc, fmtPts } from '../core/utils.js';
import { picto, userAvatar, athleteName, flag, rankBadge } from '../ui.js';

const PHASE = {
  before: ['En direct', 'Si la saison s\'arrêtait maintenant'],
  live: ['En direct', 'Pronostics révélés · classement projeté'],
  final: ['Résultat final', 'Points des globes attribués'],
};

function topLine(L, g) {
  const one = (gd, label) => {
    const ids = L.globesLive.top[gd] || [];
    if (!ids.length) return '';
    return `<div class="gl-top"><small>${label}</small>${ids.map((id, i) => `<span>${i + 1}. ${athleteName(L, id)} ${flag(L.athletes[id]?.nation)}</span>`).join('')}</div>`;
  };
  return `<div class="gl-tops">${one('M', 'Hommes')}${one('F', 'Femmes')}</div>`;
}

const move = x => {
  if (!x.was || x.was === x.rank) return '';
  return x.rank < x.was ? `<span class="gl-up">▲ ${x.was - x.rank}</span>` : `<span class="gl-down">▼ ${x.rank - x.was}</span>`;
};

export function globesLiveHtml(L, { compact = false } = {}) {
  const G = L.globesLive;
  if (!G) return '';
  const [badge, sub] = PHASE[G.phase];
  const meId = L.me?.uid;
  let body;
  if (G.phase === 'before') {
    const m = G.mine;
    body = m
      ? `<p class="gl-mine">Tes globes rapporteraient <b>${fmtPts(m.pts)} pts</b> (${m.hits} bon${m.hits > 1 ? 's' : ''} choix).</p>
         <p class="muted small keep">Les pronostics des autres joueurs seront révélés au départ de la dernière course de la saison.</p>`
      : '<p class="muted small keep">Tu n\'as pas de pronostic des globes.</p>';
  } else {
    const rows = compact ? G.rows.slice(0, 6) : G.rows;
    body = `<ol class="gl-list">${rows.map(x => `<li class="${x.uid === meId ? 'me' : ''}">${rankBadge(x.rank, 'season')}${userAvatar(x, 28)}<span class="grow"><b>${esc(x.name)}</b> ${move(x)}<br><span class="muted small">globes +${fmtPts(x.pts)} pts · ${x.hits} bon${x.hits > 1 ? 's' : ''} choix</span></span><b>${fmtPts(x.general)}</b></li>`).join('')}</ol>
      ${compact && G.rows.length > rows.length ? '<p class="muted small keep">Tout le classement dans Classements.</p>' : ''}`;
  }
  return `<div class="card globes-live ${G.phase}"><div class="card-head"><h2>${picto('globe', { size: 22 })} Globes de cristal</h2><span class="badge ${G.phase === 'final' ? 'gold' : 'live'}">${badge}</span></div>
    <p class="muted small keep">${sub} · classement général IBU ${G.phase === 'final' ? 'final' : 'du moment'}.</p>
    ${topLine(L, G)}${body}</div>`;
}
