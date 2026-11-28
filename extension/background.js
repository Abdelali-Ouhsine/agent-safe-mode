// Runs Safe Mode (switching extensions off and back on), guards the working
// agent from a second agent taking over, keeps the toolbar badge in sync, and
// cleans up state.
//
// The switch-off / switch-on loops live here, not in the popup, so closing the
// popup mid-run cannot stop them. Each extension is saved to storage the moment
// it is switched off (and removed the moment it is switched back on), so the
// stored lists always match what Safe Mode actually did.
//
// Takeover guard: while Safe Mode is on, one agent is "the agent working now"
// (the lead). Other agents are paused (switched off) so they cannot grab the
// lead's tabs, and any agent that gets switched on or installed mid-session is
// paused too and the user is told. Paused agents come back when Safe Mode is
// turned off, or at once if the user clicks "Let it run". In "warn only" mode
// nothing is paused; the user is just told.

import { pickTargets, pickAgentsToPause, listAgents, shouldPauseNewcomer, LEVELS } from './risk.js';

const NOTE_PREFIX = 'asm-agent-';

async function syncBadge() {
  const { safeModeOn = false, pausedAgents = [], agentWarning = null } =
    await chrome.storage.local.get(['safeModeOn', 'pausedAgents', 'agentWarning']);
  const alert = safeModeOn && agentWarning;
  await chrome.action.setBadgeText({ text: alert ? '!' : safeModeOn ? 'ON' : '' });
  await chrome.action.setBadgeBackgroundColor({ color: alert ? '#b42318' : '#1f9d55' });
  await chrome.action.setTitle({
    title: alert ? `Agent Safe Mode: ${agentWarning}`
      : safeModeOn && pausedAgents.length ? `Agent Safe Mode is on (${pausedAgents.length} other agent(s) paused)`
      : 'Agent Safe Mode'
  });
}

chrome.runtime.onInstalled.addListener(syncBadge);
chrome.runtime.onStartup.addListener(syncBadge);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && ('safeModeOn' in changes || 'pausedAgents' in changes || 'agentWarning' in changes)) {
    syncBadge();
  }
});

// Runs one job at a time, in the order asked, so a double click or a popup
// reopened mid-run cannot start two loops at once.
let queue = Promise.resolve();

function runExclusive(fn) {
  const job = queue.then(fn);
  queue = job.catch(() => {});
  return job;
}

async function getList(key) {
  const got = await chrome.storage.local.get(key);
  return got[key] || [];
}

async function addToList(key, id) {
  const list = await getList(key);
  if (!list.includes(id)) await chrome.storage.local.set({ [key]: [...list, id] });
}

async function removeFromList(key, id) {
  const list = await getList(key);
  if (list.includes(id)) await chrome.storage.local.set({ [key]: list.filter((x) => x !== id) });
}

async function nameOf(id) {
  try { return (await chrome.management.get(id)).name; } catch (e) { return id; }
}

// "notifications" can be missing in tests or blocked by the OS; the popup and
// badge still show the warning, so failures here are ignored.
async function notify(id, title, message, buttons) {
  try {
    await chrome.notifications.create(NOTE_PREFIX + id, {
      type: 'basic',
      iconUrl: 'icons/icon128.png',
      title,
      message,
      buttons,
      priority: 1
    });
  } catch (e) { /* ignore */ }
}

// The lead is the agent the user picked, if it is still on; otherwise the
// only agent that is on. With several agents on and none picked, there is no
// lead and nothing is paused (we cannot tell which one is working).
function resolveLead(all, wanted) {
  const agents = listAgents(all, { selfId: chrome.runtime.id });
  if (wanted && agents.some((a) => a.id === wanted)) return wanted;
  return agents.length === 1 ? agents[0].id : null;
}

async function pauseAgent(ext, leadName) {
  await chrome.management.setEnabled(ext.id, false);
  await addToList('pausedAgents', ext.id);
  await notify(ext.id, `Paused ${ext.name}`,
    `${ext.name} was paused so it cannot take over the tabs ${leadName} is using. ` +
    'It comes back when you turn off Safe Mode.',
    [{ title: 'Let it run' }]);
}

