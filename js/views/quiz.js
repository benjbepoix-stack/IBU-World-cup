// Quiz de Noël (25 décembre → 1er janvier) : 5 questions à choix multiple par jour, 10 secondes chacune.
// Uniquement dans la pop-up de lancement ; les résultats de la ligue sont dans l'onglet Résultats.
// Anti-triche : lancer le quiz compte comme la tentative du jour ; quitter l'app, changer d'appli ou fermer
// la fenêtre pendant le quiz l'annule (0 bonne réponse). Chaque joueur reçoit ses propres questions.
import { esc, fmtPts, fmtM, fmtDate } from '../core/utils.js';
import { NATIONS, FORMATS } from '../core/defaults.js';
import { normalizeRows } from '../core/scoring.js';
import { QUIZ_BANK, QUIZ_QUESTIONS, QUIZ_SECONDS, QUIZ_FROM, bankQuestion, shuffled, quizIndex, quizDays, isQuizDay } from '../core/quiz.js';
import { raceTitle, stageTitle, userAvatar, picto } from '../ui.js';

const GENERAL_PER_DAY = 3;   // + 2 questions sur les courses de la saison (s'il y en a assez)
const lieu = st => { const l = st?.location || stageTitle(st) || ''; return /^Le /.test(l) ? 'du ' + l.slice(3) : /^Les /.test(l) ? 'des ' + l.slice(4) : /^[AEIOUÉÈÖ]/i.test(l) ? 'd\'' + l : 'de ' + l; };
const lastName = n => String(n || '').split(' ').slice(-1)[0];

// Courses de la saison avant la trêve, avec un résultat : matière des questions « saison »
function seasonRaces(L) {
  const before = Date.parse(QUIZ_FROM + 'T00:00:00+01:00');
  return (L.raceList || []).filter(r => r.hasResult && r.start && r.start < before && r.status !== 'cancelled' && !L.stages?.[r.stageId]?.summer && FORMATS[r.format]);
}
function seasonIds(L) {
  const ids = [];
  for (const r of seasonRaces(L)) {
    const rows = normalizeRows(r, L.results[r.id]).filter(x => x.status === 'OK' && x.rank);
    if (rows.length < 4) continue;
    if (FORMATS[r.format].relay) { ids.push('n:' + r.id); continue; }
    ids.push('w:' + r.id);
    if (rows[0].misses !== null && rows[0].misses <= 6) ids.push('m:' + r.id);
  }
  return ids;
}

// Une question à partir de son identifiant : texte, bonne réponse, 4 choix (mélangés de la même façon pour un joueur)
export function questionFor(L, id, seed = '') {
  let q, right, wrong;
  if (/^g\d+$/.test(id)) {
    const b = bankQuestion(id); if (!b) return null;
    q = b.q; [right, ...wrong] = b.a;
  } else {
    const [kind, raceId] = [id.slice(0, 1), id.slice(2)];
    const r = L.races?.[raceId] ? { id: raceId, ...L.races[raceId] } : null;
    if (!r) return null;
    const st = L.stages?.[r.stageId];
    const rows = normalizeRows(r, L.results[raceId]).filter(x => x.status === 'OK' && x.rank);
    if (rows.length < 4) return null;
    // « le sprint hommes de Hochfilzen », « la poursuite femmes du Grand-Bornand », « l'individuel hommes d'Östersund »
    const art = ['pursuit', 'mass'].includes(r.format) ? 'la ' : /^individual|^shortIndividual/.test(r.format) ? 'l\'' : 'le ';
    const title = `${art}${raceTitle(r).replace(/^./, c => c.toLowerCase())} ${lieu(st)}`;
    const winner = r.gender === 'F' ? 'gagnante' : 'vainqueur';
    const nm = x => L.athletes[x.athleteId]?.name || x.athleteId;
    if (kind === 'w') {
      q = `Qui a gagné ${title} ?`;
      right = nm(rows[0]); wrong = shuffled(rows.slice(1, 8), id).slice(0, 3).map(nm);
    } else if (kind === 'n') {
      q = `Quelle nation a gagné ${title} ?`;
      const nat = [...new Set(rows.map(x => x.nation).filter(Boolean))];
      if (nat.length < 4) return null;
      right = NATIONS[nat[0]] || nat[0]; wrong = nat.slice(1, 4).map(n => NATIONS[n] || n);
    } else if (kind === 'm') {
      const n = rows[0].misses;
      q = `Combien de fautes au tir pour ${lastName(nm(rows[0]))}, ${winner} ${title.replace(/^le /, 'du ').replace(/^la /, 'de la ').replace(/^l'/, 'de l\'')} ?`;
      const opts = [0, 1, 2, 3, 4, 5, 6].filter(v => v !== n).sort((a, b) => Math.abs(a - n) - Math.abs(b - n) || a - b).slice(0, 3);
      const lbl = v => `${v} faute${v > 1 ? 's' : ''}`;
      right = lbl(n); wrong = opts.map(lbl);
    } else return null;
  }
  return { id, q, right, choices: shuffled([right, ...wrong], 'c' + seed + id) };
}

