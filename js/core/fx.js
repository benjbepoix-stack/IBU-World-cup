// Petits effets de l'interface : vibration, chiffres qui défilent, neige / confettis, tirer pour rafraîchir.
// Tout est désactivé quand l'iPhone demande de réduire les animations (Réglages > Accessibilité).

const reduced = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/* ------------------------------------------------------------ Vibration */
// Android : navigator.vibrate. iPhone (iOS 18 et plus) : Safari ne connaît pas vibrate, mais un
// interrupteur natif (<input type="checkbox" switch>) produit un petit retour haptique quand on le touche.
let sw = null;
export function haptic(kind = 'light') {
  try {
    if (navigator.vibrate) { navigator.vibrate(kind === 'success' ? [12, 60, 18] : kind === 'error' ? [30, 50, 30] : 10); return; }
    if (!sw) {
      sw = document.createElement('label');
      sw.setAttribute('aria-hidden', 'true');
      sw.style.cssText = 'position:fixed;left:-100px;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
      sw.innerHTML = '<input type="checkbox" switch tabindex="-1">';
      document.body.appendChild(sw);
    }
    sw.click();
    if (kind === 'success') setTimeout(() => sw?.click(), 90);
  } catch { /* pas de vibration sur cet appareil */ }
}

/* ------------------------------------------------------------ Chiffres qui défilent */
// <b data-count="clé" data-to="123.4">123,4</b> : à l'affichage, le nombre défile depuis la dernière valeur
// vue sur cet appareil (ou depuis 0 la première fois). Rien ne bouge si la valeur n'a pas changé.
const SEEN = 'lpg-count-seen';
let seen = null;
const seenMap = () => { if (!seen) { try { seen = JSON.parse(localStorage.getItem(SEEN)) || {}; } catch { seen = {}; } } return seen; };
let saveT = null;
const saveSeen = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(SEEN, JSON.stringify(seen)); } catch { /* stockage plein */ } }, 400); };
const fmt = (v, dec) => v.toLocaleString('fr-FR', { maximumFractionDigits: dec });

export function countUp(root = document) {
  const map = seenMap();
  // Flèches ▲▼ : elles glissent en place seulement quand le mouvement a changé depuis la dernière visite
  root.querySelectorAll('[data-pop]').forEach(el => {
    const k = 'pop:' + el.dataset.pop, v = el.dataset.v;
    if (map[k] !== undefined && String(map[k]) !== v && !reduced()) el.classList.add('move-in', 'up');
    map[k] = v; saveSeen();
  });
  root.querySelectorAll('[data-count]').forEach(el => {
    if (el.dataset.counted) return;
    el.dataset.counted = '1';
    const key = el.dataset.count, to = Number(el.dataset.to);
    if (!Number.isFinite(to)) return;
    const from = Number.isFinite(map[key]) ? map[key] : (el.dataset.from != null ? Number(el.dataset.from) : null);
    map[key] = to; saveSeen();
    if (from === null || from === to || reduced()) return;
    const dec = Number(el.dataset.dec ?? (String(el.dataset.to).includes('.') ? 1 : 0));
    const suffix = el.dataset.suffix || '';
    const dur = Math.min(1400, 500 + Math.abs(to - from) * 6);
    const t0 = performance.now(), final = el.innerHTML, restore = () => { el.innerHTML = final; };
    el.classList.add('counting', to > from ? 'up' : 'down');
    const step = t => {
      const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = fmt(from + (to - from) * e, dec) + suffix;
      if (k < 1 && el.isConnected) requestAnimationFrame(step);
      else { restore(); setTimeout(() => el.classList.remove('counting', 'up', 'down'), 600); }
    };
    el.textContent = fmt(from, dec) + suffix;
    requestAnimationFrame(step);
  });
}
// Attributs à poser sur l'élément qui affiche le nombre
export const countKey = (key, to, dec = 1, suffix = '') => `data-count="${key}" data-to="${to}" data-dec="${dec}"${suffix ? ` data-suffix="${suffix}"` : ''}`;

