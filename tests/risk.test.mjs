import assert from 'node:assert/strict';
import { analyze, pickTargets, isKnownAgent, KNOWN_AGENTS, LEVELS } from '../extension/risk.js';

const ext = (o) => ({ type: 'extension', enabled: true, mayDisable: true, permissions: [], hostPermissions: [], ...o });

const adblock = ext({ id: 'a', name: 'Ad Blocker', permissions: ['declarativeNetRequest'], hostPermissions: ['<all_urls>'] });
const grammar = ext({ id: 'g', name: 'Writer', hostPermissions: ['*://*/*'] });
const injector = ext({ id: 'i', name: 'Injector', permissions: ['scripting'], hostPermissions: ['https://*/*'] });
const pathOnly = ext({ id: 'p', name: 'Path', hostPermissions: ['*://*/api/*'] });
const oneSite = ext({ id: 'o', name: 'GitHub helper', hostPermissions: ['https://github.com/*'] });
const cookies = ext({ id: 'c', name: 'Cookie', permissions: ['cookies'] });
const CL = 'fcoeoabgfenejglbffodgkkbkcdhcgfn';
const claude = ext({ id: CL, name: 'Claude', installType: 'normal', updateUrl: 'https://clients2.google.com/service/update2/crx', permissions: ['debugger', 'scripting'], hostPermissions: ['<all_urls>'] });
const admin = ext({ id: 'ad', name: 'Corp', permissions: ['webRequest'], mayDisable: false });
const off = ext({ id: 'off', name: 'Off', permissions: ['proxy'], enabled: false });
const self = ext({ id: 'self', name: 'Agent Safe Mode', permissions: ['management'] });
const theme = { id: 't', name: 'Theme', type: 'theme', enabled: true, permissions: [], hostPermissions: [] };

assert.equal(analyze(adblock).level, LEVELS.HIGH);
assert.equal(analyze(grammar).level, LEVELS.MEDIUM);
assert.equal(analyze(injector).level, LEVELS.HIGH);
assert.equal(analyze(pathOnly).level, LEVELS.MEDIUM);
assert.equal(analyze(oneSite).level, LEVELS.NONE);
assert.equal(analyze(cookies).level, LEVELS.LOW);
assert.ok(analyze(adblock).reasons.includes('Can rewrite or redirect web traffic'));

assert.ok(isKnownAgent(claude));
assert.ok(Object.keys(KNOWN_AGENTS).every((id) => /^[a-p]{32}$/.test(id)));
// Name alone no longer trusts anything, even an exact match.
assert.ok(!isKnownAgent(ext({ id: 'x', name: 'Claude' })));
assert.ok(!isKnownAgent(ext({ id: 'y', name: 'ChatGPT Prompt Manager' })));
// Right ID but loaded unpacked, or updating from somewhere else: not trusted.
assert.ok(!isKnownAgent({ ...claude, installType: 'development' }));
assert.ok(!isKnownAgent({ ...claude, installType: 'sideload' }));
assert.ok(!isKnownAgent({ ...claude, updateUrl: 'https://evil.example/update' }));
// Store-installed but no updateUrl reported: still trusted.
assert.ok(isKnownAgent({ ...claude, updateUrl: undefined }));
// Not an own property, so prototype names cannot match.
assert.ok(!isKnownAgent(ext({ id: 'constructor' })));

const all = [adblock, grammar, injector, pathOnly, oneSite, cookies, claude, admin, off, self, theme];
const ids = (list) => list.map((e) => e.id).sort();

assert.deepEqual(ids(pickTargets(all, { selfId: 'self', keepOn: { [CL]: true } })), ['a', 'g', 'i', 'p']);
assert.deepEqual(ids(pickTargets(all, { selfId: 'self', keepOn: { [CL]: true }, minLevel: LEVELS.HIGH })), ['a', 'i']);
assert.deepEqual(ids(pickTargets(all, { selfId: 'self', keepOn: {} , minLevel: LEVELS.HIGH })), ['a', 'i', CL].sort());

console.log('All risk tests passed');
