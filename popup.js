'use strict';

const DEFAULTS = {
  gcActive: false, gcAutoReady: false, gcAutoJoin: false, gcDebug: false,
  gcCycle: null, gcStatus: { status: 'Aguardando acessar a Gamers Club', detail: 'Abra a Gamers Club para iniciar o monitoramento.', tone: 'neutral' },
  gcHistory: []
};
const CONTENT_BUILD = '1.2.0-live-status-h';
const CONTENT_INSTANCE_KEY = '__TEYTEY_AUTOREADY_CONTENT__';
const controls = {
  gcAutoReady: document.getElementById('ready'),
  gcAutoJoin: document.getElementById('join')
};
const activationToggle = document.getElementById('activation-toggle');
const statusCard = document.getElementById('status-card');
const statusNode = document.getElementById('status');
const detailNode = document.getElementById('status-detail');
const finishCycleButton = document.getElementById('finish-cycle');
const historyNode = document.getElementById('history');
const clearHistoryButton = document.getElementById('clear-history');
const powerIndicator = document.getElementById('power-indicator');
const assistantLabel = document.getElementById('assistant-label');
let activeState = false;
let activationPending = false;
let statusRequestId = 0;
const injectionsPending = new Set();

function updateActivationDisplay(active) {
  activeState = active;
  powerIndicator.classList.toggle('on', active);
  powerIndicator.setAttribute('aria-label', active ? 'Extensão ativada' : 'Extensão desativada');
  assistantLabel.textContent = active ? 'Assistente ativo' : 'Assistente inativo';
  activationToggle.textContent = active ? 'Desativar' : 'Ativar';
  activationToggle.setAttribute('aria-pressed', String(active));
  activationToggle.disabled = activationPending;
}

function formatTime(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function isGamersClubUrl(value) {
  try {
    const host = new URL(value).hostname.toLowerCase();
    return ['gamersclub.com.br', 'gamersclub.gg'].some(root => host === root || host.endsWith(`.${root}`));
  } catch { return false; }
}

function paintStatus(progress, cycle = null) {
  const tone = ['neutral', 'progress', 'success', 'attention', 'error'].includes(progress?.tone) ? progress.tone : 'neutral';
  statusCard.dataset.state = tone;
  statusNode.textContent = progress?.status || 'Aguardando acessar a Gamers Club';
  detailNode.textContent = progress?.detail || '';
  const showFinish = cycle?.completed && cycle?.awaitingManualFinish;
  finishCycleButton.hidden = !showFinish;
  statusCard.classList.toggle('has-action', Boolean(showFinish));
}

function renderHistory(entries) {
  const list = Array.isArray(entries) ? entries.slice(0, 2) : [];
  historyNode.replaceChildren();
  clearHistoryButton.disabled = list.length === 0 && (!Array.isArray(entries) || entries.length === 0);
  if (!Array.isArray(entries) || entries.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'empty';
    const icon = document.createElement('span');
    icon.className = 'empty-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = '◷';
    const message = document.createElement('span');
    message.textContent = 'As ações do assistente aparecerão aqui.';
    empty.append(icon, message);
    historyNode.append(empty);
    return;
  }
  for (const entry of list) {
    const item = document.createElement('li');
    const label = document.createElement('span');
    label.className = 'event';
    const result = entry.result || entry.text || 'Evento da extensão';
    label.textContent = entry.detail ? `${result} — ${entry.detail}` : result;
    const time = document.createElement('time');
    time.dateTime = entry.time || '';
    time.textContent = formatTime(entry.time);
    item.append(label, time);
    historyNode.append(item);
  }
}

function readTabMonitor(tabId, data, requestId, mayInject = true) {
  chrome.scripting.executeScript({
    target: { tabId },
    func: () => globalThis.__TEYTEY_AUTOREADY_CONTENT__?.readProgress?.() || null
  }, results => {
    if (requestId !== statusRequestId) return;
    const progress = results?.[0]?.result;
    if (!chrome.runtime.lastError && progress?.buildTag === CONTENT_BUILD) {
      paintStatus(progress, progress.cycle || data.gcCycle);
      return;
    }
    if (mayInject && !injectionsPending.has(tabId)) {
      injectionsPending.add(tabId);
      chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] }, () => {
        injectionsPending.delete(tabId);
        if (requestId !== statusRequestId) return;
        if (chrome.runtime.lastError) {
          paintStatus({
            status: 'Monitor aguardando acesso à aba',
            detail: 'Abra o popup novamente para conectar o monitor à página atual.',
            tone: 'attention'
          }, data.gcCycle);
          return;
        }
        setTimeout(() => readTabMonitor(tabId, data, requestId, false), 220);
      });
      return;
    }
    paintStatus({
      status: 'Gamers Club detectada',
      detail: 'Reconectando o monitor à aba atual…',
      tone: 'progress'
    }, data.gcCycle);
  });
}

