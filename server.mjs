import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const HOST = process.env.HOST || '0.0.0.0';
const PORT = Number(process.env.PORT || 3456);

const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const WORDS_FILE = path.join(DATA_DIR, 'words.json');
const CUSTOM_WORDS_FILE = path.join(DATA_DIR, 'custom_words.json');
const PROGRESS_FILE = path.join(DATA_DIR, 'progress.json');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.wav': 'audio/wav',
};

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw);
  } catch (err) {
    console.error(`[readJsonSafe] failed for ${filePath}:`, err.message);
    return fallback;
  }
}

function writeJsonAtomic(filePath, data) {
  ensureDataDir();
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmpPath, filePath);
}

function defaultProgress() {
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
    streak: {
      current: 0,
      best: 0,
      lastStudyDate: null,
    },
    updatedAt: null,
  };
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    const MAX_BYTES = 2 * 1024 * 1024;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BYTES) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf-8');
        resolve(text ? JSON.parse(text) : {});
      } catch (err) {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

const CUSTOM_ID_PATTERN = /^custom_[A-Za-z0-9_]{1,60}$/;

function sanitizeCustomWord(input) {
  const word = String(input.word || '').trim();
  const meaning = String(input.meaning || '').trim();
  if (!word || !meaning) return null;
  const levelNum = Number(input.level);
  const level = [1, 2, 3, 4].includes(levelNum) ? levelNum : 1;
  // ブラウザ側と同じIDで保存しないと、再読み込み時に別の単語として二重に並ぶ
  const id = CUSTOM_ID_PATTERN.test(String(input.id || ''))
    ? String(input.id)
    : `custom_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  return {
    id,
    word,
    phonetic: String(input.phonetic || '').trim(),
    pos: String(input.pos || '名').trim(),
    meaning,
    subMeanings: String(input.subMeanings || '').trim(),
    level,
    example: String(input.example || '').trim(),
    exampleJa: String(input.exampleJa || '').trim(),
    hint: String(input.hint || '').trim(),
    custom: true,
  };
}

function getNetworkUrls() {
  const ifaces = os.networkInterfaces();
  const urls = [];
  for (const [name, list] of Object.entries(ifaces)) {
    if (/tailscale|vethernet|wsl|docker|virtual|loopback/i.test(name)) continue;
    for (const info of list || []) {
      if (info.family !== 'IPv4' || info.internal) continue;
      const ip = info.address;
      if (ip.startsWith('100.') || ip.startsWith('169.254.')) continue;
      urls.push({
        label: `自宅Wi-Fi (${name})`,
        url: `http://${ip}:${PORT}`,
      });
    }
  }
  return urls;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;

  try {
    if (pathname === '/api/health' && req.method === 'GET') {
      return sendJson(res, 200, { ok: true, time: new Date().toISOString() });
    }

    if (pathname === '/api/network' && req.method === 'GET') {
      return sendJson(res, 200, { port: PORT, urls: getNetworkUrls() });
    }

    if (pathname === '/api/words' && req.method === 'GET') {
      const baseWords = readJsonSafe(WORDS_FILE, []);
      const customWords = readJsonSafe(CUSTOM_WORDS_FILE, []);
      return sendJson(res, 200, {
        words: [...baseWords, ...customWords],
        baseCount: baseWords.length,
        customCount: customWords.length,
      });
    }

    if (pathname === '/api/custom-words' && req.method === 'POST') {
      const body = await readBody(req);
      const items = Array.isArray(body.words) ? body.words : [body];
      const existing = readJsonSafe(CUSTOM_WORDS_FILE, []);
      const added = [];
      for (const item of items) {
        const clean = sanitizeCustomWord(item);
        if (clean) {
          if (!existing.some((w) => w.id === clean.id)) existing.push(clean);
          added.push(clean);
        }
      }
      if (added.length === 0) {
        return sendJson(res, 400, { error: '単語と意味を入力してください。' });
      }
      writeJsonAtomic(CUSTOM_WORDS_FILE, existing);
      return sendJson(res, 201, { added, totalCustom: existing.length });
    }

    if (pathname.startsWith('/api/custom-words/') && req.method === 'DELETE') {
      const id = decodeURIComponent(pathname.slice('/api/custom-words/'.length));
      const existing = readJsonSafe(CUSTOM_WORDS_FILE, []);
      const next = existing.filter((w) => w.id !== id);
      if (next.length === existing.length) {
        return sendJson(res, 404, { error: '指定された単語が見つかりません。' });
      }
      writeJsonAtomic(CUSTOM_WORDS_FILE, next);
      return sendJson(res, 200, { deletedId: id, totalCustom: next.length });
    }

    if (pathname === '/api/progress' && req.method === 'GET') {
      const progress = readJsonSafe(PROGRESS_FILE, defaultProgress());
      return sendJson(res, 200, progress);
    }

    if (pathname === '/api/progress' && req.method === 'PUT') {
      const body = await readBody(req);
      const next = {
        ...defaultProgress(),
        ...body,
        settings: {
          ...defaultProgress().settings,
          ...(body.settings || {}),
        },
        updatedAt: new Date().toISOString(),
      };
      writeJsonAtomic(PROGRESS_FILE, next);
      return sendJson(res, 200, { ok: true, updatedAt: next.updatedAt });
    }

    // Static files
    let relPath = pathname === '/' ? '/index.html' : pathname;
    const safePath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
    const fullPath = path.join(PUBLIC_DIR, safePath);

    if (!fullPath.startsWith(PUBLIC_DIR) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }

    const ext = path.extname(fullPath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': 'no-cache',
    });
    fs.createReadStream(fullPath).pipe(res);
  } catch (err) {
    console.error('[server error]', err);
    sendJson(res, 500, { error: err.message || 'Internal Server Error' });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Eigo Vocab running:`);
  console.log(`  PC:     http://127.0.0.1:${PORT}`);
  const netUrls = getNetworkUrls();
  for (const item of netUrls) {
    console.log(`  Phone:  ${item.url}  [${item.label}]`);
  }
});
