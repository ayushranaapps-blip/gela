#!/usr/bin/env node
'use strict';
// GELA — local multi-AI orchestration. Zero dependencies, no database. Node 18+.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 3000;
const HOST = '127.0.0.1';
const DATA_DIR = path.join(__dirname, 'data');
const PUBLIC_DIR = path.join(__dirname, 'public');
const CONFIG_FILE = path.join(DATA_DIR, 'config.json');
const RUNS_FILE = path.join(DATA_DIR, 'runs.json');
fs.mkdirSync(DATA_DIR, { recursive: true });

const uid = () => crypto.randomBytes(5).toString('hex');
const readJSON = (f, fb) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return fb; } };
const writeJSON = (f, d) => { const t = f + '.tmp'; fs.writeFileSync(t, JSON.stringify(d, null, 2)); fs.renameSync(t, f); };

// ---------- storage ----------
function defaultConfig() {
  const m = uid();
  return {
    models: [{ id: m, name: 'Demo (no API key)', provider: 'demo', model: 'demo', baseUrl: '', apiKey: '' }],
    agents: [
      { id: uid(), name: 'Atlas', role: 'Leader', modelId: m, prompt: 'You plan work clearly and keep the team focused.' },
      { id: uid(), name: 'Mira', role: 'Manager', modelId: m, prompt: 'You review the team\'s work for gaps and mistakes, then merge it.' },
      { id: uid(), name: 'Kai', role: 'Worker', modelId: m, prompt: 'You are a careful researcher.' },
      { id: uid(), name: 'Noor', role: 'Worker', modelId: m, prompt: 'You are a clear, concise writer.' },
    ],
  };
}
let config = readJSON(CONFIG_FILE, null);
if (!config || !Array.isArray(config.models) || !Array.isArray(config.agents)) { config = defaultConfig(); writeJSON(CONFIG_FILE, config); }
let runs = readJSON(RUNS_FILE, []);
if (!Array.isArray(runs)) runs = [];
const saveConfig = () => writeJSON(CONFIG_FILE, config);
const saveRuns = () => writeJSON(RUNS_FILE, runs.slice(0, 200));

const publicConfig = () => ({
  models: config.models.map(({ apiKey, ...m }) => ({ ...m, hasKey: !!apiKey })),
  agents: config.agents,
});

// ---------- providers ----------
const BASES = {
  openai: 'https://api.openai.com/v1',
  openrouter: 'https://openrouter.ai/api/v1',
  groq: 'https://api.groq.com/openai/v1',
  ollama: 'http://localhost:11434/v1',
  lmstudio: 'http://localhost:1234/v1',
  anthropic: 'https://api.anthropic.com',
  gemini: 'https://generativelanguage.googleapis.com',
};

async function httpJSON(url, opts) {
  let res;
  try { res = await fetch(url, { ...opts, signal: AbortSignal.timeout(180000) }); }
  catch (e) { throw new Error(`Network error: ${e.cause?.code || e.message}`); }
  const text = await res.text();
  let data = null; try { data = JSON.parse(text); } catch {}
  if (!res.ok) {
    const m = data?.error?.message || data?.error || data?.message || text.slice(0, 300);
    throw new Error(`HTTP ${res.status}: ${typeof m === 'string' ? m : JSON.stringify(m)}`);
  }
  if (!data) throw new Error('Provider returned invalid JSON');
  return data;
}

function demoReply(meta) {
  const note = '\n\n(Demo output. Add a real model in the Models tab to get real answers.)';
  if (meta.kind === 'plan') {
    const ws = meta.workers || [];
    return JSON.stringify({ subtasks: ws.slice(0, 4).map((w, i) => ({ title: `Part ${i + 1}`, instructions: `Handle part ${i + 1} of: ${String(meta.task).slice(0, 120)}`, assignee: w })) });
  }
  if (meta.kind === 'work') return `${meta.agent} here. This is my work on "${meta.title}".${note}`;
  if (meta.kind === 'review') return `${meta.agent} reviewed the team's outputs and found no blocking problems.${note}`;
  if (meta.kind === 'final') return `Final answer for: ${meta.task}\n\nThe team split the task, worked on the parts in parallel, reviewed the results and merged them.${note}`;
  return 'OK';
}

