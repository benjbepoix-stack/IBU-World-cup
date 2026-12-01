// Notifications : réglages (Mon profil › Notifications), proposition d'activation, aide « écran d'accueil ».

import { esc } from '../core/utils.js';
import { icon } from '../ui.js';
import { PUSH_GROUPS, PUSH_TYPES } from '../core/push-types.js';
import { pushStatus, enablePush, disablePush, loadPush, savePref, requestTest, deviceLabel, markPushAsked } from '../core/push.js';

const STATUS_SUB = {
  on: 'Activées', ask: 'À activer', install: 'À activer', denied: 'Bloquées dans les réglages', unsupported: 'Non disponibles ici', off: 'Bientôt disponibles',
};
export const notifStatusText = () => STATUS_SUB[pushStatus()] || '';

const installSteps = () => `<div class="ntf-steps">
    <div><em>1</em><span>Touche <b>Partager</b> <span class="ntf-ic blue">${icon('share', 18)}</span> en bas de Safari</span></div>
    <div><em>2</em><span>Choisis <b>Sur l'écran d'accueil</b> <span class="ntf-ic">${icon('plusSquare', 18)}</span></span></div>
    <div><em>3</em><span>Ouvre l'app depuis sa nouvelle icône, puis active les notifications</span></div>
  </div>`;

function statusCard(st) {
  const dev = deviceLabel();
  if (st === 'on') return `<div class="ntf-status"><div class="ntf-st-row"><span class="ntf-badge green">${icon('bell', 20)}</span><span class="grow"><b>Activées sur ${dev}</b><small>Tu peux couper chaque type ci-dessous.</small></span><span class="ntf-pill">ON</span></div>
    <button class="btn block ntf-soft" data-action="ntf-test">Envoyer une notification test</button>
    <button class="link small ntf-off" data-action="ntf-disable">Désactiver sur ${dev}</button></div>`;
  if (st === 'ask') return `<div class="ntf-status"><div class="ntf-st-row"><span class="ntf-badge">${icon('bell', 20)}</span><span class="grow"><b>Pas encore activées sur ${dev}</b><small>Tes choix ci-dessous sont gardés.</small></span></div>
    <button class="btn primary block" data-action="ntf-enable">Activer les notifications</button></div>`;
  if (st === 'install') return `<div class="ntf-status"><div class="ntf-st-row"><span class="ntf-badge">${icon('bell', 20)}</span><span class="grow"><b>Une étape avant</b><small>Sur iPhone, les notifications marchent seulement quand l'app est ajoutée à l'écran d'accueil.</small></span></div>${installSteps()}</div>`;
  if (st === 'denied') return `<div class="ntf-status"><div class="ntf-st-row"><span class="ntf-badge red">${icon('bell', 20)}</span><span class="grow"><b>Bloquées sur ${dev}</b><small>Pour les autoriser : Réglages de l'iPhone › Notifications › Le Petit Globe › Autoriser les notifications.</small></span></div></div>`;
  if (st === 'unsupported') return `<div class="ntf-status"><div class="ntf-st-row"><span class="ntf-badge">${icon('bell', 20)}</span><span class="grow"><b>Non disponibles ici</b><small>Sur iPhone, il faut iOS 16.4 ou plus récent et l'app ajoutée à l'écran d'accueil.</small></span></div></div>`;
  return `<div class="ntf-status"><div class="ntf-st-row"><span class="ntf-badge">${icon('bell', 20)}</span><span class="grow"><b>Bientôt disponibles</b><small>Les notifications ne sont pas encore branchées sur la ligue.</small></span></div></div>`;
}

function prefsHtml(prefs) {
  return PUSH_GROUPS.map(g => `<p class="ntf-grp">${esc(g.label)}</p><div class="ntf-list">${PUSH_TYPES.filter(t => t.group === g.id).map(t => `
    <label class="ntf-row"><span class="ntf-ico ${t.tone}">${t.emoji}</span><span class="grow"><b>${esc(t.label)}</b><small>${esc(t.sub)}</small></span>
      <input type="checkbox" class="switch" data-pref="${t.id}" ${prefs[t.id] !== false ? 'checked' : ''}></label>
    ${t.id === 'tir' ? `<div class="seg ntf-seg" ${prefs.tir === false ? 'hidden' : ''}><button type="button" data-action="ntf-tirmode" data-mode="daily" class="${prefs.tirMode !== 'special' ? 'active' : ''}">Chaque matin</button><button type="button" data-action="ntf-tirmode" data-mode="special" class="${prefs.tirMode === 'special' ? 'active' : ''}">Tirs spéciaux</button></div>` : ''}`).join('')}</div>`).join('')
    + '<p class="ntf-foot keep">Pas de notification entre 22 h et 8 h, sauf le rappel de prono avant une course. Tes choix valent pour tous tes appareils.</p>';
}

