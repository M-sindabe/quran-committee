// أيقوناتٌ متحرّكة على طريقة تيليجرام:
// كل أيقونة لها حركةٌ قصيرة تناسب معناها، بنابضٍ (spring) يتجاوز الهدف قليلًا ثم يستقرّ.
// تعمل عند الظهور أول مرة، وعند المرور بالفأرة، وعند اللمس، وعند التحديد، ثم تعود إلى السكون.
// تبني الحركة على Web Animations API، فلا مكتبة ولا ملفات Lottie.

const REDUCED = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- النابض: نحاكي معادلته ونحوّلها إلى منحنى linear() ----------
function spring(stiffness, damping, mass = 1) {
  const dt = 1 / 120, pts = [];
  let x = 0, v = 0, t = 0, still = 0;
  while (t < 2.5) {
    const a = (-stiffness * (x - 1) - damping * v) / mass;
    v += a * dt; x += v * dt; t += dt;
    pts.push(x);
    still = Math.abs(x - 1) < 0.002 && Math.abs(v) < 0.02 ? still + 1 : 0;
    if (still > 10) break;
  }
  const step = Math.max(1, Math.floor(pts.length / 48));
  const s = [0];
  for (let i = step; i < pts.length; i += step) s.push(+pts[i].toFixed(4));
  s.push(1);
  return { easing: `linear(${s.join(', ')})`, duration: Math.round(pts.length * dt * 1000) };
}
const LINEAR_OK = typeof CSS !== 'undefined' && CSS.supports?.('animation-timing-function', 'linear(0, 1)');
const mk = (st, d, fb) => (LINEAR_OK ? spring(st, d) : { easing: fb, duration: 520 });
const BOUNCY = mk(320, 13, 'cubic-bezier(.34,1.7,.5,1)');   // وثبةٌ ظاهرة
const SNAPPY = mk(520, 24, 'cubic-bezier(.3,1.35,.5,1)');   // استقرارٌ سريع
const EASE = 'cubic-bezier(.4,0,.2,1)';