// Les 5 questions d'un joueur pour une journée : 3 de culture biathlon et 2 sur la saison, jamais deux fois la même pendant la trêve
export function questionsOf(L, uid, day, practice = null) {
  const seed = practice || uid + '-' + day.slice(0, 4);
  const k = practice ? 0 : Math.max(0, quizIndex(day));
  const gen = shuffled(QUIZ_BANK.map(x => x.id), 'g' + seed);
  const sea = shuffled(seasonIds(L), 's' + seed);
  const ids = [...gen.slice(k * GENERAL_PER_DAY, (k + 1) * GENERAL_PER_DAY), ...sea.slice(k * 2, k * 2 + 2)];
  let extra = 8 * GENERAL_PER_DAY + k * 2;
  while (ids.length < QUIZ_QUESTIONS && extra < gen.length) ids.push(gen[extra++]);
  const qs = ids.map(id => questionFor(L, id, seed)).filter(Boolean);
  return shuffled(qs, 'o' + seed + day);
}

const ptsFor = (Q, good) => good * Q.right + (good === QUIZ_QUESTIONS ? Q.perfect : 0);
const gainLine = (Q, good) => `+${fmtPts(ptsFor(Q, good))} pts · ${fmtM(good * Q.money, true)}`;

/* ---------- Page de la pop-up ---------- */
export function pageQuiz(L) {
  const Q = L.quiz;
  if (!L.me || !Q?.open || Q.mine) return null;
  const k = quizIndex(Q.day);
  return { key: 'quiz', label: `${picto('star', { size: 18 })} Quiz de Noël`, html: `
    <div class="sty-center quiz-card">
      <p class="sty-eyebrow">Trêve de Noël · jour ${k + 1} sur 8</p>
      <h1>Le quiz du jour</h1>
      <p class="sty-lead">${QUIZ_QUESTIONS} questions sur le biathlon, ${QUIZ_SECONDS} secondes pour répondre à chacune.</p>
      <ul class="quiz-rules">
        <li><b>+${fmtPts(Q.right)} pts</b><small>et ${fmtM(Q.money)} de budget par bonne réponse</small></li>
        <li><b>+${fmtPts(Q.perfect)} pts</b><small>de bonus pour un 5 sur 5</small></li>
        <li><b>Un seul essai</b><small>quitter l'app pendant le quiz l'annule</small></li>
      </ul>
      <button class="btn primary block quiz-go" data-action="quiz-start">Lancer le quiz</button>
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
  const head = left
    ? `<div class="quiz-big ko">0/${QUIZ_QUESTIONS}</div><b>Quiz annulé</b><p class="muted small">Tu as quitté l'app pendant le quiz : il ne compte pas aujourd'hui. Nouveau quiz demain.</p>`
    : `<div class="quiz-big ${good === QUIZ_QUESTIONS ? 'ok' : ''}">${good}/${QUIZ_QUESTIONS}</div>
       <b>${good ? (good === QUIZ_QUESTIONS ? 'Sans faute !' : good >= 3 ? 'Bien joué !' : 'Pas mal') : 'Raté pour aujourd\'hui'}</b>
       <p class="muted small">${practice ? 'Essai sans points ni budget.' : good ? `${gainLine(Q, good)} de budget, déjà comptés.` : 'Pas de gain aujourd\'hui. Nouveau quiz demain.'}</p>`;
  const recap = left ? '' : `<ol class="quiz-recap">${ans.map(x => `<li class="${x.ok ? 'ok' : 'ko'}"><span class="quiz-mark">${x.ok ? '✓' : '✗'}</span><span class="grow"><b>${esc(x.q)}</b><small>${x.ok ? esc(x.right) : `${x.pick ? `Ta réponse : ${esc(x.pick)} · ` : 'Temps écoulé · '}bonne réponse : ${esc(x.right)}`}</small></span></li>`).join('')}</ol>`;
  return `<div class="quiz-end">${head}${recap}${practice ? '<button class="btn block mt" data-action="quiz-practice-go">Recommencer</button>' : '<p class="muted small">Le classement du quiz est dans Résultats.</p>'}</div>`;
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
        let day;
        try { day = await c.store.startQuiz(); } catch (e) { c.toast(e.message, 'error'); return; }
        const L = c.store.league(), Q = L.quiz;
        const qs = questionsOf(L, L.me.uid, day);
        root?.classList.add('locked');   // pas de navigation pendant le quiz
        stop = runQuiz(card, qs, async (ans, left) => {
          stop = null;
          card.innerHTML = endHtml(Q, ans, { left });
          root?.classList.remove('locked');
          try { await c.store.finishQuiz(day, ans.map(({ id, ok, pick }) => ({ id, ok, pick })), left); } catch (e) { console.warn('quiz', e); }
        });
      },
      'quiz-practice-go': el => {
        const card = el.closest('.quiz-card');
        const L = c.store.league();
        const qs = questionsOf(L, 'essai', QUIZ_FROM, 'essai-' + Math.random());
        stop = runQuiz(card, qs, (ans, left) => { stop = null; card.innerHTML = endHtml(L.quiz, ans, { left, practice: true }); });
      },
    },
    // Fenêtre fermée pendant le quiz : le quiz est annulé
    onClose: () => stop?.(),
  };
}

// Essai administrateur (Admin › Outils) : questions au hasard, rien n'est enregistré
export function quizPracticeHtml() {
  return `<h2>Quiz d'essai</h2><div class="card quiz-card practice"><div class="row between"><b>🧪 Mode test</b><span class="badge">0 pt</span></div>
    <p class="muted small">Questions tirées au hasard, sans points ni budget. Quitter l'app pendant l'essai l'annule, comme pour les joueurs.</p>
    <button class="btn primary block" data-action="quiz-practice-go">Lancer un essai</button></div>`;
}

/* ---------- Onglet Résultats ---------- */
// Classement du quiz de la trêve et mes réponses jour par jour. Visible dès le 25 décembre.
export function quizResultsCard(L) {
  const Q = L.quiz;
  if (!Q) return '';
  const days = quizDays(isQuizDay(Q.day) ? Q.day : Q.day < QUIZ_FROM ? QUIZ_FROM : Q.day.slice(5) < '12-25' ? `${Number(Q.day.slice(0, 4)) - 1}-12-25` : Q.day);
  if (Q.day < days[0]) return '';
  const inWin = x => days.includes(x.day);
  const rows = (L.participants || []).map(p => { const l = (p.quiz || []).filter(inWin); return { p, l, good: l.reduce((a, x) => a + x.good, 0), pts: l.reduce((a, x) => a + ptsFor(Q, x.good), 0) }; })
    .filter(x => x.l.length).sort((a, b) => b.pts - a.pts || b.good - a.good || a.p.name.localeCompare(b.p.name, 'fr'));
  const me = rows.find(x => x.p.uid === L.me?.uid);
  const byDay = Object.fromEntries((me?.l || []).map(x => [x.day, x]));
  const dots = days.map((d, k) => {
    const x = byDay[d], future = d > Q.day;
    const v = x ? (x.left ? '✗' : `${x.good}`) : future ? '' : '–';
    return `<li class="${x ? (x.left ? 'ko' : x.good === QUIZ_QUESTIONS ? 'top' : 'ok') : future ? 'next' : 'miss'}${d === Q.day ? ' today' : ''}"><b>${v}</b><small>${esc(fmtDate(Date.parse(d + 'T12:00:00Z'), { day: 'numeric', month: 'short' }).replace('.', ''))}</small></li>`;
  }).join('');
  const sup = k => `<sup>${k === 1 ? 'er' : 'e'}</sup>`;
  let rk = 0, prev = null;
  const board = rows.map((x, i) => { if (!prev || prev.pts !== x.pts || prev.good !== x.good) rk = i + 1; prev = x;
    return `<li class="${x.p.uid === L.me?.uid ? 'me' : ''}"><span class="qz-rk">${rk}${sup(rk)}</span>${userAvatar(x.p, 28)}<span class="grow"><b>${esc(x.p.name)}</b><small>${x.good} bonne${x.good > 1 ? 's' : ''} réponse${x.good > 1 ? 's' : ''} · ${x.l.length} quiz</small></span><span class="qz-gain">+${fmtPts(x.pts)} pts<small>${fmtM(x.good * Q.money, true)}</small></span></li>`; }).join('');
  // Mes réponses : le dernier quiz terminé, déplié
  const last = (me?.l || []).filter(x => x.ans && !x.left).sort((a, b) => b.day.localeCompare(a.day))[0];
  const recap = last ? `<details class="qz-last"><summary>Mes réponses du ${esc(fmtDate(Date.parse(last.day + 'T12:00:00Z'), { weekday: 'long', day: 'numeric', month: 'long' }))}</summary><ol class="quiz-recap">${(Array.isArray(last.ans) ? last.ans : Object.values(last.ans)).map(a => {
    const q = questionFor(L, a.id, L.me.uid + '-' + last.day.slice(0, 4));
    return q ? `<li class="${a.ok ? 'ok' : 'ko'}"><span class="quiz-mark">${a.ok ? '✓' : '✗'}</span><span class="grow"><b>${esc(q.q)}</b><small>${a.ok ? esc(q.right) : `${a.pick ? `Ta réponse : ${esc(a.pick)} · ` : 'Temps écoulé · '}bonne réponse : ${esc(q.right)}`}</small></span></li>` : '';
  }).join('')}</ol></details>` : '';
  return `<div class="card qz-res"><div class="card-head"><h2>${picto('star', { size: 18 })} Quiz de Noël</h2><span class="muted small">25 déc. – 1er janv.</span></div>
    ${L.me ? `<ol class="qz-days" aria-label="Mes quiz">${dots}</ol>${me ? `<p class="qz-me">Toi : <b>${me.good} bonne${me.good > 1 ? 's' : ''} réponse${me.good > 1 ? 's' : ''}</b> · +${fmtPts(me.pts)} pts · ${fmtM(me.good * Q.money, true)} de budget</p>` : ''}` : ''}
    ${board ? `<ol class="qz-board">${board}</ol>` : '<p class="muted small">Personne n\'a encore fait le quiz.</p>'}
    ${recap}</div>`;
}
