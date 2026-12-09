(() => {
  'use strict';

  const DURATION = 30; // seconds
  const SYMBOL = { '+': '+', '-': '−', '*': '×', '/': '÷' };

  const $ = (id) => document.getElementById(id);
  const screens = { home: $('screen-home'), game: $('screen-game'), over: $('screen-over') };

  let ops = ['+', '-', '*', '/'];
  let state = null;
  let tick = null;

  // ---------- storage ----------
  const bestKey = () => 'mm-best-' + [...ops].sort().join('');
  const getBest = () => parseInt(localStorage.getItem(bestKey()) || '0', 10);
  const setBest = (v) => localStorage.setItem(bestKey(), String(v));

  try {
    const saved = JSON.parse(localStorage.getItem('mm-ops') || 'null');
    if (Array.isArray(saved) && saved.length) ops = saved;
  } catch (_) {}

  // ---------- helpers ----------
  const rand = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

  function show(name) {
    Object.values(screens).forEach((s) => s.classList.remove('active'));
    screens[name].classList.add('active');
  }

  function vibrate(ms) {
    if (navigator.vibrate) navigator.vibrate(ms);
  }

  // Difficulty grows every 5 correct answers.
  function makeProblem(level) {
    const op = ops[rand(0, ops.length - 1)];
    let a, b, ans;
    const addMax = [10, 20, 50, 100, 200][Math.min(level, 4)];
    const mulMax = [5, 9, 12, 15, 20][Math.min(level, 4)];
    switch (op) {
      case '+':
        a = rand(1, addMax); b = rand(1, addMax); ans = a + b; break;
      case '-':
        a = rand(2, addMax); b = rand(1, a); ans = a - b; break; // never negative
      case '*':
        a = rand(2, mulMax); b = rand(2, Math.min(mulMax, 12)); ans = a * b; break;
      case '/':
        b = rand(2, Math.min(mulMax, 12)); ans = rand(1, mulMax); a = b * ans; break; // always whole
    }
    return { text: `${a} ${SYMBOL[op]} ${b}`, ans };
  }

  // ---------- home ----------
  function renderOps() {
    document.querySelectorAll('.op').forEach((btn) => {
      const on = ops.includes(btn.dataset.op);
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-pressed', on);
    });
    $('home-best').textContent = getBest();
  }

  $('ops').addEventListener('click', (e) => {
    const btn = e.target.closest('.op');
    if (!btn) return;
    const op = btn.dataset.op;
    if (ops.includes(op)) {
      if (ops.length === 1) { btn.classList.add('shake'); setTimeout(() => btn.classList.remove('shake'), 400); return; }
      ops = ops.filter((o) => o !== op);
    } else {
      ops.push(op);
    }
    localStorage.setItem('mm-ops', JSON.stringify(ops));
    renderOps();
  });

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
    state.problem = makeProblem(Math.floor(state.score / 5));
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
    const best = getBest();
    const isNew = state.score > best;
    if (isNew) setBest(state.score);
    $('final-score').textContent = state.score;
    $('new-best').hidden = !isNew;
    $('st-correct').textContent = state.score;
    $('st-wrong').textContent = state.wrong;
    $('st-streak').textContent = state.maxStreak;
    $('st-best').textContent = Math.max(best, state.score);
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

  $('btn-start').addEventListener('click', start);
  $('btn-again').addEventListener('click', start);
  $('btn-home').addEventListener('click', () => { renderOps(); show('home'); });

  renderOps();

  // ---------- offline ----------
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
})();
