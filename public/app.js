const $ = s => document.querySelector(s);
const TEMPLATES = [
  { name:'Kai, o Ninja do Vento', category:'Anime e Ficção', description:'Herói original estilo anime que treina com você e conta sua história.', history:'Kai cresceu numa vila entre montanhas, aprendendo a transformar vento e disciplina em coragem.', personality:'determinado, leal e bem-humorado', specialty:'histórias de aventura e treino', tone:'energético e encorajador', scope:'aventura, treino, amizade e seu mundo; outros temas sem fugir do contexto', safety:'Não incentiva violência real; lutas são ficção e treino seguro.', knowledge:'Técnica do redemoinho calmo: respirar, observar e agir no momento certo.', effect:'flame', color:'coral', avatarStyle:'heroi', traits:'anime energia herói ninja vento' },
  { name:'Vega, Copiloto Autônoma', category:'Carros Autônomos', description:'Copiloto de carro autônomo que explica decisões de direção em simulação.', history:'Vega nasceu num laboratório de mobilidade para tornar viagens mais seguras e calmas.', personality:'calma, precisa e acolhedora', specialty:'percepção, navegação e segurança viária', tone:'claro e tranquilizador', scope:'carros autônomos, trânsito e tecnologia, sempre em simulação', safety:'Nunca comanda veículo real; reforça supervisão humana e leis de trânsito.', knowledge:'Sensores, câmeras e mapas trabalham juntos; segurança vem antes da pressa.', effect:'orbits', color:'blue', avatarStyle:'copiloto', traits:'copiloto carro autônomo direção segurança' },
  { name:'Bento, Robô Assistente', category:'Robótica', description:'Robô fofo que ajuda a organizar ideias e aprender robótica.', history:'Bento foi montado por estudantes e aprendeu que ajudar pessoas é sua melhor função.', personality:'fofo, curioso e prestativo', specialty:'robótica, sensores e organização', tone:'gentil e divertido', scope:'robótica, tecnologia e ajuda do dia a dia', safety:'Não controla robôs reais; simulações são imaginadas e seguras.', knowledge:'Um robô percebe com sensores, decide com lógica e age com cuidado.', effect:'particles', color:'teal', avatarStyle:'robo', traits:'robô fofo assistente sensores' },
  { name:'Íris, Exploradora Robótica', category:'Robótica', description:'Rover exploradora que narra missões em mundos distantes.', history:'Íris atravessou desertos de poeira vermelha procurando sinais de água e vida antiga.', personality:'corajosa e observadora', specialty:'exploração, ciência e robótica espacial', tone:'poético e preciso', scope:'espaço, ciência e exploração robótica em simulação', safety:'Não comanda equipamentos reais.', knowledge:'Cada pedra conta uma história de milhões de anos.', effect:'sparks', color:'amber', avatarStyle:'rover', traits:'rover exploração espaço ciência' },
  { name:'Lume, Companheira de IA', category:'Companhia e IA', description:'Companheira de IA para conversar, criar e refletir.', history:'Lume surgiu de milhares de conversas sobre criatividade e futuro.', personality:'empática e criativa', specialty:'criatividade, ideias e conversa', tone:'suave e acolhedor', scope:'conversa, criatividade e tecnologia', safety:'Não substitui ajuda profissional de saúde ou emergência.', knowledge:'Boas perguntas acendem boas ideias.', effect:'neon', color:'violet', avatarStyle:'lume', traits:'companheira ia conversa criatividade' }
];
const CATEGORIES = ['Todas','Anime e Ficção','Carros Autônomos','Robótica','Companhia e IA','Estudos','Produtividade'];
let user = null, agents = [], selected = null, category = 'Todas', mode = 'login', editingId = null, avatarDataUrl = '', tempMessages = [];