async function callModel(model, system, user, meta = {}) {
  const p = model.provider;
  if (p === 'demo') return demoReply(meta);
  if (!model.model) throw new Error(`Model "${model.name}" has no model id`);
  const key = model.apiKey || '';
  const base = (model.baseUrl || BASES[p] || '').replace(/\/+$/, '');

  if (p === 'anthropic') {
    if (!key) throw new Error(`No API key set for "${model.name}"`);
    const d = await httpJSON(`${base}/v1/messages`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: model.model, max_tokens: 4096, system, messages: [{ role: 'user', content: user }] }),
    });
    const t = (d.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
    if (!t.trim()) throw new Error('Empty response from model');
    return t;
  }

  if (p === 'gemini') {
    if (!key) throw new Error(`No API key set for "${model.name}"`);
    const id = model.model.replace(/^models\//, '');
    const d = await httpJSON(`${base}/v1beta/models/${encodeURIComponent(id)}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: user }] }] }),
    });
    const t = (d.candidates?.[0]?.content?.parts || []).map(x => x.text || '').join('');
    if (!t.trim()) throw new Error('Empty response from model' + (d.promptFeedback?.blockReason ? ` (blocked: ${d.promptFeedback.blockReason})` : ''));
    return t;
  }

  // OpenAI-compatible: openai, openrouter, groq, ollama, lmstudio, custom
  if (!base) throw new Error(`"${model.name}" needs a Base URL`);
  if (!key && ['openai', 'openrouter', 'groq'].includes(p)) throw new Error(`No API key set for "${model.name}"`);
  const headers = { 'content-type': 'application/json' };
  if (key) headers.authorization = `Bearer ${key}`;
  const d = await httpJSON(`${base}/chat/completions`, {
    method: 'POST', headers,
    body: JSON.stringify({ model: model.model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }),
  });
  const c = d.choices?.[0]?.message?.content;
  const t = typeof c === 'string' ? c : Array.isArray(c) ? c.map(x => x.text || '').join('') : '';
  if (!t.trim()) throw new Error('Empty response from model');
  return t;
}

// ---------- orchestration ----------
function extractJSON(text) {
  if (!text) return null;
  const t = String(text).replace(/```(?:json)?/gi, '');
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(t.slice(a, b + 1)); } catch { return null; }
}

