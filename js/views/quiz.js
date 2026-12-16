// Quiz de Noël : un seul quiz de 10 questions à choix multiple, 10 secondes chacune, à faire entre le 25 décembre et le 1er janvier.
// Uniquement dans la pop-up de lancement ; les résultats de la ligue sont dans l'onglet Résultats.
// Anti-triche : lancer le quiz compte comme l'unique tentative ; quitter l'app, changer d'appli ou fermer
// la fenêtre pendant le quiz l'annule (0 bonne réponse). Chaque joueur reçoit ses propres questions.
import { esc, fmtPts, fmtM } from '../core/utils.js';
import { QUIZ_BANK, QUIZ_QUESTIONS, QUIZ_SECONDS, QUIZ_FROM, bankQuestion, shuffled } from '../core/quiz.js';
import { userAvatar, picto } from '../ui.js';

// Une question de la banque : texte, bonne réponse, 4 choix (mélangés de la même façon pour un joueur)
export function questionFor(L, id, seed = '') {
  const b = bankQuestion(id); if (!b) return null;
  const [right, ...wrong] = b.a;
  return { id, q: b.q, right, choices: shuffled([right, ...wrong], 'c' + seed + id) };
}

// Les 10 questions d'un joueur, tirées pour lui dans la banque de culture biathlon (chacun a les siennes).
// Pas de questions sur les courses de la saison (demande de Benjamin du 16/12/2026).
export function questionsOf(L, seed) {
  return shuffled(QUIZ_BANK.map(x => x.id), 'g' + seed).slice(0, QUIZ_QUESTIONS).map(id => questionFor(L, id, seed)).filter(Boolean);
}
const seedOf = (uid, key) => uid + '-' + key;

const ptsFor = (Q, good) => good * Q.right + (good === QUIZ_QUESTIONS ? Q.perfect : 0);

/* ---------- Page de la pop-up ---------- */
// Explication avant de lancer (demande de Benjamin du 16/12/2026) : format, gains possibles, et ce qui arrive si on quitte
const maxPts = Q => QUIZ_QUESTIONS * Q.right + Q.perfect;
function introHtml(Q, practice = false) {
  return `${practice ? '<p class="sty-eyebrow quiz-test">Mode test · rien n\'est enregistré</p>' : '<p class="sty-eyebrow">Trêve de Noël · jusqu\'au 1er janvier</p>'}
      <h1>Le quiz de Noël</h1>
      <p class="sty-lead"><b>${QUIZ_QUESTIONS} questions à choix multiples</b> sur le biathlon. Pour chacune, 4 réponses et <b>${QUIZ_SECONDS} secondes</b> pour toucher la bonne. Sans réponse à temps, la question est perdue.</p>
      <div class="quiz-max"><span><b>+${fmtPts(maxPts(Q))} pts</b><small>au maximum</small></span><span><b>${fmtM(QUIZ_QUESTIONS * Q.money, true)}</b><small>de budget au maximum</small></span></div>
      <ul class="quiz-rules">
        <li><b>Chaque bonne réponse</b><small>+${fmtPts(Q.right)} pts au classement et ${fmtM(Q.money, true)} de budget pour le mercato.</small></li>
        <li><b>${QUIZ_QUESTIONS} sur ${QUIZ_QUESTIONS}</b><small>+${fmtPts(Q.perfect)} pts de bonus en plus.</small></li>
        <li class="warn"><b>Une seule tentative</b><small>Une fois lancé, si tu quittes le quiz (fermer la fenêtre, changer d'appli, verrouiller le téléphone), il s'arrête et ne peut pas être relancé : tes réponses sont perdues et rien n'est gagné.</small></li>
      </ul>`;
}
export function pageQuiz(L) {
  const Q = L.quiz;
  if (!L.me || !Q?.open || Q.mine) return null;
  return { key: 'quiz', label: `${picto('star', { size: 18 })} Quiz de Noël`, html: `
    <div class="sty-center top quiz-card">
      ${introHtml(Q)}
      <button class="btn primary block quiz-go" data-action="quiz-start">Je suis prêt, lancer le quiz</button>
    </div>` };
}

/* ---------- Déroulé du quiz ---------- */
const qHtml = (q, i, n) => `<div class="quiz-run">
    <div class="quiz-top"><span class="quiz-n">Question ${i + 1}/${n}</span><span class="quiz-sec" id="quiz-sec">${QUIZ_SECONDS} s</span></div>
    <div class="quiz-bar"><i id="quiz-bar"></i></div>
    <h2 class="quiz-q">${esc(q.q)}</h2>
    <div class="quiz-choices">${q.choices.map((c, k) => `<button type="button" class="quiz-c" data-k="${k}">${esc(c)}</button>`).join('')}</div>
  </div>`;