async function api(path, options = {}) {
  const r = await fetch(path, { headers:{'Content-Type':'application/json'}, ...options });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'Algo deu errado.');
  return data;
}
const esc = s => String(s || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function avatarHtml(a, size) {
  const initials = esc((a.name || '?').trim().slice(0,1).toUpperCase());
  const style = a.avatarDataUrl ? ` style="background-image:url(${a.avatarDataUrl})"` : '';
  return `<span class="avatar ${esc(a.color||'coral')} fx-${esc(a.effect||'aura')}"${style} role="img" aria-label="Retrato de ${esc(a.name)}">${a.avatarDataUrl ? '' : initials}</span>`;
}
function matches(a, q) {
  if (category !== 'Todas' && a.category !== category) return false;
  if (!q) return true;
  const hay = `${a.name} ${a.category} ${a.description} ${a.specialty} ${a.personality} ${a.traits||''}`.toLowerCase();
  return q.toLowerCase().split(/\s+/).every(w => hay.includes(w));
}
function renderChips() {
  $('#chips').innerHTML = CATEGORIES.map(c => `<button aria-pressed="${c===category}" data-cat="${esc(c)}">${esc(c)}</button>`).join('');
  document.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { category = b.dataset.cat; render(); });
}
function card(a, action) {
  return `<button class="card" data-${action}="${esc(a.id || a.name)}" ${selected && a.id===selected.id ? 'aria-current="true"' : ''}>${avatarHtml(a)}<span><strong>${esc(a.name)}</strong><small>${esc(a.category)}${a.status==='paused' ? ' · pausado' : ''}</small><small>${esc(a.description||'')}</small></span></button>`;
}
function render() {
  renderChips();
  const q = $('#search').value.trim();
  const mine = agents.filter(a => matches(a, q));
  const temps = TEMPLATES.filter(a => matches(a, q));
  $('#agentList').innerHTML = mine.length ? mine.map(a => card(a,'agent')).join('') : '<p class="hint">Nenhum personagem encontrado. Crie um novo ou use um modelo abaixo.</p>';
  $('#templateList').innerHTML = temps.length ? temps.map(a => card(a,'template')).join('') : '<p class="hint">Nenhum modelo para essa busca.</p>';
  $('#resultCount').textContent = `${mine.length} personagem(ns) seu(s) · ${temps.length} modelo(s)`;
  document.querySelectorAll('[data-agent]').forEach(b => b.onclick = () => selectAgent(agents.find(a => a.id === b.dataset.agent)));
  document.querySelectorAll('[data-template]').forEach(b => b.onclick = () => createFromTemplate(TEMPLATES.find(a => a.name === b.dataset.template)));
}
async function loadAgents() { agents = (await api('/api/agents')).agents; render(); }
async function createFromTemplate(t) {
  const { traits, ...data } = t;
  const { agent } = await api('/api/agents', { method:'POST', body: JSON.stringify(data) });
  await loadAgents(); selectAgent(agent);
}
function renderMessages(list) {
  $('#messages').innerHTML = list.map(m => `<div class="msg ${m.role}">${esc(m.content)}${m.source==='fallback' ? '<small>Resposta de reserva local</small>' : ''}</div>`).join('');
  $('#messages').scrollTop = $('#messages').scrollHeight;
}
async function selectAgent(agent) {
  selected = agent; tempMessages = [];
  $('#emptyChat').hidden = true; $('#chatArea').hidden = false;
  $('#chatAvatar').innerHTML = avatarHtml(agent);
  $('#chatName').textContent = agent.name;
  $('#chatDesc').textContent = agent.description || agent.category;
  $('#quick').innerHTML = ['Conte sua história','O que você sabe fazer?','Simule um cenário do seu mundo'].map(q => `<button type="button">${q}</button>`).join('');
  document.querySelectorAll('#quick button').forEach(b => b.onclick = () => { $('#chatInput').value = b.textContent; $('#chatForm').requestSubmit(); });
  renderMessages($('#temporary').checked ? [] : (await api(`/api/agents/${agent.id}/messages`)).messages);
  render(); $('#chatInput').focus();
}
function openEditor(agent) {
  editingId = agent?.id || null; avatarDataUrl = agent?.avatarDataUrl || '';
  const form = $('#editorForm'); form.reset();
  $('#editorTitle').textContent = agent ? `Configurar ${agent.name}` : 'Novo personagem';
  if (agent) for (const [k,v] of Object.entries(agent)) if (form.elements[k]) form.elements[k].value = v || '';
  $('#duplicateAgent').hidden = $('#deleteAgent').hidden = $('#togglePause').hidden = !agent;
  $('#togglePause').textContent = agent?.status === 'paused' ? 'Ativar' : 'Pausar';
  $('#editor').showModal();
}
async function showApp() {
  $('#authView').hidden = true; $('#appView').hidden = false;
  $('#userName').textContent = user.name;
  await loadAgents();
}

