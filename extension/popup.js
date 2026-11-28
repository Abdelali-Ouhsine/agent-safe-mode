import { analyze, isKnownAgent, listAgents, pickTargets, LEVEL_LABEL, LEVELS } from './risk.js';

const $ = (id) => document.getElementById(id);
const selfId = chrome.runtime.id;

let state = {
  safeModeOn: false, disabledByUs: [], keepOn: {}, agentsSeen: {}, minLevel: LEVELS.MEDIUM,
  pausedAgents: [], leadAgent: null, sessionLead: null, guardMode: 'pause', agentWarning: null
};
let exts = [];

async function loadState() {
  const saved = await chrome.storage.local.get(Object.keys(state));
  state = { ...state, ...saved };
}

async function saveState(patch) {
  state = { ...state, ...patch };
  await chrome.storage.local.set(patch);
}

async function loadExtensions() {
  const all = await chrome.management.getAll();
  exts = all.filter((e) => e.type === 'extension' && e.id !== selfId);

  // Every scan: keep newly found agent extensions on. Each agent is seeded once,
  // so if the user later unticks "Keep on" for it, that choice sticks.
  const newAgents = exts.filter((e) => isKnownAgent(e) && !state.agentsSeen[e.id]);
  if (newAgents.length) {
    const keepOn = { ...state.keepOn };
    const agentsSeen = { ...state.agentsSeen };
    newAgents.forEach((e) => { keepOn[e.id] = true; agentsSeen[e.id] = true; });
    await saveState({ keepOn, agentsSeen });
  }

  exts.sort((a, b) => analyze(b).level - analyze(a).level || a.name.localeCompare(b.name));
}

function iconUrl(ext) {
  const icons = (ext.icons || []).slice().sort((a, b) => a.size - b.size);
  const pick = icons.find((i) => i.size >= 24) || icons[icons.length - 1];
  return pick ? pick.url : 'icons/icon32.png';
}

function render() {
  const keep = { ...state.keepOn };
  listAgents(exts, { selfId }).forEach((a) => { keep[a.id] = true; }); // agents are handled by the takeover guard
  const targets = pickTargets(exts, { selfId, keepOn: keep, minLevel: state.minLevel });
  const risky = exts.filter((e) => e.enabled && !isKnownAgent(e) && analyze(e).level >= LEVELS.MEDIUM).length;

  const btn = $('toggle');
  btn.disabled = false;
  if (state.safeModeOn) {
    const back = state.disabledByUs.length + state.pausedAgents.length;
    btn.textContent = `Turn off Safe Mode (re-enable ${back})`;
    btn.classList.add('on');
    $('summary').textContent = `Safe Mode is on. ${state.disabledByUs.length} extension(s) switched off` +
      (state.pausedAgents.length ? ` and ${state.pausedAgents.length} other agent(s) paused` : '') + ' while your agent works.';
  } else {
    const toPause = state.guardMode === 'pause' ? Math.max(0, listAgents(exts, { selfId }).length - 1) : 0;
    const parts = [];
    if (targets.length) parts.push(`switch off ${targets.length}`);
    if (toPause) parts.push(`pause ${toPause} other agent${toPause > 1 ? 's' : ''}`);
    btn.textContent = parts.length ? `Turn on Safe Mode (${parts.join(', ')})` : 'Nothing to switch off';
    btn.disabled = parts.length === 0 && listAgents(exts, { selfId }).length < 2;
    if (!parts.length && !btn.disabled) btn.textContent = 'Turn on Safe Mode';
    btn.classList.remove('on');
    $('summary').textContent = `${exts.length} extensions scanned, ${risky} can interfere with an AI agent.`;
  }
  renderAgents();
  $('minLevel').value = String(state.minLevel);
  $('minLevel').disabled = state.safeModeOn;

  const list = $('list');
  list.replaceChildren();
  for (const ext of exts) {
    const { level, reasons } = analyze(ext);
    const li = document.createElement('li');
    li.className = 'item' + (ext.enabled ? '' : ' off');

    const img = document.createElement('img');
    img.src = iconUrl(ext);
    img.alt = '';

    const mid = document.createElement('div');
    const name = document.createElement('div');
    name.className = 'name';
    name.textContent = ext.name;
    const status = document.createElement('div');
    status.className = 'status';
    const bits = [ext.enabled ? 'On' : 'Off'];
    if (state.disabledByUs.includes(ext.id)) bits.push('switched off by Safe Mode');
    if (state.pausedAgents.includes(ext.id)) bits.push('paused so it cannot take over your agent');
    if (ext.mayDisable === false) bits.push('managed by admin, cannot switch off');
    status.textContent = bits.join(' · ');
    mid.append(name, status);
    if (reasons.length) {
      const ul = document.createElement('ul');
      ul.className = 'reasons';
      reasons.forEach((r) => {
        const item = document.createElement('li');
        item.textContent = r;
        ul.append(item);
      });
      mid.append(ul);
    }

    const side = document.createElement('div');
    side.className = 'side';
    const badge = document.createElement('span');
    badge.className = `badge l${level}`;
    badge.textContent = LEVEL_LABEL[level];
    const keep = document.createElement('label');
    keep.className = 'keep';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = !!state.keepOn[ext.id];
    cb.disabled = state.safeModeOn;
    cb.addEventListener('change', async () => {
      const keepOn = { ...state.keepOn };
      if (cb.checked) keepOn[ext.id] = true; else delete keepOn[ext.id];
      await saveState({ keepOn });
      render();
    });
    keep.append(cb, 'Keep on');
    side.append(badge, keep);

    li.append(img, mid, side);
    list.append(li);
  }
}