function endHtml(Q, ans, { left = false, practice = false } = {}) {
  const good = left ? 0 : ans.filter(x => x.ok).length;
  const perfect = good === QUIZ_QUESTIONS;
  const pts = left ? 0 : ptsFor(Q, good), money = left ? 0 : good * Q.money;
  // Total des gains : points (dont bonus) et budget
  const gains = `<div class="quiz-gains${pts ? '' : ' zero'}"><p class="quiz-gains-k">${practice ? 'Tu aurais gagné' : 'Tes gains'}</p>
      <div class="quiz-max"><span><b>+${fmtPts(pts)} pts</b><small>${perfect && !left ? `dont +${fmtPts(Q.perfect)} de bonus 10/10` : 'au classement'}</small></span><span><b>${fmtM(money, true)}</b><small>de budget</small></span></div>
      <small>${practice ? 'Mode test : rien n\'est crédité.' : left ? 'Quiz quitté : rien n\'est gagné et il ne peut pas être relancé.' : pts ? 'Déjà ajoutés à ton total et à ton budget.' : 'Pas de gain cette fois.'}</small></div>`;
  const head = left
    ? `<div class="quiz-big ko">0/${QUIZ_QUESTIONS}</div><b>Quiz annulé</b><p class="muted small">Tu as quitté le quiz avant la fin : tes réponses sont perdues.</p>`
    : `<div class="quiz-big ${perfect ? 'ok' : ''}">${good}/${QUIZ_QUESTIONS}</div>
       <b>${perfect ? 'Sans faute !' : good >= 7 ? 'Bien joué !' : good >= 4 ? 'Pas mal' : 'Ce sera mieux l\'an prochain'}</b>`;
  const recap = left ? '' : `<ol class="quiz-recap">${ans.map(x => `<li class="${x.ok ? 'ok' : 'ko'}"><span class="quiz-mark">${x.ok ? '✓' : '✗'}</span><span class="grow"><b>${esc(x.q)}</b><small>${x.ok ? esc(x.right) : `${x.pick ? `Ta réponse : ${esc(x.pick)} · ` : 'Temps écoulé · '}bonne réponse : ${esc(x.right)}`}</small></span></li>`).join('')}</ol>`;
  return `<div class="quiz-end">${head}${gains}${recap}${practice ? '<button class="btn block mt" data-action="quiz-practice-go">Recommencer</button>' : '<p class="muted small">Le classement du quiz est dans Résultats.</p>'}</div>`;
}

// Lance le quiz dans card. onEnd(ans, left) à la fin ou quand le joueur quitte l'app.
function runQuiz(card, qs, onEnd) {
  let i = 0, timer = null, t0 = 0, over = false;
  const ans = [];
  const finish = left => {
    if (over) return; over = true;
    clearInterval(timer);
    document.removeEventListener('visibilitychange', hidden);
    window.removeEventListener('pagehide', hide);
    onEnd(ans, left);
  };
  const hide = () => finish(true);
  const hidden = () => { if (document.visibilityState === 'hidden') hide(); };
  document.addEventListener('visibilitychange', hidden);
  window.addEventListener('pagehide', hide);
  const answer = k => {
    if (over) return;
    clearInterval(timer);
    const q = qs[i], pick = k === null ? '' : q.choices[k];
    ans.push({ id: q.id, q: q.q, right: q.right, pick, ok: pick === q.right });
    card.querySelectorAll('.quiz-c').forEach((b, j) => { b.disabled = true; if (q.choices[j] === q.right) b.classList.add('ok'); else if (j === k) b.classList.add('ko'); });
    setTimeout(() => { if (over) return; i++; if (i < qs.length) show(); else finish(false); }, 900);
  };
  const show = () => {
    card.innerHTML = qHtml(qs[i], i, qs.length);
    card.querySelectorAll('.quiz-c').forEach(b => b.addEventListener('click', () => answer(Number(b.dataset.k))));
    const bar = card.querySelector('#quiz-bar'), sec = card.querySelector('#quiz-sec');
    t0 = performance.now();
    timer = setInterval(() => {
      const left = Math.max(0, QUIZ_SECONDS * 1000 - (performance.now() - t0));
      bar.style.width = (left / (QUIZ_SECONDS * 10)) + '%';
      sec.textContent = Math.ceil(left / 1000) + ' s';
      sec.classList.toggle('hot', left < 3500);
      if (!left) answer(null);
    }, 100);
  };
  show();
  return () => finish(true);
}

