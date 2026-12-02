'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'content.js'), 'utf8');

function makeElement({ disabled = false, label = '', selector = '', parent = false } = {}) {
  return {
    isConnected: true, disabled, innerText: label, textContent: label, clicks: 0,
    getAttribute: () => null, matches: value => value === selector,
    closest: query => parent && (query.includes('Player-') || query.includes('data-test')) ? {} : null,
    getBoundingClientRect: () => ({ width: 120, height: 32, left: 20, top: 20, right: 140, bottom: 52 }),
    contains: () => false, click() { this.clicks += 1; }
  };
}
const readyButton = options => makeElement({ label: 'Ready', selector: 'button[data-test="btn:ready"]', ...options });
const joinButton = options => makeElement({ label: 'Entrar no servidor', selector: 'button.EntryServerButton-sc-1ylcea4-4', ...options });

function startContent({ settings = {}, ready = null, join = null, maps = [], video = null, players = 0, room = false, activeTab = true, pathName } = {}) {
  let intervalCallback;
  let currentReady = ready;
  let currentJoin = join;
  let currentMaps = maps;
  let currentVideo = video;
  let currentPlayers = players;
  const stored = { ...settings };
  const changeListeners = [];
  const clickListeners = [];
  const startPath = pathName || (ready || join || maps.length || video ? '/match/test' : '/lobby/test');
  const location = { href: `https://gamersclub.com.br${startPath}`, pathname: startPath };
  const document = {
    body: {}, documentElement: {},
    addEventListener(type, callback) { if (type === 'click') clickListeners.push(callback); },
    querySelector(selector) {
      if (selector === '.MyRoomHeader__title') return room ? makeElement({ label: 'Time JonyMelt' }) : null;
      if (selector === '.MyRoomPlayers') return room ? makeElement() : null;
      if (selector === '.Title-sjlq9j-2' || selector === '.Timer-sjlq9j-3') return null;
      if (selector === 'button[data-test="btn:ready"]') return currentReady;
      if (selector === 'button.EntryServerButton-sc-1ylcea4-4') return currentJoin;
      assert.fail(`Seletor não autorizado no teste: ${selector}`);
    },
    querySelectorAll(selector) {
      if (selector === '.player .LobbyPlayerHorizontal') return Array.from({ length: currentPlayers }, () => makeElement());
      if (selector === '[data-test^="div:mapCard:"]') return currentMaps;
      if (selector === 'video') return currentVideo ? [currentVideo] : [];
      if (selector === '.Informations-sjlq9j-1') return [];
      assert.fail(`Seletor não autorizado no teste: ${selector}`);
    },
    elementFromPoint() { return null; }
  };
  const chrome = {
    runtime: {
      lastError: null,
      sendMessage(_message, callback) { callback({ active: activeTab }); },
      onMessage: { addListener() {} }
    },
    storage: {
      local: {
        get(defaults, callback) { callback({ ...defaults, ...stored }); },
        set(values, callback) { Object.assign(stored, values); callback?.(); }
      },
      onChanged: { addListener(callback) { changeListeners.push(callback); } }
    }
  };
  class FakeMutationObserver { observe() {} }
  const context = {
    chrome, document,
    location,
    innerWidth: 1280, innerHeight: 720,
    getComputedStyle: () => ({ display: 'block', visibility: 'visible', opacity: '1', pointerEvents: 'auto' }),
    MutationObserver: FakeMutationObserver, setTimeout, clearTimeout,
    setInterval(callback) { intervalCallback = callback; return 1; }, console
  };
  vm.runInNewContext(source, context, { filename: 'content.js' });
  return {
    stored, changeListeners, clickListeners,
    setReady(value) { currentReady = value; },
    setJoin(value) { currentJoin = value; },
    setMaps(value) { currentMaps = value; },
    setVideo(value) { currentVideo = value; },
    setPlayers(value) { currentPlayers = value; },
    setPath(value) { location.pathname = value; location.href = `https://gamersclub.com.br${value}`; },
    tick: () => intervalCallback(),
    async settle() { await new Promise(resolve => setTimeout(resolve, 220)); await Promise.resolve(); }
  };
}

test('não executa automações quando a extensão está desligada', async () => {
  const ready = readyButton();
  const app = startContent({ settings: { gcActive: false, gcAutoReady: true }, ready });
  await app.settle();
  assert.equal(ready.clicks, 0);
});

test('mantém o status em acompanhamento ao vivo mesmo com as automações desativadas', async () => {
  const app = startContent({ settings: { gcActive: false }, players: 10 });
  await app.settle();
  assert.equal(app.stored.gcStatus.status, 'Lobby identificado');
  assert.equal(app.stored.gcStatus.status === 'Automação pausada', false);
});

test('não executa cliques numa aba Gamers Club em segundo plano', async () => {
  const ready = readyButton();
  const app = startContent({ settings: { gcActive: true, gcAutoReady: true }, ready, activeTab: false });
  await app.settle();
  assert.equal(ready.clicks, 0);
});

test('identifica lobby pelo contexto e pelos elementos dos jogadores', async () => {
  const app = startContent({ settings: { gcActive: true }, players: 10 });
  await app.settle();
  assert.equal(app.stored.gcCycle.lobbyIdentified, true);
  assert.equal(app.stored.gcHistory[0].result, 'Lobby identificado');
});