export function openNotifications(c) {
  let prefs = null;
  const paint = wrap => {
    const st = pushStatus();
    wrap.querySelector('.ntf-status-slot').innerHTML = statusCard(st);
    wrap.querySelector('.ntf-prefs').innerHTML = prefs ? prefsHtml(prefs) : '<p class="muted small keep">Chargement…</p>';
    wrap.querySelectorAll('[data-pref]').forEach(inp => inp.addEventListener('change', () => {
      const k = inp.dataset.pref; prefs[k] = inp.checked;
      if (k === 'tir') wrap.querySelector('.ntf-seg').hidden = !inp.checked;
      savePref(k, inp.checked).catch(e => { c.toast(e.message, 'error'); inp.checked = !inp.checked; prefs[k] = inp.checked; });
    }));
  };
  c.openModal(`<h2>Notifications</h2><div class="ntf"><div class="ntf-status-slot"></div><div class="ntf-prefs"></div></div>`, {
    mount: wrap => {
      paint(wrap);
      loadPush().then(v => { prefs = v.prefs; if (wrap.isConnected) paint(wrap); }).catch(e => c.toast(e.message, 'error'));
    },
    actions: {
      'ntf-enable': el => c.run(async () => { markPushAsked(); await enablePush(); }, 'Notifications activées.', el).finally(() => { const w = el.closest('.modal-wrap'); if (w) paint(w); }),
      'ntf-disable': el => c.run(() => disablePush(), 'Notifications désactivées sur cet appareil.', el).then(() => { const w = document.querySelector('.ntf')?.closest('.modal-wrap'); if (w) paint(w); }),
      'ntf-test': el => c.run(() => requestTest(), 'Test demandé : il arrive dans la minute.', el),
      'ntf-tirmode': el => {
        prefs.tirMode = el.dataset.mode;
        el.parentElement.querySelectorAll('button').forEach(b => b.classList.toggle('active', b === el));
        savePref('tirMode', prefs.tirMode).catch(e => c.toast(e.message, 'error'));
      },
    },
  }, { sheet: true });
}

// Proposée une fois par appareil, au lancement (après la story) : activation, ou aide « écran d'accueil » sur iPhone
export function openPushPrompt(c) {
  const st = pushStatus();
  if (st !== 'ask' && st !== 'install') return false;
  markPushAsked();
  if (st === 'install') {
    c.openModal(`<div class="ntf-prompt"><h2>Une étape avant</h2>
      <p class="keep ntf-lead">Pour recevoir les notifications (prono à faire, résultats, discussion…), ajoute d'abord Le Petit Globe à l'écran d'accueil de ton iPhone.</p>
      ${installSteps()}<button class="btn block ntf-soft" data-action="modal-close">J'ai compris</button></div>`, {}, { sheet: true });
    return true;
  }
  c.openModal(`<div class="ntf-prompt center">
    <div class="ntf-bell">${icon('bell', 40)}<span></span></div>
    <h2>Ne rate plus rien</h2>
    <p class="keep ntf-lead">Active les notifications pour être prévenu au bon moment.</p>
    <div class="ntf-ex">
      <div><i>⏱</i><span><b>Prono pas fait</b>, 2 h avant le départ</span></div>
      <div><i>🏁</i><span><b>Tes points</b> dès que les résultats tombent</span></div>
      <div><i>😬</i><span><b>Quelqu'un te double</b> au classement</span></div>
    </div>
    <button class="btn primary block" data-action="ntf-prompt-yes">Activer les notifications</button>
    <button class="btn ghost block" data-action="modal-close">Plus tard</button>
    <p class="keep muted small">Tu choisis ensuite quoi recevoir, dans Mon profil.</p></div>`, {
    actions: { 'ntf-prompt-yes': el => c.run(async () => { await enablePush(); c.closeModal(); }, 'Notifications activées. Règle-les dans Mon profil.', el) },
  }, { sheet: true });
  return true;
}
