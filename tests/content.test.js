'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'content.js'), 'utf8');

function makeButton({ disabled = false, label = 'Ready', selector = 'button[data-test="btn:ready"]' } = {}) {
  return {
    isConnected: true,
    disabled,
    innerText: label,
    textContent: label,
    clicks: 0,
    getAttribute: () => null,
    matches: value => value === selector,
    closest: () => null,
    getBoundingClientRect: () => ({ width: 120, height: 32, left: 20, top: 20, right: 140, bottom: 52 }),
    contains: () => false,
    click() { this.clicks += 1; }
  };
}

function startContent({ settings = {}, ready = null, join = null, other = null } = {}) {
  let now = 10000;
  let intervalCallback;
  let currentReady = ready;
  let currentJoin = join;
  const stored = { ...settings };
  const changeListeners = [];
  const document = {
    body: {},
    documentElement: {},
    querySelector(selector) {
      if (selector === 'button[data-test="btn:ready"]') return currentReady;
      if (selector === 'button.EntryServerButton-sc-1ylcea4-4') return currentJoin;
      assert.fail(`Seletor não autorizado no teste: ${selector}`);
    },
    elementFromPoint() { return currentReady || currentJoin; }
  };
  const chrome = {
    storage: {
      local: {
        get(defaults, callback) { callback({ ...defaults, ...stored }); },
        set(values) { Object.assign(stored, values); }
      },
      onChanged: { addListener(callback) { changeListeners.push(callback); } }
    }
  };
  class FakeMutationObserver { observe() {} }
  class FakeDate extends Date { static now() { return now; } }
  const context = {
    chrome,
    document,
    location: { href: 'https://gamersclub.com.br/lobby/test' },
    innerWidth: 1280,
    innerHeight: 720,
    getComputedStyle: () => ({ display: 'block', visibility: 'visible', pointerEvents: 'auto' }),
    MutationObserver: FakeMutationObserver,
    Date: FakeDate,
    setTimeout,
    clearTimeout,
    setInterval(callback) { intervalCallback = callback; return 1; },
    console
  };
  vm.runInNewContext(source, context, { filename: 'content.js' });
  return {
    stored,
    setReady(value) { currentReady = value; },
    setJoin(value) { currentJoin = value; },
    other,
    advance(ms) { now += ms; },
    tick: () => intervalCallback(),
    async settle() { await new Promise(resolve => setTimeout(resolve, 220)); }
  };
}

test('não clica quando a automação está desligada', async () => {
  const ready = makeButton();
  const app = startContent({ settings: { gcActive: false }, ready });
  await app.settle();
  assert.equal(ready.clicks, 0);
});

test('clica uma vez no seletor Ready confirmado quando visível e habilitado', async () => {
  const ready = makeButton();
  const app = startContent({ settings: { gcActive: true, gcAutoReady: true }, ready });
  await app.settle();
  app.tick();
  await app.settle();
  assert.equal(ready.clicks, 1);
});

test('não clica quando o botão Ready está desabilitado', async () => {
  const ready = makeButton({ disabled: true });
  const app = startContent({ settings: { gcActive: true }, ready });
  await app.settle();
  assert.equal(ready.clicks, 0);
});

test('não clica em botão genérico mesmo com Auto Join ativado', async () => {
  const generic = makeButton();
  const app = startContent({ settings: { gcActive: true, gcAutoJoin: true }, other: generic });
  await app.settle();
  assert.equal(generic.clicks, 0);
});

test('clica no botão real de entrada quando Auto Join está ativo e o botão está liberado', async () => {
  const join = makeButton({ label: 'Entrar no servidor', selector: 'button.EntryServerButton-sc-1ylcea4-4' });
  const app = startContent({ settings: { gcActive: true, gcAutoJoin: true }, join });
  await app.settle();
  assert.equal(join.clicks, 1);
  assert.equal(app.stored.gcStatus.status, 'Tentando abrir CS2');
});

test('não clica no botão real de entrada se Auto Join estiver desligado', async () => {
  const join = makeButton({ label: 'Entrar no servidor', selector: 'button.EntryServerButton-sc-1ylcea4-4' });
  const app = startContent({ settings: { gcActive: true, gcAutoJoin: false }, join });
  await app.settle();
  assert.equal(join.clicks, 0);
});

test('não clica no botão de entrada enquanto estiver desabilitado', async () => {
  const join = makeButton({ disabled: true, label: 'Entrar no servidor', selector: 'button.EntryServerButton-sc-1ylcea4-4' });
  const app = startContent({ settings: { gcActive: true, gcAutoJoin: true }, join });
  await app.settle();
  assert.equal(join.clicks, 0);
});

test('aguarda a liberação normal do botão antes de tentar entrar', async () => {
  const join = makeButton({ disabled: true, label: 'Entrar no servidor', selector: 'button.EntryServerButton-sc-1ylcea4-4' });
  const app = startContent({ settings: { gcActive: true, gcAutoJoin: true }, join });
  await app.settle();
  assert.equal(join.clicks, 0);
  join.disabled = false;
  app.tick();
  await app.settle();
  assert.equal(join.clicks, 1);
});

test('não clica em elemento com a classe de entrada e texto diferente', async () => {
  const join = makeButton({ label: 'Copiar IP', selector: 'button.EntryServerButton-sc-1ylcea4-4' });
  const app = startContent({ settings: { gcActive: true, gcAutoJoin: true }, join });
  await app.settle();
  assert.equal(join.clicks, 0);
});

test('não repete a tentativa de entrada enquanto o mesmo botão permanecer presente', async () => {
  const join = makeButton({ label: 'Entrar no servidor', selector: 'button.EntryServerButton-sc-1ylcea4-4' });
  const app = startContent({ settings: { gcActive: true, gcAutoJoin: true }, join });
  await app.settle();
  app.tick();
  await app.settle();
  assert.equal(join.clicks, 1);
});

test('não repete o clique enquanto o Ready da mesma etapa permanece presente', async () => {
  const ready = makeButton();
  const app = startContent({ settings: { gcActive: true, gcAutoReady: true }, ready });
  await app.settle();
  app.tick();
  await app.settle();
  assert.equal(ready.clicks, 1);
});

test('reativa o clique para uma nova etapa após o Ready desaparecer', async () => {
  const ready = makeButton();
  const app = startContent({ settings: { gcActive: true, gcAutoReady: true }, ready });
  await app.settle();
  assert.equal(ready.clicks, 1);
  app.setReady(null);
  // O documento simulado lê o estado do botão por meio do seletor.
  app.tick();
  await app.settle();
  app.advance(3000);
  app.tick();
  await app.settle();
  const nextReady = makeButton();
  app.setReady(nextReady);
  app.tick();
  await app.settle();
  assert.equal(nextReady.clicks, 1);
});
