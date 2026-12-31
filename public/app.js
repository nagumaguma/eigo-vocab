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
    catch: ['caught', 'catching'],
    fall: ['fell', 'fallen', 'falling'],
    hide: ['hid', 'hidden', 'hiding'],
    ring: ['rang', 'rung', 'ringing'],
    steal: ['stole', 'stolen', 'stealing'],
    throw: ['threw', 'thrown', 'throwing'],
    hang: ['hung', 'hanging'],
    lay: ['laid', 'laying'],
    draw: ['drew', 'drawn', 'drawing'],
    feel: ['felt', 'feeling'],
    hit: ['hitting'],
    lie: ['lay', 'lain', 'lying'],
    mean: ['meant', 'meaning'],
    ride: ['rode', 'ridden', 'riding'],
    shake: ['shook', 'shaken', 'shaking'],
    shut: ['shutting'],
    wake: ['woke', 'woken', 'waking'],
    lead: ['led', 'leading'],
    seek: ['sought', 'seeking'],
    undergo: ['underwent', 'undergone', 'undergoing'],
    undertake: ['undertook', 'undertaken', 'undertaking'],
    withdraw: ['withdrew', 'withdrawn', 'withdrawing'],
    oversee: ['oversaw', 'overseen', 'overseeing'],
    forecast: ['forecasting'],
    fit: ['fitting', 'fitted'],
    ship: ['shipped', 'shipping'],
    refer: ['referred', 'referring'],
    occur: ['occurred', 'occurring'],
    permit: ['permitted', 'permitting'],
    omit: ['omitted', 'omitting'],
    submit: ['submitted', 'submitting'],
    transmit: ['transmitted', 'transmitting'],
    stop: ['stopped', 'stopping'],
    drop: ['dropped', 'dropping'],
    set: ['setting'],
    put: ['putting'],
    cut: ['cutting'],
  };

  const STORAGE_PROGRESS_KEY = 'eigo_vocab_progress_v1';
  const STORAGE_CUSTOM_KEY = 'eigo_vocab_custom_words_v1';
  const STORAGE_DELETED_KEY = 'eigo_vocab_custom_deleted_v1';
  const STORAGE_SYNC_KEY = 'eigo_vocab_sync_v1';
  const STORAGE_AVATAR_KEY = 'eigo_vocab_maid_avatar_v1';
  const LOCAL_AVATAR_URL = './local/maid.jpg';
  const AVATAR_ASPECT = 3 / 4;
  const SYNC_FILE = 'eigo-vocab-sync.json';
  const GITHUB_API = 'https://api.github.com';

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
        answerStyle: 'auto',
        speakExample: true,
        showMaid: true,
        sfx: true,
        effects: true,
        skipBasic: true,
      },
      cards: {},
      dailyLogs: {},
      dailyNew: {},
      streak: { current: 0, best: 0, lastStudyDate: null },
      resetAt: 0,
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
    // 「未習得に戻す」は同期で復活しないよう、消さずに印を付けて無いものとして扱う
    const card = state.progress.cards[wordId];
    return card && !card.cleared ? card : null;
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

  // 中学レベルの基本の意味は、設定で外している間は出題にも集計にも入れない
  function isSkipped(w) {
    return Boolean(w.basic) && !w.custom && state.progress.settings.skipBasic !== false;
  }

  function activeWords() {
    return state.words.filter((w) => !isSkipped(w));
  }

  function wordById(id) {
    if (!state.wordIndex || state.wordIndexSize !== state.words.length) {
      state.wordIndex = new Map(state.words.map((w) => [w.id, w]));
      state.wordIndexSize = state.words.length;
    }
    return state.wordIndex.get(id) || null;
  }

  // 同じ単語から分けたカード（基本の意味・別の意味・イディオム）は同じ familyId を持つ
  function familyId(w) {
    return w.base || w.id;
  }

  // 別の意味のカードは、基本の意味をある程度覚えてから出す
  function isSenseReady(w) {
    if (w.kind !== 'sense' || !w.base) return true;
    const base = wordById(w.base);
    if (!base || isSkipped(base)) return true;
    const card = getCard(base.id);
    return Boolean(card) && card.box >= 2;
  }

  function levelLabel(w) {
    if (w.custom) return 'My単語';
    if (w.level === 4) return 'イディオム';
    return w.kind === 'sense' ? `Lv.${w.level} 別の意味` : `Lv.${w.level}`;
  }

  function subLine(w) {
    const parts = [];
    if (w.subMeanings) parts.push(`言い換え: ${w.subMeanings}`);
    if (w.also) parts.push(`ほかの訳: ${w.also}`);
    return parts.join(' / ');
  }

  function siblingNote(w) {
    const fam = familyId(w);
    const sibs = state.words.filter((x) => x.id !== w.id && familyId(x) === fam);
    if (sibs.length === 0) return '';
    return sibs.map((x) => (x.word === w.word ? x.meaning : `${x.word}（${x.meaning}）`)).join(' / ');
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
    const due = [];
    const fresh = [];
    let soon = 0;
    const waiting = [];
    for (const w of activeWords()) {
      const card = getCard(w.id);
      if (!card) {
        (isSenseReady(w) ? fresh : waiting).push(w);
      } else if (isDueOrWeak(w.id, now)) {
        due.push(w);
      } else if (card.dueAt - now <= SOON_WINDOW_MS) {
        soon += 1;
      }
    }
    due.sort((a, b) => (getCard(a.id).dueAt || 0) - (getCard(b.id).dueAt || 0));
    // 自分で追加した単語を先に、あとはレベルの低い順に進める
    // 同じレベルの中では、基本の意味・別の意味のカードが固まらないよう決まった順で混ぜる
    const mixKey = (w) => {
      const n = Number(String(w.id).replace(/\D/g, '')) || 0;
      return (n * 7919) % 10007;
    };
    const byOrder = (a, b) =>
      (b.custom ? 1 : 0) - (a.custom ? 1 : 0) || a.level - b.level || mixKey(a) - mixKey(b);
    fresh.sort(byOrder);
    waiting.sort(byOrder);
    // 基本の意味がまだのカードは後ろへ回す（ほかに新しい単語が無くなれば出る）
    return { due, fresh: [...fresh, ...waiting], soon };
  }

  function buildTodayQueue(size) {
    const plan = getTodayPlan();
    const due = plan.due.slice(0, size);
    const newCount = Math.max(0, size - due.length);
    // 同じ単語の別カードは同じセットに入れない
    const families = new Set(due.map(familyId));
    const picked = [];
    for (const w of plan.fresh) {
      if (picked.length >= newCount) break;
      if (families.has(familyId(w))) continue;
      families.add(familyId(w));
      picked.push(w);
    }
    return [...shuffle(due), ...shuffle(picked)];
  }

  function renderTodayCard() {
    const plan = getTodayPlan();
    const hasWork = plan.due.length + plan.fresh.length > 0;
    $('today-due').textContent = String(plan.due.length);
    $('today-new').textContent = String(plan.fresh.length);
    let note = '復習を先に出し、残りを新しい単語で埋めます。間違えた語は正解するまで戻ってきます。';
    if (!hasWork && plan.soon > 0) {
      note = `すべての単語を学習済みです。${plan.soon}語が30分以内に復習へ戻ります。`;
    } else if (!hasWork) {
      note = 'すべての単語を学習済みです。復習の時期が来た単語からここに出ます。';
    }
    $('today-note').textContent = note;
    $('today-actions').classList.toggle('is-hidden', !hasWork);
    return hasWork;
  }

  function startToday(size) {
    startSession(null, { mode: 'today', size });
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

    speakAfterAnswer(word, result === 'correct');
  }

  function requeueWord(word) {
    const s = state.session;
    const count = s.retryCounts.get(word.id) || 0;
    if (count >= MAX_RETRIES_PER_WORD) return;
    s.retryCounts.set(word.id, count + 1);
    s.queue.splice(Math.min(s.queue.length, s.index + 4), 0, word);
  }

  // ---------- 端末間の同期（GitHub Gist） ----------
  // トークンは専用キーだけに置く。学習データや書き出しファイルには含めない
  const sync = {
    config: loadLocalJson(STORAGE_SYNC_KEY, null),
    busy: false,
    pending: false,
    lastAt: 0,
    error: '',
    timer: null,
  };

  function stableStringify(value) {
    if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
    if (value && typeof value === 'object') {
      return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`;
    }
    return JSON.stringify(value === undefined ? null : value);
  }

  // 2つの記録を合流させる。カードは最後に解いたほうを採用し、リセットより古いものは捨てる
  function mergeProgressData(a, b) {
    const resetAt = Math.max(a.resetAt || 0, b.resetAt || 0);
    const cards = {};
    for (const src of [a.cards || {}, b.cards || {}]) {
      for (const [id, card] of Object.entries(src)) {
        if (!card || (card.lastReviewedAt || 0) < resetAt) continue;
        const cur = cards[id];
        if (!cur || (card.lastReviewedAt || 0) > (cur.lastReviewedAt || 0)) cards[id] = card;
      }
    }
    const kept = [a, b].filter((p) => (p.resetAt || 0) >= resetAt);
    const mergeMax = (key) => {
      const out = {};
      for (const p of kept) {
        for (const [day, cnt] of Object.entries(p[key] || {})) {
          out[day] = Math.max(out[day] || 0, cnt || 0);
        }
      }
      return out;
    };
    const dailyLogs = mergeMax('dailyLogs');
    // 2台で別の単語を解いた日は最大値だと少なく出るので、今日の分はカードから数え直す
    const today = todayKey();
    const reviewedToday = Object.values(cards).filter(
      (c) => !c.cleared && c.lastReviewedAt && dayKey(c.lastReviewedAt) === today
    ).length;
    if (reviewedToday > (dailyLogs[today] || 0)) dailyLogs[today] = reviewedToday;

    let streak = { current: 0, best: 0, lastStudyDate: null };
    for (const p of kept) {
      const st = p.streak;
      if (!st) continue;
      const later = String(st.lastStudyDate || '') > String(streak.lastStudyDate || '');
      const sameDay = String(st.lastStudyDate || '') === String(streak.lastStudyDate || '');
      const best = Math.max(streak.best || 0, st.best || 0);
      if (later || (sameDay && (st.current || 0) > (streak.current || 0))) {
        streak = { ...st };
      }
      streak.best = best;
    }
    return { resetAt, cards, dailyLogs, dailyNew: mergeMax('dailyNew'), streak };
  }

  function buildSyncDoc() {
    const p = state.progress;
    return {
      version: 1,
      updatedAt: p.updatedAt,
      resetAt: p.resetAt || 0,
      cards: p.cards,
      dailyLogs: p.dailyLogs,
      dailyNew: p.dailyNew || {},
      streak: p.streak,
      customWords: state.words.filter((w) => w.custom),
      deletedCustomIds: loadLocalJson(STORAGE_DELETED_KEY, []),
    };
  }

  function syncFingerprint(doc) {
    return stableStringify({
      resetAt: doc.resetAt || 0,
      cards: doc.cards || {},
      dailyLogs: doc.dailyLogs || {},
      dailyNew: doc.dailyNew || {},
      streak: doc.streak || null,
      customWords: (doc.customWords || []).slice().sort((x, y) => String(x.id).localeCompare(String(y.id))),
      deletedCustomIds: (doc.deletedCustomIds || []).slice().sort(),
    });
  }

  function applyRemoteDoc(remote) {
    Object.assign(state.progress, mergeProgressData(state.progress, remote));

    const deleted = new Set([...loadLocalJson(STORAGE_DELETED_KEY, []), ...(remote.deletedCustomIds || [])]);
    const known = new Set(state.words.map((w) => w.id));
    for (const w of remote.customWords || []) {
      if (w && w.custom && typeof w.id === 'string' && w.word && !known.has(w.id) && !deleted.has(w.id)) {
        state.words.push(w);
        known.add(w.id);
      }
    }
    for (const w of state.words) {
      // ほかの端末で消した単語は、PC版のサーバー側の保存からも消す
      if (w.custom && deleted.has(w.id) && state.hasApi) {
        fetch(`/api/custom-words/${encodeURIComponent(w.id)}`, { method: 'DELETE' }).catch(() => {});
      }
    }
    state.words = state.words.filter((w) => !(w.custom && deleted.has(w.id)));
    saveLocalJson(STORAGE_DELETED_KEY, Array.from(deleted));
    saveLocalJson(STORAGE_CUSTOM_KEY, state.words.filter((w) => w.custom));
    scheduleSaveProgress();
  }

  async function ghFetch(path, token, options = {}) {
    let res;
    try {
      res = await fetch(GITHUB_API + path, {
        ...options,
        cache: 'no-store',
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${token}`,
          ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        },
      });
    } catch (_) {
      throw new Error('通信できませんでした。オンラインのときにもう一度同期します。');
    }
    if (!res.ok) {
      if (res.status === 401) throw new Error('トークンが無効です。作り直して入力し直してください。');
      if (res.status === 403) throw new Error('トークンにGistの読み書き権限がありません。');
      if (res.status === 404) throw new Error('連携先が見つかりません。解除してつなぎ直してください。');
      throw new Error(`GitHubとの通信に失敗しました（${res.status}）。`);
    }
    return res.json();
  }

  // 2台目が別の保存先を作らないよう、既存のGistを全ページ探してから作る
  async function findOrCreateGist(token) {
    for (let page = 1; page <= 30; page += 1) {
      const list = await ghFetch(`/gists?per_page=100&page=${page}`, token);
      const hit = list.find((g) => g.files && g.files[SYNC_FILE]);
      if (hit) return hit.id;
      if (list.length < 100) break;
    }
    const created = await ghFetch('/gists', token, {
      method: 'POST',
      body: JSON.stringify({
        description: 'EIGO VOCAB sync data',
        public: false,
        files: { [SYNC_FILE]: { content: JSON.stringify(buildSyncDoc()) } },
      }),
    });
    return created.id;
  }

  async function readRemoteDoc(cfg) {
    const gist = await ghFetch(`/gists/${cfg.gistId}`, cfg.token);
    const file = gist.files && gist.files[SYNC_FILE];
    if (!file) return null;
    let text = file.content;
    if (file.truncated && file.raw_url) {
      text = await fetch(file.raw_url, { cache: 'no-store' }).then((r) => r.text());
    }
    try {
      const doc = JSON.parse(text);
      return doc && typeof doc === 'object' && doc.cards ? doc : null;
    } catch (_) {
      return null;
    }
  }

  function renderSyncStatus(message) {
    const connected = Boolean(sync.config && sync.config.token && sync.config.gistId);
    $('sync-connect').classList.toggle('is-hidden', connected);
    $('sync-connected').classList.toggle('is-hidden', !connected);
    // 設定画面を開かなくても気づけるよう、失敗はホームにも出す
    const homeEl = $('today-sync-error');
    homeEl.textContent = sync.error ? `同期できていません: ${sync.error}` : '';
    homeEl.classList.toggle('is-hidden', !sync.error);
    const el = $('sync-status');
    el.classList.toggle('is-error', Boolean(sync.error) && !message);
    if (message) {
      el.textContent = message;
    } else if (sync.error) {
      el.textContent = sync.error;
    } else if (connected) {
      const d = new Date(sync.lastAt);
      const time = sync.lastAt
        ? `最終同期 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
        : 'まだ同期していません';
      el.textContent = `連携中（保存先ID末尾 ${sync.config.gistId.slice(-6)}）・${time}`;
    } else {
      el.textContent = '';
    }
  }

  async function syncNow() {
    const cfg = sync.config;
    if (!cfg || !cfg.token || !cfg.gistId) return;
    if (sync.busy) {
      sync.pending = true;
      return;
    }
    sync.busy = true;
    renderSyncStatus('同期中...');
    try {
      const remote = await readRemoteDoc(cfg);
      if (remote) applyRemoteDoc(remote);
      const doc = buildSyncDoc();
      if (!remote || syncFingerprint(doc) !== syncFingerprint(remote)) {
        await ghFetch(`/gists/${cfg.gistId}`, cfg.token, {
          method: 'PATCH',
          body: JSON.stringify({ files: { [SYNC_FILE]: { content: JSON.stringify(doc) } } }),
        });
      }
      sync.lastAt = Date.now();
      sync.error = '';
      if (!state.session) {
        renderHomeStats();
        if (state.activeView === 'list') renderWordTable();
      }
    } catch (err) {
      sync.error = err.message || '同期に失敗しました。';
    } finally {
      sync.busy = false;
      renderSyncStatus();
      if (sync.pending) {
        sync.pending = false;
        syncNow();
      }
    }
  }

  function scheduleSync(delayMs = 3000) {
    if (!sync.config) return;
    clearTimeout(sync.timer);
    sync.timer = setTimeout(syncNow, delayMs);
  }

  async function connectSync() {
    const input = $('sync-token-input');
    const token = input.value.trim();
    if (!token) return;
    sync.error = '';
    renderSyncStatus('保存先を確認中...');
    try {
      const gistId = await findOrCreateGist(token);
      sync.config = { token, gistId };
      saveLocalJson(STORAGE_SYNC_KEY, sync.config);
      input.value = '';
      await syncNow();
    } catch (err) {
      sync.error = err.message || '連携に失敗しました。';
      renderSyncStatus();
    }
  }

  function disconnectSync() {
    if (!confirm('この端末の同期を解除します。学習記録はこの端末にもGistにも残ります。よろしいですか？')) return;
    sync.config = null;
    sync.error = '';
    sync.lastAt = 0;
    try {
      localStorage.removeItem(STORAGE_SYNC_KEY);
    } catch (_) {}
    renderSyncStatus();
  }

  function rememberDeletedCustomId(id) {
    const deleted = new Set(loadLocalJson(STORAGE_DELETED_KEY, []));
    deleted.add(id);
    saveLocalJson(STORAGE_DELETED_KEY, Array.from(deleted));
  }

  // ---------- メイドのコメント・演出・効果音 ----------
  const MAID = window.EIGO_MAID || null;
  const COMBO_MILESTONES = [5, 10, 20, 30, 50, 100];
  const HEAT_WEEKS = 15;
  const fx = { audio: null, toastTimer: null, lastLine: {}, homeKey: '', homeDirty: true, confettiRaf: null };

  function maidOn() {
    return Boolean(MAID) && state.progress.settings.showMaid !== false;
  }

  function effectsOn() {
    return (
      state.progress.settings.effects !== false &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  const maidVoice = window.createMaidVoice(maidOn);

  function displayLine(element, line) {
    element.textContent = line?.text || '';
    maidVoice.display(element, line, state.activeView === 'study');
  }

  function pickLine(key, vars = {}) {
    if (!maidOn()) return '';
    const list = MAID.lines[key] || [];
    if (list.length === 0) return '';
    let i = Math.floor(Math.random() * list.length);
    if (list.length > 1 && i === fx.lastLine[key]) i = (i + 1) % list.length;
    fx.lastLine[key] = i;
    const text = list[i].replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
    return { key, index: i, raw: list[i], text, vars };
  }

  // 絵をタッチしたときの反応。触った高さで頭・顔・体を分け、続けて触ると別のセリフになる
  function bindMaidTouch() {
    const touch = { count: 0, last: 0 };
    document.querySelectorAll('.maid-row').forEach((row) => {
      const avatar = row.querySelector('.maid-avatar');
      const lineEl = row.querySelector('.maid-line');
      if (!avatar || !lineEl) return;
      avatar.addEventListener('click', (e) => {
        if (!maidOn()) return;
        const now = Date.now();
        touch.count = now - touch.last < 6000 ? touch.count + 1 : 1;
        touch.last = now;
        const rect = avatar.getBoundingClientRect();
        const y = rect.height ? (e.clientY - rect.top) / rect.height : 0;
        let key = 'touchHead';
        if (avatar.classList.contains('has-image')) {
          key = y < 0.3 ? 'touchHead' : y < 0.52 ? 'touchFace' : 'touchBody';
        } else {
          key = y < 0.45 ? 'touchHead' : 'touchFace';
        }
        if (touch.count >= 5) {
          key = 'touchMany';
          touch.count = 0;
        }
        const line = pickLine(key) || pickLine('touchHead');
        if (!line) return;
        displayLine(lineEl, line);
        // ホームに戻ったときは、いつものセリフに戻す
        fx.homeDirty = true;
        avatar.classList.remove('is-poked');
        void avatar.offsetWidth;
        avatar.classList.add('is-poked');
      });
    });
  }

  function daysBetween(fromKey, toKey) {
    const a = new Date(`${fromKey}T00:00:00`);
    const b = new Date(`${toKey}T00:00:00`);
    return Math.round((b - a) / 86400000);
  }

  function renderMaidHome() {
    const row = $('maid-home');
    row.classList.toggle('is-hidden', !maidOn());
    if (!maidOn()) return;

    const today = todayKey();
    const todayCount = state.progress.dailyLogs[today] || 0;
    const goal = Number(state.progress.settings.dailyGoal || 50);
    const streak = state.progress.streak || {};
    const last = streak.lastStudyDate;
    const due = getTodayPlan().due.length;
    const hour = new Date().getHours();
    const hasCards = Object.values(state.progress.cards).some((c) => !c.cleared);

    let key = 'default';
    if (!hasCards && !last) key = 'first';
    else if (todayCount >= goal) key = 'doneGoal';
    else if (todayCount > 0) key = 'studiedToday';
    else if (last && last !== yesterdayKey() && last !== today) key = 'back';
    else if (due >= 30) key = 'dueMany';
    else if (hour < 5) key = 'lateNight';
    else if (hour < 10) key = 'morning';

    const stamp = `${key}|${today}`;
    if (stamp === fx.homeKey && !fx.homeDirty) return;
    fx.homeKey = stamp;
    fx.homeDirty = false;
    const activeStreak = last === today || last === yesterdayKey() ? streak.current || 0 : 0;
    displayLine($('maid-home-line'), pickLine(key, {
      streak: activeStreak + (last === today ? 0 : 1),
      due,
      today: todayCount,
      left: Math.max(0, goal - todayCount),
      days: last ? daysBetween(last, today) : 0,
    }));
  }

  function renderHeatmap() {
    const grid = $('heat-grid');
    const goal = Number(state.progress.settings.dailyGoal || 50);
    const logs = state.progress.dailyLogs || {};
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - start.getDay() - (HEAT_WEEKS - 1) * 7);
    const today = todayKey();
    grid.innerHTML = '';
    for (let i = 0; i < HEAT_WEEKS * 7; i += 1) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const key = dayKey(d);
      if (key > today) break;
      const count = logs[key] || 0;
      let level = 0;
      if (count >= goal * 2) level = 4;
      else if (count >= goal) level = 3;
      else if (count >= goal / 2) level = 2;
      else if (count > 0) level = 1;
      const cell = document.createElement('span');
      cell.className = 'heat-cell';
      cell.dataset.level = String(level);
      if (key === today) cell.classList.add('is-today');
      cell.title = `${d.getMonth() + 1}/${d.getDate()}: ${count}語`;
      grid.appendChild(cell);
    }

    const active = activeWords();
    const cards = active.map((w) => getCard(w.id)).filter(Boolean);
    const started = cards.length;
    const mastered = cards.filter((c) => c.box >= 3).length;
    const total = Math.max(1, active.length);
    const days = Object.values(logs).filter((n) => n > 0).length;
    $('heat-summary').textContent = `学習した日 ${days}日`;
    $('stack-started').style.width = `${(started / total) * 100}%`;
    $('stack-mastered').style.width = `${(mastered / total) * 100}%`;
    $('stack-label').textContent = `${active.length}語のうち 着手 ${started}語 ・ 定着 ${mastered}語`;
  }

  function tone(freq, start, dur, type, gain) {
    const ctx = fx.audio;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    amp.gain.setValueAtTime(gain, start);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(amp).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  // 連続正解が伸びるほど音が上がっていく
  function playSfx(kind, combo = 0) {
    if (state.progress.settings.sfx === false) return;
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return;
      fx.audio = fx.audio || new Ctor();
      if (fx.audio.state === 'suspended') fx.audio.resume();
      const t = fx.audio.currentTime;
      const base = 523.25 * Math.pow(2, Math.min(combo, 12) / 12);
      if (kind === 'correct') {
        tone(base, t, 0.09, 'triangle', 0.08);
        tone(base * 1.5, t + 0.07, 0.14, 'triangle', 0.08);
      } else if (kind === 'wrong') {
        tone(196, t, 0.18, 'sawtooth', 0.04);
        tone(147, t + 0.1, 0.22, 'sawtooth', 0.04);
      } else if (kind === 'combo') {
        [1, 1.25, 1.5, 2].forEach((m, i) => tone(base * m, t + i * 0.06, 0.14, 'triangle', 0.08));
      } else if (kind === 'fanfare') {
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(f, t + i * 0.09, 0.24, 'triangle', 0.09));
      } else if (kind === 'promote') {
        [880, 1174.66, 1760].forEach((f, i) => tone(f, t + i * 0.05, 0.25, 'sine', 0.06));
      }
    } catch (_) {}
  }

  function showToast(title, sub) {
    if (sub && typeof sub === 'object') {
      maidVoice.queue(sub);
      sub = sub.text;
    }
    const el = $('fx-toast');
    $('fx-toast-title').textContent = title;
    $('fx-toast-sub').textContent = sub || '';
    $('fx-toast-sub').classList.toggle('is-hidden', !sub);
    el.classList.remove('is-hidden', 'is-showing');
    void el.offsetWidth;
    el.classList.add('is-showing');
    clearTimeout(fx.toastTimer);
    fx.toastTimer = setTimeout(() => el.classList.add('is-hidden'), 2200);
  }

  function burstConfetti(count) {
    if (!effectsOn()) return;
    const canvas = $('fx-canvas');
    const ctx = canvas.getContext('2d');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const colors = ['#1d4ed8', '#15803d', '#f59e0b', '#db2777', '#7c3aed'];
    const parts = Array.from({ length: count }, () => ({
      x: canvas.width / 2 + (Math.random() - 0.5) * canvas.width * 0.3,
      y: canvas.height * 0.3,
      vx: (Math.random() - 0.5) * 14,
      vy: -Math.random() * 12 - 4,
      size: 5 + Math.random() * 6,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.4,
      color: colors[Math.floor(Math.random() * colors.length)],
    }));
    const startAt = performance.now();
    cancelAnimationFrame(fx.confettiRaf);
    const frame = (now) => {
      const life = (now - startAt) / 1900;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (life >= 1) return;
      ctx.globalAlpha = Math.min(1, (1 - life) * 2);
      for (const p of parts) {
        p.vy += 0.45;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vr;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      }
      fx.confettiRaf = requestAnimationFrame(frame);
    };
    fx.confettiRaf = requestAnimationFrame(frame);
  }

  // メイドの画像は端末内だけに置く。学習データにも同期先にも入れない
  const avatarEdit = { img: null };

  function applyMaidAvatar() {
    let data = null;
    try {
      data = localStorage.getItem(STORAGE_AVATAR_KEY);
    } catch (_) {}
    // 端末で選んだ画像が最優先。無ければPC版だけ、公開しないフォルダの画像を探す
    const src = data || (state.hasApi ? LOCAL_AVATAR_URL : null);
    document.querySelectorAll('.maid-avatar').forEach((el) => {
      const showFallback = () => {
        el.classList.remove('has-image');
        el.querySelector('svg').classList.remove('is-hidden');
        const old = el.querySelector('img');
        if (old) old.remove();
      };
      if (!src) {
        showFallback();
        return;
      }
      let img = el.querySelector('img');
      if (!img) {
        img = document.createElement('img');
        img.alt = '';
        el.appendChild(img);
      }
      img.onload = () => {
        el.classList.add('has-image');
        el.querySelector('svg').classList.add('is-hidden');
      };
      img.onerror = showFallback;
      img.src = src;
    });
    document.querySelectorAll('.maid-name').forEach((el) => {
      el.textContent = MAID ? MAID.name : '';
    });
  }

  function drawAvatarPreview() {
    const img = avatarEdit.img;
    if (!img) return;
    const canvas = $('avatar-canvas');
    const ctx = canvas.getContext('2d');
    // 縦長(3:4)のバストアップで切り抜く
    const w = Math.min(img.width, img.height * AVATAR_ASPECT) / Number($('avatar-zoom').value);
    const h = w / AVATAR_ASPECT;
    const sx = (img.width - w) * Number($('avatar-x').value);
    const sy = (img.height - h) * Number($('avatar-y').value);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, sx, sy, w, h, 0, 0, canvas.width, canvas.height);
  }

  function bindAvatarEvents() {
    $('avatar-pick-btn').addEventListener('click', () => $('avatar-file').click());
    $('avatar-file').addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          avatarEdit.img = img;
          $('avatar-editor').classList.remove('is-hidden');
          drawAvatarPreview();
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });
    ['avatar-zoom', 'avatar-x', 'avatar-y'].forEach((id) => $(id).addEventListener('input', drawAvatarPreview));
    $('avatar-save-btn').addEventListener('click', () => {
      if (!avatarEdit.img) return;
      try {
        localStorage.setItem(STORAGE_AVATAR_KEY, $('avatar-canvas').toDataURL('image/jpeg', 0.88));
      } catch (_) {
        alert('画像を保存できませんでした。');
        return;
      }
      avatarEdit.img = null;
      $('avatar-editor').classList.add('is-hidden');
      applyMaidAvatar();
    });
    $('avatar-clear-btn').addEventListener('click', () => {
      try {
        localStorage.removeItem(STORAGE_AVATAR_KEY);
      } catch (_) {}
      avatarEdit.img = null;
      $('avatar-editor').classList.add('is-hidden');
      applyMaidAvatar();
    });
  }

  function celebrateAnswer(word, isCorrect, info) {
    const s = state.session;
    if (!isCorrect) {
      playSfx('wrong');
      return;
    }
    const combo = s.streak;
    const isBigCombo = COMBO_MILESTONES.includes(combo);
    if (effectsOn()) {
      const badge = $('session-streak-badge');
      badge.classList.remove('is-pop');
      void badge.offsetWidth;
      badge.classList.add('is-pop');
    }
    if (info.goalHit) {
      playSfx('fanfare');
      showToast('今日の目標を達成', pickLine('goal'));
      burstConfetti(140);
    } else if (isBigCombo) {
      playSfx('combo', combo);
      const tier = combo >= 30 ? 30 : combo >= 20 ? 20 : combo >= 10 ? 10 : 5;
      showToast(`${combo} COMBO`, pickLine(`combo${tier}`));
      burstConfetti(30 + combo * 2);
    } else if (info.milestone) {
      playSfx('fanfare');
      showToast(`${info.milestone}語に到達`, pickLine('milestone', { n: info.milestone }));
      burstConfetti(100);
    } else if (info.promoted) {
      playSfx('promote');
      showToast('定着', `${word.word} — ${word.meaning}`);
    } else {
      playSfx('correct', combo);
    }
  }

  function celebrateSummary(acc, missCount) {
    const key = acc === 100 ? 'perfect' : acc >= 80 ? 'good' : acc >= 60 ? 'mid' : 'low';
    const line = pickLine(key, { acc, miss: missCount });
    $('maid-summary').classList.toggle('is-hidden', !line);
    displayLine($('maid-summary-line'), line);
    $('summary-subtitle').classList.toggle('is-hidden', Boolean(line));
    if (acc >= 80) {
      playSfx('fanfare');
      burstConfetti(acc === 100 ? 180 : 90);
    }
    if (effectsOn()) {
      const el = $('summary-accuracy');
      const startAt = performance.now();
      const step = (now) => {
        const p = Math.min(1, (now - startAt) / 700);
        el.textContent = `${Math.round(acc * p)}%`;
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }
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

  // 別の意味のカードは単語だけでは答えが決まらないので、例文の中で見せる
  function needsContext(word) {
    return word.kind === 'sense' && Boolean(makeClozeHtml(word, true));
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
    speakSequence([text]);
  }

  function stopSpeech() {
    maidVoice.clear();
    try {
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    } catch (_) {}
  }

  // 複数の文を続けて読み上げ、最後まで読み終えたら onDone を呼ぶ
  function speakSequence(texts, onDone) {
    maidVoice.stop();
    const list = texts.filter(Boolean);
    const done = () => {
      if (onDone) onDone();
    };
    if (list.length === 0 || !('speechSynthesis' in window)) {
      done();
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const voices = window.speechSynthesis.getVoices();
      const enVoice =
        voices.find((v) => v.lang === 'en-US' && /Natural|Google|Samantha|Aria|Jenny/i.test(v.name)) ||
        voices.find((v) => v.lang === 'en-US') ||
        voices.find((v) => v.lang.startsWith('en'));
      list.forEach((text, i) => {
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'en-US';
        utter.rate = Number(state.progress?.settings?.speechRate || 0.95);
        if (enVoice) utter.voice = enVoice;
        if (i === list.length - 1) {
          utter.onend = done;
          utter.onerror = done;
        }
        window.speechSynthesis.speak(utter);
      });
    } catch (_) {
      // Ignore speech synthesis errors on restricted environments
      done();
    }
  }

  // 解答のあとに例文を読み上げる。自動で次へ進む設定なら、読み終わるまで待つ
  function speakAfterAnswer(word, isCorrect) {
    const s = state.session;
    const cfg = state.progress.settings;
    const texts = [];
    if (cfg.autoSpeak && (s.format === 'cloze' || s.format === 'typing')) texts.push(word.word);
    if (cfg.speakExample !== false && word.example) texts.push(word.example);

    const shouldAdvance = isCorrect && cfg.autoAdvance;
    const index = s.index;
    const startedAt = Date.now();
    let fired = false;
    const advance = () => {
      if (fired || !shouldAdvance) return;
      // 読み上げ中に手動で進んだ場合は何もしない
      if (state.session !== s || s.index !== index || !s.answered) return;
      fired = true;
      clearTimeout(state.autoAdvanceTimer);
      state.autoAdvanceTimer = setTimeout(nextQuestion, Math.max(0, 800 - (Date.now() - startedAt)));
    };
    let englishEnded = false;
    const afterEnglish = () => {
      if (englishEnded || state.session !== s || s.index !== index || !s.answered) return;
      englishEnded = true;
      clearTimeout(state.autoAdvanceTimer);
      if (shouldAdvance) state.autoAdvanceTimer = setTimeout(advance, 35000);
      maidVoice.afterEnglish(advance);
    };
    if (texts.length === 0) {
      afterEnglish();
      return;
    }
    // 読み上げ終了の通知が来ない端末でも止まらないよう、上限時間を置く
    if (shouldAdvance) state.autoAdvanceTimer = setTimeout(advance, 12000);
    speakSequence(texts, afterEnglish);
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
    maidVoice.clear();
    state.activeView = viewName;
    if (state.session && viewName !== 'study') {
      endSessionToHome();
    }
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
    const active = activeWords();

    for (const w of active) {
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

    const totalWords = active.length;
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
    renderHeatmap();
    renderMaidHome();
  }

  function getPoolByLevel(levelKey) {
    const active = activeWords();
    if (levelKey === 'all') return active;
    if (levelKey === 'custom') return active.filter((w) => w.custom);
    const lvNum = Number(levelKey);
    return active.filter((w) => !w.custom && w.level === lvNum);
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
      const others = activeWords().filter((w) => isTarget(w) && !inLevelIds.has(w.id));
      const targets = [...shuffle(inLevel), ...shuffle(others)];
      return size > 0 ? targets.slice(0, size) : targets;
    }

    let pool = getPoolByLevel(levelKey);
    if (pool.length === 0) {
      pool = activeWords();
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

    const freshReady = fresh.filter(isSenseReady);
    const freshWaiting = fresh.filter((w) => !isSenseReady(w));
    const ordered = [...shuffle(dueWeak), ...shuffle(freshReady), ...shuffle(freshWaiting), ...shuffle(learning), ...shuffle(mastered)];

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
      queue = buildTodayQueue(size);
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
    const raw = `${w.meaning || ''} ${w.subMeanings || ''} ${w.also || ''}`;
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
    // 同じ単語から分けたカードや同じつづりの語は、誤答に混ぜると正解が2つになる
    const fam = familyId(targetWord);
    const spell = targetWord.word.toLowerCase();
    const usable = state.words.filter(
      (w) => w.id !== targetWord.id && familyId(w) !== fam && w.word.toLowerCase() !== spell
    );
    const usedSpell = new Set([spell]);
    const samePos = usable.filter((w) => w.pos === targetWord.pos);
    const others = usable.filter((w) => w.pos !== targetWord.pos);

    const distractors = [];
    for (const candidate of [...shuffle(samePos), ...shuffle(others)]) {
      if (distractors.length >= 3) break;
      if (usedSpell.has(candidate.word.toLowerCase())) continue;
      if (!hasMeaningOverlap(usedTokens, candidate)) {
        usedSpell.add(candidate.word.toLowerCase());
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
    stopSpeech();
    // 次の問題文に重ならないよう、コンボなどの表示は消しておく
    $('fx-toast').classList.add('is-hidden');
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

    $('card-level-badge').textContent = levelLabel(word);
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
    } else if (needsContext(word)) {
      wordMain.innerHTML = makeClozeHtml(word, true);
      wordMain.classList.add('is-cloze-sentence');
      phoneticEl.textContent = `この文での ${word.word} の意味は？`;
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
      // 例文を読んで答える問題は、読む時間のぶん長くする
      const autoSec = needsContext(word) && format === 'quiz' ? 6 : (format === 'cloze' && s.mode !== 'weak' ? 5 : 3);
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
    const isNewCard = !getCard(word.id);
    const prev = getCard(word.id) || {
      box: 0,
      correct: 0,
      wrong: 0,
      streak: 0,
      dueAt: now,
      lastReviewedAt: null,
    };
    const boxBefore = isNewCard ? 0 : prev.box;

    const today = todayKey();
    const countBefore = state.progress.dailyLogs[today] || 0;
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
    const countAfter = state.progress.dailyLogs[today] || 0;
    $('topbar-today-count').textContent = `${countAfter} / ${goal}`;
    scheduleSaveProgress();

    // 演出用に、この1問で起きた節目を返す
    const learned = isNewCard ? Object.values(state.progress.cards).filter((c) => !c.cleared).length : 0;
    return {
      promoted: isCorrect && boxBefore < 3 && prev.box >= 3,
      goalHit: countBefore < goal && countAfter >= goal,
      milestone: learned === 50 || (learned > 0 && learned % 100 === 0) ? learned : 0,
    };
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
    speakAfterAnswer(word, false);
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

    speakAfterAnswer(word, isCorrect);
  }

  function revealFlashcard() {
    const s = state.session;
    if (!s || s.format !== 'flashcard' || s.revealed) return;
    s.revealed = true;
    const word = s.queue[s.index];

    $('fc-reveal-btn').classList.add('is-hidden');
    $('fc-answer-box').classList.remove('is-hidden');
    $('fc-meaning').textContent = word.meaning;
    $('fc-sub').textContent = subLine(word);

    // Also show example & hint without the next button
    populateExampleAndHint(word);
    $('feedback-box').classList.remove('is-hidden');
    $('feedback-result-text').textContent = '自己判定してください';
    $('feedback-result-text').className = 'feedback-result';
    $('feedback-sub-meaning').textContent = '';
    $('next-question-btn').classList.add('is-hidden');
    if (state.progress.settings.speakExample !== false) speakSequence([word.example]);
  }

  function judgeFlashcard(isKnown) {
    const s = state.session;
    if (!s || s.format !== 'flashcard' || !s.revealed || s.answered) return;
    s.answered = true;
    const word = s.queue[s.index];
    applySessionResult(word, isKnown);
    const index = s.index;
    const move = () => {
      if (state.session === s && s.index === index) nextQuestion();
    };
    if (isKnown && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    state.autoAdvanceTimer = setTimeout(move, 35000);
    maidVoice.afterEnglish(move);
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

    const info = recordReview(word, isCorrect);
    celebrateAnswer(word, isCorrect, info);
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
    const sibs = siblingNote(word);
    const notes = [];
    if (word.hint) notes.push(`メモ: ${word.hint}`);
    if (sibs) notes.push(`別カード: ${sibs}`);
    if (notes.length > 0) {
      hintEl.classList.remove('is-hidden');
      hintEl.textContent = notes.join('\n');
      hintEl.style.whiteSpace = 'pre-line';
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
    $('feedback-sub-meaning').textContent = subLine(word);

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
    stopSpeech();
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

    // 直前のコンボ表示がコメントに重ならないよう消してから出す
    $('fx-toast').classList.add('is-hidden');
    celebrateSummary(acc, s.missedIds.size);
    fx.homeDirty = true;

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
    syncNow();
  }

  function endSessionToHome() {
    clearTimeout(state.autoAdvanceTimer);
    stopSpeedTimer();
    stopSpeech();
    state.session = null;
    $('study-session').classList.add('is-hidden');
    $('study-summary').classList.add('is-hidden');
    $('study-home').classList.remove('is-hidden');
    renderHomeStats();
    scheduleSync();
  }

  function renderWordTable() {
    const q = $('list-search').value.trim().toLowerCase();
    const lvFilter = $('list-level-filter').value;
    const statusFilter = $('list-status-filter').value;

    const filtered = state.words.filter((w) => {
      if (lvFilter === 'basic') return Boolean(w.basic) && !w.custom;
      if (lvFilter === 'custom' && !w.custom) return false;
      if (['1', '2', '3', '4'].includes(lvFilter) && (w.custom || String(w.level) !== lvFilter)) return false;

      const st = getCardStatus(w.id).key;
      if (statusFilter !== 'all' && st !== statusFilter) return false;

      if (q) {
        const hay = `${w.word} ${w.meaning} ${w.subMeanings || ''} ${w.also || ''}`.toLowerCase();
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
      tr.querySelectorAll('.badge')[1].textContent = isSkipped(w) ? '中学（出題なし）' : levelLabel(w);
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
          state.progress.cards[w.id] = { cleared: true, lastReviewedAt: Date.now() };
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
        scheduleSync();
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
          rememberDeletedCustomId(w.id);
          scheduleSync();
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
    $('sync-connect').addEventListener('submit', (e) => {
      e.preventDefault();
      connectSync();
    });
    $('sync-now-btn').addEventListener('click', () => syncNow());
    $('sync-disconnect-btn').addEventListener('click', disconnectSync);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        syncNow();
      } else if (Date.now() - sync.lastAt > 60 * 1000) {
        syncNow();
      }
    });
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
      scheduleSync();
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
      scheduleSync();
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
    $('setting-answer-style').addEventListener('change', (e) => {
      state.progress.settings.answerStyle = e.target.value;
      scheduleSaveProgress();
    });
    const bindToggle = (id, key) => {
      $(id).addEventListener('change', (e) => {
        state.progress.settings[key] = e.target.checked;
        if (key === 'showMaid' && !e.target.checked) maidVoice.clear();
        fx.homeDirty = true;
        syncSettingsUI();
        renderHomeStats();
        scheduleSaveProgress();
      });
    };
    bindToggle('setting-show-maid', 'showMaid');
    bindToggle('setting-skip-basic', 'skipBasic');
    bindToggle('setting-sfx', 'sfx');
    bindToggle('setting-effects', 'effects');
    $('setting-speak-example').addEventListener('change', (e) => {
      state.progress.settings.speakExample = e.target.checked;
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
          scheduleSync();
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
      // 同期先やほかの端末の古い記録が戻ってこないよう、リセットした時刻を残す
      state.progress.resetAt = Date.now();
      scheduleSaveProgress();
      scheduleSync(0);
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
    $('setting-speak-example').checked = cfg.speakExample !== false;
    $('setting-show-maid').checked = cfg.showMaid !== false;
    document.documentElement.classList.toggle('maid-off', !maidOn());
    $('setting-skip-basic').checked = cfg.skipBasic !== false;
    $('setting-sfx').checked = cfg.sfx !== false;
    $('setting-effects').checked = cfg.effects !== false;
    document.documentElement.classList.toggle('fx-on', effectsOn());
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

    const deletedIds = new Set(loadLocalJson(STORAGE_DELETED_KEY, []));
    baseWords = baseWords.filter((w) => !(w.custom && deletedIds.has(w.id)));
    const existingIds = new Set(baseWords.map((w) => w.id));
    const mergedCustom = localCustom.filter((w) => w && !existingIds.has(w.id));
    state.words = [...baseWords, ...mergedCustom];

    const baseDef = defaultProgressData();
    if (localProgress && apiProgress) {
      const localTs = Date.parse(localProgress.updatedAt || 0) || 0;
      const apiTs = Date.parse(apiProgress.updatedAt || 0) || 0;
      const newer = localTs >= apiTs ? localProgress : apiProgress;
      state.progress = {
        ...baseDef,
        ...newer,
        ...mergeProgressData(localProgress, apiProgress),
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
    bindAvatarEvents();
    bindMaidTouch();
    if (state.hasApi) maidVoice.init().then(() => {
      const library = $('voice-library');
      if (location.hash === '#voices' && !library.classList.contains('is-hidden')) {
        switchView('settings');
        library.open = true;
        library.scrollIntoView({block: 'center'});
      }
    });
    applyMaidAvatar();
    renderHomeStats();
    loadNetworkUrls();
    renderSyncStatus();
    syncNow();

    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  init();
})();