// ---------- الأيقونات (بأجزاءٍ مسمّاة ليتحرّك كلٌّ منها وحده) ----------
const RAYS = [0, 45, 90, 135, 180, 225, 270, 315].map((d) => {
  const r = (d * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  return `<path data-k="ray" d="M${(12 + 7.2 * c).toFixed(2)} ${(12 + 7.2 * s).toFixed(2)}L${(12 + 9.4 * c).toFixed(2)} ${(12 + 9.4 * s).toFixed(2)}"/>`;
}).join('');
export const ICON = {
  theme: `<g data-k="moonG"><path data-k="moon" d="M20.5 13.2A8.5 8.5 0 1 1 10.8 3.5a6.6 6.6 0 0 0 9.7 9.7z"/></g><g data-k="sunG"><circle data-k="core" cx="12" cy="12" r="4"/><g data-k="rays">${RAYS}</g></g>`,
  out: '<path data-k="door" d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><g data-k="arrow"><path d="M10 17l-5-5 5-5"/><path d="M5 12h11"/></g>',
  sound: '<path data-k="spk" d="M11 5 6 9H3v6h3l5 4z"/><path data-k="w1" d="M15.2 9.6a3.4 3.4 0 0 1 0 4.8"/><path data-k="w2" d="M18 7.2a6.8 6.8 0 0 1 0 9.6"/><g data-k="mute"><path d="M16 9.5l5 5"/><path d="M21 9.5l-5 5"/></g>',
  check: '<path data-k="tick" d="M5 12.5l4.5 4.5L19 7.5"/>',
  inbox: '<path data-k="box" d="M5 5h14l1 8v6H4v-6z"/><path data-k="tray" d="M4 13h4l2 3h4l2-3h4"/>',
  teacher: '<circle data-k="head" cx="12" cy="7" r="3.5"/><path data-k="body" d="M5 20c.8-3.6 3.6-6 7-6s6.2 2.4 7 6"/>',
  site: '<rect data-k="frame" x="3" y="4" width="18" height="16" rx="3"/><path data-k="bar" d="M3 9h18"/><path data-k="l1" d="M7 13h6"/><path data-k="l2" d="M7 16h4"/>',
  sheet: '<rect data-k="frame" x="4" y="3" width="16" height="18" rx="2.5"/><path data-k="r1" d="M4 9h16"/><path data-k="r2" d="M4 15h16"/><path data-k="col" d="M10 3v18"/>',
  bridge: '<path data-k="lb" d="M8 7 3 12l5 5"/><path data-k="rb" d="M16 7l5 5-5 5"/><path data-k="sl" d="M14 4l-4 16"/>',
  db: '<path data-k="body" d="M5 5.5v13c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8v-13"/><path data-k="band" d="M5 12c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8"/><ellipse data-k="top" cx="12" cy="5.5" rx="7" ry="2.8"/>',
  board: '<rect data-k="frame" x="3" y="3" width="18" height="18" rx="3"/><path data-k="line" d="M7 15l3-3 3 2 4-5"/><circle data-k="dot" cx="17" cy="9" r="1.1"/>',
};

/** أيقونة كاملة بعلامة data-tg ليعرفها المحرّك. */
export function icon(name, { size, sw = 1.8, cls = '' } = {}) {
  const wh = size ? ` width="${size}" height="${size}"` : '';
  return `<svg${wh} class="tg ${cls}" data-tg="${name}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[name]}</svg>`;
}
/** الأجزاء الداخلية وحدها، لتُوضع داخل رسمٍ أكبر (مثل مدار صفحة الاجتماع). */
export const iconG = (name) => `<g class="tg" data-tg="${name}">${ICON[name]}</g>`;

// ---------- أدوات الحركة ----------
const SHAPES = 'path,circle,rect,ellipse,line,polyline';
const running = new WeakMap();
function A(set, el, kf, o) {
  if (!el) return;
  const a = el.animate(kf, { fill: 'backwards', ...o });
  set.push(a);
}
function draw(set, el, delay = 0, duration = 420) {
  if (!el) return;
  const list = el.matches(SHAPES) ? [el] : [...el.querySelectorAll(SHAPES)];
  list.forEach((s, i) => {
    let len = 0;
    try { len = s.getTotalLength(); } catch {}
    if (!len) return;
    A(set, s, [{ strokeDasharray: `${len} ${len}`, strokeDashoffset: len }, { strokeDasharray: `${len} ${len}`, strokeDashoffset: 0 }], { duration, delay: delay + i * 60, easing: EASE });
  });
}
const pop = (set, el, from = 0.55, delay = 0, curve = BOUNCY) =>
  A(set, el, [{ transform: `scale(${from})` }, { transform: 'scale(1)' }], { ...curve, delay });
const from = (set, el, t, delay = 0, curve = BOUNCY) =>
  A(set, el, [{ transform: t }, { transform: 'none' }], { ...curve, delay });

// ---------- الحركات: «enter» عند الظهور، و«tap» عند اللمس والمرور ----------
const MOVES = {
  theme(r, p, set, mode) {
    const dark = document.documentElement.dataset.theme === 'dark';
    if (mode === 'switch') {
      // دخول الرمز الجديد دائرًا من الخفاء، وأشعة الشمس تتفتّح واحدًا بعد واحد
      if (dark) {
        from(set, p('sunG'), 'rotate(-140deg) scale(.2)');
        p('ray', true).forEach((e, i) => pop(set, e, 0, 90 + i * 35, SNAPPY));
      } else from(set, p('moonG'), 'rotate(120deg) scale(.2)');
      return;
    }
    if (dark) {
      A(set, p('rays'), [{ transform: 'rotate(0)' }, { transform: 'rotate(45deg)' }], { ...BOUNCY });
      A(set, p('core'), [{ transform: 'scale(1)' }, { transform: 'scale(.78)' }, { transform: 'scale(1)' }], { duration: 420, easing: EASE });
    } else {
      A(set, p('moon'), [{ transform: 'rotate(0)' }, { transform: 'rotate(-24deg)' }, { transform: 'rotate(14deg)' }, { transform: 'rotate(-6deg)' }, { transform: 'rotate(0)' }], { duration: 720, easing: EASE });
    }
  },
  out(r, p, set) {
    A(set, p('arrow'), [{ transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(2px)' }, { transform: 'translateX(0)' }], { duration: 560, easing: EASE });
    A(set, p('door'), [{ transform: 'scaleX(1)' }, { transform: 'scaleX(.86)' }, { transform: 'scaleX(1)' }], { duration: 420, easing: EASE });
  },
  sound(r, p, set) {
    A(set, p('spk'), [{ transform: 'scale(1)' }, { transform: 'scale(.82)' }, { transform: 'scale(1)' }], { duration: 380, easing: EASE });
    if (r.closest('[aria-pressed="false"]')) { pop(set, p('mute'), 0, 60); return; }
    draw(set, p('w1'), 90, 300); draw(set, p('w2'), 190, 340);
  },
  check(r, p, set) { pop(set, r, 0.6); draw(set, p('tick'), 80, 460); },
  inbox(r, p, set) { draw(set, p('box'), 0, 480); from(set, p('tray'), 'translateY(-6px)', 120); },
  teacher(r, p, set) {
    draw(set, p('body'), 0, 520);
    A(set, p('head'), [{ transform: 'translateY(0)' }, { transform: 'translateY(-3px)' }, { transform: 'translateY(.5px)' }, { transform: 'translateY(-1.6px)' }, { transform: 'translateY(0)' }], { duration: 760, easing: EASE, delay: 60 });
  },
  site(r, p, set) { pop(set, p('frame'), 0.8); draw(set, p('bar'), 80, 300); draw(set, p('l1'), 200, 300); draw(set, p('l2'), 300, 280); },
  sheet(r, p, set) { pop(set, p('frame'), 0.8); draw(set, p('r1'), 90, 300); draw(set, p('r2'), 190, 300); draw(set, p('col'), 290, 340); },
  bridge(r, p, set) {
    from(set, p('lb'), 'translateX(4px)'); from(set, p('rb'), 'translateX(-4px)', 40);
    from(set, p('sl'), 'rotate(-35deg) scale(.6)', 90); draw(set, p('sl'), 90, 360);
  },
  db(r, p, set) { from(set, p('top'), 'translateY(-7px)', 0); draw(set, p('body'), 80, 460); draw(set, p('band'), 260, 340); },
  board(r, p, set) { pop(set, p('frame'), 0.82); draw(set, p('line'), 80, 520); pop(set, p('dot'), 0, 520); },
};

/** شغّل حركة أيقونة. mode: tap (افتراضي) أو enter أو switch. */
export function tgPlay(root, mode = 'tap') {
  if (!root || REDUCED.matches) return;
  const name = root.dataset.tg, move = MOVES[name];
  if (!move) return;
  const prev = running.get(root);
  if (prev && mode !== 'switch' && prev.some((a) => a.playState === 'running')) return; // لا نقطع حركةً جارية
  prev?.forEach((a) => a.cancel());
  const set = [];
  const p = (k, all) => (all ? [...root.querySelectorAll(`[data-k="${k}"]`)] : root.querySelector(`[data-k="${k}"]`));
  if (mode === 'enter' && name !== 'theme') pop(set, root, 0.4);
  move(root, p, set, mode);
  running.set(root, set);
}

// ---------- الربط التلقائي ----------
const bound = new WeakSet();
const seen = new WeakSet();
const io = 'IntersectionObserver' in window ? new IntersectionObserver((ents) => {
  let k = 0;
  for (const e of ents) {
    if (!e.isIntersecting || seen.has(e.target)) continue;
    seen.add(e.target); io.unobserve(e.target);
    const t = e.target;
    setTimeout(() => tgPlay(t, 'enter'), 80 * k++);
  }
}, { threshold: 0.6 }) : null;

function bind(svg) {
  if (bound.has(svg)) return;
  bound.add(svg);
  if (svg.dataset.tgEnter !== 'off') io?.observe(svg);
  if (svg.dataset.tgHover === 'off') return;
  const host = svg.closest('button, a, .node, .empty, [data-tg-host]') || svg.parentElement;
  host.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') tgPlay(svg); });
  host.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') tgPlay(svg); });
  host.addEventListener('focus', () => { if (host.matches(':focus-visible')) tgPlay(svg); });
}
function scan(rootEl = document) { rootEl.querySelectorAll?.('[data-tg]').forEach(bind); }
scan();
new MutationObserver((muts) => {
  for (const m of muts) for (const n of m.addedNodes) if (n.nodeType === 1) { if (n.matches('[data-tg]')) bind(n); scan(n); }
}).observe(document.documentElement, { childList: true, subtree: true });
