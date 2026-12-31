// The local voice pack is optional. Keep its audio, text index and playback preference out of sync.
window.createMaidVoice = function createMaidVoice(allowed) {
  const root = './local/voice-v1/';
  const preference = 'eigo.maidVoiceAuto';
  const buttons = new Map();
  const cache = new Map();
  let pack, ctx, active, generation = 0, pending;
  const auto = document.getElementById('maid-voice-auto');

  function number(value, unit) {
    const n = Number(value);
    if (!Number.isSafeInteger(n) || n < 0) throw Error('Invalid counter');
    const special = [1,2,3,4,5,6,7,8,9,10,14,20,24].indexOf(n);
    if (unit === '日' && special >= 0) return ['day' + special];
    const parts = [];
    if (n > 9999) {
      for (const digit of String(n)) parts.push('digit' + digit);
    } else {
      for (const [factor, name] of [[1000,'thousand'], [100,'hundred'], [10,'ten']]) {
        const digit = Math.floor(n / factor) % 10;
        if (digit) parts.push(name + (digit - 1));
      }
      if (!n || n % 10) parts.push('digit' + (n % 10));
    }
    parts.push('suffix' + ['語','日','日目','%'].indexOf(unit));
    return parts;
  }

  function resolve(line) {
    const item = pack?.[line?.key]?.[line?.index];
    if (!item || item.text !== line.raw) return [];
    return item.parts.flatMap(part => {
      const match = /^\{(\w+)\}(語|日目|日|%)$/.exec(part);
      return match ? number(line.vars[match[1]], match[2]) : [part];
    });
  }

  function stop() {
    generation++;
    if (!active) return;
    const { sources, finish } = active;
    for (const node of sources) { node.onended = null; node.stop(); }
    finish();
  }

  function load(id) {
    if (!/^[a-z]+[0-9]+$/.test(id)) throw Error('Bad voice id');
    if (!cache.has(id)) {
      if (cache.size >= 20) cache.delete(cache.keys().next().value);
      cache.set(id, fetch(root + id + '.wav', {signal: AbortSignal.timeout(12000)})
        .then(r => { if (!r.ok) throw Error('Missing audio'); return r.arrayBuffer(); })
        .then(data => ctx.decodeAudioData(data))
        .catch(e => { cache.delete(id); throw e; }));
    }
    return cache.get(id);
  }

  async function play(line, button, preview = false) {
    stop();
    if (!line || !pack || (!preview && !allowed()) || document.hidden) return false;
    const token = generation;
    let finish;
    const ended = new Promise(done => {
      finish = () => {
        if (button) button.textContent = '▶ 聴く';
        if (active?.token === token) active = null;
        done();
      };
    });
    const sources = [];
    active = {token, sources, finish, button};
    if (button) button.textContent = '■ 停止';
    try {
      const ids = resolve(line);
      if (!ids.length) throw Error('No matching audio');
      ctx ||= new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state !== 'running') {
        ctx.resume().catch(() => {});
        if (ctx.state !== 'running') await new Promise(r => setTimeout(r, 120));
      }
      if (token !== generation) return;
      if (ctx.state !== 'running') throw Error('Tap to play');
      const buffers = await Promise.all(ids.map(load));
      if (token !== generation) return;
      let time = ctx.currentTime + 0.02;
      buffers.forEach((buffer, i) => {
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        if (i === buffers.length - 1) source.onended = finish;
        source.start(time);
        sources.push(source);
        time += buffer.duration + (ids[i].startsWith('v') ? 0.105 : 0.025);
      });
      await ended;
      return token === generation;
    } catch (_) {
      if (token !== generation) return;
      stop();
      if (button) button.textContent = '▶ 再試行';
      return false;
    }
  }

  function display(el, line, autoplay = true) {
    buttons.set(el, line);
    const btn = el.parentElement.querySelector('.maid-voice');
    if (!btn) return;
    btn.hidden = !resolve(line).length;
    if (!btn.hidden && autoplay && auto.checked && el.getClientRects().length) play(line, btn);
  }

  function setupLibrary() {
    const library = document.getElementById('voice-library');
    const choice = document.getElementById('voice-choice');
    const caption = document.getElementById('voice-caption');
    const button = document.getElementById('voice-play');
    const status = document.getElementById('voice-status');
    const loop = document.getElementById('voice-continuous');
    const labels = {
      first:'初回', back:'久しぶり', morning:'朝', lateNight:'深夜', dueMany:'復習',
      studiedToday:'学習中', doneGoal:'目標達成', default:'通常', perfect:'全問正解',
      good:'好成績', mid:'中間', low:'励まし', touchHead:'頭', touchFace:'顔',
      touchBody:'体', touchMany:'連続タッチ', goal:'ゴール', milestone:'節目',
    };
    const vars = {days:3, due:12, today:10, left:5, streak:7, acc:80, miss:2, n:100};
    const entries = [];
    for (const [key, list] of Object.entries(window.EIGO_MAID.lines)) {
      list.forEach((raw, index) => {
        if (pack[key]?.[index]?.text !== raw) return;
        const text = raw.replace(/\{(\w+)\}/g, (_, k) => vars[k]);
        const title = labels[key] || key.replace('combo', '') + '連続';
        choice.add(new Option((entries.length + 1) + '. ' + title + '　' + text.slice(0, 16), entries.length));
        entries.push({key, index, vars, raw, text});
      });
    }
    if (!entries.length) return;
    library.classList.remove('is-hidden');
    library.querySelector('summary').textContent = 'ボイスを試聴（全' + entries.length + '本）';
    const update = () => {
      status.textContent = '';
      caption.textContent = entries[choice.selectedIndex].text;
    };
    const start = async () => {
      update();
      const complete = await play(entries[choice.selectedIndex], button, true);
      if (complete === false && button.textContent.includes('再試行')) status.textContent = '音声を読み込めませんでした。';
      if (complete && loop.checked && library.open && choice.selectedIndex < entries.length - 1) {
        choice.selectedIndex++;
        start();
      }
    };
    button.onclick = () => active?.button === button ? stop() : start();
    choice.onchange = () => { stop(); update(); };
    document.getElementById('voice-next').onclick = () => {
      choice.selectedIndex = (choice.selectedIndex + 1) % entries.length;
      start();
    };
    library.ontoggle = () => { if (!library.open && active?.button === button) stop(); };
    update();
  }

  async function init() {
    try {
      const res = await fetch(root + 'index.json', {cache:'no-store'});
      if (!res.ok) return;
      pack = await res.json();
    } catch (_) { return; }
    try { auto.checked = localStorage.getItem(preference) === 'on'; } catch (_) {}
    document.getElementById('maid-voice-settings').classList.remove('is-hidden');
    auto.onchange = () => {
      stop();
      try { localStorage.setItem(preference, auto.checked ? 'on' : 'off'); } catch (_) {}
    };
    setupLibrary();
    for (const el of document.querySelectorAll('.maid-line')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'maid-voice';
      btn.textContent = '▶ 聴く';
      btn.hidden = true;
      btn.onclick = () => active?.button === btn ? stop() : play(buttons.get(el), btn);
      el.after(btn);
      if (buttons.has(el)) display(el, buttons.get(el), false);
    }
    document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  }
  return {
    init, display, stop,
    queue(line) { pending = line; },
    clear() { pending = null; stop(); },
    afterEnglish(done) {
      const line = pending;
      pending = null;
      if (line && auto.checked && pack && allowed()) play(line).finally(done);
      else done();
    }
  };
};
