import assert from 'node:assert/strict';
import { isAgentLike, listAgents, pickAgentsToPause, shouldPauseNewcomer } from '../extension/risk.js';

const ext = (o) => ({ type: 'extension', enabled: true, mayDisable: true, permissions: [], hostPermissions: [], ...o });
const CL = 'fcoeoabgfenejglbffodgkkbkcdhcgfn';
const claude = ext({ id: CL, name: 'Claude', installType: 'normal', permissions: ['scripting'] });
const other = ext({ id: 'b', name: 'Other agent', permissions: ['debugger'] });
const third = ext({ id: 'c', name: 'Third agent', permissions: ['debugger'] });
const adblock = ext({ id: 'a', name: 'Ad Blocker', permissions: ['declarativeNetRequest'] });
const offAgent = ext({ id: 'd', name: 'Off agent', permissions: ['debugger'], enabled: false });
const adminAgent = ext({ id: 'm', name: 'Managed agent', permissions: ['debugger'], mayDisable: false });
const self = ext({ id: 'self', name: 'Agent Safe Mode', permissions: ['debugger'] });
const theme = ext({ id: 't', type: 'theme', permissions: ['debugger'] });
const all = [claude, other, third, adblock, offAgent, adminAgent, self, theme];
const ids = (list) => list.map((e) => e.id).sort();

assert.ok(isAgentLike(claude));
assert.ok(isAgentLike(other));
assert.ok(!isAgentLike(adblock));
assert.ok(!isAgentLike(theme));

assert.deepEqual(ids(listAgents(all, { selfId: 'self' })), [CL, 'b', 'c', 'm'].sort());
assert.deepEqual(ids(pickAgentsToPause(all, { selfId: 'self', lead: CL })), ['b', 'c']);
assert.deepEqual(ids(pickAgentsToPause(all, { selfId: 'self', lead: 'b' })), [CL, 'c'].sort());
assert.deepEqual(ids(pickAgentsToPause(all, { selfId: 'self', lead: CL, allowed: { c: true } })), ['b']);
assert.deepEqual(pickAgentsToPause(all, { selfId: 'self', lead: null }), []);

const on = { selfId: 'self', safeModeOn: true, lead: CL };
assert.ok(shouldPauseNewcomer(other, on));
assert.ok(!shouldPauseNewcomer(claude, on));
assert.ok(!shouldPauseNewcomer(adblock, on));
assert.ok(!shouldPauseNewcomer(self, on));
assert.ok(!shouldPauseNewcomer(adminAgent, on));
assert.ok(!shouldPauseNewcomer(other, { ...on, safeModeOn: false }));
assert.ok(!shouldPauseNewcomer(other, { ...on, lead: null }));
assert.ok(!shouldPauseNewcomer(other, { ...on, allowed: { b: true } }));

console.log('All agent guard tests passed');
