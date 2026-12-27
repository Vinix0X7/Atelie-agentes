import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = path.join(root, 'public');
export const PORT = Number(process.env.PORT || 3000);
const DATA_FILE = process.env.DATA_FILE || path.join(root, 'data', 'db.json');
const SESSION_DAYS = 7;

function emptyDb() { return { users: [], sessions: [], agents: [], messages: [] }; }
function loadDb() {
  try { return { ...emptyDb(), ...JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')) }; }
  catch { return emptyDb(); }
}
let db = loadDb();
function saveDb() {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  const tmp = DATA_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, DATA_FILE);
}
const id = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const hashToken = t => crypto.createHash('sha256').update(t).digest('hex');

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}
function verifyPassword(password, stored) {
  const [salt, hash] = String(stored || '').split(':');
  if (!salt || !hash) return false;
  const candidate = crypto.scryptSync(password, salt, 64);
  return crypto.timingSafeEqual(candidate, Buffer.from(hash, 'hex'));
}

function send(res, status, body, headers = {}) {
  const data = typeof body === 'string' ? body : JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': typeof body === 'string' ? 'text/html; charset=utf-8' : 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin',
    'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'",
    ...headers
  });
  res.end(data);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > 2_500_000) { reject(new Error('Corpo muito grande')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => {
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); }
      catch { reject(new Error('JSON inválido')); }
    });
    req.on('error', reject);
  });
}
function cookies(req) {
  return Object.fromEntries(String(req.headers.cookie || '').split(';').map(s => s.trim()).filter(Boolean).map(s => {
    const i = s.indexOf('='); return [s.slice(0, i), decodeURIComponent(s.slice(i + 1))];
  }));
}
function currentUser(req) {
  const token = cookies(req).session;
  if (!token) return null;
  const session = db.sessions.find(s => s.tokenHash === hashToken(token) && s.expiresAt > now());
  return session ? db.users.find(u => u.id === session.userId) || null : null;
}
function startSession(res, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  db.sessions = db.sessions.filter(s => s.expiresAt > now());
  db.sessions.push({ id: id(), userId, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + SESSION_DAYS * 864e5).toISOString() });
  saveDb();
  const secure = process.env.COOKIE_SECURE === 'true' ? '; Secure' : '';
  return `session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_DAYS * 86400}${secure}`;
}
const publicUser = u => ({ id: u.id, name: u.name, email: u.email });

const AGENT_FIELDS = ['name','category','description','history','personality','specialty','tone','scope','safety','knowledge','effect','color','avatarStyle','avatarDataUrl','status'];
function sanitizeAgent(input, existing = {}) {
  const out = { ...existing };
  for (const f of AGENT_FIELDS) if (input[f] !== undefined) out[f] = String(input[f]).slice(0, f === 'avatarDataUrl' ? 1_500_000 : 4000).trim();
  if (out.avatarDataUrl && !/^data:image\/(png|jpeg|jpg|webp|gif);base64,/.test(out.avatarDataUrl)) out.avatarDataUrl = '';
  if (!['active','paused'].includes(out.status)) out.status = 'active';
  if (!['aura','flame','particles','orbits','sparks','neon','none'].includes(out.effect)) out.effect = 'aura';
  return out;
}

async function callProvider(prefix, messages) {
  const key = process.env[`${prefix}_API_KEY`];
  const base = (process.env[`${prefix}_BASE_URL`] || 'https://api.openai.com/v1').replace(/\/$/, '');
  const model = process.env[`${prefix}_MODEL`];
  if (!key || !model) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const r = await fetch(`${base}/chat/completions`, {
      method: 'POST', signal: controller.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model, messages, temperature: 0.8 })
    });
    if (!r.ok) return null;
    const data = await r.json();
    return data?.choices?.[0]?.message?.content?.trim() || null;
  } catch { return null; } finally { clearTimeout(timer); }
}