/* ------------------------------------------------------------ Neige et confettis */
// celebrate('snow') : flocons qui tombent doucement (5/5 au tir du jour)
// celebrate('confetti') : confettis aux couleurs de l'app (nouveau badge)
export function celebrate(kind = 'confetti', { duration = 2600 } = {}) {
  if (reduced()) return;
  const c = document.createElement('canvas');
  c.className = 'fx-canvas';
  c.setAttribute('aria-hidden', 'true');
  document.body.appendChild(c);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = c.width = innerWidth * dpr, H = c.height = innerHeight * dpr;
  const g = c.getContext('2d');
  const snow = kind === 'snow';
  const colors = ['#2289d1', '#f2b705', '#ffffff', '#d7263d', '#0f9470', '#8fd3ff'];
  const n = snow ? 130 : 140;
  const parts = Array.from({ length: n }, () => snow
    ? { x: Math.random() * W, y: -Math.random() * H * 0.7 + H * 0.15 * Math.random(), r: (1.5 + Math.random() * 3.5) * dpr, vy: (1.4 + Math.random() * 2) * dpr, vx: 0, ph: Math.random() * 6.28 }
    : { x: W / 2 + (Math.random() - 0.5) * W * 0.3, y: H * 0.35, vx: (Math.random() - 0.5) * 14 * dpr, vy: (-6 - Math.random() * 10) * dpr, w: (5 + Math.random() * 6) * dpr, h: (3 + Math.random() * 4) * dpr, a: Math.random() * 6.28, va: (Math.random() - 0.5) * 0.3, col: colors[Math.floor(Math.random() * colors.length)] });
  const t0 = performance.now();
  const frame = t => {
    const el = t - t0;
    g.clearRect(0, 0, W, H);
    const fade = el > duration - 500 ? Math.max(0, (duration - el) / 500) : 1;
    g.globalAlpha = fade;
    for (const p of parts) {
      if (snow) {
        p.y += p.vy; p.x += Math.sin(el / 700 + p.ph) * 0.6 * dpr;
        g.beginPath(); g.fillStyle = 'rgba(255,255,255,.95)'; g.shadowColor = 'rgba(80,140,200,.6)'; g.shadowBlur = 4 * dpr;
        g.arc(p.x, p.y, p.r, 0, 6.28); g.fill();
      } else {
        p.vy += 0.35 * dpr; p.vx *= 0.985; p.x += p.vx; p.y += p.vy; p.a += p.va;
        g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = p.col; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.a * 2))); g.restore();
      }
    }
    if (el < duration) requestAnimationFrame(frame); else c.remove();
  };
  requestAnimationFrame(frame);
}

/* ------------------------------------------------------------ Tirer pour rafraîchir */
// En haut d'une page, tirer vers le bas puis relâcher recharge l'application (comme dans Safari).
export function pullToRefresh({ canStart, onRefresh }) {
  const ind = document.createElement('div');
  ind.className = 'ptr';
  ind.setAttribute('aria-hidden', 'true');
  ind.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v5h-5"/></svg>';
  document.body.appendChild(ind);
  const MAX = 110, GO = 72;
  let y0 = null, x0 = 0, locked = false, d = 0, armed = false, busy = false;
  // Le doigt est-il posé dans une zone qui défile de côté (barre d'onglets de l'admin, carrousels…) ?
  const inHScroller = el => {
    for (; el && el !== document.body; el = el.parentElement) {
      if (el.scrollWidth > el.clientWidth + 1 && /(auto|scroll)/.test(getComputedStyle(el).overflowX)) return true;
    }
    return false;
  };
  const paint = () => {
    const k = Math.min(1, d / GO);
    ind.style.transform = `translate(-50%, ${Math.min(MAX, d) - 50}px) rotate(${k * 270}deg)`;
    ind.style.opacity = String(Math.min(1, d / 30));
    ind.classList.toggle('ready', d >= GO);
  };
  addEventListener('touchstart', e => {
    if (busy || e.touches.length !== 1 || window.scrollY > 2 || !canStart(e) || inHScroller(e.target)) { y0 = null; return; }
    y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; locked = false; d = 0; armed = false;
  }, { passive: true });
  addEventListener('touchmove', e => {
    if (y0 === null) return;
    // Sens du geste décidé au premier vrai mouvement : seul un glissé franchement vers le bas compte
    if (!locked) {
      const dx = Math.abs(e.touches[0].clientX - x0), dy = e.touches[0].clientY - y0;
      if (dx < 10 && Math.abs(dy) < 10) return;
      if (dy <= 0 || dx > dy * 0.7) { y0 = null; d = 0; paint(); return; }
      locked = true;
    }
    d = Math.max(0, (e.touches[0].clientY - y0) * 0.55);
    if (window.scrollY > 2) { d = 0; }
    if (d >= GO && !armed) { armed = true; haptic(); }
    if (d < GO) armed = false;
    paint();
  }, { passive: true });
  addEventListener('touchend', () => {
    if (y0 === null) return;
    y0 = null;
    if (d >= GO) {
      busy = true; ind.classList.add('spin');
      ind.style.transform = 'translate(-50%, 24px)';
      setTimeout(() => onRefresh(), 250);
    } else { d = 0; ind.style.transition = 'transform .2s, opacity .2s'; paint(); setTimeout(() => { ind.style.transition = ''; }, 220); }
  }, { passive: true });
}
