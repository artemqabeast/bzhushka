import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { access, mkdtemp } from 'node:fs/promises';
import { createServer } from 'node:net';
import http from 'node:http';
import { createPublicKey, verify } from 'node:crypto';
import { isDue, isPushService, newKey, publicKey, sendPush } from '../push.mjs';
import { homeNetwork } from '../network.mjs';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const work = import.meta.dirname;
const server = resolve(work, '../server.mjs');
const host = '127.0.0.1';
const port = 18439;
const base = 'http://' + host + ':' + port;
const site = 'lime.test.ts.net';
const format = date => [date.getFullYear(), date.getMonth() + 1, date.getDate()]
  .map(x => String(x).padStart(2, '0')).join('-');
const shift = (day, n) => {
  const d = new Date(day + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return format(d);
};

// Home network: any private range, a real adapter first, only phones from the same network.
{
  const card = (address, bits = 24, mac = 'a4:b1:c2:00:00:01', internal = false) => [{ family: 'IPv4', address, cidr: address + '/' + bits, mac, internal }];
  const pick = (...cards) => homeNetwork(Object.fromEntries(cards.map((c, i) => [i, c])));
  for (const own of ['192.168.0.5', '192.168.1.16', '192.168.100.7', '10.0.0.4', '172.20.10.2']) assert.equal(pick(card(own)).address, own);
  assert.equal(pick(card('10.8.0.2', 24, '00:00:00:00:00:00'), card('172.29.0.1', 20, '00:15:5d:11:22:33'), card('192.168.0.5')).address, '192.168.0.5');
  assert.equal(pick(card('127.0.0.1', 8, '00:00:00:00:00:00', true), card('100.76.1.2', 32), card('8.8.8.8')), undefined);
  const lan = pick(card('192.168.0.5'));
  for (const ok of ['192.168.0.1', '192.168.0.254']) assert.ok(lan.has(ok));
  for (const no of ['192.168.1.5', '10.0.0.1', '8.8.8.8', '100.76.1.2']) assert.ok(!lan.has(no));
}

// Reminder rules.
const at = time => new Date('2026-12-29T' + time + ':00');
const plan = { on: true, from: '10:00', to: '21:00', pause: 120 };
const due = (time, water = {}, last = 0, rules = {}) => isDue(at(time), { ...plan, ...rules }, { ml: 500, goal: 2000, at: 0, ...water }, last);
assert.equal(due('09:59'), false);
assert.equal(due('10:00'), true);
assert.equal(due('20:59'), true);
assert.equal(due('21:00'), false);
assert.equal(due('15:59', { at: +at('14:00') }), false);
assert.equal(due('16:00', { at: +at('14:00') }), true);
assert.equal(due('16:00', { at: +at('12:00') }, +at('15:00')), false);
assert.equal(due('16:00', { ml: 2000 }), false);
assert.equal(due('16:00', {}, 0, { on: false }), false);

// Push services accept the request only with a valid signature.
for (const url of ['https://web.push.apple.com/abc', 'https://fcm.googleapis.com/fcm/send/x']) assert.ok(isPushService(url));
for (const url of ['http://web.push.apple.com/a', 'https://push.apple.com.evil.test/a', 'https://evil.test/push.apple.com/', 'https://a@evil.test/', 'https://127.0.0.1/', null]) assert.ok(!isPushService(url));
{
  const key = newKey();
  let seen;
  const push = http.createServer((req, res) => { seen = req; res.writeHead(201).end(); }).listen(0, '127.0.0.1');
  await once(push, 'listening');
  const origin = 'http://127.0.0.1:' + push.address().port;
  assert.equal(await sendPush(origin + '/device', key), 201);
  const [, head, claims, signature, k] = seen.headers.authorization.match(/^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/);
  assert.equal(k, publicKey(key));
  assert.equal(Buffer.from(k, 'base64url').length, 65);
  const { d, ...open } = key;
  assert.ok(verify('sha256', Buffer.from(head + '.' + claims), { key: createPublicKey({ key: open, format: 'jwk' }), dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url')));
  assert.equal(JSON.parse(Buffer.from(claims, 'base64url')).aud, origin);
  assert.equal(seen.headers['content-length'], '0');
  assert.equal(seen.headers.topic, undefined); // Apple answers 400 BadWebPushTopic to a plain word
  push.close();
}

await access(server);
// Не обращаемся к уже занятому порту.
const guard = createServer();
guard.listen(port, host);
await once(guard, 'listening');
await new Promise(done => guard.close(done));
const data = await mkdtemp(resolve(work, 'api-test-'));
console.log('Временная база', data);
let child;
let exit;
let checks = 0;

async function begin(day) {
  child = spawn(process.execPath, [server], {
    cwd: resolve(work, '..'),
    env: { ...process.env, LIME_TEST: '1', LIME_PORT: String(port), LIME_DATA: data, LIME_SITE: site },
    windowsHide: true, stdio: ['ignore', 'inherit', 'inherit']
  });
  exit = once(child, 'exit');
  for (let attempt = 0; attempt < 100; ++attempt) {
    if (child.exitCode !== null) throw new Error('Сервер остановился при запуске');
    try {
      const res = await fetch(base + '/api/diary?day=' + day, { signal: AbortSignal.timeout(1000) });
      await res.text();
      assert.equal(res.status, 200, 'Не удалось открыть тестовый дневник');
      return;
    } catch (err) {
      if (err.cause?.code !== 'ECONNREFUSED') throw err;
      await sleep(80);
    }
  }
  throw new Error('Истекло время ожидания сервера');
}
async function stop() {
  if (child && child.exitCode === null && child.signalCode === null) child.kill();
  if (exit) await exit;
}

async function query(path, body, options = {}) {
  assert.equal(child.exitCode, null);
  const headers = { Origin: base, 'Content-Type': 'application/json', ...options.headers };
  const res = await fetch(base + '/api/' + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers, body: body === undefined ? undefined : JSON.stringify(body),
    redirect: 'error', signal: AbortSignal.timeout(5000)
  });
  const raw = await res.text();
  const context = [path, JSON.stringify(body), res.status, raw.slice(0, 300)].join(' ');
  if (options.invalid) {
    assert.ok(res.status >= 400 && res.status < 500, 'Ожидался отказ 4xx ' + context);
  } else {
    assert.equal(res.status, 200, context);
  }
  checks++;
  if (!options.invalid) return JSON.parse(raw);
}
const diary = day => query('diary?day=' + day);
const invalid = (path, body, extras) => query(path, body, { invalid: true, ...extras });
const totals = d => Object.fromEntries(d.days.map(x => [x.day, [x.total, x.goal]]));

try {
  const now = format(new Date());
  const before = shift(now, -1);
  const after = shift(now, 1);
  await begin(now);
  const empty = await diary(now);
  assert.equal(empty.today, now);
  assert.equal(empty.day, now);
  assert.equal(empty.goal, null);
  assert.deepEqual(empty.meals, []);
  assert.deepEqual(empty.days, []);

  const goal = { goal: 2200 };
  await invalid('goal', goal, { headers: { Origin: 'http://example.invalid' } });
  await invalid('goal', goal, { headers: { Origin: 'null' } });
  await invalid('goal', goal, { headers: { 'Content-Type': 'text/plain' } });
  for (const value of [0, -500, 1200.75, null, 'abc']) await invalid('goal', { goal: value });
  assert.equal((await diary(now)).goal, null);
  await query('goal', goal);
  assert.equal((await diary(now)).goal, goal.goal);
  assert.equal((await diary(before)).goal, goal.goal);

  // Settings: macro goals and profile.
  const me = { sex: 'm', age: 30, height: 180, weight: 80.5, activity: 'light', aim: 'lose' };
  for (const change of [{ sex: 'x' }, { age: 13 }, { age: 30.5 }, { height: 20 }, { weight: null }, { activity: '' }, { aim: 'toString' }]) {
    await invalid('norm', { ...me, ...change });
    await invalid('goal', { goal: 1900, profile: { ...me, ...change } });
  }
  await invalid('goal', { goal: 1900, protein: 150 });
  assert.equal((await diary(now)).goalMacros, null);
  await query('goal', { goal: 2200, protein: 150, fat: 70, carbs: 243, profile: me });
  assert.deepEqual((await diary(now)).goalMacros, { protein: 150, fat: 70, carbs: 243 });
  assert.deepEqual((await diary(now)).profile, me);
  assert.equal((await diary(before)).goalMacros, null); // past days keep their own goal
  await query('goal', goal);
  assert.equal((await diary(now)).goalMacros, null);
  assert.deepEqual((await diary(now)).profile, me);
  await query('goal', { ...goal, profile: null });
  assert.equal((await diary(now)).profile, null);

  // Water: goal by weight unless set by hand, one counter per day.
  assert.deepEqual((await diary(now)).water, { ml: 0, goal: 2000 });
  await query('goal', { ...goal, profile: me });
  assert.equal((await diary(now)).water.goal, 2400); // 80.5 kg
  for (const water of [499, 10001, 1500.5, '2000']) await invalid('goal', { ...goal, water });
  await query('goal', { ...goal, water: 3000 });
  assert.equal((await diary(now)).water.goal, 3000);
  assert.equal((await query('water', { day: now, change: -250 })).ml, 0);
  await Promise.all([1, 2, 3].map(() => query('water', { day: now, change: 250 })));
  assert.equal((await query('water', { day: now, change: -250 })).ml, 500);
  assert.equal((await diary(now)).water.ml, 500);
  assert.equal((await diary(before)).water.ml, 0);
  for (const body of [{ day: now, change: 100 }, { day: now }, { day: after, change: 250 }, { change: 250 }]) await invalid('water', body);
  await query('goal', { ...goal, profile: null });

  // Reminder settings and phones.
  assert.deepEqual((await diary(now)).reminder, { on: false, from: '10:00', to: '21:00', pause: 120 });
  for (const change of [{ on: 1 }, { from: '25:00' }, { from: '22:00' }, { pause: 5 }]) await invalid('reminder', { ...plan, ...change });
  await query('reminder', { ...plan, from: '09:30' });
  assert.equal((await diary(now)).reminder.from, '09:30');
  await invalid('phone', { endpoint: 'https://evil.test/' });
  await invalid('remind', {});
  assert.equal((await query('water')).ml, 500);

  // Requests through the https proxy are never treated as made on the PC.
  const viaProxy = (path, { host: name = site, body, cookie, origin = 'https://' + site } = {}) => new Promise((ok, no) => {
    const req = http.request({ host, port: port + 1, path, method: body ? 'POST' : 'GET', headers: { Host: name,
      ...(body && { Origin: origin, 'Content-Type': 'application/json' }), ...(cookie && { Cookie: cookie }) } }, res => {
      res.resume(); res.on('end', () => ok(res));
    });
    req.on('error', no); req.end(body && JSON.stringify(body));
  });
  assert.equal((await viaProxy('/')).statusCode, 200);
  assert.equal((await viaProxy('/sw.js')).statusCode, 200);
  for (const path of ['/api/diary', '/api/water', '/connect', '/api/connect']) assert.equal((await viaProxy(path)).statusCode, 401, path);
  for (const path of ['/api/stop', '/api/revoke', '/api/goal']) assert.equal((await viaProxy(path, { body: {} })).statusCode, 401, path);
  for (const name of [host + ':' + port, host + ':' + (port + 1), 'evil.test']) assert.equal((await viaProxy('/', { host: name })).statusCode, 403, name);
  const { pin, phone } = await query('connect');
  assert.equal(phone, 'https://' + site);
  assert.equal((await viaProxy('/api/pair', { body: { pin }, origin: 'https://evil.test' })).statusCode, 403);
  const paired = await viaProxy('/api/pair', { body: { pin } });
  assert.equal(paired.statusCode, 200);
  assert.match(paired.headers['set-cookie'][0], /; Secure$/);
  const cookie = paired.headers['set-cookie'][0].split(';')[0];
  assert.equal((await viaProxy('/api/water', { cookie })).statusCode, 200);
  assert.equal((await viaProxy('/api/stop', { cookie, body: {} })).statusCode, 404);
  await query('revoke', {});
  assert.equal((await viaProxy('/api/water', { cookie })).statusCode, 401);

  const item = { day: now, name: 'Каша', time: '08:05', kcal: 410, details: '', note: '', photo: '' };
  for (const change of [
    { name: '    ' }, { day: '2025-02-29' }, { day: after }, { day: 'не дата' },
    { time: '24:00' }, { time: '12:60' }, { kcal: -1 }, { quantity: 0, unit: 'мл', density: 42 }, { quantity: 200, density: 42 }, { kcal: null },
    { kcal: 1.25 }, { kcal: 50001 }, { photo: 'data:text/html;base64,PGgxPg==' }
  ]) await invalid('meal', { ...item, ...change });
  await invalid('diary?day=2025-02-29');
  await invalid('delete', { id: 'abc' });
  assert.deepEqual((await diary(now)).meals, []);
  await query('meal', item);
  const saved = (await diary(now)).meals[0];
  assert.ok(Number.isInteger(saved.id));
  for (const [key, value] of Object.entries(item)) assert.equal(saved[key], value, key);
  await query('meal', { ...item, name: 'Обед', time: '13:15', kcal: 1790 });
  await query('meal', { ...item, day: before, name: 'Ужин', time: '20:20', kcal: 620 });
  const filled = await diary(now);
  assert.equal(filled.meals.length, 2);
  assert.deepEqual(totals(filled), { [now]: [2200, 2200], [before]: [620, 2200] });
  assert.equal((await diary(before)).meals.length, 1);
  const changed = { ...saved, kcal: 460, name: 'Каша с яблоком', note: 'Добавил яблоко', details: 'Примерно 250 г' };
  await query('meal', changed);
  assert.deepEqual(totals(await diary(now))[now], [2250, 2200]);
  await query('goal', { goal: 2300 });
  assert.deepEqual(totals(await diary(now)), { [now]: [2250, 2300], [before]: [620, 2200] });

  // Проверка сохранности после повторного запуска с тем же временным каталогом.
  await stop();
  await begin(now);
  const reopened = await diary(now);
  assert.equal(reopened.goal, 2300);
  assert.equal(reopened.meals.length, 2);
  const edited = reopened.meals.find(x => x.id === saved.id);
  for (const [key, value] of Object.entries(changed)) assert.equal(edited[key], value, key);
  await query('meal', { ...edited, day: before });
  assert.deepEqual(totals(await diary(before)), { [now]: [1790, 2300], [before]: [1080, 2200] });
  await query('delete', { id: saved.id });
  await invalid('delete', { id: saved.id });
  await invalid('meal', edited);
  assert.deepEqual(totals(await diary(now)), { [now]: [1790, 2300], [before]: [620, 2200] });
  await query('delete', { id: reopened.meals.find(x => x.id !== saved.id).id });
  const cleared = await diary(now);
  assert.deepEqual(cleared.meals, []);
  assert.deepEqual(totals(cleared), { [before]: [620, 2200] });
  console.log('Проверки пройдены. Запросов', checks);
} finally {
  await stop();
}