async function turnOn({ lead: wantedLead } = {}) {
  const { keepOn = {}, minLevel = LEVELS.MEDIUM, guardMode = 'pause', leadAgent } =
    await chrome.storage.local.get(['keepOn', 'minLevel', 'guardMode', 'leadAgent']);
  const all = await chrome.management.getAll();
  const lead = resolveLead(all, wantedLead || leadAgent);
  // Never switch off the agent the user is working with.
  // Agents are left to the takeover guard below (paused with "Let it run", or
  // only warned about) instead of being switched off as risky extensions.
  const keep = { ...keepOn };
  listAgents(all, { selfId: chrome.runtime.id }).forEach((a) => { keep[a.id] = true; });
  const targets = pickTargets(all, { selfId: chrome.runtime.id, keepOn: keep, minLevel });

  // Mark Safe Mode on before switching anything off, so a run cut short
  // still shows as on and can be turned off to restore what was switched off.
  await chrome.storage.local.set({
    safeModeOn: true,
    sessionLead: lead,
    allowedAgents: {},
    agentWarning: null,
    ...(lead ? { leadAgent: lead } : {})
  });

  const failed = [];
  for (const ext of targets) {
    try {
      await chrome.management.setEnabled(ext.id, false);
      await addToList('disabledByUs', ext.id);
    } catch (e) {
      failed.push(ext.name);
    }
  }

  // Takeover guard: pause the other agents that are still on.
  const now = await chrome.management.getAll();
  const others = listAgents(now, { selfId: chrome.runtime.id }).filter((a) => a.id !== lead);
  const paused = [];
  if (lead && guardMode === 'pause') {
    const leadName = await nameOf(lead);
    for (const ext of pickAgentsToPause(now, { selfId: chrome.runtime.id, lead })) {
      try {
        await chrome.management.setEnabled(ext.id, false);
        await addToList('pausedAgents', ext.id);
        paused.push(ext.name);
      } catch (e) {
        failed.push(ext.name);
      }
    }
    if (paused.length) {
      await notify('start', 'Other agents paused',
        `Paused ${paused.join(', ')} so ${paused.length > 1 ? 'they' : 'it'} cannot take over ${leadName}'s tabs. ` +
        'They come back when you turn off Safe Mode.');
    }
  } else if (others.length && (!lead || guardMode === 'warn')) {
    const names = listAgents(now, { selfId: chrome.runtime.id }).map((a) => a.name);
    const warning = lead
      ? `${names.length} agents are on (${names.join(', ')}). They can take over each other's tabs.`
      : `${names.length} agents are on (${names.join(', ')}). Pick the agent working now in the popup.`;
    await chrome.storage.local.set({ agentWarning: warning });
    await notify('start', 'More than one AI agent is on', warning);
  }
  return { failed, paused, lead };
}

async function turnOff() {
  const failed = [];
  for (const key of ['disabledByUs', 'pausedAgents']) {
    for (const id of await getList(key)) {
      const name = await nameOf(id);
      try {
        await chrome.management.setEnabled(id, true);
      } catch (e) {
        failed.push(name);
      }
      // Removed either way: a failure is reported once and the user turns it
      // back on in chrome://extensions.
      await removeFromList(key, id);
    }
  }
  await chrome.storage.local.set({
    safeModeOn: false, disabledByUs: [], pausedAgents: [], allowedAgents: {}, sessionLead: null, agentWarning: null
  });
  return { failed };
}

// The user said this paused agent may run alongside the lead for this session.
async function allowAgent({ id }) {
  const { allowedAgents = {} } = await chrome.storage.local.get('allowedAgents');
  await chrome.storage.local.set({ allowedAgents: { ...allowedAgents, [id]: true } });
  await removeFromList('pausedAgents', id);
  try { await chrome.management.setEnabled(id, true); } catch (e) { return { failed: [await nameOf(id)] }; }
  try { await chrome.notifications.clear(NOTE_PREFIX + id); } catch (e) { /* ignore */ }
  return { failed: [] };
}

// A second agent was switched on or installed while Safe Mode is on.
async function onNewcomer(ext) {
  const { safeModeOn = false, sessionLead = null, allowedAgents = {}, guardMode = 'pause' } =
    await chrome.storage.local.get(['safeModeOn', 'sessionLead', 'allowedAgents', 'guardMode']);
  // Re-read: our own turnOff / allowAgent switch extensions back on, and by the
  // time this queued job runs Safe Mode may be off or the agent allowed.
  let fresh;
  try { fresh = await chrome.management.get(ext.id); } catch (e) { return; }
  if (!shouldPauseNewcomer(fresh, { selfId: chrome.runtime.id, safeModeOn, lead: sessionLead, allowed: allowedAgents })) return;
  const leadName = await nameOf(sessionLead);
  if (guardMode === 'pause') {
    try { await pauseAgent(fresh, leadName); } catch (e) { /* admin may block it */ }
  } else {
    const warning = `${fresh.name} was switched on while ${leadName} is working. It can take over ${leadName}'s tabs.`;
    await chrome.storage.local.set({ agentWarning: warning });
    await notify(fresh.id, 'Another AI agent is on', warning);
  }
}

chrome.management.onEnabled.addListener((ext) => { runExclusive(() => onNewcomer(ext)); });
chrome.management.onInstalled.addListener((ext) => { runExclusive(() => onNewcomer(ext)); });

chrome.notifications?.onButtonClicked.addListener((noteId, index) => {
  if (!noteId.startsWith(NOTE_PREFIX) || index !== 0) return;
  const id = noteId.slice(NOTE_PREFIX.length);
  if (id !== 'start') runExclusive(() => allowAgent({ id }));
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id) return false;
  const jobs = { turnOn, turnOff, allowAgent };
  const job = msg && Object.hasOwn(jobs, msg.type) ? jobs[msg.type] : null;
  if (!job) return false;
  runExclusive(() => job(msg))
    .then((result) => sendResponse({ ok: true, ...result }))
    .catch((e) => sendResponse({ ok: false, error: String(e) }));
  return true; // reply comes later
});

// Forget extensions the user uninstalled while Safe Mode was on.
chrome.management.onUninstalled.addListener(async (id) => {
  await removeFromList('disabledByUs', id);
  await removeFromList('pausedAgents', id);
});