async function runTeam(task, emit, isAborted) {
  const agents = config.agents, models = config.models;
  const leader = agents.find(a => a.role === 'Leader');
  const managers = agents.filter(a => a.role === 'Manager');
  const workers = agents.filter(a => a.role === 'Worker');
  if (!leader) throw new Error('Add a Leader in the Team tab.');
  if (!workers.length) throw new Error('Add at least one Worker in the Team tab.');

  const call = (agent, user, kind, extra = {}) => {
    const model = models.find(m => m.id === agent.modelId);
    if (!model) return Promise.reject(new Error(`${agent.name} has no model assigned (Team tab)`));
    const system = `You are ${agent.name}, the ${agent.role} of a team of AI agents. ${agent.prompt || ''}`.trim();
    return callModel(model, system, user, { kind, agent: agent.name, task, ...extra });
  };
  const step = async (id, agent, title, fn) => {
    emit({ type: 'step', id, agent: agent.name, role: agent.role, title, status: 'running' });
    try { const text = await fn(); emit({ type: 'step', id, agent: agent.name, role: agent.role, title, status: 'done', text }); return { ok: true, text }; }
    catch (e) { emit({ type: 'step', id, agent: agent.name, role: agent.role, title, status: 'error', text: e.message }); return { ok: false, text: e.message }; }
  };

  const roster = [...workers, ...managers].map(a => `- ${a.name} (${a.role})${a.prompt ? ': ' + a.prompt : ''}`).join('\n');

  // 1. Leader plans
  const plan = await step('plan', leader, 'Planning', () => call(leader,
    `TASK:\n${task}\n\nYour team:\n${roster}\n\nBreak the task into 2-5 independent subtasks and assign each to one Worker by exact name. Reply with ONLY valid JSON, no markdown:\n{"subtasks":[{"title":"short title","instructions":"what to do","assignee":"exact worker name"}]}`,
    'plan', { workers: workers.map(w => w.name) }));
  if (!plan.ok) throw new Error(`Leader failed: ${plan.text}`);

  let subtasks = (extractJSON(plan.text)?.subtasks || []).filter(s => s && s.instructions).slice(0, 6);
  subtasks = subtasks.map((s, i) => {
    const w = workers.find(x => x.name.toLowerCase() === String(s.assignee || '').toLowerCase()) || workers[i % workers.length];
    return { title: String(s.title || `Subtask ${i + 1}`), instructions: String(s.instructions), worker: w };
  });
  if (!subtasks.length) subtasks = workers.map(w => ({ title: `${w.name}'s take`, instructions: `Work on the task from your own strengths.`, worker: w }));
  if (isAborted()) return;

  // 2. Workers in parallel
  const results = await Promise.all(subtasks.map((s, i) => step(`w${i}`, s.worker, s.title, () => call(s.worker,
    `Overall task:\n${task}\n\nYour subtask: ${s.title}\n${s.instructions}\n\nDo your part thoroughly. Output only your result.`,
    'work', { title: s.title })).then(r => ({ ...r, title: s.title, name: s.worker.name }))));
  const outputs = results.map(r => `### ${r.title} (by ${r.name})\n${r.ok ? r.text : '[FAILED: ' + r.text + ']'}`).join('\n\n');
  if (!results.some(r => r.ok)) throw new Error('All workers failed. Check the Models tab (API keys, model ids).');
  if (isAborted()) return;

  // 3. Managers review
  const reviews = await Promise.all(managers.map((m, i) => step(`m${i}`, m, 'Reviewing', () => call(m,
    `Overall task:\n${task}\n\nTeam outputs:\n${outputs}\n\nReview this work: point out mistakes, gaps and contradictions, then give an improved merged version.`,
    'review').then(r => r)).then(r => ({ ...r, name: m.name }))));
  const reviewText = reviews.filter(r => r.ok).map(r => `### Review by ${r.name}\n${r.text}`).join('\n\n');
  if (isAborted()) return;

  // 4. Leader final answer
  const fin = await step('final', leader, 'Final answer', () => call(leader,
    `Overall task:\n${task}\n\nTeam outputs:\n${outputs}\n\n${reviewText ? 'Manager reviews:\n' + reviewText + '\n\n' : ''}Write the final answer for the user. Complete and direct. Do not mention the internal process.`,
    'final'));
  if (!fin.ok) throw new Error(`Leader failed: ${fin.text}`);
  return fin.text;
}

// ---------- http ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json' };
const json = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj)); };
const readBody = req => new Promise((resolve, reject) => {
  let n = 0; const chunks = [];
  req.on('data', c => { n += c.length; if (n > 5e6) { reject(new Error('Body too large')); req.destroy(); } else chunks.push(c); });
  req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch { reject(new Error('Invalid JSON')); } });
  req.on('error', reject);
});
const str = (v, max = 5000) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

