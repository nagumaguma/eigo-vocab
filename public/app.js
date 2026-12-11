(() => {
  'use strict';

  const SRS_INTERVALS_MS = [
    0,
    10 * 60 * 1000,         // box 1: 10 minutes
    24 * 60 * 60 * 1000,    // box 2: 1 day
    3 * 24 * 60 * 60 * 1000,// box 3: 3 days
    7 * 24 * 60 * 60 * 1000,// box 4: 7 days
    21 * 24 * 60 * 60 * 1000// box 5: 21 days
  ];
  // 日単位の間隔は少し早めに期限とし、翌日の学習時刻が前日より早くても復習に入れる
  const DUE_SLACK_MS = 8 * 60 * 60 * 1000;

  const MODE_LABELS = {
    quiz: '4択ドリル',
    cloze: '例文穴埋め',
    flashcard: 'フラッシュカード',
    listening: 'リスニング4択',
    weak: '弱点・復習集中',
    typing: '英語入力',
    today: '今日の学習',
  };

  const TODAY_QUICK_SIZE = 10;
  const TODAY_DEEP_SIZE = 30;
  const MAX_RETRIES_PER_WORD = 3;
  const SOON_WINDOW_MS = 30 * 60 * 1000;

  const IRREGULAR_FORMS = {
    be: ['am', 'is', 'are', 'was', 'were', 'been', 'being'],
    begin: ['began', 'begun', 'beginning'],
    become: ['became', 'becoming'],
    break: ['broke', 'broken', 'breaking'],
    bring: ['brought', 'bringing'],
    build: ['built', 'building'],
    buy: ['bought', 'buying'],
    choose: ['chose', 'chosen', 'choosing'],
    come: ['came', 'coming'],
    deal: ['dealt', 'dealing'],
    drive: ['drove', 'driven', 'driving'],
    find: ['found', 'finding'],
    forget: ['forgot', 'forgotten', 'forgetting'],
    get: ['got', 'gotten', 'getting'],
    give: ['gave', 'given', 'giving'],
    go: ['went', 'gone', 'going', 'goes'],
    grow: ['grew', 'grown', 'growing'],
    have: ['has', 'had', 'having'],
    hear: ['heard', 'hearing'],
    hold: ['held', 'holding'],
    keep: ['kept', 'keeping'],
    leave: ['left', 'leaving'],
    lend: ['lent', 'lending'],
    lose: ['lost', 'losing'],
    make: ['made', 'making'],
    meet: ['met', 'meeting'],
    pay: ['paid', 'paying'],
    run: ['ran', 'running'],
    sell: ['sold', 'selling'],
    send: ['sent', 'sending'],
    show: ['shown', 'showed', 'showing'],
    sit: ['sat', 'sitting'],
    speak: ['spoke', 'spoken', 'speaking'],
    spend: ['spent', 'spending'],
    stand: ['stood', 'standing'],
    take: ['took', 'taken', 'taking'],
    teach: ['taught', 'teaching'],
    tell: ['told', 'telling'],
    understand: ['understood', 'understanding'],
    wear: ['wore', 'worn', 'wearing'],
    win: ['won', 'winning'],
    write: ['wrote', 'written', 'writing'],
  };

  const STORAGE_PROGRESS_KEY = 'eigo_vocab_progress_v1';
  const STORAGE_CUSTOM_KEY = 'eigo_vocab_custom_words_v1';

  const state = {
    words: [],
    progress: null,
    hasApi: false,
    selectedLevel: '1',
    selectedMode: 'cloze',
    selectedSize: 20,
    activeView: 'study',
    session: null,
    autoAdvanceTimer: null,
    speedTimerRaf: null,
    saveTimer: null,
  };

  function defaultProgressData() {
    return {
      version: 1,
      settings: {
        dailyGoal: 50,
        sessionSize: 20,
        autoSpeak: true,
        autoAdvance: false,
        theme: 'light',
        speechRate: 0.95,
        speedTimerSeconds: 'auto',
        dailyNewLimit: 20,
        answerStyle: 'auto',
      },
      cards: {},
      dailyLogs: {},
      dailyNew: {},
      streak: { current: 0, best: 0, lastStudyDate: null },
      updatedAt: null,
    };
  }

  function loadLocalJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function saveLocalJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (_) {}
  }

  const $ = (id) => document.getElementById(id);

  function dayKey(date) {
    const d = new Date(date);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function todayKey() {
    return dayKey(Date.now());
  }

  function yesterdayKey() {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return dayKey(d);
  }

  function nextDueAt(box, now) {
    const interval = SRS_INTERVALS_MS[box];
    return now + (box >= 2 ? interval - DUE_SLACK_MS : interval);
  }

  function shuffle(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function getCard(wordId) {
    return state.progress.cards[wordId] || null;
  }

  function getCardStatus(wordId) {
    const card = getCard(wordId);
    if (!card) return { key: 'new', label: '未学習' };
    if (card.box === 0 && card.wrong > 0) return { key: 'weak', label: '苦手' };
    if (card.box >= 5) return { key: 'mastered', label: '習得済' };
    if (card.box >= 3) return { key: 'mastered', label: '定着' };
    return { key: 'learning', label: '学習中' };
  }

  function isMastered(wordId) {
    const card = getCard(wordId);
    return Boolean(card && card.box >= 3);
  }

  function isDueOrWeak(wordId, now) {
    const card = getCard(wordId);
    if (!card) return false;
    if (card.box === 0 && card.wrong > 0) return true;
    return typeof card.dueAt === 'number' && card.dueAt <= now;
  }

  function isTouchDevice() {
    return window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 640;
  }

  // 今日の学習では、定着の段階に合わせて思い出す負荷を上げていく
  function pickFormat(mode, word) {
    if (mode === 'weak') return 'cloze';
    if (mode !== 'today') return mode;
    const card = getCard(word.id);
    if (!card || card.box === 0) return 'quiz';
    if (card.box === 1) return 'cloze';
    const style = state.progress.settings.answerStyle || 'auto';
    if (style === 'type') return 'typing';
    if (style === 'tap') return 'flashcard';
    return isTouchDevice() ? 'flashcard' : 'typing';
  }

  function getTodayPlan() {
    const now = Date.now();
    const limit = Number(state.progress.settings.dailyNewLimit || 20);
    const learnedNew = (state.progress.dailyNew || {})[todayKey()] || 0;
    const due = [];
    const fresh = [];
    let soon = 0;
    for (const w of state.words) {
      const card = getCard(w.id);
      if (!card) {
        fresh.push(w);
      } else if (isDueOrWeak(w.id, now)) {
        due.push(w);
      } else if (card.dueAt - now <= SOON_WINDOW_MS) {
        soon += 1;
      }
    }
    due.sort((a, b) => (getCard(a.id).dueAt || 0) - (getCard(b.id).dueAt || 0));
    // 自分で追加した単語を先に、あとはレベルの低い順に進める
    fresh.sort((a, b) => (b.custom ? 1 : 0) - (a.custom ? 1 : 0) || a.level - b.level);
    return { due, fresh, soon, newLeft: Math.min(fresh.length, Math.max(0, limit - learnedNew)) };
  }

  function buildTodayQueue(size, extraNew) {
    const plan = getTodayPlan();
    const due = plan.due.slice(0, size);
    const newAllowed = extraNew ? plan.fresh.length : plan.newLeft;
    const newCount = Math.max(0, Math.min(size - due.length, newAllowed));
    return [...shuffle(due), ...shuffle(plan.fresh.slice(0, newCount))];
  }

  function renderTodayCard() {
    const plan = getTodayPlan();
    const hasWork = plan.due.length + plan.newLeft > 0;
    $('today-due').textContent = String(plan.due.length);
    $('today-new').textContent = String(plan.newLeft);
    let note = '復習を先に出し、残りを新しい単語で埋めます。間違えた語は正解するまで戻ってきます。';
    if (!hasWork && plan.soon > 0) {
      note = `今日の分は完了です。${plan.soon}語が30分以内に復習へ戻ります。`;
    } else if (!hasWork) {
      note = '今日の分は完了です。続けるなら新しい単語を先取りできます。';
    }
    $('today-note').textContent = note;
    $('today-actions').classList.toggle('is-hidden', !hasWork);
    $('today-extra-btn').classList.toggle('is-hidden', hasWork || plan.fresh.length === 0);
    return hasWork;
  }

  function startToday(size, extraNew = false) {
    startSession(null, { mode: 'today', size, extraNew });
  }

  function normalizeAnswer(str) {
    return String(str || '')
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[\u2019`]/g, "'")
      .replace(/[.,!?]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function editDistance(a, b) {
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i += 1) {
      const row = [i];
      for (let j = 1; j <= b.length; j += 1) {
        row[j] = Math.min(row[j - 1] + 1, prev[j] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      prev = row;
    }
    return prev[b.length];
  }

  // 見出し語そのものと、例文に出てくる活用形のどちらで答えても正解にする
  function getAcceptedAnswers(word) {
    const accepted = [normalizeAnswer(word.word)];
    const match = (word.example || '').match(buildWordPattern(word.word));
    if (match) accepted.push(normalizeAnswer(match[0]));
    return accepted;
  }

  function gradeTyped(word, input) {
    const typed = normalizeAnswer(input);
    const accepted = getAcceptedAnswers(word);
    if (accepted.includes(typed)) return 'correct';
    const isNear = accepted.some((ans) => {
      const allowed = ans.length >= 7 ? 2 : ans.length >= 4 ? 1 : 0;
      return allowed > 0 && editDistance(typed, ans) <= allowed;
    });
    return isNear ? 'near' : 'wrong';
  }

  function makeTypingMask(rawWord) {
    return rawWord
      .trim()
      .split(/\s+/)
      .map((tok, i) => (i === 0 ? tok[0] + '_'.repeat(tok.length - 1) : '_'.repeat(tok.length)))
      .join('  ');
  }

  function setTypingEnabled(enabled) {
    $('typing-input').disabled = !enabled;
    $('typing-submit-btn').disabled = !enabled;
    $('typing-giveup-btn').disabled = !enabled;
  }

  function setupTypingQuestion(word) {
    const input = $('typing-input');
    input.value = '';
    input.placeholder = '英語で入力';
    input.classList.remove('is-correct', 'is-wrong');
    setTypingEnabled(true);
    $('typing-meaning').textContent = word.meaning;
    $('typing-mask').textContent = makeTypingMask(word.word);
    input.focus({ preventScroll: true });
  }

  function handleTypedAnswer(giveUp) {
    const s = state.session;
    if (!s || s.answered || s.format !== 'typing') return;
    const input = $('typing-input');
    if (!giveUp && !normalizeAnswer(input.value)) return;
    // 日本語入力のままだと必ず不正解になるので、採点せずに打ち直してもらう
    if (!giveUp && /[^\x20-\x7e]/.test(normalizeAnswer(input.value))) {
      input.value = '';
      input.placeholder = '半角の英字で入力してください';
      return;
    }
    const word = s.queue[s.index];
    const result = giveUp ? 'wrong' : gradeTyped(word, input.value);

    s.answered = true;
    setTypingEnabled(false);
    input.blur();
    input.classList.add(result === 'correct' ? 'is-correct' : 'is-wrong');
    revealWordPromptOnAnswer(word, 'typing');

    if (result === 'near') {
      // つづりの打ち間違いは記録を下げず、同じセット内でもう一度出す
      requeueWord(word);
      showFeedback(word, false, false, true);
    } else {
      applySessionResult(word, result === 'correct');
      showFeedback(word, result === 'correct');
    }

    if (state.progress.settings.autoSpeak) speakText(word.word);
    if (result === 'correct' && state.progress.settings.autoAdvance) {
      state.autoAdvanceTimer = setTimeout(() => nextQuestion(), 800);
    }
  }

  function requeueWord(word) {
    const s = state.session;
    const count = s.retryCounts.get(word.id) || 0;
    if (count >= MAX_RETRIES_PER_WORD) return;
    s.retryCounts.set(word.id, count + 1);
    s.queue.splice(Math.min(s.queue.length, s.index + 4), 0, word);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function buildWordPattern(rawWord) {
    const tokens = rawWord.trim().split(/\s+/);
    const first = tokens[0].toLowerCase();
    const firstVariants = new Set([escapeRegex(first)]);
    if (IRREGULAR_FORMS[first]) {
      IRREGULAR_FORMS[first].forEach((f) => firstVariants.add(escapeRegex(f)));
    }
    if (first.length >= 3) {
      if (first.endsWith('e')) {
        firstVariants.add(escapeRegex(first.slice(0, -1)) + '(?:e|ed|es|ing|d|s)');
      } else if (first.endsWith('y')) {
        firstVariants.add(escapeRegex(first.slice(0, -1)) + '(?:y|ies|ied|ying|yed|ys)');
      } else {
        firstVariants.add(escapeRegex(first) + '(?:s|es|ed|ing|' + escapeRegex(first.slice(-1)) + '(?:ed|ing))?');
      }
    }
    const firstRegex = `(?:${Array.from(firstVariants).join('|')})`;
    if (tokens.length === 1) return new RegExp(`\\b${firstRegex}\\b`, 'i');
    const rest = tokens.slice(1).map((t) => escapeRegex(t)).join('(?:\\s+[a-z\']+){0,2}\\s+');
    return new RegExp(`\\b${firstRegex}(?:\\s+[a-z\']+){0,2}\\s+${rest}\\b`, 'i');
  }

  function makeClozeHtml(wordObj, revealed) {
    const example = wordObj.example || '';
    if (!example) return null;
    const match = example.match(buildWordPattern(wordObj.word));
    if (!match) return null;
    const before = escapeHtml(example.slice(0, match.index));
    const hit = escapeHtml(match[0]);
    const after = escapeHtml(example.slice(match.index + match[0].length));
    return revealed
      ? `${before}<span class="cloze-blank is-filled">${hit}</span>${after}`
      : `${before}<span class="cloze-blank">_____</span>${after}`;
  }

  function stopSpeedTimer() {
    if (state.speedTimerRaf !== null) {
      cancelAnimationFrame(state.speedTimerRaf);
      state.speedTimerRaf = null;
    }
    const wrap = $('speed-timer-wrap');
    if (wrap) wrap.classList.add('is-hidden');
  }

  function startSpeedTimer(seconds) {
    stopSpeedTimer();
    const sec = Number(seconds || 0);
    if (sec <= 0) return;
    const wrap = $('speed-timer-wrap');
    const bar = $('speed-timer-bar');
    const label = $('speed-timer-label');
    if (!wrap || !bar || !label) return;
    const durationMs = sec * 1000;
    const startAt = performance.now();
    wrap.classList.remove('is-hidden');
    bar.classList.remove('is-urgent');
    label.classList.remove('is-urgent');
    const tick = (now) => {
      if (!state.session || state.session.answered) {
        state.speedTimerRaf = null;
        return;
      }
      const remainMs = Math.max(0, durationMs - (now - startAt));
      bar.style.width = `${((remainMs / durationMs) * 100).toFixed(1)}%`;
      label.textContent = `${(remainMs / 1000).toFixed(1)}s`;
      const urgent = remainMs <= 1000;
      bar.classList.toggle('is-urgent', urgent);
      label.classList.toggle('is-urgent', urgent);
      if (remainMs <= 0) {
        state.speedTimerRaf = null;
        handleTimeout();
        return;
      }
      state.speedTimerRaf = requestAnimationFrame(tick);
    };
    state.speedTimerRaf = requestAnimationFrame(tick);
  }

  function warmUpSpeech() {
    if (!('speechSynthesis' in window)) return;
    try {
      const u = new SpeechSynthesisUtterance('');
      u.volume = 0;
      window.speechSynthesis.speak(u);
    } catch (_) {}
  }

  function speakText(text) {
    if (!text || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'en-US';
      utter.rate = Number(state.progress?.settings?.speechRate || 0.95);
      const voices = window.speechSynthesis.getVoices();
      const enVoice =
        voices.find((v) => v.lang === 'en-US' && /Natural|Google|Samantha|Aria|Jenny/i.test(v.name)) ||
        voices.find((v) => v.lang === 'en-US') ||
        voices.find((v) => v.lang.startsWith('en'));
      if (enVoice) utter.voice = enVoice;
      window.speechSynthesis.speak(utter);
    } catch (_) {
      // Ignore speech synthesis errors on restricted environments
    }
  }

  function scheduleSaveProgress() {
    state.progress.updatedAt = new Date().toISOString();
    saveLocalJson(STORAGE_PROGRESS_KEY, state.progress);
    if (!state.hasApi) return;
    clearTimeout(state.saveTimer);
    state.saveTimer = setTimeout(() => {
      fetch('/api/progress', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(state.progress),
      }).catch(() => {});
    }, 150);
  }

  function applyTheme(theme) {
    const next = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', next);
    $('theme-icon-moon').classList.toggle('is-hidden', next === 'dark');
    $('theme-icon-sun').classList.toggle('is-hidden', next !== 'dark');
  }

  function switchView(viewName) {
    if (state.session && viewName !== 'study') {
      endSessionToHome();
    }
    state.activeView = viewName;
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.view === viewName);
    });
    document.querySelectorAll('.view').forEach((sec) => {
      sec.classList.toggle('is-active', sec.id === `view-${viewName}`);
    });
    if (viewName === 'list') renderWordTable();
    if (viewName === 'study') renderHomeStats();
  }

  function renderHomeStats() {
    const today = todayKey();
    const todayCount = state.progress.dailyLogs[today] || 0;
    const goal = Number(state.progress.settings.dailyGoal || 50);
    const now = Date.now();

    $('topbar-today-count').textContent = `${todayCount} / ${goal}`;
    $('kpi-today').innerHTML = `${todayCount} <span class="kpi-unit">/ ${goal}語</span>`;
    $('kpi-today-bar').style.width = `${Math.min(100, Math.round((todayCount / Math.max(1, goal)) * 100))}%`;

    let dueCount = 0;
    let weakCount = 0;
    let masteredTotal = 0;
    const lvCounts = { 1: [0, 0], 2: [0, 0], 3: [0, 0], 4: [0, 0] };
    let customCount = 0;

    for (const w of state.words) {
      const card = getCard(w.id);
      if (card) {
        if (card.box === 0 && card.wrong > 0) weakCount += 1;
        if (isDueOrWeak(w.id, now)) dueCount += 1;
        if (card.box >= 3) masteredTotal += 1;
      }
      if (w.custom) {
        customCount += 1;
      } else if (lvCounts[w.level]) {
        lvCounts[w.level][1] += 1;
        if (card && card.box >= 3) lvCounts[w.level][0] += 1;
      }
    }

    $('kpi-due').innerHTML = `${dueCount} <span class="kpi-unit">語</span>`;
    $('kpi-weak-sub').textContent = `うち苦手 ${weakCount}語`;

    const totalWords = state.words.length;
    $('kpi-mastered').innerHTML = `${masteredTotal} <span class="kpi-unit">/ ${totalWords}語</span>`;
    $('kpi-mastered-bar').style.width = `${totalWords ? Math.round((masteredTotal / totalWords) * 100) : 0}%`;

    const streak = state.progress.streak || { current: 0, best: 0, lastStudyDate: null };
    const activeStreak =
      streak.lastStudyDate === today || streak.lastStudyDate === yesterdayKey() ? streak.current : 0;
    $('kpi-streak').innerHTML = `${activeStreak} <span class="kpi-unit">日</span>`;
    $('kpi-best-streak').textContent = `最長 ${streak.best || 0}日`;

    for (const lv of [1, 2, 3, 4]) {
      const [done, total] = lvCounts[lv];
      $(`stat-lv${lv}`).textContent = `${done} / ${total}`;
      $(`bar-lv${lv}`).style.width = `${total ? Math.round((done / total) * 100) : 0}%`;
    }
    $('btn-lv-all').textContent = `全レベル (${totalWords})`;
    $('btn-lv-custom').textContent = `My単語 (${customCount})`;
    renderTodayCard();
  }

  function getPoolByLevel(levelKey) {
    if (levelKey === 'all') return state.words.slice();
    if (levelKey === 'custom') return state.words.filter((w) => w.custom);
    const lvNum = Number(levelKey);
    return state.words.filter((w) => !w.custom && w.level === lvNum);
  }

  function buildQueue(levelKey, mode, size, customSubset = null) {
    if (customSubset && customSubset.length > 0) {
      return shuffle(customSubset);
    }

    const now = Date.now();

    if (mode === 'weak') {
      // 選択中のレベルを優先し、足りない分は他レベルの復習待ち・苦手だけで補う
      const isTarget = (w) => isDueOrWeak(w.id, now);
      const inLevel = getPoolByLevel(levelKey).filter(isTarget);
      const inLevelIds = new Set(inLevel.map((w) => w.id));
      const others = state.words.filter((w) => isTarget(w) && !inLevelIds.has(w.id));
      const targets = [...shuffle(inLevel), ...shuffle(others)];
      return size > 0 ? targets.slice(0, size) : targets;
    }

    let pool = getPoolByLevel(levelKey);
    if (pool.length === 0) {
      pool = state.words.slice();
    }

    const dueWeak = [];
    const fresh = [];
    const learning = [];
    const mastered = [];

    for (const w of pool) {
      const card = getCard(w.id);
      if (!card) {
        fresh.push(w);
      } else if (isDueOrWeak(w.id, now)) {
        dueWeak.push(w);
      } else if (card.box < 3) {
        learning.push(w);
      } else {
        mastered.push(w);
      }
    }

    const ordered = [...shuffle(dueWeak), ...shuffle(fresh), ...shuffle(learning), ...shuffle(mastered)];

    if (size > 0) {
      return ordered.slice(0, Math.min(size, ordered.length));
    }
    return ordered;
  }

  function startSession(customSubset = null, opts = {}) {
    clearTimeout(state.autoAdvanceTimer);
    warmUpSpeech();
    const mode = opts.mode || state.selectedMode;
    const baseSize = opts.size ?? state.selectedSize;
    const size = customSubset ? customSubset.length : baseSize;
    let queue;
    if (customSubset && customSubset.length > 0) {
      queue = shuffle(customSubset);
    } else if (mode === 'today') {
      queue = buildTodayQueue(size, Boolean(opts.extraNew));
    } else {
      queue = buildQueue(state.selectedLevel, mode, size);
    }
    state.lastStart = { mode, size: baseSize };

    if (queue.length === 0 && mode === 'today') {
      endSessionToHome();
      return;
    }
    if (queue.length === 0) {
      alert(
        mode === 'weak'
          ? '今は苦手・復習待ちの単語がありません。ほかのモードで学習を進めてください。'
          : '出題できる単語がありません。別のレベルを選んでください。'
      );
      return;
    }

    state.session = {
      mode,
      isEndless: !customSubset && size === 0,
      queue,
      index: 0,
      answered: false,
      revealed: false,
      totalAnswered: 0,
      correctCount: 0,
      streak: 0,
      missedIds: new Set(),
      retryCounts: new Map(),
      format: null,
      currentChoices: [],
    };

    $('study-home').classList.add('is-hidden');
    $('study-summary').classList.add('is-hidden');
    $('study-session').classList.remove('is-hidden');
    $('session-mode-label').textContent = MODE_LABELS[mode] || 'ドリル';

    renderCurrentQuestion();
  }

  function extractMeaningTokens(w) {
    const raw = `${w.meaning || ''} ${w.subMeanings || ''}`;
    return raw.split(/[・、,/（）()\s]+/).map((s) => s.trim()).filter((s) => s.length >= 2);
  }

  function hasMeaningOverlap(setA, wordObj) {
    if (setA.has(wordObj.meaning)) return true;
    for (const tok of extractMeaningTokens(wordObj)) {
      if (setA.has(tok)) return true;
    }
    return false;
  }

  function generateChoices(targetWord) {
    const usedTokens = new Set([targetWord.meaning, ...extractMeaningTokens(targetWord)]);
    const samePos = state.words.filter((w) => w.id !== targetWord.id && w.pos === targetWord.pos);
    const others = state.words.filter((w) => w.id !== targetWord.id && w.pos !== targetWord.pos);

    const distractors = [];
    for (const candidate of [...shuffle(samePos), ...shuffle(others)]) {
      if (distractors.length >= 3) break;
      if (!hasMeaningOverlap(usedTokens, candidate)) {
        usedTokens.add(candidate.meaning);
        extractMeaningTokens(candidate).forEach((t) => usedTokens.add(t));
        distractors.push(candidate);
      }
    }

    return shuffle([targetWord, ...distractors]);
  }

  function renderCurrentQuestion() {
    clearTimeout(state.autoAdvanceTimer);
    stopSpeedTimer();
    const s = state.session;
    if (!s) return;

    if (s.index >= s.queue.length) {
      if (s.isEndless) {
        s.queue = buildQueue(state.selectedLevel, s.mode, 0);
        s.index = 0;
      }
      if (!s.isEndless || s.queue.length === 0) {
        showSessionSummary();
        return;
      }
    }

    const word = s.queue[s.index];
    const format = pickFormat(s.mode, word);
    s.format = format;
    s.answered = false;
    s.revealed = false;
    s.currentChoices = [];
    const isFirstEncounter = s.mode === 'today' && !getCard(word.id);

    const totalLabel = s.isEndless ? `${s.totalAnswered + 1}語目` : `${s.index + 1} / ${s.queue.length}`;
    $('session-counter').textContent = totalLabel;
    const pct = s.isEndless ? 100 : Math.round((s.index / s.queue.length) * 100);
    $('session-progress-fill').style.width = `${pct}%`;

    const streakEl = $('session-streak-badge');
    streakEl.textContent = `連続 ${s.streak}`;
    streakEl.classList.toggle('is-hot', s.streak >= 5);

    $('card-level-badge').textContent = word.custom ? 'My単語' : (word.level === 4 ? 'イディオム' : `Lv.${word.level}`);
    $('card-pos-badge').textContent = word.pos || '語';

    const status = getCardStatus(word.id);
    const statusBadge = $('card-status-badge');
    statusBadge.textContent = status.label;
    statusBadge.className = 'badge badge-status';
    if (status.key === 'weak') statusBadge.classList.add('is-weak');
    if (status.key === 'mastered') statusBadge.classList.add('is-mastered');

    const wordMain = $('card-word');
    const phoneticEl = $('card-phonetic');
    wordMain.className = 'word-main';
    const useCloze = format === 'cloze';

    if (format === 'typing') {
      const clozeHtml = makeClozeHtml(word, false);
      wordMain.classList.add('is-cloze-sentence');
      if (clozeHtml) {
        wordMain.innerHTML = clozeHtml;
        phoneticEl.textContent = word.exampleJa || '';
      } else {
        wordMain.textContent = word.meaning;
        phoneticEl.textContent = '英語で入力';
      }
    } else if (format === 'listening') {
      wordMain.textContent = '音声を聞いて意味を選択';
      wordMain.classList.add('is-listening-hidden');
      phoneticEl.textContent = '';
    } else if (useCloze) {
      const clozeHtml = makeClozeHtml(word, false);
      if (clozeHtml) {
        wordMain.innerHTML = clozeHtml;
        wordMain.classList.add('is-cloze-sentence');
        phoneticEl.textContent = word.exampleJa || word.meaning;
      } else {
        wordMain.textContent = word.meaning;
        wordMain.classList.add('is-cloze-sentence');
        phoneticEl.textContent = '当てはまる英語を選択';
      }
    } else {
      wordMain.textContent = word.word;
      phoneticEl.textContent = word.phonetic || '';
    }

    $('feedback-box').classList.add('is-hidden');

    const isChoice = format === 'quiz' || format === 'cloze' || format === 'listening';
    $('quiz-area').classList.toggle('is-hidden', !isChoice);
    $('flashcard-area').classList.toggle('is-hidden', format !== 'flashcard');
    $('typing-area').classList.toggle('is-hidden', format !== 'typing');

    if (format === 'flashcard') {
      $('fc-reveal-btn').classList.remove('is-hidden');
      $('fc-answer-box').classList.add('is-hidden');
    } else if (format === 'typing') {
      setupTypingQuestion(word);
    } else {
      s.currentChoices = generateChoices(word);
      const quizArea = $('quiz-area');
      quizArea.innerHTML = '';
      s.currentChoices.forEach((choice, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'choice-btn';
        btn.dataset.choiceIndex = String(idx);
        btn.innerHTML = `<span class="choice-key">${idx + 1}</span><span class="choice-text"></span>`;
        btn.querySelector('.choice-text').textContent = useCloze ? choice.word : choice.meaning;
        btn.addEventListener('click', () => handleChoiceAnswer(idx));
        quizArea.appendChild(btn);
      });

      const rawTimer = state.progress.settings.speedTimerSeconds ?? 'auto';
      const autoSec = format === 'cloze' && s.mode !== 'weak' ? 5 : 3;
      const timerSec = rawTimer === 'auto' ? autoSec : Number(rawTimer);
      // 初めて見る単語は時間切れにしない
      if (timerSec > 0 && !isFirstEncounter) {
        startSpeedTimer(timerSec);
      }
    }

    const speaksWord = format === 'quiz' || format === 'flashcard';
    if (format === 'listening' || (speaksWord && state.progress.settings.autoSpeak)) {
      speakText(word.word);
    }
  }

  function recordReview(word, isCorrect) {
    const now = Date.now();
    const isNewCard = !state.progress.cards[word.id];
    const prev = state.progress.cards[word.id] || {
      box: 0,
      correct: 0,
      wrong: 0,
      streak: 0,
      dueAt: now,
      lastReviewedAt: null,
    };

    const today = todayKey();
    const isFirstToday = !prev.lastReviewedAt || dayKey(prev.lastReviewedAt) !== today;

    if (isCorrect) {
      // 復習時期が来ていない単語は、正解しても段階と次回予定を変えない
      const isDue = typeof prev.dueAt !== 'number' || prev.dueAt <= now;
      if (isDue) {
        prev.box = Math.min(5, prev.box + 1);
        prev.dueAt = nextDueAt(prev.box, now);
      }
      prev.correct += 1;
      prev.streak += 1;
    } else {
      prev.box = 0;
      prev.wrong += 1;
      prev.streak = 0;
      prev.dueAt = now;
    }
    prev.lastReviewedAt = now;
    state.progress.cards[word.id] = prev;

    if (isNewCard) {
      const dailyNew = state.progress.dailyNew || {};
      dailyNew[today] = (dailyNew[today] || 0) + 1;
      state.progress.dailyNew = dailyNew;
    }
    // 今日の学習語数は、同じ単語を何度解いても1語と数える
    if (isFirstToday) {
      state.progress.dailyLogs[today] = (state.progress.dailyLogs[today] || 0) + 1;
    }

    const st = state.progress.streak || { current: 0, best: 0, lastStudyDate: null };
    if (st.lastStudyDate !== today) {
      if (st.lastStudyDate === yesterdayKey()) {
        st.current += 1;
      } else {
        st.current = 1;
      }
      st.lastStudyDate = today;
      if (st.current > st.best) st.best = st.current;
      state.progress.streak = st;
    }

    const goal = Number(state.progress.settings.dailyGoal || 50);
    $('topbar-today-count').textContent = `${state.progress.dailyLogs[today] || 0} / ${goal}`;
    scheduleSaveProgress();
  }

  function revealWordPromptOnAnswer(word, mode) {
    if (mode === 'listening') {
      $('card-word').textContent = word.word;
      $('card-word').classList.remove('is-listening-hidden');
      $('card-phonetic').textContent = word.phonetic || '';
    } else if (mode === 'cloze' || mode === 'typing') {
      const filled = makeClozeHtml(word, true);
      if (filled) {
        $('card-word').innerHTML = filled;
      } else {
        $('card-word').textContent = `${word.word} — ${word.meaning}`;
      }
    }
  }

  function handleTimeout() {
    const s = state.session;
    if (!s || s.answered || s.format === 'flashcard' || s.format === 'typing') return;
    s.answered = true;
    stopSpeedTimer();

    const word = s.queue[s.index];
    revealWordPromptOnAnswer(word, s.format);

    const buttons = $('quiz-area').querySelectorAll('.choice-btn');
    buttons.forEach((btn, idx) => {
      btn.disabled = true;
      const c = s.currentChoices[idx];
      if (c.id === word.id) {
        btn.classList.add('is-correct');
      } else {
        btn.classList.add('is-dim');
      }
    });

    applySessionResult(word, false);
    showFeedback(word, false, true);
  }

  function handleChoiceAnswer(choiceIdx) {
    const s = state.session;
    if (!s || s.answered || !s.currentChoices[choiceIdx]) return;
    s.answered = true;
    stopSpeedTimer();

    const word = s.queue[s.index];
    const picked = s.currentChoices[choiceIdx];
    const isCorrect = picked && picked.id === word.id;

    revealWordPromptOnAnswer(word, s.format);

    const buttons = $('quiz-area').querySelectorAll('.choice-btn');
    buttons.forEach((btn, idx) => {
      btn.disabled = true;
      const c = s.currentChoices[idx];
      if (c.id === word.id) {
        btn.classList.add('is-correct');
      } else if (idx === choiceIdx && !isCorrect) {
        btn.classList.add('is-wrong');
      } else {
        btn.classList.add('is-dim');
      }
    });

    applySessionResult(word, isCorrect);
    showFeedback(word, isCorrect, false);

    if (s.format === 'cloze' && state.progress.settings.autoSpeak) {
      speakText(word.word);
    }

    if (isCorrect && state.progress.settings.autoAdvance) {
      state.autoAdvanceTimer = setTimeout(() => {
        nextQuestion();
      }, 800);
    }
  }

  function revealFlashcard() {
    const s = state.session;
    if (!s || s.format !== 'flashcard' || s.revealed) return;
    s.revealed = true;
    const word = s.queue[s.index];

    $('fc-reveal-btn').classList.add('is-hidden');
    $('fc-answer-box').classList.remove('is-hidden');
    $('fc-meaning').textContent = word.meaning;
    $('fc-sub').textContent = word.subMeanings ? `補足: ${word.subMeanings}` : '';

    // Also show example & hint without the next button
    populateExampleAndHint(word);
    $('feedback-box').classList.remove('is-hidden');
    $('feedback-result-text').textContent = '自己判定してください';
    $('feedback-result-text').className = 'feedback-result';
    $('feedback-sub-meaning').textContent = '';
    $('next-question-btn').classList.add('is-hidden');
  }

  function judgeFlashcard(isKnown) {
    const s = state.session;
    if (!s || s.format !== 'flashcard' || !s.revealed || s.answered) return;
    s.answered = true;
    const word = s.queue[s.index];
    applySessionResult(word, isKnown);
    nextQuestion();
  }

  function applySessionResult(word, isCorrect) {
    const s = state.session;
    s.totalAnswered += 1;
    if (isCorrect) {
      s.correctCount += 1;
      s.streak += 1;
    } else {
      s.streak = 0;
      s.missedIds.add(word.id);
      // 間違えた語は、同じセット内で少し間を空けてもう一度出す
      requeueWord(word);
    }

    const streakEl = $('session-streak-badge');
    streakEl.textContent = `連続 ${s.streak}`;
    streakEl.classList.toggle('is-hot', s.streak >= 5);

    recordReview(word, isCorrect);
  }

  function populateExampleAndHint(word) {
    const exWrap = $('feedback-example-wrap');
    if (word.example) {
      exWrap.classList.remove('is-hidden');
      $('feedback-example-en').textContent = word.example;
      $('feedback-example-ja').textContent = word.exampleJa || '';
    } else {
      exWrap.classList.add('is-hidden');
    }

    const hintEl = $('feedback-hint');
    if (word.hint) {
      hintEl.classList.remove('is-hidden');
      hintEl.textContent = `メモ: ${word.hint}`;
    } else {
      hintEl.classList.add('is-hidden');
    }
  }

  function showFeedback(word, isCorrect, isTimeout = false, isNear = false) {
    const resEl = $('feedback-result-text');
    const format = state.session?.format;
    const isCloze = format === 'cloze' || format === 'typing';
    const answerText = isCloze
      ? `${word.word}（${word.meaning}）`
      : word.meaning;
    if (isCorrect) {
      resEl.textContent = isCloze
        ? `正解 — ${word.word}（${word.meaning}）`
        : '正解';
    } else if (isNear) {
      resEl.textContent = `惜しい — つづりは「${word.word}」。もう一度出ます`;
    } else if (isTimeout) {
      resEl.textContent = `時間切れ — 正解は「${answerText}」`;
    } else {
      resEl.textContent = `不正解 — 正解は「${answerText}」`;
    }
    resEl.className = `feedback-result ${isCorrect ? 'is-correct' : 'is-wrong'}`;
    $('feedback-sub-meaning').textContent = word.subMeanings ? `別義: ${word.subMeanings}` : '';

    populateExampleAndHint(word);
    $('next-question-btn').classList.remove('is-hidden');
    $('feedback-box').classList.remove('is-hidden');
  }

  function nextQuestion() {
    clearTimeout(state.autoAdvanceTimer);
    const s = state.session;
    if (!s) return;
    s.index += 1;
    renderCurrentQuestion();
  }

  function showSessionSummary() {
    clearTimeout(state.autoAdvanceTimer);
    stopSpeedTimer();
    const s = state.session;
    state.session = null;

    $('study-session').classList.add('is-hidden');
    $('study-summary').classList.remove('is-hidden');

    const acc = s.totalAnswered ? Math.round((s.correctCount / s.totalAnswered) * 100) : 0;
    $('summary-accuracy').textContent = `${acc}%`;
    $('summary-score').textContent = `${s.correctCount} / ${s.totalAnswered}`;
    const todayTotal = state.progress.dailyLogs[todayKey()] || 0;
    $('summary-today-total').textContent = `${todayTotal}語`;

    if (acc >= 90) {
      $('summary-subtitle').textContent = 'かなり定着しています。このテンポで次のセットへ。';
    } else if (acc >= 70) {
      $('summary-subtitle').textContent = '良いペースです。間違えた語をもう一度潰しておきましょう。';
    } else {
      $('summary-subtitle').textContent = '最初は間違えて当たり前です。下のミス単語をすぐやり直すと一気に覚えます。';
    }

    const missedWords = state.words.filter((w) => s.missedIds.has(w.id));
    const missedWrap = $('summary-missed-wrap');
    const retryBtn = $('retry-missed-btn');
    const listEl = $('summary-missed-list');
    listEl.innerHTML = '';

    if (missedWords.length > 0) {
      missedWrap.classList.remove('is-hidden');
      retryBtn.classList.remove('is-hidden');
      retryBtn.onclick = () => startSession(missedWords, state.lastStart || {});
      missedWords.forEach((w) => {
        const li = document.createElement('li');
        li.className = 'missed-item';
        li.innerHTML = `<span class="missed-word"></span><span class="missed-meaning"></span>`;
        li.querySelector('.missed-word').textContent = `${w.word} (${w.pos})`;
        li.querySelector('.missed-meaning').textContent = w.meaning;
        listEl.appendChild(li);
      });
    } else {
      missedWrap.classList.add('is-hidden');
      retryBtn.classList.add('is-hidden');
    }

    renderHomeStats();
  }

  function endSessionToHome() {
    clearTimeout(state.autoAdvanceTimer);
    stopSpeedTimer();
    state.session = null;
    $('study-session').classList.add('is-hidden');
    $('study-summary').classList.add('is-hidden');
    $('study-home').classList.remove('is-hidden');
    renderHomeStats();
  }

  function renderWordTable() {
    const q = $('list-search').value.trim().toLowerCase();
    const lvFilter = $('list-level-filter').value;
    const statusFilter = $('list-status-filter').value;

    const filtered = state.words.filter((w) => {
      if (lvFilter === 'custom' && !w.custom) return false;
      if (['1', '2', '3', '4'].includes(lvFilter) && (w.custom || String(w.level) !== lvFilter)) return false;

      const st = getCardStatus(w.id).key;
      if (statusFilter !== 'all' && st !== statusFilter) return false;

      if (q) {
        const hay = `${w.word} ${w.meaning} ${w.subMeanings || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    $('list-count').textContent = `${filtered.length}語`;
    const tbody = $('word-table-body');
    tbody.innerHTML = '';

    for (const w of filtered) {
      const tr = document.createElement('tr');
      const st = getCardStatus(w.id);
      const badgeClass =
        st.key === 'weak' ? 'is-weak' : st.key === 'mastered' ? 'is-mastered' : '';

      tr.innerHTML = `
        <td>
          <div class="table-word-cell">
            <button type="button" class="tiny-btn js-speak" title="発音">音</button>
            <div>
              <div class="table-word"></div>
              <div class="table-phonetic"></div>
            </div>
          </div>
        </td>
        <td><span class="badge badge-pos"></span></td>
        <td class="js-meaning"></td>
        <td><span class="badge"></span></td>
        <td><span class="badge badge-status ${badgeClass}"></span></td>
        <td><div class="setting-actions js-actions"></div></td>
      `;

      tr.querySelector('.table-word').textContent = w.word;
      tr.querySelector('.table-phonetic').textContent = w.phonetic || '';
      tr.querySelector('.badge-pos').textContent = w.pos || '語';
      tr.querySelector('.js-meaning').textContent = w.subMeanings
        ? `${w.meaning}（${w.subMeanings}）`
        : w.meaning;
      tr.querySelectorAll('.badge')[1].textContent = w.custom ? 'My単語' : (w.level === 4 ? 'イディオム' : `Lv.${w.level}`);
      tr.querySelector('.badge-status').textContent = st.label;

      tr.querySelector('.js-speak').addEventListener('click', () => speakText(w.word));

      const actions = tr.querySelector('.js-actions');
      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'tiny-btn';
      const mastered = isMastered(w.id);
      toggleBtn.textContent = mastered ? '未習得に戻す' : '習得済にする';
      toggleBtn.addEventListener('click', () => {
        if (mastered) {
          delete state.progress.cards[w.id];
        } else {
          state.progress.cards[w.id] = {
            box: 5,
            correct: 5,
            wrong: 0,
            streak: 5,
            dueAt: Date.now() + SRS_INTERVALS_MS[5],
            lastReviewedAt: Date.now(),
          };
        }
        scheduleSaveProgress();
        renderWordTable();
        renderHomeStats();
      });
      actions.appendChild(toggleBtn);

      if (w.custom) {
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'tiny-btn is-danger';
        delBtn.textContent = '削除';
        delBtn.addEventListener('click', async () => {
          if (!confirm(`「${w.word}」を削除しますか？`)) return;
          state.words = state.words.filter((item) => item.id !== w.id);
          saveLocalJson(STORAGE_CUSTOM_KEY, state.words.filter((item) => item.custom));
          if (state.hasApi) {
            fetch(`/api/custom-words/${encodeURIComponent(w.id)}`, { method: 'DELETE' }).catch(() => {});
          }
          renderWordTable();
          renderHomeStats();
        });
        actions.appendChild(delBtn);
      }

      tbody.appendChild(tr);
    }
  }

  function bindEvents() {
    $('brand-home').addEventListener('click', () => {
      switchView('study');
      endSessionToHome();
    });

    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });

    $('theme-toggle').addEventListener('click', () => {
      const next = state.progress.settings.theme === 'dark' ? 'light' : 'dark';
      state.progress.settings.theme = next;
      applyTheme(next);
      scheduleSaveProgress();
    });

    // Level selector
    $('level-selector').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-level]');
      if (!btn) return;
      state.selectedLevel = btn.dataset.level;
      $('level-selector').querySelectorAll('[data-level]').forEach((el) => {
        el.classList.toggle('is-selected', el.dataset.level === state.selectedLevel);
      });
    });

    // Mode selector
    $('mode-selector').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-mode]');
      if (!btn) return;
      state.selectedMode = btn.dataset.mode;
      $('mode-selector').querySelectorAll('[data-mode]').forEach((el) => {
        el.classList.toggle('is-selected', el.dataset.mode === state.selectedMode);
      });
    });

    // Speed timer selector (home)
    $('timer-selector').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-timer]');
      if (!btn) return;
      const raw = btn.dataset.timer;
      const val = raw === 'auto' ? 'auto' : Number(raw);
      state.progress.settings.speedTimerSeconds = val;
      syncSpeedTimerUI(val);
      scheduleSaveProgress();
    });

    // Session size selector
    $('session-size-selector').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-size]');
      if (!btn) return;
      state.selectedSize = Number(btn.dataset.size);
      state.progress.settings.sessionSize = state.selectedSize;
      $('session-size-selector').querySelectorAll('[data-size]').forEach((el) => {
        el.classList.toggle('is-selected', Number(el.dataset.size) === state.selectedSize);
      });
      scheduleSaveProgress();
    });

    $('start-session-btn').addEventListener('click', () => startSession());
    $('today-quick-btn').addEventListener('click', () => startToday(TODAY_QUICK_SIZE));
    $('today-deep-btn').addEventListener('click', () => startToday(TODAY_DEEP_SIZE));
    $('today-extra-btn').addEventListener('click', () => startToday(TODAY_QUICK_SIZE, true));
    $('typing-area').addEventListener('submit', (e) => {
      e.preventDefault();
      handleTypedAnswer(false);
    });
    $('typing-giveup-btn').addEventListener('click', () => handleTypedAnswer(true));
    $('exit-session-btn').addEventListener('click', () => {
      if (state.session && state.session.totalAnswered > 0 && state.session.isEndless) {
        showSessionSummary();
      } else {
        endSessionToHome();
      }
    });

    $('speak-word-btn').addEventListener('click', () => {
      if (state.session?.format === 'typing' && !state.session.answered) return;
      if (state.session) speakText(state.session.queue[state.session.index]?.word);
    });
    $('speak-example-btn').addEventListener('click', () => {
      if (state.session) speakText(state.session.queue[state.session.index]?.example);
    });

    $('next-question-btn').addEventListener('click', nextQuestion);
    $('fc-reveal-btn').addEventListener('click', revealFlashcard);
    $('fc-still-btn').addEventListener('click', () => judgeFlashcard(false));
    $('fc-known-btn').addEventListener('click', () => judgeFlashcard(true));

    $('another-set-btn').addEventListener('click', () => startSession(null, state.lastStart || {}));
    $('back-home-btn').addEventListener('click', endSessionToHome);

    // Word list filters
    $('list-search').addEventListener('input', renderWordTable);
    $('list-level-filter').addEventListener('change', renderWordTable);
    $('list-status-filter').addEventListener('change', renderWordTable);

    // Add single word
    $('add-word-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const statusEl = $('add-single-status');
      statusEl.classList.remove('is-error');
      const payload = {
        word: $('input-word').value.trim(),
        meaning: $('input-meaning').value.trim(),
        pos: $('input-pos').value,
        level: Number($('input-level').value),
        example: $('input-example').value.trim(),
        exampleJa: $('input-example-ja').value.trim(),
        hint: $('input-hint').value.trim(),
      };
      const newWord = {
        id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        phonetic: '',
        subMeanings: '',
        ...payload,
        custom: true,
      };
      state.words.push(newWord);
      saveLocalJson(STORAGE_CUSTOM_KEY, state.words.filter((item) => item.custom));
      if (state.hasApi) {
        fetch('/api/custom-words', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(newWord),
        }).catch(() => {});
      }
      $('add-word-form').reset();
      statusEl.textContent = `「${payload.word}」を追加しました。`;
      renderHomeStats();
    });

    // Bulk import
    $('bulk-import-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const statusEl = $('add-bulk-status');
      statusEl.classList.remove('is-error');
      const lines = $('bulk-textarea').value.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const words = [];
      for (const line of lines) {
        const parts = line.includes('\t') ? line.split('\t') : line.split(',');
        if (parts.length >= 2) {
          words.push({
            word: parts[0].trim(),
            meaning: parts.slice(1).join(',').trim(),
            pos: '名',
            level: 1,
          });
        }
      }
      if (words.length === 0) {
        statusEl.classList.add('is-error');
        statusEl.textContent = '「英語, 意味」の形式で1行以上入力してください。';
        return;
      }
      const added = words.map((item, idx) => ({
        id: `custom_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
        phonetic: '',
        subMeanings: '',
        example: '',
        exampleJa: '',
        hint: '',
        ...item,
        custom: true,
      }));
      state.words.push(...added);
      saveLocalJson(STORAGE_CUSTOM_KEY, state.words.filter((item) => item.custom));
      if (state.hasApi) {
        fetch('/api/custom-words', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ words: added }),
        }).catch(() => {});
      }
      $('bulk-textarea').value = '';
      statusEl.textContent = `${added.length}語をまとめて登録しました。`;
      renderHomeStats();
    });

    // Settings
    $('setting-daily-goal').addEventListener('change', (e) => {
      state.progress.settings.dailyGoal = Number(e.target.value);
      renderHomeStats();
      scheduleSaveProgress();
    });
    $('setting-new-limit').addEventListener('change', (e) => {
      state.progress.settings.dailyNewLimit = Number(e.target.value);
      renderHomeStats();
      scheduleSaveProgress();
    });
    $('setting-answer-style').addEventListener('change', (e) => {
      state.progress.settings.answerStyle = e.target.value;
      scheduleSaveProgress();
    });
    $('setting-auto-speak').addEventListener('change', (e) => {
      state.progress.settings.autoSpeak = e.target.checked;
      scheduleSaveProgress();
    });
    $('setting-speech-rate').addEventListener('change', (e) => {
      state.progress.settings.speechRate = Number(e.target.value);
      scheduleSaveProgress();
    });
    $('setting-speed-timer').addEventListener('change', (e) => {
      const raw = e.target.value;
      const val = raw === 'auto' ? 'auto' : Number(raw);
      state.progress.settings.speedTimerSeconds = val;
      syncSpeedTimerUI(val);
      scheduleSaveProgress();
    });
    $('setting-auto-advance').addEventListener('change', (e) => {
      state.progress.settings.autoAdvance = e.target.checked;
      scheduleSaveProgress();
    });

    $('export-progress-btn').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(state.progress, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `eigo-vocab-progress-${todayKey()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    });

    $('import-progress-btn').addEventListener('click', () => {
      $('import-progress-file').click();
    });

    $('import-progress-file').addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result || '{}'));
          if (!parsed || typeof parsed !== 'object' || !parsed.cards) {
            throw new Error('不正なデータ形式です');
          }
          state.progress = {
            ...defaultProgressData(),
            ...parsed,
            settings: { ...defaultProgressData().settings, ...(parsed.settings || {}) },
          };
          syncSettingsUI();
          renderHomeStats();
          scheduleSaveProgress();
          alert('学習データを読み込みました。');
        } catch (err) {
          alert('読み込みに失敗しました: ' + err.message);
        }
        e.target.value = '';
      };
      reader.readAsText(file, 'utf-8');
    });

    $('reset-progress-btn').addEventListener('click', () => {
      if (!confirm('学習履歴とSRS記録をすべて初期化します。よろしいですか？')) return;
      state.progress.cards = {};
      state.progress.dailyLogs = {};
      state.progress.dailyNew = {};
      state.progress.streak = { current: 0, best: 0, lastStudyDate: null };
      scheduleSaveProgress();
      renderHomeStats();
      alert('学習履歴を初期化しました。');
    });

    // Global keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.isComposing) return;

      if (state.activeView !== 'study') return;

      const s = state.session;
      if (!s) {
        if (e.key === 'Enter' && !e.repeat && !$('study-home').classList.contains('is-hidden')) {
          e.preventDefault();
          if (renderTodayCard()) {
            startToday(isTouchDevice() ? TODAY_QUICK_SIZE : TODAY_DEEP_SIZE);
          } else {
            startSession();
          }
        }
        return;
      }

      if (e.key === 'r' || e.key === 'R') {
        if (s.format === 'typing' && !s.answered) return;
        e.preventDefault();
        speakText(s.queue[s.index]?.word);
        return;
      }

      if (s.format === 'flashcard') {
        if (!s.revealed && (e.key === ' ' || e.key === 'Enter')) {
          e.preventDefault();
          revealFlashcard();
        } else if (s.revealed && !s.answered) {
          if (e.key === '1' || e.key === 'ArrowLeft') {
            e.preventDefault();
            judgeFlashcard(false);
          } else if (e.key === '2' || e.key === 'ArrowRight') {
            e.preventDefault();
            judgeFlashcard(true);
          }
        }
        return;
      }

      // 4-choice & listening modes
      if (!s.answered) {
        if (['1', '2', '3', '4'].includes(e.key)) {
          e.preventDefault();
          handleChoiceAnswer(Number(e.key) - 1);
        }
      } else if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
        e.preventDefault();
        nextQuestion();
      }
    });
  }

  function syncSpeedTimerUI(sec) {
    const val = sec === 'auto' || sec === undefined || sec === null ? 'auto' : String(sec);
    const sel = $('setting-speed-timer');
    if (sel) sel.value = val;
    const group = $('timer-selector');
    if (group) {
      group.querySelectorAll('[data-timer]').forEach((el) => {
        el.classList.toggle('is-selected', el.dataset.timer === val);
      });
    }
  }

  function syncSettingsUI() {
    const cfg = state.progress.settings;
    applyTheme(cfg.theme);
    $('setting-daily-goal').value = String(cfg.dailyGoal || 50);
    $('setting-auto-speak').checked = cfg.autoSpeak !== false;
    $('setting-new-limit').value = String(cfg.dailyNewLimit || 20);
    $('setting-answer-style').value = cfg.answerStyle || 'auto';
    $('setting-speech-rate').value = String(cfg.speechRate || 0.95);
    $('setting-auto-advance').checked = Boolean(cfg.autoAdvance);
    const timerVal = cfg.speedTimerSeconds === 'auto' || typeof cfg.speedTimerSeconds === 'number' ? cfg.speedTimerSeconds : 'auto';
    cfg.speedTimerSeconds = timerVal;
    syncSpeedTimerUI(timerVal);

    state.selectedSize = typeof cfg.sessionSize === 'number' ? cfg.sessionSize : 20;
    $('session-size-selector').querySelectorAll('[data-size]').forEach((el) => {
      el.classList.toggle('is-selected', Number(el.dataset.size) === state.selectedSize);
    });
  }

  async function loadNetworkUrls() {
    const container = $('mobile-url-list');
    if (!container) return;
    if (!state.hasApi) {
      container.textContent = 'オフライン単体モードで動作中です（進捗はこの端末内に保存されます）。';
      return;
    }
    try {
      const res = await fetch('/api/network');
      const data = await res.json();
      const urls = data.urls || [];
      if (urls.length === 0) {
        container.textContent = '自宅Wi-FiのIPアドレスが見つかりませんでした。';
        return;
      }
      container.innerHTML = '';
      for (const item of urls) {
        const row = document.createElement('div');
        row.className = 'mobile-url-row';
        row.innerHTML = `
          <div class="mobile-url-info">
            <span class="mobile-url-label"></span>
            <code class="mobile-url-code"></code>
          </div>
          <button type="button" class="tiny-btn js-copy-url">コピー</button>
        `;
        row.querySelector('.mobile-url-label').textContent = item.label;
        row.querySelector('.mobile-url-code').textContent = item.url;
        const copyBtn = row.querySelector('.js-copy-url');
        copyBtn.addEventListener('click', () => {
          navigator.clipboard?.writeText(item.url).then(() => {
            copyBtn.textContent = 'コピー済';
            setTimeout(() => { copyBtn.textContent = 'コピー'; }, 1500);
          });
        });
        container.appendChild(row);
      }
    } catch (_) {
      container.textContent = 'オフライン単体モードで動作中です。';
    }
  }

  async function init() {
    const localProgress = loadLocalJson(STORAGE_PROGRESS_KEY, null);
    const localCustom = loadLocalJson(STORAGE_CUSTOM_KEY, []);
    let baseWords = [];
    let apiProgress = null;

    const isStaticHost = location.hostname.endsWith('github.io') || location.protocol === 'file:';
    if (Array.isArray(window.__EMBEDDED_WORDS__)) {
      baseWords = window.__EMBEDDED_WORDS__;
      state.hasApi = false;
    } else {
      if (!isStaticHost) {
        try {
          const [wordsRes, progRes] = await Promise.all([
            fetch('./api/words'),
            fetch('./api/progress'),
          ]);
          if (wordsRes.ok && progRes.ok) {
            const wordsData = await wordsRes.json();
            baseWords = wordsData.words || [];
            apiProgress = await progRes.json();
            state.hasApi = true;
          }
        } catch (_) {
          state.hasApi = false;
        }
      }

      if (baseWords.length === 0) {
        try {
          const staticRes = await fetch('./words.json');
          if (staticRes.ok) {
            baseWords = await staticRes.json();
          }
        } catch (_) {}
      }
    }

    const existingIds = new Set(baseWords.map((w) => w.id));
    const mergedCustom = localCustom.filter((w) => w && !existingIds.has(w.id));
    state.words = [...baseWords, ...mergedCustom];

    const baseDef = defaultProgressData();
    if (localProgress && apiProgress) {
      const mergedCards = { ...(apiProgress.cards || {}) };
      for (const [id, lc] of Object.entries(localProgress.cards || {})) {
        const ac = mergedCards[id];
        if (!ac || (lc.lastReviewedAt || 0) >= (ac.lastReviewedAt || 0)) {
          mergedCards[id] = lc;
        }
      }
      const mergedLogs = { ...(apiProgress.dailyLogs || {}) };
      for (const [day, cnt] of Object.entries(localProgress.dailyLogs || {})) {
        mergedLogs[day] = Math.max(mergedLogs[day] || 0, cnt || 0);
      }
      const mergedNew = { ...(apiProgress.dailyNew || {}) };
      for (const [day, cnt] of Object.entries(localProgress.dailyNew || {})) {
        mergedNew[day] = Math.max(mergedNew[day] || 0, cnt || 0);
      }
      const localTs = Date.parse(localProgress.updatedAt || 0) || 0;
      const apiTs = Date.parse(apiProgress.updatedAt || 0) || 0;
      const newer = localTs >= apiTs ? localProgress : apiProgress;
      state.progress = {
        ...baseDef,
        ...newer,
        cards: mergedCards,
        dailyLogs: mergedLogs,
        dailyNew: mergedNew,
        settings: { ...baseDef.settings, ...(newer.settings || {}) },
      };
    } else {
      const chosen = localProgress || apiProgress || baseDef;
      state.progress = {
        ...baseDef,
        ...chosen,
        settings: { ...baseDef.settings, ...(chosen.settings || {}) },
      };
    }
    saveLocalJson(STORAGE_PROGRESS_KEY, state.progress);

    // スマホは「さくっと」、PCは「がっつり」を主ボタンにする
    const touch = isTouchDevice();
    $('today-quick-btn').className = touch ? 'primary-btn today-btn' : 'secondary-btn today-btn';
    $('today-deep-btn').className = touch ? 'secondary-btn today-btn' : 'primary-btn today-btn';
    $('manual-setup').open = !touch;

    syncSettingsUI();
    bindEvents();
    renderHomeStats();
    loadNetworkUrls();

    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  init();
})();
