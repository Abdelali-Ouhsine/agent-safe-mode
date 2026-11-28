// Risk analysis for installed extensions.
// Pure functions only, so they can be tested outside Chrome.

const TRAFFIC_PERMS = [
  'declarativeNetRequest',
  'declarativeNetRequestWithHostAccess',
  'declarativeNetRequestFeedback',
  'webRequest',
  'webRequestBlocking',
  'proxy'
];

const ALL_SITES_PATTERNS = ['<all_urls>', '*://*/*', 'http://*/*', 'https://*/*'];

// Official agent extensions are kept on by default (the user can change this).
// Matched by Chrome Web Store ID, never by name, so a lookalike cannot claim to be an agent.
// IDs checked against the store listings on 2026-11-28.
export const KNOWN_AGENTS = {
  fcoeoabgfenejglbffodgkkbkcdhcgfn: 'Claude (Claude in Chrome)', // Anthropic
  ejcfepkfckglbgocfkanmcdngdijcgld: 'ChatGPT search', // OpenAI
  hlgbcneanomplepojfcnclggenpcoldo: 'Perplexity - AI Companion' // Perplexity
  // GUESS / not added: "Perplexity Assistant" (jlkipbfmiolekgdmmfooklapipamkoni) is listed in the
  // store but its publisher was not confirmed. Gemini in Chrome and Microsoft Copilot (Edge) are
  // built into the browser, and Comet is its own browser, so they have no extension ID to trust.
};

// Store installs update from Google. GUESS: requiring this blocks an unpacked or side-loaded copy
// that reuses an agent's public key to get the same ID. Not yet checked on Edge/Brave/Opera.
const STORE_UPDATE_URL = /^https:\/\/clients2\.google\.com\/service\/update2\/crx/;

export const LEVELS = { NONE: 0, LOW: 1, MEDIUM: 2, HIGH: 3 };
export const LEVEL_LABEL = ['Safe', 'Low', 'Medium', 'High'];

function hasAny(list, wanted) {
  return (list || []).some((p) => wanted.includes(p));
}

function hasAllSites(hosts) {
  // Any pattern whose host part is a bare "*" covers every site, whatever the path.
  return (hosts || []).some(
    (h) => ALL_SITES_PATTERNS.includes(h) || /^(\*|https?):\/\/\*\//.test(h)
  );
}

export function analyze(ext) {
  const perms = ext.permissions || [];
  const hosts = ext.hostPermissions || [];
  const reasons = [];
  let level = LEVELS.NONE;
  const bump = (l) => { if (l > level) level = l; };

  const traffic = hasAny(perms, TRAFFIC_PERMS);
  const debuggerPerm = perms.includes('debugger');
  const allSites = hasAllSites(hosts);
  const scripting = hasAny(perms, ['scripting', 'userScripts']);

  if (traffic) {
    reasons.push('Can rewrite or redirect web traffic');
    bump(LEVELS.HIGH);
  }
  if (debuggerPerm) {
    reasons.push('Can control pages through the debugger');
    bump(LEVELS.HIGH);
  }
  if (allSites) {
    reasons.push('Can read and change every site you visit');
    bump(LEVELS.MEDIUM);
  }
  if (scripting) {
    reasons.push('Can inject scripts into pages');
    bump(LEVELS.MEDIUM);
  }
  if (allSites && scripting) bump(LEVELS.HIGH);
  if (perms.includes('cookies')) {
    reasons.push('Can read your cookies');
    bump(LEVELS.LOW);
  }
  if (perms.includes('clipboardRead')) {
    reasons.push('Can read your clipboard');
    bump(LEVELS.LOW);
  }
  if (perms.includes('nativeMessaging')) {
    reasons.push('Can talk to programs on your computer');
    bump(LEVELS.LOW);
  }

  return { level, reasons };
}

export function isKnownAgent(ext) {
  if (!Object.hasOwn(KNOWN_AGENTS, ext.id)) return false;
  if (ext.installType === 'development' || ext.installType === 'sideload') return false;
  // updateUrl is missing on some setups; only reject it when it points somewhere other than the store.
  return !ext.updateUrl || STORE_UPDATE_URL.test(ext.updateUrl);
}

// Which extensions Safe Mode should switch off.
export function pickTargets(exts, { selfId, keepOn = {}, minLevel = LEVELS.MEDIUM }) {
  return exts.filter((e) =>
    e.id !== selfId &&
    e.type === 'extension' &&
    e.enabled &&
    e.mayDisable !== false &&
    !keepOn[e.id] &&
    analyze(e).level >= minLevel
  );
}

// Agents, for the takeover guard: official agents (by store ID) plus any extension that can
// drive pages through the debugger, which is how browser agents click and type. GUESS: some
// agents may use only content scripts; those are not caught unless they are in KNOWN_AGENTS.
export function isAgentLike(ext) {
  return ext.type === 'extension' && (isKnownAgent(ext) || (ext.permissions || []).includes('debugger'));
}

// The enabled agents the user can choose as "the agent working now".
export function listAgents(exts, { selfId }) {
  return exts.filter((e) => e.id !== selfId && e.enabled && isAgentLike(e));
}

// Which agents to pause so they cannot take over the lead agent's tabs.
export function pickAgentsToPause(exts, { selfId, lead, allowed = {} }) {
  if (!lead) return [];
  return listAgents(exts, { selfId }).filter((e) =>
    e.id !== lead && e.mayDisable !== false && !allowed[e.id]
  );
}

// Should a newly enabled or installed extension be paused while Safe Mode is on?
export function shouldPauseNewcomer(ext, { selfId, safeModeOn, lead, allowed = {} }) {
  return !!safeModeOn && !!lead && ext.id !== selfId && ext.id !== lead &&
    ext.enabled && ext.mayDisable !== false && !allowed[ext.id] && isAgentLike(ext);
}
