(() => {
  'use strict';

  const DURATION = 30; // seconds
  const SYMBOL = { '+': '+', '-': '−', '*': '×', '/': '÷' };

  const $ = (id) => document.getElementById(id);
  const screens = { home: $('screen-home'), level: $('screen-level'), mode: $('screen-mode'), game: $('screen-game'), over: $('screen-over') };
  const LEVELS = {
    easy: { name: 'سهل', base: 0, tone: 'tone-mint' },
    medium: { name: 'متوسط', base: 2, tone: 'tone-sun' },
    hard: { name: 'صعب', base: 4, tone: 'tone-rose' }
  };
  const MODE_NAME = { '+': 'جمع', '-': 'طرح', '*': 'ضرب', '/': 'قسمة', mix: 'مخلوط' };

  let level = 'easy';
  let mode = 'mix';
  let timed = true; // false = practice with no clock
  let state = null;
  let tick = null;

  // ---------- storage ----------
  const bestKey = (lv = level, m = mode) => `mm-best-${lv}-${m}`;
  const getBest = (lv, m) => {
    try { return parseInt(localStorage.getItem(bestKey(lv, m)) || '0', 10); } catch (_) { return 0; }
  };
  const setBest = (v) => { try { localStorage.setItem(bestKey(), String(v)); } catch (_) {} };
  const readJSON = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (_) { return d; } };
  const writeJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
  // Totals across all games, shown on the home page.
  const getStats = () => readJSON('mm-stats', { games: 0, correct: 0, best: 0 });

  function setBadge(el, text, tone) {
    el.textContent = text;
    el.className = 'badge ' + tone;
  }

  // ---------- helpers ----------
  const rand = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

  function show(name) {
    Object.values(screens).forEach((s) => s.classList.remove('active'));
    screens[name].classList.add('active');
  }

  function vibrate(ms) {
    if (navigator.vibrate) navigator.vibrate(ms);
  }

  // Each difficulty covers two steps of the tables; it moves up one step after 5 correct.
  function makeProblem(step) {
    const ops = mode === 'mix' ? ['+', '-', '*', '/'] : [mode];
    const op = ops[rand(0, ops.length - 1)];
    let a, b, ans;
    const addMax = [10, 20, 50, 100, 200, 500][step];
    const mulMax = [5, 9, 10, 12, 15, 20][step];
    const addMin = step >= 2 ? Math.floor(addMax / 5) : 1; // bigger levels skip tiny numbers
    const mulMin = step >= 4 ? 4 : 2;
    switch (op) {
      case '+':
        a = rand(addMin, addMax); b = rand(addMin, addMax); ans = a + b; break;
      case '-':
        a = rand(addMin * 2, addMax); b = rand(addMin, a - 1); ans = a - b; break; // never negative
      case '*':
        a = rand(mulMin, mulMax); b = rand(mulMin, Math.min(mulMax, 12)); ans = a * b; break;
      case '/':
        b = rand(mulMin, Math.min(mulMax, 12)); ans = rand(mulMin, mulMax); a = b * ans; break; // always whole
    }
    return { text: `${a} ${SYMBOL[op]} ${b}`, ans };
  }

  // ---------- theme ----------
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  function applyTheme(t) {
    document.documentElement.dataset.theme = t;
    themeMeta.setAttribute('content', t === 'dark' ? '#0c1424' : '#f2f7ff');
    $('theme-label').textContent = t === 'dark' ? 'فاتح' : 'داكن'; // names the mode the button switches to
  }
  applyTheme(document.documentElement.dataset.theme || 'light');
  $('btn-theme').addEventListener('click', () => {
    const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('mm-theme', t); } catch (_) {}
    applyTheme(t);
  });
  // Follow the phone's setting until the player picks one.
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
    let saved = null;
    try { saved = localStorage.getItem('mm-theme'); } catch (_) {}
    if (!saved) applyTheme(e.matches ? 'dark' : 'light');
  });

  // ---------- home ----------
  function openHome() {
    const st = getStats();
    $('home-best').textContent = st.best;
    $('home-games').textContent = st.games;
    $('home-correct').textContent = st.correct;
    const last = readJSON('mm-last', null);
    const cont = $('btn-continue');
    if (last && LEVELS[last.level] && MODE_NAME[last.mode]) {
      $('continue-label').textContent = `${MODE_NAME[last.mode]} · ${LEVELS[last.level].name}` + (last.timed === false ? ' · بدون وقت' : '');
      cont.hidden = false;
    } else {
      cont.hidden = true;
    }
    show('home');
  }

  $('btn-play').addEventListener('click', () => show('level'));
  $('btn-continue').addEventListener('click', () => {
    const last = readJSON('mm-last', null);
    if (!last) return;
    level = last.level; mode = last.mode; timed = last.timed !== false;
    start();
  });

  // Back buttons: data-go names the screen to return to.
  document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.go === 'home') openHome(); else show(b.dataset.go);
  }));

  // ---------- difficulty & mode screens ----------
  try { timed = localStorage.getItem('mm-timed') !== '0'; } catch (_) {}

  function renderTiming() {
    document.querySelectorAll('[data-timed]').forEach((b) => b.setAttribute('aria-checked', String((b.dataset.timed === '1') === timed)));
    $('timing-hint').textContent = timed ? 'حل أكثر شي قبل ما يخلص الوقت' : 'تدرّب على راحتك، ولما تخلص اضغط ✕ وتشوف نتيجتك';
    $('modes').classList.toggle('untimed', !timed);
  }

  $('timing').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-timed]');
    if (!btn) return;
    timed = btn.dataset.timed === '1';
    try { localStorage.setItem('mm-timed', timed ? '1' : '0'); } catch (_) {}
    renderTiming();
  });

  function openModes() {
    renderTiming();
    setBadge($('level-badge'), LEVELS[level].name, LEVELS[level].tone);
    document.querySelectorAll('[data-best]').forEach((el) => { el.textContent = getBest(level, el.dataset.best); });
    show('mode');
  }

  $('levels').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-level]');
    if (!btn) return;
    level = btn.dataset.level;
    openModes();
  });

  $('modes').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-mode]');
    if (!btn) return;
    mode = btn.dataset.mode;
    start();
  });

  // ---------- game ----------
  function start() {
    const now = Date.now();
    state = { score: 0, wrong: 0, streak: 0, maxStreak: 0, input: '', problem: null, startAt: now, endAt: now + DURATION * 1000, over: false };
    screens.game.classList.toggle('untimed', !timed);
    $('btn-quit').setAttribute('aria-label', timed ? 'خروج' : 'إنهاء وشوف النتيجة');
    $('score').textContent = '0';
    $('streak').textContent = '0';
    setBadge($('game-badge'), `${MODE_NAME[mode]} · ${LEVELS[level].name}`, LEVELS[level].tone);
    writeJSON('mm-last', { level, mode, timed });
    next();
    show('game');
    clearInterval(tick);
    tick = setInterval(update, 100);
    update();
  }

  function next() {
    state.problem = makeProblem(LEVELS[level].base + Math.min(1, Math.floor(state.score / 5)));
    state.input = '';
    state.locked = false;
    $('question').textContent = state.problem.text;
    renderInput();
  }

  function renderInput() {
    const el = $('answer');
    el.textContent = state.input || ' ';
    el.classList.remove('ok', 'bad');
  }

  const clock = (ms) => {
    const t = Math.floor(ms / 1000);
    return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  };

  function update() {
    if (!timed) {
      $('time').textContent = clock(Date.now() - state.startAt);
      $('ring').style.strokeDashoffset = 0;
      $('ring').classList.remove('low');
      return;
    }
    const left = Math.max(0, state.endAt - Date.now());
    const secs = Math.ceil(left / 1000);
    $('time').textContent = secs;
    const ring = $('ring');
    const C = 2 * Math.PI * 19;
    ring.style.strokeDasharray = C;
    ring.style.strokeDashoffset = C * (1 - left / (DURATION * 1000));
    ring.classList.toggle('low', secs <= 5);
    if (left <= 0) end();
  }

  function press(k) {
    if (!state || state.over || state.locked) return;
    if (k === 'del') { state.input = state.input.slice(0, -1); renderInput(); return; }
    if (k === 'skip') {
      state.streak = 0;
      $('streak').textContent = '0';
      if (timed) { next(); return; }
      // Practice: show the right answer for a moment so the player learns it.
      state.locked = true;
      const el = $('answer');
      el.textContent = state.problem.ans;
      el.classList.add('reveal');
      setTimeout(() => { if (!state.over) { el.classList.remove('reveal'); next(); } }, 1000);
      return;
    }
    if (state.input.length >= 4) return;
    state.input += k;
    renderInput();
    check();
  }

  function check() {
    const target = String(state.problem.ans);
    if (state.input === target) {
      state.score++;
      state.streak++;
      state.maxStreak = Math.max(state.maxStreak, state.streak);
      $('score').textContent = state.score;
      $('streak').textContent = state.streak;
      state.locked = true;
      $('answer').classList.add('ok');
      vibrate(10);
      setTimeout(() => { if (!state.over) next(); }, 120);
    } else if (state.input.length >= target.length) {
      state.wrong++;
      state.streak = 0;
      $('streak').textContent = '0';
      state.locked = true;
      const el = $('answer');
      el.classList.add('bad');
      vibrate([30, 40, 30]);
      setTimeout(() => { if (!state.over) { state.input = ''; state.locked = false; renderInput(); } }, 300);
    }
  }

  function end() {
    if (state.over) return;
    state.over = true;
    clearInterval(tick);
    // Best scores only count for the timed challenge; practice still adds to totals.
    const best = getBest(level, mode);
    const isNew = timed && state.score > best;
    if (isNew) setBest(state.score);
    const st = getStats();
    writeJSON('mm-stats', { games: st.games + 1, correct: st.correct + state.score, best: timed ? Math.max(st.best, state.score) : st.best });
    $('result-label').textContent = timed ? 'انتهى الوقت!' : 'أحسنت!';
    $('st-last-label').textContent = timed ? 'الأفضل' : 'الوقت';
    $('final-score').textContent = state.score;
    $('new-best').hidden = !isNew;
    $('st-correct').textContent = state.score;
    $('st-wrong').textContent = state.wrong;
    $('st-streak').textContent = state.maxStreak;
    $('st-best').textContent = timed ? Math.max(best, state.score) : clock(Date.now() - state.startAt);
    setBadge($('over-mode'), `${MODE_NAME[mode]} · ${LEVELS[level].name}` + (timed ? '' : ' · بدون وقت'), LEVELS[level].tone);
    show('over');
  }

  // Use pointerdown so taps feel instant on iPhone.
  $('keypad').addEventListener('pointerdown', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    e.preventDefault();
    press(btn.dataset.k);
  });

  // Physical keyboard support (desktop testing).
  document.addEventListener('keydown', (e) => {
    if (!screens.game.classList.contains('active')) return;
    if (/^[0-9]$/.test(e.key)) press(e.key);
    else if (e.key === 'Backspace') press('del');
    else if (e.key === 'Enter') press('skip');
  });

  $('btn-again').addEventListener('click', start);
  $('btn-mode').addEventListener('click', openModes);
  $('btn-home').addEventListener('click', openHome);
  $('btn-quit').addEventListener('click', () => {
    if (!state || state.over) return;
    if (!timed) { end(); return; } // practice ends here and shows the summary
    state.over = true; // quitting a timed game doesn't count
    clearInterval(tick);
    openHome();
  });

  openHome();

  // ---------- offline ----------
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
})();
