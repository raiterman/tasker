import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { createWhatsApp } from '../../src/whatsapp.js';

globalThis.fetch = async () => { throw new Error('no network in tests'); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const until = async f => { for (let i = 0; i < 200 && !f(); i++) await wait(20); assert.ok(f(), String(f)); };
const make = () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-')), dir = path.join(root, 'wa-auth'), socks = [];
  const wa = createWhatsApp(dir, null, ({ auth }) => { const s = { ev: new EventEmitter(), auth, out: 0, end() { s.ended = true; }, async logout() { s.out++; }, async sendMessage() {} }; socks.push(s); return s; });
  const say = (s, u) => s.ev.emit('connection.update', u);
  // a scan: the phone's number is known, then WhatsApp asks for a new connection
  const scan = async (s, number) => {
    s.auth.creds.me = { id: `${number}:7@s.whatsapp.net` }; s.ev.emit('creds.update');
    await wait(50);
    const n = socks.length;
    say(s, { connection: 'close', lastDisconnect: { error: { output: { statusCode: 515 } } } });
    await until(() => socks.length > n);
    const next = socks.at(-1); next.user = { id: `${number}:7@s.whatsapp.net` };
    say(next, { connection: 'open' });
    return next;
  };
  return { root, dir, socks, wa, say, scan, done: () => fs.rmSync(root, { recursive: true, force: true }) };
};

test('the owner scans with their own phone: signed in, and the system is linked', async () => {
  const { root, dir, socks, wa, say, scan, done } = make(), id = wa.linkAs('+905320000001');
  await until(() => socks.length === 1);
  say(socks[0], { qr: 'abc' });
  await until(() => wa.linkState(id).state === 'qr');
  assert.match(wa.linkState(id).qr, /^data:image/);
  await scan(socks[0], '905320000001');
  await until(() => wa.linkState(id).state === 'done');
  await until(() => socks.length === 3);   // the real connection, with the new link
  assert.equal(socks[2].auth.creds.me.id, '905320000001:7@s.whatsapp.net');
  say(socks[2], { connection: 'open' });
  await until(() => wa.getStatus().status === 'connected');
  assert.deepEqual(fs.readdirSync(root), [path.basename(dir)]);
  done();
});

test('another phone opens nothing: it is unlinked and the link of the system stays', async () => {
  const { root, dir, socks, wa, say, scan, done } = make();
  fs.mkdirSync(dir); fs.writeFileSync(path.join(dir, 'creds.json'), '{"me":{"id":"company"}}');
  const id = wa.linkAs('+905320000001');
  await until(() => socks.length === 1);
  const bad = await scan(socks[0], '905329999999');
  await until(() => wa.linkState(id).state === 'wrong');
  await wait(500);
  assert.equal(bad.out, 1);
  assert.equal(wa.getStatus().status, 'disconnected');
  assert.match(fs.readFileSync(path.join(dir, 'creds.json'), 'utf8'), /company/);
  assert.deepEqual(fs.readdirSync(root), [path.basename(dir)]);
  done();
});

test('only a few at once', () => {
  const { wa, done } = make();
  const ids = Array.from({ length: 6 }, () => wa.linkAs('+905320000001'));
  assert.equal(ids.filter(Boolean).length, 5);
  assert.equal(wa.linkState('nonsense'), null);
  done();
});