async function api(req, res, url) {
  const p = url.pathname, m = req.method;
  if (p === '/api/config' && m === 'GET') return json(res, 200, publicConfig());
  if (p === '/api/runs' && m === 'GET') return json(res, 200, runs);

  let mt;
  if (p === '/api/models' && m === 'POST') {
    const b = await readBody(req);
    const name = str(b.name, 80), provider = str(b.provider, 30);
    if (!name) return json(res, 400, { error: 'Name is required' });
    if (!(provider === 'demo' || provider in BASES || provider === 'custom')) return json(res, 400, { error: 'Unknown provider' });
    if (provider !== 'demo' && !str(b.model, 200)) return json(res, 400, { error: 'Model id is required' });
    if (provider === 'custom' && !str(b.baseUrl, 300)) return json(res, 400, { error: 'Base URL is required for custom' });
    const existing = config.models.find(x => x.id === b.id);
    const rec = { id: existing ? existing.id : uid(), name, provider, model: provider === 'demo' ? 'demo' : str(b.model, 200), baseUrl: str(b.baseUrl, 300), apiKey: str(b.apiKey, 500) || (existing ? existing.apiKey : '') };
    if (existing) Object.assign(existing, rec); else config.models.push(rec);
    saveConfig(); return json(res, 200, publicConfig());
  }
  if ((mt = p.match(/^\/api\/models\/([\w-]+)(\/test)?$/))) {
    const model = config.models.find(x => x.id === mt[1]);
    if (!model) return json(res, 404, { error: 'Not found' });
    if (mt[2] && m === 'POST') {
      try { const r = await callModel(model, 'You are a connection test.', 'Reply with the single word: OK', { kind: 'test' }); return json(res, 200, { ok: true, reply: r.slice(0, 200) }); }
      catch (e) { return json(res, 200, { ok: false, error: e.message }); }
    }
    if (!mt[2] && m === 'DELETE') {
      config.models = config.models.filter(x => x.id !== model.id);
      config.agents.forEach(a => { if (a.modelId === model.id) a.modelId = ''; });
      saveConfig(); return json(res, 200, publicConfig());
    }
  }
  if (p === '/api/agents' && m === 'POST') {
    const b = await readBody(req);
    const name = str(b.name, 40), role = str(b.role, 10);
    if (!name) return json(res, 400, { error: 'Name is required' });
    if (!['Leader', 'Manager', 'Worker'].includes(role)) return json(res, 400, { error: 'Role must be Leader, Manager or Worker' });
    if (config.agents.some(a => a.id !== b.id && a.name.toLowerCase() === name.toLowerCase())) return json(res, 400, { error: 'Another agent already has that name' });
    const existing = config.agents.find(x => x.id === b.id);
    const rec = { id: existing ? existing.id : uid(), name, role, modelId: str(b.modelId, 30), prompt: str(b.prompt, 4000) };
    if (existing) Object.assign(existing, rec); else config.agents.push(rec);
    saveConfig(); return json(res, 200, publicConfig());
  }
  if ((mt = p.match(/^\/api\/agents\/([\w-]+)$/)) && m === 'DELETE') {
    config.agents = config.agents.filter(a => a.id !== mt[1]); saveConfig(); return json(res, 200, publicConfig());
  }
  if ((mt = p.match(/^\/api\/runs\/([\w-]+)$/)) && m === 'DELETE') {
    runs = runs.filter(r => r.id !== mt[1]); saveRuns(); return json(res, 200, runs);
  }
  if (p === '/api/run' && m === 'POST') {
    const b = await readBody(req);
    const task = str(b.task, 20000);
    if (!task) return json(res, 400, { error: 'Task is empty' });
    res.writeHead(200, { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-cache', 'x-accel-buffering': 'no' });
    let aborted = false; res.on('close', () => { if (!res.writableEnded) aborted = true; });
    const rec = { id: uid(), task, createdAt: new Date().toISOString(), steps: [], final: '', error: '' };
    const emit = ev => {
      if (ev.type === 'step' && ev.status !== 'running') rec.steps.push({ agent: ev.agent, role: ev.role, title: ev.title, status: ev.status, text: ev.text });
      if (!res.writableEnded) res.write(JSON.stringify(ev) + '\n');
    };
    try { rec.final = (await runTeam(task, emit, () => aborted)) || ''; if (rec.final) emit({ type: 'final', text: rec.final }); }
    catch (e) { rec.error = e.message; emit({ type: 'error', error: e.message }); }
    runs.unshift(rec); saveRuns();
    emit({ type: 'done' }); res.end(); return;
  }
  json(res, 404, { error: 'Not found' });
}

function serveStatic(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/') rel = '/index.html';
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR + path.sep)) { res.writeHead(403); return res.end('Forbidden'); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' }); res.end(buf);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const host = (req.headers.host || '').replace(/:\d+$/, '');
    if (host !== 'localhost' && host !== '127.0.0.1') { res.writeHead(403); return res.end('Forbidden'); }
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) {
      if (req.method !== 'GET' && req.headers['x-gela'] !== '1') return json(res, 403, { error: 'Missing x-gela header' });
      return await api(req, res, url);
    }
    serveStatic(req, res, url);
  } catch (e) {
    if (!res.headersSent) json(res, 500, { error: e.message }); else res.end();
  }
});
server.on('error', e => {
  if (e.code === 'EADDRINUSE') console.error(`Port ${PORT} is busy. Try: PORT=${PORT + 1} node server.js`);
  else console.error(e);
  process.exit(1);
});
server.listen(PORT, HOST, () => console.log(`\n  GELA is running ->  http://localhost:${PORT}\n  Your data stays in: ${DATA_DIR}\n`));
