'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'popup.js'), 'utf8');

function makePopup(initial) {
  const elements = new Map();
  const createElement = () => ({
    children: [], dataset: {}, classList: { toggle() {} }, setAttribute() {}, append(...items) { this.children.push(...items); },
    replaceChildren(...items) { this.children = items; }, addEventListener(type, callback) { this.listeners ||= {}; this.listeners[type] = callback; }
  });
  const document = {
    getElementById(id) { if (!elements.has(id)) elements.set(id, createElement()); return elements.get(id); },
    createElement
  };
  const storage = { ...initial };
  const chrome = {
    storage: {
      local: {
        get(defaults, callback) { callback({ ...defaults, ...storage }); },
        set(values, callback) { Object.assign(storage, values); callback?.(); }
      },
      onChanged: { addListener() {} }
    },
    tabs: {
      query(_query, callback) { callback([{ id: 1, url: 'https://gamersclub.com.br/match' }]); },
      sendMessage(_tabId, _message, callback) { callback({ status: 'Tentando entrar na partida', tone: 'attention', cycle: storage.gcCycle }); }
    },
    scripting: {
      executeScript(_details, callback) {
        callback([{ result: {
          status: storage.gcStatus?.status || storage.gcCycle?.status?.status || 'Aguardando encontrar partida',
          detail: storage.gcStatus?.detail || '', tone: storage.gcStatus?.tone || storage.gcCycle?.status?.tone || 'progress',
          cycle: storage.gcCycle, buildTag: '1.2.0-live-status-b'
        } }]);
      }
    },
    runtime: { lastError: null, getManifest: () => ({ version: '1.2.0' }) }
  };
  vm.runInNewContext(source, { chrome, document, URL, Date, console }, { filename: 'popup.js' });
  return { storage, elements };
}

test('entrada só conclui o ciclo após validação manual e registra no histórico', () => {
  const cycle = { id: 'cycle-1', stage: 'entry_attempted', entryClicked: true, completed: false, events: {} };
  const app = makePopup({ gcActive: true, gcAutoReady: true, gcAutoJoin: true, gcCycle: cycle, gcHistory: [] });
  app.elements.get('confirm-entry').listeners.click();
  assert.equal(app.storage.gcCycle.completed, true);
  assert.equal(app.storage.gcCycle.awaitingManualFinish, true);
  assert.equal(app.storage.gcStatus.tone, 'success');
  assert.match(app.storage.gcHistory[0].result, /entrada confirmada pelo usuário/);
});

test('finalizar a partida libera o ciclo sem apagar histórico nem preferências', () => {
  const history = [{ eventId: 'old', result: 'Evento anterior', time: new Date().toISOString() }];
  const cycle = { id: 'cycle-2', completed: true, awaitingManualFinish: true, events: {} };
  const app = makePopup({ gcActive: true, gcAutoReady: true, gcAutoJoin: true, gcCycle: cycle, gcHistory: history });
  app.elements.get('finish-cycle').listeners.click();
  assert.equal(app.storage.gcCycle, null);
  assert.equal(app.storage.gcAutoReady, true);
  assert.equal(app.storage.gcAutoJoin, true);
  assert.equal(app.storage.gcHistory.length, 2);
  assert.equal(app.storage.gcHistory[1].eventId, 'old');
});