test('identifica o lobby pelo cabeçalho e pelo roster da sala atuais', async () => {
  const app = startContent({ settings: { gcActive: true }, room: true });
  await app.settle();
  assert.equal(app.stored.gcCycle.lobbyIdentified, true);
  assert.equal(app.stored.gcStatus.status, 'Lobby identificado');
});

test('volta a aguardar lobby quando os jogadores saem da página', async () => {
  const app = startContent({ settings: { gcActive: false }, players: 10 });
  await app.settle();
  app.tick();
  await app.settle();
  assert.equal(app.stored.gcStatus.status, 'Aguardando encontrar partida');
  app.setPlayers(0);
  app.tick();
  await app.settle();
  assert.equal(app.stored.gcStatus.status, 'Aguardando entrar em um lobby');
});

test('acompanha saída do lobby para /match sem solicitar atualização manual', async () => {
  const app = startContent({ settings: { gcActive: true }, players: 10 });
  await app.settle();
  app.setPath('/match/123');
  app.tick();
  await app.settle();
  assert.equal(app.stored.gcStatus.status, 'Aguardando encontrar partida');
  assert.ok(app.stored.gcHistory.some(item => item.result === 'Saiu do lobby — partida iniciada'));
  const currentCycleId = app.stored.gcCycle.id;
  app.setPath('/lobby/123');
  app.tick();
  await app.settle();
  assert.equal(app.stored.gcCycle.id, currentCycleId);
  assert.ok(app.stored.gcHistory.some(item => item.result === 'Saiu da página da partida'));
});

test('clica uma vez no Ready visível e habilitado', async () => {
  const ready = readyButton();
  const app = startContent({ settings: { gcActive: true, gcAutoReady: true }, ready });
  await app.settle();
  app.tick();
  await app.settle();
  assert.equal(ready.clicks, 1);
  assert.equal(app.stored.gcStatus.status, 'Confirmando partida');
  assert.equal(app.stored.gcCycle.readyClicked, true);
});

test('aguarda quando o Ready está desabilitado', async () => {
  const ready = readyButton({ disabled: true });
  const app = startContent({ settings: { gcActive: true, gcAutoReady: true }, ready });
  await app.settle();
  assert.equal(ready.clicks, 0);
});

test('identifica a interface de veto e marca a confirmação como reconhecida', async () => {
  const maps = [makeElement()];
  const app = startContent({ settings: { gcActive: true }, maps });
  await app.settle();
  assert.equal(app.stored.gcStatus.status, 'Aguardando escolha do mapa');
  assert.equal(app.stored.gcCycle.readyConfirmed, true);
  assert.match(app.stored.gcHistory[0].result, /seleção de mapas iniciada/);
});

test('detecta anúncio visível no contexto /match e não tenta contorná-lo', async () => {
  const video = makeElement({ parent: true });
  const app = startContent({ settings: { gcActive: true }, video });
  await app.settle();
  assert.equal(app.stored.gcStatus.status, 'Aguardando conclusão do anúncio');
  assert.equal(app.stored.gcCycle.adIdentified, true);
});

test('aciona somente o botão confirmado e pede validação manual em vez de declarar sucesso', async () => {
  const join = joinButton();
  const app = startContent({ settings: { gcActive: true, gcAutoJoin: true }, join });
  await app.settle();
  assert.equal(join.clicks, 1);
  assert.equal(app.stored.gcStatus.status, 'Tentando entrar na partida');
  assert.equal(app.stored.gcCycle.completed, false);
  assert.equal(app.stored.gcHistory[0].result, 'Auto Join acionado');
});

test('não clica no botão de entrada se Auto Join estiver desligado', async () => {
  const join = joinButton();
  const app = startContent({ settings: { gcActive: true, gcAutoJoin: false }, join });
  await app.settle();
  assert.equal(join.clicks, 0);
  assert.equal(app.stored.gcStatus.status, 'Aguardando liberação da entrada');
});

test('registra tentativa manual de entrada sem assumir que o usuário já conectou', async () => {
  const join = joinButton();
  const app = startContent({ settings: { gcActive: true, gcAutoJoin: false }, join });
  await app.settle();
  app.clickListeners[0]({ isTrusted: true, target: { closest: selector => selector === 'button.EntryServerButton-sc-1ylcea4-4' ? join : null } });
  await app.settle();
  assert.equal(app.stored.gcCycle.entryClicked, true);
  assert.equal(app.stored.gcCycle.completed, false);
  assert.equal(app.stored.gcStatus.tone, 'attention');
});

test('não clica em botão genérico com texto diferente', async () => {
  const join = joinButton({ label: 'Copiar IP' });
  const app = startContent({ settings: { gcActive: true, gcAutoJoin: true }, join });
  await app.settle();
  assert.equal(join.clicks, 0);
});

test('persiste o ciclo e mantém o Auto Join bloqueado após o clique', async () => {
  const join = joinButton();
  const settings = { gcActive: true, gcAutoJoin: true };
  const app = startContent({ settings, join });
  await app.settle();
  app.tick();
  await app.settle();
  assert.equal(join.clicks, 1);
  assert.equal(app.stored.gcCycle.entryClicked, true);
  assert.equal(app.stored.gcCycle.awaitingManualFinish, false);
});
