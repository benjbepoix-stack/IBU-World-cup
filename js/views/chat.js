// Fil de discussion de la ligue : messages les plus récents en haut, réactions emoji.
import { esc, fmtDate, fmtHour } from '../core/utils.js';
import { userAvatar, empty, demoBadge, icon } from '../ui.js';

export const REACTIONS = ['👍', '😂', '🔥', '😮', '😢'];

const when = (t, now) => {
  const min = Math.floor((now - t) / 60000);
  if (min < 1) return 'à l\'instant';
  if (min < 60) return `il y a ${min} min`;
  if (now - t < 20 * 3600e3) return fmtHour(t);
  return `${fmtDate(t, { day: 'numeric', month: 'short' })} · ${fmtHour(t)}`;
};

function messageHtml(m, L, uid, isAdmin) {
  const counts = {};
  Object.values(m.r || {}).forEach(e => { counts[e] = (counts[e] || 0) + 1; });
  const mine = m.r?.[uid];
  const reacts = REACTIONS.map(e => `<button type="button" class="chat-react ${mine === e ? 'on' : ''} ${counts[e] ? 'has' : ''}" data-action="chat-react" data-id="${esc(m.id)}" data-e="${e}">${e}${counts[e] ? `<small>${counts[e]}</small>` : ''}</button>`).join('');
  const del = m.uid === uid || isAdmin ? `<button type="button" class="link small chat-del" data-action="chat-del" data-id="${esc(m.id)}">Supprimer</button>` : '';
  return `<li class="chat-msg ${m.uid === uid ? 'me' : ''}">
    ${userAvatar(m.author, 36)}
    <div class="grow"><div class="chat-head"><b>${esc(m.author.name)}</b><span class="muted small">${when(m.at, L.now)}</span>${del}</div>
      <p class="chat-text">${esc(m.text)}</p>
      <div class="chat-reacts">${reacts}</div></div>
  </li>`;
}

export default {
  render({ L, state }) {
    const list = L.chat.slice().reverse();
    return `
    <section class="page-head"><div><p class="eyebrow">Ligue ${demoBadge(L)}</p><h1>Discussion</h1></div></section>
    ${L.chatError ? `<p class="hint warn">${icon('info', 15)} La discussion n'est pas encore disponible : l'administrateur doit mettre à jour les règles Firebase.</p>` : ''}
    <form class="card chat-form" data-submit="chat-post">
      <textarea name="text" rows="2" maxlength="500" placeholder="Un mot pour la ligue…" required></textarea>
      <button class="btn primary" type="submit">${icon('arrow', 16)} Envoyer</button>
    </form>
    ${list.length ? `<ul class="chat-list card">${list.map(m => messageHtml(m, L, state.user?.uid, state.isAdmin)).join('')}</ul>`
      : empty('Pas encore de message', 'Lancez la discussion : chambrez, félicitez, commentez les courses !')}`;
  },
  mount(root, c) { c.store.markChatSeen(); },
  actions: {
    'chat-react': (el, c) => c.store.reactChat(el.dataset.id, el.dataset.e).catch(e => c.toast(e.message, 'error')),
    'chat-del': async (el, c) => { if (await c.confirmBox('Supprimer ce message ?', { ok: 'Supprimer' })) c.run(() => c.store.deleteChat(el.dataset.id), 'Message supprimé.'); },
  },
  submits: {
    'chat-post': (f, fd, btn, c) => c.run(() => c.store.postChat(fd.get('text')), null, btn).then(() => { const t = f.querySelector('textarea'); if (t) t.value = ''; }),
  },
};
