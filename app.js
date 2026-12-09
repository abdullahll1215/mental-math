(() => {
  'use strict';

  const DURATION = 30; // seconds
  const SYMBOL = { '+': '+', '-': '−', '*': '×', '/': '÷' };

  const $ = (id) => document.getElementById(id);
  const screens = { home: $('screen-home'), mode: $('screen-mode'), game: $('screen-game'), over: $('screen-over') };
  const LEVELS = {
    easy: { name: 'سهل', base: 0, color: '#4ade80' },
    medium: { name: 'متوسط', base: 2, color: '#facc15' },
    hard: { name: 'صعب', base: 4, color: '#f87171' }
  };
  const MODE_NAME = { '+': 'جمع', '-': 'طرح', '*': 'ضرب', '/': 'قسمة', mix: 'مخلوط' };

  let level = 'easy';
  let mode = 'mix';
  let state = null;
  let tick = null;

  // ---------- storage ----------
  const bestKey = (lv = level, m = mode) => `mm-best-${lv}-${m}`;
  const getBest = (lv, m) => {
    try { return parseInt(localStorage.getItem(bestKey(lv, m)) || '0', 10); } catch (_) { return 0; }
  };
  const setBest = (v) => { try { localStorage.setItem(bestKey(), String(v)); } catch (_) {} };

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

  // ---------- difficulty & mode screens ----------
  function openModes() {
    const lv = LEVELS[level];
    const badge = $('level-badge');
    badge.textContent = lv.name;
    badge.style.setProperty('--lv', lv.color);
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

  $('btn-back').addEventListener('click', () => show('home'));

  // ---------- game ----------
  function start() {
    state = { score: 0, wrong: 0, streak: 0, maxStreak: 0, input: '', problem: null, endAt: Date.now() + DURATION * 1000, over: false };
    $('score').textContent = '0';
    $('streak').textContent = '0';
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

  function update() {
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
    if (k === 'skip') { state.streak = 0; $('streak').textContent = '0'; next(); return; }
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
    const best = getBest(level, mode);
    const isNew = state.score > best;
    if (isNew) setBest(state.score);
    $('final-score').textContent = state.score;
    $('new-best').hidden = !isNew;
    $('st-correct').textContent = state.score;
    $('st-wrong').textContent = state.wrong;
    $('st-streak').textContent = state.maxStreak;
    $('st-best').textContent = Math.max(best, state.score);
    $('over-mode').textContent = `${MODE_NAME[mode]} · ${LEVELS[level].name}`;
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
  $('btn-home').addEventListener('click', () => show('home'));

  // ---------- offline ----------
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
})();