// Takeover guard panel: which agent is working, which others are paused.
function renderAgents() {
  const agents = listAgents(exts, { selfId });
  const byId = (id) => exts.find((e) => e.id === id);
  const panel = $('agents');
  const leadRow = $('leadRow');
  const sel = $('lead');

  $('guardMode').value = state.guardMode;
  $('guardMode').disabled = state.safeModeOn;

  if (state.safeModeOn) {
    leadRow.hidden = true;
    const lead = byId(state.sessionLead);
    $('leadNow').textContent = lead ? `Working agent: ${lead.name}` : 'No working agent picked.';
    $('leadNow').hidden = false;
  } else {
    $('leadNow').hidden = true;
    leadRow.hidden = agents.length < 2;
    sel.replaceChildren(...agents.map((a) => {
      const o = document.createElement('option');
      o.value = a.id;
      o.textContent = a.name;
      return o;
    }));
    const pick = agents.find((a) => a.id === state.leadAgent) || agents.find(isKnownAgent) || agents[0];
    if (pick) sel.value = pick.id;
  }

  const paused = $('paused');
  paused.replaceChildren();
  for (const id of state.pausedAgents) {
    const row = document.createElement('div');
    row.className = 'paused-row';
    const label = document.createElement('span');
    label.textContent = `Paused: ${byId(id)?.name || id}`;
    const btn = document.createElement('button');
    btn.className = 'let-run';
    btn.dataset.id = id;
    btn.textContent = 'Let it run';
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      await run('allowAgent', { id });
      await refresh();
    });
    row.append(label, btn);
    paused.append(row);
  }

  $('warning').textContent = state.safeModeOn ? state.agentWarning || '' : '';
  $('warning').hidden = !$('warning').textContent;
  panel.hidden = agents.length + state.pausedAgents.length === 0 && !state.agentWarning;
}

function showError(msg) {
  const el = $('error');
  el.textContent = msg;
  el.hidden = !msg;
}

// The loops run in background.js so closing the popup cannot interrupt them.
async function run(type, extra = {}) {
  const res = await chrome.runtime.sendMessage({ type, ...extra });
  if (!res || !res.ok) {
    showError(res && res.error ? res.error : 'Something went wrong. Open the popup again.');
    return;
  }
  const failed = res.failed || [];
  if (!failed.length) showError('');
  else if (type === 'turnOn') showError(`Could not switch off: ${failed.join(', ')}`);
  else showError(`Turn these back on in chrome://extensions: ${failed.join(', ')}`);
}

async function refresh() {
  await loadState();
  await loadExtensions();
  render();
}

$('toggle').addEventListener('click', async () => {
  $('toggle').disabled = true;
  if (state.safeModeOn) await run('turnOff');
  else await run('turnOn', { lead: $('lead').value || null });
  await refresh();
});

$('lead').addEventListener('change', async (e) => {
  await saveState({ leadAgent: e.target.value });
});

$('guardMode').addEventListener('change', async (e) => {
  await saveState({ guardMode: e.target.value });
  render();
});

$('minLevel').addEventListener('change', async (e) => {
  await saveState({ minLevel: Number(e.target.value) });
  render();
});

refresh().catch((e) => showError(String(e)));
