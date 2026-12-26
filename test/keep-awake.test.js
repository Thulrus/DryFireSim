import test from 'node:test';
import assert from 'node:assert/strict';
import { KeepAwake } from '../js/core/keep-awake.js';

function setup({ supported = true } = {}) {
  const doc = new EventTarget();
  doc.visibilityState = 'visible';
  const locks = [], seen = [], ctl = { refuse: false };
  const request = async () => {
    if (ctl.refuse) throw new Error('refused');
    const lock = new EventTarget();
    lock.release = async () => { lock.released = true; lock.dispatchEvent(new Event('release')); };
    locks.push(lock);
    return lock;
  };
  const awake = new KeepAwake(s => seen.push(s), { nav: supported ? { wakeLock: { request } } : {}, doc });
  const settle = () => new Promise(r => setImmediate(r));
  return { awake, doc, locks, seen, ctl, settle };
}

test('asks for the lock again when the page comes back', async () => {
  const { awake, doc, locks, settle } = setup();
  await awake.want(true);
  doc.visibilityState = 'hidden';
  await locks[0].release(); // the browser does this when a page is hidden
  doc.dispatchEvent(new Event('visibilitychange'));
  await settle();
  assert.equal(locks.length, 1);
  doc.visibilityState = 'visible';
  doc.dispatchEvent(new Event('visibilitychange'));
  await settle();
  assert.equal(locks.length, 2);
  assert.ok(awake.lock);
});

test('reports a refusal and tries again on the next tap', async () => {
  const { awake, doc, ctl, seen, settle } = setup();
  ctl.refuse = true;
  await awake.want(true);
  ctl.refuse = false;
  doc.dispatchEvent(new Event('pointerdown'));
  await settle();
  assert.deepEqual(seen, ['refused', 'on']);
});

test('releases the lock when no longer wanted, and does not take it back', async () => {
  const { awake, doc, locks, settle } = setup();
  await awake.want(true);
  awake.want(false);
  doc.dispatchEvent(new Event('pointerdown'));
  await settle();
  assert.ok(locks[0].released);
  assert.equal(locks.length, 1);
  assert.equal(awake.status, 'off');
});

test('says so when the browser has no wake lock', async () => {
  const { awake, seen } = setup({ supported: false });
  await awake.want(true);
  assert.deepEqual(seen, ['unsupported']);
});
