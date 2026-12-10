const fs = require('fs');

const words = JSON.parse(fs.readFileSync('c:/dev/eigo-vocab/data/words.json', 'utf8'));
const appJs = fs.readFileSync('c:/dev/eigo-vocab/public/app.js', 'utf8');

const m = appJs.match(/const IRREGULAR_FORMS = (\{[\s\S]*?\});/);
const IRREGULAR_FORMS = eval('(' + m[1] + ')');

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

const missed = words.filter((w) => !w.example || !w.example.match(buildWordPattern(w.word)));
console.log(`Total words: ${words.length}, Cloze missed: ${missed.length}`);
for (const w of missed) {
  console.log(' -', w.id, w.word, '|', w.example);
}
if (missed.length > 0) process.exit(1);