function refreshLiveStatus(data) {
  const requestId = ++statusRequestId;
  chrome.tabs.query({ active: true, lastFocusedWindow: true }, tabs => {
    if (requestId !== statusRequestId) return;
    const tab = tabs?.[0];
    if (!isGamersClubUrl(tab?.url)) {
      if (data.gcCycle?.completed) paintStatus(data.gcCycle.status || data.gcStatus, data.gcCycle);
      else if (data.gcCycle?.entryClicked) paintStatus(data.gcCycle.status || data.gcStatus, data.gcCycle);
      else paintStatus({
        status: 'Aguardando acessar a Gamers Club',
        detail: 'Abra a Gamers Club para iniciar o monitoramento.', tone: 'neutral'
      }, data.gcCycle);
      return;
    }
    readTabMonitor(tab.id, data, requestId);
  });
}

function render(data) {
  Object.entries(controls).forEach(([key, input]) => { input.checked = Boolean(data[key]); });
  updateActivationDisplay(Boolean(data.gcActive));
  refreshLiveStatus(data);
  renderHistory(data.gcHistory);
}

function finishCycle() {
  chrome.storage.local.get({ gcCycle: null, gcHistory: [], gcActive: false }, data => {
    const current = data.gcCycle;
    if (!current?.completed || !current.awaitingManualFinish) return;
    const now = new Date().toISOString();
    const event = { eventId: `${current.id}:finished`, cycleId: current.id, kind: 'finished', result: 'Partida finalizada manualmente', time: now };
    if (Array.isArray(data.gcHistory) && data.gcHistory.some(item => item.eventId === event.eventId)) return;
    chrome.storage.local.set({
      gcCycle: null,
      gcStatus: { status: 'Aguardando entrar em um lobby', detail: 'Ciclo anterior finalizado. Aguardando o próximo lobby.', tone: data.gcActive ? 'progress' : 'neutral', time: now },
      gcHistory: [event, ...(data.gcHistory || [])].slice(0, 100), gcLastEvent: event
    });
  });
}

chrome.storage.local.get(DEFAULTS, render);

for (const [key, input] of Object.entries(controls)) {
  input.addEventListener('change', () => {
    const anyFeatureEnabled = Object.entries(controls).some(([featureKey, control]) => featureKey === key ? input.checked : control.checked);
    const nextActive = input.checked || anyFeatureEnabled;
    updateActivationDisplay(nextActive);
    chrome.storage.local.set({ [key]: input.checked, gcActive: nextActive }, () => chrome.storage.local.get(DEFAULTS, render));
  });
}

activationToggle.addEventListener('click', () => {
  if (activationPending) return;
  const nextActive = !activeState;
  const changes = { gcActive: nextActive };
  if (!nextActive) {
    changes.gcAutoReady = false;
    changes.gcAutoJoin = false;
    controls.gcAutoReady.checked = false;
    controls.gcAutoJoin.checked = false;
  }
  activationPending = true;
  updateActivationDisplay(nextActive);
  chrome.storage.local.set(changes, () => {
    activationPending = false;
    chrome.storage.local.get(DEFAULTS, render);
  });
});

finishCycleButton.addEventListener('click', finishCycle);

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local') chrome.storage.local.get(DEFAULTS, render);
});

clearHistoryButton.addEventListener('click', () => chrome.storage.local.set({ gcHistory: [], gcLastEvent: null }));
document.getElementById('version').textContent = `v${chrome.runtime.getManifest().version}`;