function fallbackReply(agent, text) {
  const q = text.toLowerCase();
  if (/hist[óo]ria|quem (é|e) voc[êe]|seu passado/.test(q) && agent.history)
    return `${agent.history}\n\nÉ assim que eu, ${agent.name}, vejo o meu caminho. Quer saber mais sobre ${agent.specialty || 'o meu mundo'}?`;
  if (/carro|aut[ôo]nomo|dire[çc][ãa]o|tr[âa]nsito/.test(q))
    return `Como ${agent.name}, eu penso em segurança primeiro: perceber o ambiente, prever riscos e decidir com calma. Isto é uma simulação de conversa — eu não comando nenhum veículo real. Me conta o cenário que você imaginou.`;
  if (/rob[ôo]|rob[óo]tica|sensor/.test(q))
    return `Robótica me encanta: sensores para perceber, lógica para decidir e cuidado com as pessoas ao redor. Sou ${agent.name} e posso simular esse cenário com você, sem controlar nenhum robô real.`;
  if (/ol[áa]|oi\b|bom dia|boa tarde|boa noite/.test(q))
    return `Olá! Eu sou ${agent.name}. ${agent.description || 'Pronto para conversar com você.'} Sobre o que quer falar?`;
  const base = agent.knowledge ? ` Do que eu sei: ${agent.knowledge.slice(0, 300)}` : '';
  return `Entendi. Como ${agent.name}, com meu jeito ${agent.personality || 'curioso'}, eu diria o seguinte sobre “${text.slice(0, 120)}”: vamos explorar isso dentro do meu contexto${agent.scope ? ` (${agent.scope})` : ''}.${base} Me conta um pouco mais para eu responder melhor.`;
}

async function agentReply(agent, history, text) {
  const system = [
    `Você é ${agent.name}, um personagem/agente de chat personalizado.`,
    agent.description, agent.history && `História: ${agent.history}`,
    agent.personality && `Personalidade: ${agent.personality}`,
    agent.specialty && `Especialidade: ${agent.specialty}`,
    agent.tone && `Tom de voz: ${agent.tone}`,
    agent.scope && `Escopo: responda dentro deste contexto; fora dele, redirecione com gentileza. ${agent.scope}`,
    agent.safety && `Regras de segurança (o que pode e não pode fazer): ${agent.safety}`,
    agent.knowledge && `Conhecimento cadastrado: ${agent.knowledge}`,
    'Cenários de carros autônomos e robótica são sempre simulação; nunca afirme comandar veículo ou robô real.',
    'Responda em português, no personagem, de forma natural.'
  ].filter(Boolean).join('\n');
  const messages = [{ role: 'system', content: system },
    ...history.slice(-12).map(m => ({ role: m.role, content: m.content })),
    { role: 'user', content: text }];
  const primary = await callProvider('AI', messages);
  if (primary) return { reply: primary, source: 'primary' };
  const backup = await callProvider('AI_BACKUP', messages);
  if (backup) return { reply: backup, source: 'backup' };
  return { reply: fallbackReply(agent, text), source: 'fallback' };
}

const MIME = { '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.svg':'image/svg+xml', '.png':'image/png', '.ico':'image/x-icon' };
function serveStatic(req, res, pathname) {
  const file = pathname === '/' ? 'index.html' : pathname.slice(1);
  const full = path.normalize(path.join(publicDir, file));
  if (!full.startsWith(publicDir) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) return send(res, 404, { error: 'Não encontrado' });
  res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff' });
  fs.createReadStream(full).pipe(res);
}