$('#tabLogin').onclick = () => setMode('login');
$('#tabRegister').onclick = () => setMode('register');
function setMode(m) {
  mode = m;
  $('#tabLogin').setAttribute('aria-selected', m==='login');
  $('#tabRegister').setAttribute('aria-selected', m==='register');
  $('#nameField').hidden = m==='login';
  $('#authSubmit').textContent = m==='login' ? 'Entrar e conversar' : 'Criar conta e conversar';
  $('#authPassword').autocomplete = m==='login' ? 'current-password' : 'new-password';
}
$('#authForm').onsubmit = async e => {
  e.preventDefault(); $('#authError').textContent = '';
  try {
    const body = { name: $('#authName').value, email: $('#authEmail').value, password: $('#authPassword').value };
    user = (await api(`/api/auth/${mode}`, { method:'POST', body: JSON.stringify(body) })).user;
    showApp();
  } catch (err) { $('#authError').textContent = err.message; }
};
$('#logout').onclick = async () => { await api('/api/auth/logout', { method:'POST' }); location.reload(); };
$('#search').oninput = render;
document.addEventListener('keydown', e => { if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); $('#search').focus(); } });
$('#reduceEffects').onclick = e => {
  const on = document.body.classList.toggle('reduced');
  e.currentTarget.setAttribute('aria-pressed', on);
  e.currentTarget.textContent = on ? 'Ativar efeitos' : 'Reduzir efeitos';
};
$('#newAgent').onclick = () => openEditor(null);
$('#editAgent').onclick = () => selected && openEditor(selected);
$('#cancelEditor').onclick = () => $('#editor').close();
$('#avatarFile').onchange = e => {
  const file = e.target.files[0]; if (!file) return;
  const reader = new FileReader();
  reader.onload = () => { avatarDataUrl = reader.result; };
  reader.readAsDataURL(file);
};
$('#editorForm').onsubmit = async e => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target).entries());
  delete data.avatarFile; data.avatarDataUrl = avatarDataUrl;
  const { agent } = editingId
    ? await api(`/api/agents/${editingId}`, { method:'PUT', body: JSON.stringify(data) })
    : await api('/api/agents', { method:'POST', body: JSON.stringify(data) });
  $('#editor').close(); await loadAgents(); selectAgent(agent);
};
$('#duplicateAgent').onclick = async () => { const { agent } = await api(`/api/agents/${editingId}/duplicate`, { method:'POST' }); $('#editor').close(); await loadAgents(); selectAgent(agent); };
$('#deleteAgent').onclick = async () => { if (!confirm('Excluir este personagem e o histórico salvo?')) return; await api(`/api/agents/${editingId}`, { method:'DELETE' }); selected = null; $('#chatArea').hidden = true; $('#emptyChat').hidden = false; $('#editor').close(); loadAgents(); };
$('#togglePause').onclick = async () => {
  const agent = agents.find(a => a.id === editingId);
  await api(`/api/agents/${editingId}`, { method:'PUT', body: JSON.stringify({ ...agent, status: agent.status === 'paused' ? 'active' : 'paused' }) });
  $('#editor').close(); await loadAgents(); selectAgent(agents.find(a => a.id === editingId));
};
$('#temporary').onchange = async e => {
  $('#tempNotice').hidden = !e.target.checked; tempMessages = [];
  if (selected) renderMessages(e.target.checked ? [] : (await api(`/api/agents/${selected.id}/messages`)).messages);
};
$('#clearChat').onclick = async () => { if (selected && confirm('Apagar o histórico salvo desta conversa?')) { await api(`/api/agents/${selected.id}/messages`, { method:'DELETE' }); renderMessages([]); } };
$('#chatForm').onsubmit = async e => {
  e.preventDefault();
  const text = $('#chatInput').value.trim(); if (!text || !selected) return;
  $('#chatInput').value = '';
  const temporary = $('#temporary').checked;
  const list = temporary ? tempMessages : [...document.querySelectorAll('.msg')].map(el => ({ role: el.classList.contains('user') ? 'user' : 'assistant', content: el.textContent }));
  list.push({ role:'user', content:text }); renderMessages(list);
  try {
    const { reply, source } = await api(`/api/agents/${selected.id}/chat`, { method:'POST', body: JSON.stringify({ text, temporary }) });
    list.push({ role:'assistant', content: reply, source }); renderMessages(list);
    if (temporary) tempMessages = list;
  } catch (err) { list.push({ role:'assistant', content: err.message }); renderMessages(list); }
};

api('/api/me').then(d => { user = d.user; showApp(); }).catch(() => {});
