import json
import re
from pathlib import Path

ROOT = Path(r"c:\dev\eigo-vocab")


def patch_file(rel: str, reps: list[tuple[str, str]]):
    p = ROOT / rel
    s = p.read_text(encoding="utf-8")
    for old, new in reps:
        if new in s and old not in s:
            print(f"[skip] {rel}")
            continue
        cnt = s.count(old)
        assert cnt == 1, f"{rel}: expected 1 match, got {cnt} for {old[:70]!r}"
        s = s.replace(old, new, 1)
    p.write_text(s, encoding="utf-8")
    print(f"[ok] {rel}")


# 1. manifest.json: add 192 & 512 PNG icons for Android/iOS PWA installability
(ROOT / "public" / "manifest.json").write_text(
    json.dumps(
        {
            "name": "EIGO VOCAB - TOEIC単語ドリル",
            "short_name": "EIGO VOCAB",
            "start_url": "./",
            "display": "standalone",
            "background_color": "#f6f5f0",
            "theme_color": "#1d4ed8",
            "icons": [
                {"src": "./icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any"},
                {"src": "./icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any maskable"},
                {"src": "./icon.svg", "sizes": "any", "type": "image/svg+xml"},
            ],
        },
        ensure_ascii=False,
        indent=2,
    )
    + "\n",
    encoding="utf-8",
)
print("[ok] public/manifest.json")

# 2. sw.js: bump cache & include PNG icons
patch_file("public/sw.js", [
    ("const CACHE_NAME = 'eigo-vocab-v3';", "const CACHE_NAME = 'eigo-vocab-v4';"),
    (
        "  './manifest.json',\n  './icon.svg',\n];",
        "  './manifest.json',\n  './icon-192.png',\n  './icon-512.png',\n  './icon.svg',\n];",
    ),
])

# 3. index.html: PNG apple-touch-icon, responsive kbd-hint, auto timer default
patch_file("public/index.html", [
    ('  <link rel="apple-touch-icon" href="./icon.svg" />', '  <link rel="apple-touch-icon" href="./icon-192.png" />'),
    (
        '              <span class="panel-hint">キーボード 1-4 / Space / Enter / R 対応</span>',
        '              <span class="panel-hint kbd-hint">キーボード 1-4 / Space / Enter / R 対応</span>',
    ),
    (
        '              <button class="mode-option is-selected" data-mode="cloze" type="button">\n'
        '                <span class="mode-title">例文穴埋め（標準）</span>\n'
        '                <span class="mode-desc">例文の空欄を3秒で即答。文脈記憶とTOEIC Part5を同時に鍛える。</span>\n'
        '              </button>',
        '              <button class="mode-option is-selected" data-mode="cloze" type="button">\n'
        '                <span class="mode-title">例文穴埋め（標準）</span>\n'
        '                <span class="mode-desc">例文の空欄をテンポよく即答。文脈記憶とTOEIC Part5を同時に鍛える。</span>\n'
        '              </button>',
    ),
    (
        '              <div class="segmented" id="timer-selector">\n'
        '                <button class="seg-btn is-selected" data-timer="3" type="button">3秒</button>\n'
        '                <button class="seg-btn" data-timer="5" type="button">5秒</button>\n'
        '                <button class="seg-btn" data-timer="0" type="button">なし</button>\n'
        '              </div>',
        '              <div class="segmented" id="timer-selector">\n'
        '                <button class="seg-btn is-selected" data-timer="auto" type="button">自動(3/5秒)</button>\n'
        '                <button class="seg-btn" data-timer="3" type="button">3秒</button>\n'
        '                <button class="seg-btn" data-timer="5" type="button">5秒</button>\n'
        '                <button class="seg-btn" data-timer="0" type="button">なし</button>\n'
        '              </div>',
    ),
    ('<span>発音 (R)</span>', '<span>発音 <span class="kbd-hint">(R)</span></span>'),
    ('意味を表示 (Space)', '意味を表示 <span class="kbd-hint">(Space)</span>'),
    ('まだ (1 / ←)', 'まだ <span class="kbd-hint">(1 / ←)</span>'),
    ('覚えた (2 / →)', '覚えた <span class="kbd-hint">(2 / →)</span>'),
    ('次の問題へ (Enter / Space)', '次の問題へ <span class="kbd-hint">(Enter / Space)</span>'),
    (
        '            <select id="setting-speed-timer" class="select-field">\n'
        '              <option value="3">3秒（おすすめ）</option>\n'
        '              <option value="5">5秒</option>\n'
        '              <option value="0">制限なし</option>\n'
        '            </select>',
        '            <select id="setting-speed-timer" class="select-field">\n'
        '              <option value="auto">自動（単語3秒 / 穴埋め5秒）</option>\n'
        '              <option value="3">3秒</option>\n'
        '              <option value="5">5秒</option>\n'
        '              <option value="0">制限なし</option>\n'
        '            </select>',
    ),
])

