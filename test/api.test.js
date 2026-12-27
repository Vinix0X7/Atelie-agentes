import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Ambiente isolado: banco temporário e nenhuma chave de IA (força fallback).
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agentes-test-'));
process.env.DATA_FILE = path.join(tmp, 'db.json');
delete process.env.AI_API_KEY; delete process.env.AI_BACKUP_API_KEY;
const { server } = await import('../src/server.js');
let base, cookie;

before(async () => {
  await new Promise(r => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

async function call(pathname, options = {}) {
  const r = await fetch(base + pathname, {
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, ...options
  });
  const setCookie = r.headers.get('set-cookie');
  if (setCookie) cookie = setCookie.split(';')[0];
  return { status: r.status, body: await r.json().catch(() => ({})) };
}
const post = (p, body) => call(p, { method: 'POST', body: JSON.stringify(body) });

test('health responde', async () => {
  const { status, body } = await call('/api/health');
  assert.equal(status, 200); assert.equal(body.ok, true);
});

test('cadastro, login e sessão', async () => {
  let r = await post('/api/auth/register', { name: 'Teste', email: 'teste@exemplo.com', password: 'senha-segura' });
  assert.equal(r.status, 201); assert.equal(r.body.user.email, 'teste@exemplo.com');
  r = await call('/api/me'); assert.equal(r.body.user.name, 'Teste');
  cookie = null;
  r = await post('/api/auth/login', { email: 'teste@exemplo.com', password: 'errada-errada' });
  assert.equal(r.status, 401);
  r = await post('/api/auth/login', { email: 'teste@exemplo.com', password: 'senha-segura' });
  assert.equal(r.status, 200);
});

test('CRUD de personagem, duplicar e pausar', async () => {
  let r = await post('/api/agents', { name: 'Kai Teste', category: 'Anime e Ficção', history: 'Nasceu entre montanhas.', effect: 'flame' });
  assert.equal(r.status, 201);
  const id = r.body.agent.id;
  r = await call(`/api/agents/${id}`, { method: 'PUT', body: JSON.stringify({ name: 'Kai Editado' }) });
  assert.equal(r.body.agent.name, 'Kai Editado');
  r = await post(`/api/agents/${id}/duplicate`, {});
  assert.equal(r.status, 201); assert.match(r.body.agent.name, /cópia/);
  const copyId = r.body.agent.id;
  r = await call(`/api/agents/${copyId}`, { method: 'DELETE' });
  assert.equal(r.status, 200);
  globalThis.__agentId = id;
});

test('conversa salva persiste e temporária não persiste (fallback sem chave)', async () => {
  const id = globalThis.__agentId;
  let r = await post(`/api/agents/${id}/chat`, { text: 'Conte sua história', temporary: false });
  assert.equal(r.status, 200);
  assert.equal(r.body.source, 'fallback');
  assert.match(r.body.reply, /montanhas/);
  r = await call(`/api/agents/${id}/messages`);
  assert.equal(r.body.messages.length, 2);
  r = await post(`/api/agents/${id}/chat`, { text: 'segredo temporário', temporary: true });
  assert.equal(r.status, 200); assert.equal(r.body.temporary, true);
  r = await call(`/api/agents/${id}/messages`);
  assert.equal(r.body.messages.length, 2);
  assert.ok(!JSON.stringify(r.body).includes('segredo temporário'));
});

test('personagem pausado não responde', async () => {
  const id = globalThis.__agentId;
  await call(`/api/agents/${id}`, { method: 'PUT', body: JSON.stringify({ status: 'paused' }) });
  const r = await post(`/api/agents/${id}/chat`, { text: 'oi', temporary: true });
  assert.equal(r.status, 409);
});