// Actions de la pop-up (et de l'essai administrateur)
export function quizHandlers(c) {
  let stop = null;
  return {
    actions: {
      'quiz-start': async el => {
        const card = el.closest('.quiz-card');
        const root = card.closest('.sty');
        let key;
        try { key = await c.store.startQuiz(); } catch (e) { c.toast(e.message, 'error'); return; }
        const L = c.store.league(), Q = L.quiz;
        const qs = questionsOf(L, seedOf(L.me.uid, key));
        root?.classList.add('locked');   // pas de navigation pendant le quiz
        stop = runQuiz(card, qs, async (ans, left) => {
          stop = null;
          card.innerHTML = endHtml(Q, ans, { left });
          root?.classList.remove('locked');
          try { await c.store.finishQuiz(key, ans.map(({ id, ok, pick }) => ({ id, ok, pick })), left); } catch (e) { console.warn('quiz', e); }
        });
      },
      'quiz-practice-go': el => {
        const card = el.closest('.quiz-card');
        const L = c.store.league();
        const qs = questionsOf(L, 'essai-' + Math.random());
        stop = runQuiz(card, qs, (ans, left) => { stop = null; card.innerHTML = endHtml(L.quiz, ans, { left, practice: true }); });
      },
    },
    // Fenêtre fermée pendant le quiz : le quiz est annulé
    onClose: () => stop?.(),
  };
}

// Essai administrateur (Admin › Outils) : questions au hasard, rien n'est enregistré
export function quizPracticeHtml(L) {
  return `<h2>Quiz d'essai</h2><div class="card quiz-card practice">${introHtml(L.quiz, true)}
    <button class="btn primary block quiz-go" data-action="quiz-practice-go">Lancer un essai</button></div>`;
}

/* ---------- Onglet Résultats ---------- */
// Classement du quiz de la trêve et mes réponses. Visible dès le 25 décembre.
export function quizResultsCard(L) {
  const Q = L.quiz;
  if (!Q || (Q.day < QUIZ_FROM)) return '';
  const rows = (L.participants || []).map(p => ({ p, x: (p.quiz || []).find(x => x.key === Q.key) })).filter(r => r.x)
    .map(r => ({ ...r, good: r.x.good, pts: ptsFor(Q, r.x.good) }))
    .sort((a, b) => b.pts - a.pts || (a.x.at || 0) - (b.x.at || 0));
  if (!rows.length && !Q.open) return '';
  const sup = k => `<sup>${k === 1 ? 'er' : 'e'}</sup>`;
  let rk = 0, prev = null;
  const board = rows.map((r, i) => { if (!prev || prev.pts !== r.pts) rk = i + 1; prev = r;
    return `<li class="${r.p.uid === L.me?.uid ? 'me' : ''}"><span class="qz-rk">${rk}${sup(rk)}</span>${userAvatar(r.p, 28)}<span class="grow"><b>${esc(r.p.name)}</b><small>${r.x.left ? 'Quiz quitté en cours' : `${r.good}/${QUIZ_QUESTIONS} bonne${r.good > 1 ? 's' : ''} réponse${r.good > 1 ? 's' : ''}`}</small></span><span class="qz-gain">+${fmtPts(r.pts)} pts<small>${fmtM(r.good * Q.money, true)}</small></span></li>`; }).join('');
  const me = rows.find(r => r.p.uid === L.me?.uid);
  const todo = L.me && !me && Q.open ? '<p class="qz-me">Ton quiz t\'attend à l\'ouverture de l\'app, jusqu\'au 1er janvier.</p>' : '';
  const ans = me && !me.x.left && me.x.ans ? (Array.isArray(me.x.ans) ? me.x.ans : Object.values(me.x.ans)) : [];
  const recap = ans.length ? `<details class="qz-last"><summary>Mes réponses</summary><ol class="quiz-recap">${ans.map(a => {
    const q = questionFor(L, a.id, seedOf(L.me.uid, Q.key));
    return q ? `<li class="${a.ok ? 'ok' : 'ko'}"><span class="quiz-mark">${a.ok ? '✓' : '✗'}</span><span class="grow"><b>${esc(q.q)}</b><small>${a.ok ? esc(q.right) : `${a.pick ? `Ta réponse : ${esc(a.pick)} · ` : 'Temps écoulé · '}bonne réponse : ${esc(q.right)}`}</small></span></li>` : '';
  }).join('')}</ol></details>` : '';
  return `<div class="card qz-res"><div class="card-head"><h2>${picto('star', { size: 18 })} Quiz de Noël</h2><span class="muted small">${Q.open ? 'jusqu\'au 1er janv.' : 'terminé'}</span></div>
    ${todo}
    ${board ? `<ol class="qz-board">${board}</ol>` : '<p class="muted small">Personne n\'a encore fait le quiz.</p>'}
    ${recap}</div>`;
}
