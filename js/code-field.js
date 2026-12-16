// خانة رمز الدخول — خاناتٌ منفصلة لكل حرف، على طريقة renderloop.ui:
//   رمزٌ خاطئ: تحمرّ الخانات ثم تسقط واحدةً بعد أخرى كأحجار الدومينو، وتتساقط حروفها، ثم تقوم فارغة.
//   رمزٌ صحيح: تخضرّ الخانات موجةً، ويُختم الزر بختم «تمّ التحقق».
// ومعها عينٌ تفاعلية: مغمضةٌ والرمز مخفي؛ إذا فُتحت ظهر الرمز وتبع بؤبؤها الفأرة، وإذا أُغمضت كفّت عن التتبّع.

const MIN = 8, MAX = 12, IDLE = 750;
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)');
const SPRING = 'cubic-bezier(.3,1.55,.5,1)';

const EYE = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <g class="eye-open"><path d="M2 12c2.6-4.6 6-7 10-7s7.4 2.4 10 7c-2.6 4.6-6 7-10 7s-7.4-2.4-10-7z"/>
    <g class="eye-ball"><circle cx="12" cy="12" r="3.6" fill="currentColor" fill-opacity=".14"/><g class="eye-pupil"><circle cx="12" cy="12" r="1.8" fill="currentColor" stroke="none"/><circle cx="12.8" cy="11.2" r=".55" fill="var(--surface)" stroke="none"/></g></g></g>
  <g class="eye-shut"><path d="M2.5 11c2.6 3.7 6 5.6 9.5 5.6s6.9-1.9 9.5-5.6"/><path d="M6.2 14.6l-1.3 2.1M12 16.6v2.5M17.8 14.6l1.3 2.1"/></g>