# 4. styles.css: hide keyboard hints on touch / mobile screens
css_path = ROOT / "public" / "styles.css"
css_text = css_path.read_text(encoding="utf-8")
if ".kbd-hint" not in css_text:
    css_text += "\n@media (max-width: 640px), (pointer: coarse) {\n  .kbd-hint {\n    display: none;\n  }\n}\n"
    css_path.write_text(css_text, encoding="utf-8")
    print("[ok] public/styles.css")

# 5. server.mjs: default speedTimerSeconds -> 'auto'
patch_file("server.mjs", [
    ("      speedTimerSeconds: 3,", "      speedTimerSeconds: 'auto',"),
])

# 6. app.js: fix cloze regex, synonym exclusion, auto timer, iOS speech warmup, safe merge
patch_file("public/app.js", [
    ("        speedTimerSeconds: 3,", "        speedTimerSeconds: 'auto',"),
    (
        "    if (first.length >= 3) {\n"
        "      if (first.endsWith('e')) {\n"
        "        firstVariants.add(escapeRegex(first.slice(0, -1)) + '(?:e|ed|es|ing|d|s)');\n"
        "      } else if (first.endsWith('y')) {\n"
        "        firstVariants.add(escapeRegex(first.slice(0, -1)) + '(?:y|ies|ied|ying)');\n"
        "      } else {\n"
        "        firstVariants.add(escapeRegex(first) + '(?:s|es|ed|ing|' + escapeRegex(first.slice(-1)) + '(?:ed|ing))?');\n"
        "      }\n"
        "    }\n"
        "    const firstRegex = `(?:${Array.from(firstVariants).join('|')})`;\n"
        "    if (tokens.length === 1) return new RegExp(`\\\\b${firstRegex}\\\\b`, 'i');\n"
        "    const rest = tokens.slice(1).map((t) => escapeRegex(t)).join('\\\\s+');\n"
        "    return new RegExp(`\\\\b${firstRegex}\\\\s+${rest}\\\\b`, 'i');",
        "    if (first.length >= 3) {\n"
        "      if (first.endsWith('e')) {\n"
        "        firstVariants.add(escapeRegex(first.slice(0, -1)) + '(?:e|ed|es|ing|d|s)');\n"
        "      } else if (first.endsWith('y')) {\n"
        "        firstVariants.add(escapeRegex(first.slice(0, -1)) + '(?:y|ies|ied|ying|yed|ys)');\n"
        "      } else {\n"
        "        firstVariants.add(escapeRegex(first) + '(?:s|es|ed|ing|' + escapeRegex(first.slice(-1)) + '(?:ed|ing))?');\n"
        "      }\n"
        "    }\n"
        "    const firstRegex = `(?:${Array.from(firstVariants).join('|')})`;\n"
        "    if (tokens.length === 1) return new RegExp(`\\\\b${firstRegex}\\\\b`, 'i');\n"
        "    const rest = tokens.slice(1).map((t) => escapeRegex(t)).join('(?:\\\\s+[a-z\\']+){0,2}\\\\s+');\n"
        "    return new RegExp(`\\\\b${firstRegex}(?:\\\\s+[a-z\\']+){0,2}\\\\s+${rest}\\\\b`, 'i');",
    ),
    (
        "  function speakText(text) {",
        "  function warmUpSpeech() {\n"
        "    if (!('speechSynthesis' in window)) return;\n"
        "    try {\n"
        "      const u = new SpeechSynthesisUtterance('');\n"
        "      u.volume = 0;\n"
        "      window.speechSynthesis.speak(u);\n"
        "    } catch (_) {}\n"
        "  }\n\n"
        "  function speakText(text) {",
    ),
    (
        "  function startSession(customSubset = null) {\n"
        "    clearTimeout(state.autoAdvanceTimer);",
        "  function startSession(customSubset = null) {\n"
        "    clearTimeout(state.autoAdvanceTimer);\n"
        "    warmUpSpeech();",
    ),
    (
        "  function generateChoices(targetWord) {\n"
        "    const samePos = state.words.filter(\n"
        "      (w) => w.id !== targetWord.id && w.pos === targetWord.pos && w.meaning !== targetWord.meaning\n"
        "    );\n"
        "    const others = state.words.filter(\n"
        "      (w) => w.id !== targetWord.id && w.pos !== targetWord.pos && w.meaning !== targetWord.meaning\n"
        "    );\n"
        "\n"
        "    const distractors = [];\n"
        "    const usedMeanings = new Set([targetWord.meaning]);\n"
        "\n"
        "    for (const candidate of [...shuffle(samePos), ...shuffle(others)]) {\n"
        "      if (distractors.length >= 3) break;\n"
        "      if (!usedMeanings.has(candidate.meaning)) {\n"
        "        usedMeanings.add(candidate.meaning);\n"
        "        distractors.push(candidate);\n"
        "      }\n"
        "    }\n"
        "\n"
        "    return shuffle([targetWord, ...distractors]);\n"
        "  }",
        "  function extractMeaningTokens(w) {\n"
        "    const raw = `${w.meaning || ''} ${w.subMeanings || ''}`;\n"
        "    return raw.split(/[・、,/（）()\\s]+/).map((s) => s.trim()).filter((s) => s.length >= 2);\n"
        "  }\n\n"
        "  function hasMeaningOverlap(setA, wordObj) {\n"
        "    if (setA.has(wordObj.meaning)) return true;\n"
        "    for (const tok of extractMeaningTokens(wordObj)) {\n"
        "      if (setA.has(tok)) return true;\n"
        "    }\n"
        "    return false;\n"
        "  }\n\n"
        "  function generateChoices(targetWord) {\n"
        "    const usedTokens = new Set([targetWord.meaning, ...extractMeaningTokens(targetWord)]);\n"
        "    const samePos = state.words.filter((w) => w.id !== targetWord.id && w.pos === targetWord.pos);\n"
        "    const others = state.words.filter((w) => w.id !== targetWord.id && w.pos !== targetWord.pos);\n"
        "\n"
        "    const distractors = [];\n"
        "    for (const candidate of [...shuffle(samePos), ...shuffle(others)]) {\n"
        "      if (distractors.length >= 3) break;\n"
        "      if (!hasMeaningOverlap(usedTokens, candidate)) {\n"
        "        usedTokens.add(candidate.meaning);\n"
        "        extractMeaningTokens(candidate).forEach((t) => usedTokens.add(t));\n"
        "        distractors.push(candidate);\n"
        "      }\n"
        "    }\n"
        "\n"
        "    return shuffle([targetWord, ...distractors]);\n"
        "  }",
    ),
    (
        "      const timerSec = state.progress.settings.speedTimerSeconds ?? 3;\n"
        "      if (timerSec > 0) {\n"
        "        startSpeedTimer(timerSec);\n"
        "      }",
        "      const rawTimer = state.progress.settings.speedTimerSeconds ?? 'auto';\n"
        "      const timerSec = rawTimer === 'auto' ? (useCloze ? 5 : 3) : Number(rawTimer);\n"
        "      if (timerSec > 0) {\n"
        "        startSpeedTimer(timerSec);\n"
        "      }",
    ),
    (
        "    // Speed timer selector (home)\n"
        "    $('timer-selector').addEventListener('click', (e) => {\n"
        "      const btn = e.target.closest('[data-timer]');\n"
        "      if (!btn) return;\n"
        "      const sec = Number(btn.dataset.timer);\n"
        "      state.progress.settings.speedTimerSeconds = sec;\n"
        "      syncSpeedTimerUI(sec);\n"
        "      scheduleSaveProgress();\n"
        "    });",
        "    // Speed timer selector (home)\n"
        "    $('timer-selector').addEventListener('click', (e) => {\n"
        "      const btn = e.target.closest('[data-timer]');\n"
        "      if (!btn) return;\n"
        "      const raw = btn.dataset.timer;\n"
        "      const val = raw === 'auto' ? 'auto' : Number(raw);\n"
        "      state.progress.settings.speedTimerSeconds = val;\n"
        "      syncSpeedTimerUI(val);\n"
        "      scheduleSaveProgress();\n"
        "    });",
    ),
    (
        "    $('setting-speed-timer').addEventListener('change', (e) => {\n"
        "      const sec = Number(e.target.value);\n"
        "      state.progress.settings.speedTimerSeconds = sec;\n"
        "      syncSpeedTimerUI(sec);\n"
        "      scheduleSaveProgress();\n"
        "    });",
        "    $('setting-speed-timer').addEventListener('change', (e) => {\n"
        "      const raw = e.target.value;\n"
        "      const val = raw === 'auto' ? 'auto' : Number(raw);\n"
        "      state.progress.settings.speedTimerSeconds = val;\n"
        "      syncSpeedTimerUI(val);\n"
        "      scheduleSaveProgress();\n"
        "    });",
    ),
    (
        "  function syncSpeedTimerUI(sec) {\n"
        "    const val = Number(sec ?? 3);\n"
        "    const sel = $('setting-speed-timer');\n"
        "    if (sel) sel.value = String(val);\n"
        "    const group = $('timer-selector');\n"
        "    if (group) {\n"
        "      group.querySelectorAll('[data-timer]').forEach((el) => {\n"
        "        el.classList.toggle('is-selected', Number(el.dataset.timer) === val);\n"
        "      });\n"
        "    }\n"
        "  }\n\n"
        "  function syncSettingsUI() {\n"
        "    const cfg = state.progress.settings;\n"
        "    applyTheme(cfg.theme);\n"
        "    $('setting-daily-goal').value = String(cfg.dailyGoal || 50);\n"
        "    $('setting-auto-speak').checked = cfg.autoSpeak !== false;\n"
        "    $('setting-speech-rate').value = String(cfg.speechRate || 0.95);\n"
        "    $('setting-auto-advance').checked = Boolean(cfg.autoAdvance);\n"
        "    const timerSec = typeof cfg.speedTimerSeconds === 'number' ? cfg.speedTimerSeconds : 3;\n"
        "    cfg.speedTimerSeconds = timerSec;\n"
        "    syncSpeedTimerUI(timerSec);",
        "  function syncSpeedTimerUI(sec) {\n"
        "    const val = sec === 'auto' || sec === undefined || sec === null ? 'auto' : String(sec);\n"
        "    const sel = $('setting-speed-timer');\n"
        "    if (sel) sel.value = val;\n"
        "    const group = $('timer-selector');\n"
        "    if (group) {\n"
        "      group.querySelectorAll('[data-timer]').forEach((el) => {\n"
        "        el.classList.toggle('is-selected', el.dataset.timer === val);\n"
        "      });\n"
        "    }\n"
        "  }\n\n"
        "  function syncSettingsUI() {\n"
        "    const cfg = state.progress.settings;\n"
        "    applyTheme(cfg.theme);\n"
        "    $('setting-daily-goal').value = String(cfg.dailyGoal || 50);\n"
        "    $('setting-auto-speak').checked = cfg.autoSpeak !== false;\n"
        "    $('setting-speech-rate').value = String(cfg.speechRate || 0.95);\n"
        "    $('setting-auto-advance').checked = Boolean(cfg.autoAdvance);\n"
        "    const timerVal = cfg.speedTimerSeconds === 'auto' || typeof cfg.speedTimerSeconds === 'number' ? cfg.speedTimerSeconds : 'auto';\n"
        "    cfg.speedTimerSeconds = timerVal;\n"
        "    syncSpeedTimerUI(timerVal);",
    ),
    (
        "    const baseDef = defaultProgressData();\n"
        "    let chosen = localProgress || apiProgress || baseDef;\n"
        "    if (localProgress && apiProgress) {\n"
        "      const localTs = Date.parse(localProgress.updatedAt || 0) || 0;\n"
        "      const apiTs = Date.parse(apiProgress.updatedAt || 0) || 0;\n"
        "      chosen = apiTs > localTs ? apiProgress : localProgress;\n"
        "    }\n"
        "    state.progress = {\n"
        "      ...baseDef,\n"
        "      ...chosen,\n"
        "      settings: { ...baseDef.settings, ...(chosen.settings || {}) },\n"
        "    };",
        "    const baseDef = defaultProgressData();\n"
        "    if (localProgress && apiProgress) {\n"
        "      const mergedCards = { ...(apiProgress.cards || {}) };\n"
        "      for (const [id, lc] of Object.entries(localProgress.cards || {})) {\n"
        "        const ac = mergedCards[id];\n"
        "        if (!ac || (lc.lastReviewedAt || 0) >= (ac.lastReviewedAt || 0)) {\n"
        "          mergedCards[id] = lc;\n"
        "        }\n"
        "      }\n"
        "      const mergedLogs = { ...(apiProgress.dailyLogs || {}) };\n"
        "      for (const [day, cnt] of Object.entries(localProgress.dailyLogs || {})) {\n"
        "        mergedLogs[day] = Math.max(mergedLogs[day] || 0, cnt || 0);\n"
        "      }\n"
        "      const localTs = Date.parse(localProgress.updatedAt || 0) || 0;\n"
        "      const apiTs = Date.parse(apiProgress.updatedAt || 0) || 0;\n"
        "      const newer = localTs >= apiTs ? localProgress : apiProgress;\n"
        "      state.progress = {\n"
        "        ...baseDef,\n"
        "        ...newer,\n"
        "        cards: mergedCards,\n"
        "        dailyLogs: mergedLogs,\n"
        "        settings: { ...baseDef.settings, ...(newer.settings || {}) },\n"
        "      };\n"
        "    } else {\n"
        "      const chosen = localProgress || apiProgress || baseDef;\n"
        "      state.progress = {\n"
        "        ...baseDef,\n"
        "        ...chosen,\n"
        "        settings: { ...baseDef.settings, ...(chosen.settings || {}) },\n"
        "      };\n"
        "    }",
    ),
])