export const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname;
  try {
    if (p === '/api/health') return send(res, 200, { ok: true, service: 'plataforma-agentes-personalizados', time: now() });
    if (!p.startsWith('/api/')) return serveStatic(req, res, p);

    if (p === '/api/auth/register' && req.method === 'POST') {
      const { name, email, password } = await readBody(req);
      if (!name?.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email || '') || String(password || '').length < 8)
        return send(res, 400, { error: 'Informe nome, e-mail válido e senha com pelo menos 8 caracteres.' });
      if (db.users.some(u => u.email === email.toLowerCase())) return send(res, 409, { error: 'E-mail já cadastrado.' });
      const user = { id: id(), name: name.trim(), email: email.toLowerCase(), passwordHash: hashPassword(password), createdAt: now() };
      db.users.push(user); saveDb();
      return send(res, 201, { user: publicUser(user) }, { 'Set-Cookie': startSession(res, user.id) });
    }
    if (p === '/api/auth/login' && req.method === 'POST') {
      const { email, password } = await readBody(req);
      const user = db.users.find(u => u.email === String(email || '').toLowerCase());
      if (!user || !verifyPassword(String(password || ''), user.passwordHash)) return send(res, 401, { error: 'E-mail ou senha inválidos.' });
      return send(res, 200, { user: publicUser(user) }, { 'Set-Cookie': startSession(res, user.id) });
    }
    if (p === '/api/auth/logout' && req.method === 'POST') {
      const token = cookies(req).session;
      if (token) { db.sessions = db.sessions.filter(s => s.tokenHash !== hashToken(token)); saveDb(); }
      return send(res, 200, { ok: true }, { 'Set-Cookie': 'session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0' });
    }

    const user = currentUser(req);
    if (!user) return send(res, 401, { error: 'Faça login para continuar.' });
    if (p === '/api/me') return send(res, 200, { user: publicUser(user) });

    const agentMatch = p.match(/^\/api\/agents\/([^/]+)(\/duplicate|\/messages|\/chat)?$/);
    if (p === '/api/agents' && req.method === 'GET')
      return send(res, 200, { agents: db.agents.filter(a => a.userId === user.id) });
    if (p === '/api/agents' && req.method === 'POST') {
      const body = await readBody(req);
      if (!body.name?.trim()) return send(res, 400, { error: 'Dê um nome ao personagem.' });
      const agent = { id: id(), userId: user.id, createdAt: now(), updatedAt: now(), ...sanitizeAgent(body) };
      db.agents.push(agent); saveDb();
      return send(res, 201, { agent });
    }
    if (agentMatch) {
      const agent = db.agents.find(a => a.id === agentMatch[1] && a.userId === user.id);
      if (!agent) return send(res, 404, { error: 'Personagem não encontrado.' });
      const sub = agentMatch[2];
      if (!sub && req.method === 'PUT') {
        Object.assign(agent, sanitizeAgent(await readBody(req), agent), { updatedAt: now() });
        saveDb(); return send(res, 200, { agent });
      }
      if (!sub && req.method === 'DELETE') {
        db.agents = db.agents.filter(a => a.id !== agent.id);
        db.messages = db.messages.filter(m => m.agentId !== agent.id);
        saveDb(); return send(res, 200, { ok: true });
      }
      if (sub === '/duplicate' && req.method === 'POST') {
        const copy = { ...agent, id: id(), name: agent.name + ' (cópia)', createdAt: now(), updatedAt: now() };
        db.agents.push(copy); saveDb(); return send(res, 201, { agent: copy });
      }
      if (sub === '/messages' && req.method === 'GET')
        return send(res, 200, { messages: db.messages.filter(m => m.agentId === agent.id && m.userId === user.id) });
      if (sub === '/messages' && req.method === 'DELETE') {
        db.messages = db.messages.filter(m => !(m.agentId === agent.id && m.userId === user.id));
        saveDb(); return send(res, 200, { ok: true });
      }
      if (sub === '/chat' && req.method === 'POST') {
        if (agent.status === 'paused') return send(res, 409, { error: 'Personagem pausado. Ative para conversar.' });
        const { text, temporary } = await readBody(req);
        if (!text?.trim()) return send(res, 400, { error: 'Escreva uma mensagem.' });
        const history = temporary ? [] : db.messages.filter(m => m.agentId === agent.id && m.userId === user.id);
        const { reply, source } = await agentReply(agent, history, text.trim());
        if (!temporary) {
          db.messages.push(
            { id: id(), userId: user.id, agentId: agent.id, role: 'user', content: text.trim(), createdAt: now() },
            { id: id(), userId: user.id, agentId: agent.id, role: 'assistant', content: reply, source, createdAt: now() });
          saveDb();
        }
        return send(res, 200, { reply, source, temporary: Boolean(temporary) });
      }
    }
    return send(res, 404, { error: 'Rota não encontrada.' });
  } catch (err) {
    return send(res, 500, { error: err.message || 'Erro interno.' });
  }
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  server.listen(PORT, () => console.log(`Plataforma de Agentes Personalizados em http://localhost:${PORT}`));
}