</svg>`;

/**
 * @param {HTMLElement} host مكانها في الصفحة
 * @param {{verify:(code:string)=>Promise<{ok:boolean,msg?:string}>, onSuccess:(code:string)=>void, label?:string, button?:string, compact?:boolean, note?:string}} o
 */
export function codeField(host, o) {
  const label = o.label || 'رمز الدخول';
  host.innerHTML = `<div class="otp${o.compact ? ' compact' : ''}">
    <div class="otp-top"><label class="otp-label" for="otpIn">${label}</label>
      <button type="button" class="otp-eye" aria-pressed="false" aria-label="أظهر الرمز" title="أظهر الرمز">${EYE}</button></div>
    <div class="otp-wrap"><div class="otp-boxes" dir="ltr"></div>
      <input id="otpIn" class="otp-input" dir="ltr" autocomplete="one-time-code" autocapitalize="characters" autocorrect="off" spellcheck="false" maxlength="${MAX}" inputmode="text" aria-describedby="otpErr"></div>
    <p class="err" id="otpErr" aria-live="polite">${o.note || ''}</p>
    <button type="button" class="btn otp-go"><span class="otp-lbl">${o.button || 'ادخل'}</span><span class="otp-stamp" aria-hidden="true">✓ تمّ التحقق</span></button>
  </div>`;
  const root = host.firstElementChild;
  const boxes = root.querySelector('.otp-boxes'), input = root.querySelector('.otp-input');
  const err = root.querySelector('.err'), go = root.querySelector('.otp-go'), eyeBtn = root.querySelector('.otp-eye');
  let shown = false, busy = false, idle = 0;

  // ---------- رسم الخانات ----------
  function paint(popAt = -1) {
    const v = input.value, n = Math.max(MIN, v.length);
    while (boxes.children.length < n) {
      const b = document.createElement('span'); b.className = 'otp-box'; b.innerHTML = '<i></i>'; boxes.append(b);
      if (boxes.children.length > MIN && !REDUCED.matches) b.animate([{ transform: 'scale(.4)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 380, easing: SPRING });
    }
    while (boxes.children.length > n) boxes.lastElementChild.remove();
    boxes.style.setProperty('--n', n);
    [...boxes.children].forEach((b, i) => {
      const ch = v[i] || '';
      b.firstElementChild.textContent = ch ? (shown ? ch : '•') : '';
      b.classList.toggle('filled', !!ch);
      b.classList.toggle('active', document.activeElement === input && i === Math.min(v.length, n - 1) && !busy);
      if (i === popAt && ch && !REDUCED.matches) b.firstElementChild.animate([{ transform: 'translateY(8px) scale(.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: SPRING });
    });
  }
  input.addEventListener('input', () => {
    if (busy) return;
    const before = boxes.querySelectorAll('.filled').length;
    input.value = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, MAX);
    err.textContent = '';
    paint(input.value.length > before ? input.value.length - 1 : -1);
    clearTimeout(idle);
    if (input.value.length >= MIN) idle = setTimeout(submit, IDLE); // يُتحقّق منه تلقائيًّا إذا توقّف عن الكتابة
  });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
  input.addEventListener('focus', () => paint()); input.addEventListener('blur', () => paint());
  boxes.addEventListener('pointerdown', (e) => { e.preventDefault(); input.focus(); });
  go.addEventListener('click', submit);

  // ---------- التحقق ----------
  async function submit() {
    clearTimeout(idle);
    if (busy) return;
    const code = input.value;
    if (code.length < 6) { err.textContent = 'اكتب الرمز كاملًا.'; shake(); return; }
    busy = true; go.classList.add('busy'); go.disabled = true; paint();
    let r;
    try { r = await o.verify(code); } catch { r = { ok: false, msg: 'تعذّر الاتصال. أعد المحاولة.', net: true }; }
    if (r.ok) return success(code);
    await fail(r.msg || 'الرمز غير صحيح.', r.net);
    busy = false; go.classList.remove('busy'); go.disabled = false; paint(); input.focus();
  }

  function shake() {
    if (REDUCED.matches) return;
    boxes.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(-3px)' }, { transform: 'none' }], { duration: 320 });
  }

  // سقوط الدومينو: كل خانةٍ تميل على جارتها ثم تسقط، وحرفها يتدحرج إلى أسفل
  async function fail(msg, net) {
    err.textContent = msg;
    const list = [...boxes.children];
    list.forEach((b) => b.classList.add('bad'));
    shake();
    if (REDUCED.matches || net) { await wait(700); list.forEach((b) => b.classList.remove('bad')); if (!net) { input.value = ''; } return; }
    await wait(330);
    const step = 85;
    const anims = list.map((b, i) => {
      const ch = b.firstElementChild;
      ch.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${4 + (i % 3) * 3}px, 46px) rotate(${i % 2 ? 38 : -30}deg)`, opacity: 0 }],
        { duration: 520, delay: i * step + 140, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'forwards' });
      return b.animate([
        { transform: 'rotate(0)', offset: 0 },
        { transform: 'rotate(14deg)', offset: 0.35 },
        { transform: 'rotate(70deg) translateY(4px)', offset: 0.82 },
        { transform: 'rotate(64deg) translateY(4px)', offset: 1 },
      ], { duration: 520, delay: i * step, easing: 'cubic-bezier(.55,0,.75,.4)', fill: 'forwards' });
    });
    await Promise.all(anims.map((a) => a.finished));
    await wait(260);
    input.value = '';
    list.forEach((b, i) => {
      b.getAnimations().forEach((a) => a.cancel());
      b.firstElementChild.getAnimations().forEach((a) => a.cancel());
      b.classList.remove('bad', 'filled'); b.firstElementChild.textContent = '';
      b.animate([{ transform: 'translateY(18px) scale(.7)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, delay: i * 40, easing: SPRING, fill: 'backwards' });
    });
    paint();
  }

  // النجاح: موجةٌ خضراء على الخانات، ثم ختمٌ على الزر
  async function success(code) {
    err.textContent = '';
    const list = [...boxes.children];
    list.forEach((b, i) => setTimeout(() => {
      b.classList.add('good');
      if (!REDUCED.matches) b.animate([{ transform: 'none' }, { transform: 'translateY(-5px)' }, { transform: 'none' }], { duration: 300, easing: SPRING });
    }, i * 55));
    await wait(list.length * 55 + 120);
    go.classList.remove('busy'); go.classList.add('done');
    const st = go.querySelector('.otp-stamp');
    if (!REDUCED.matches) {
      st.animate([{ transform: 'translate(-50%,-50%) scale(2.4) rotate(-16deg)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(.92) rotate(-6deg)', opacity: 1, offset: 0.7 }, { transform: 'translate(-50%,-50%) scale(1) rotate(-6deg)', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.2,.9,.3,1)', fill: 'forwards' });
      setTimeout(() => go.animate([{ transform: 'none' }, { transform: 'translateY(2px) scale(.985)' }, { transform: 'none' }], { duration: 220 }), 290);
    }
    await wait(950);
    o.onSuccess(code);
  }

  // ---------- العين ----------
  const ball = root.querySelector('.eye-ball'), pupil = root.querySelector('.eye-pupil'), lid = root.querySelector('.eye-open');
  let tx = 0, ty = 0, x = 0, y = 0, raf = 0, blinkT = 0;
  const onMove = (e) => {
    const r = eyeBtn.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 160);
    tx = (dx / d) * k; ty = (dy / d) * k;
  };
  const loop = () => {
    x += (tx - x) * 0.22; y += (ty - y) * 0.22;
    ball.setAttribute('transform', `translate(${(x * 2.4).toFixed(2)} ${(y * 1.6).toFixed(2)})`);
    pupil.setAttribute('transform', `translate(${(x * 1.1).toFixed(2)} ${(y * 0.9).toFixed(2)})`);
    raf = requestAnimationFrame(loop);
  };
  const blink = () => {
    if (!shown) return;
    if (!REDUCED.matches) lid.animate([{ transform: 'scaleY(1)' }, { transform: 'scaleY(.08)' }, { transform: 'scaleY(1)' }], { duration: 170, easing: 'ease-in-out' });
    blinkT = setTimeout(blink, 2600 + Math.random() * 4200);
  };
  function setShown(v) {
    shown = v;
    eyeBtn.setAttribute('aria-pressed', v);
    eyeBtn.setAttribute('aria-label', v ? 'أخفِ الرمز' : 'أظهر الرمز'); eyeBtn.title = eyeBtn.getAttribute('aria-label');
    root.classList.toggle('reveal', v);
    paint();
    if (v) {
      if (!REDUCED.matches) lid.animate([{ transform: 'scaleY(.08)' }, { transform: 'scaleY(1.08)', offset: 0.7 }, { transform: 'scaleY(1)' }], { duration: 300, easing: 'ease-out' });
      window.addEventListener('pointermove', onMove, { passive: true });
      cancelAnimationFrame(raf); if (!REDUCED.matches) raf = requestAnimationFrame(loop);
      clearTimeout(blinkT); blinkT = setTimeout(blink, 2400);
    } else {
      window.removeEventListener('pointermove', onMove);
      cancelAnimationFrame(raf); clearTimeout(blinkT);
      tx = ty = x = y = 0; ball.removeAttribute('transform'); pupil.removeAttribute('transform');
      if (!REDUCED.matches) root.querySelector('.eye-shut').animate([{ transform: 'scaleY(.3) translateY(-3px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 220, easing: 'ease-out' });
    }
  }
  eyeBtn.addEventListener('click', () => { setShown(!shown); input.focus(); });

  paint();
  if (o.autofocus !== false) setTimeout(() => input.focus(), 60);
  return { focus: () => input.focus(), destroy: () => setShown(false) };
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
