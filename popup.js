'use strict';

const DEFAULTS = {
  gcActive: false,
  gcAutoReady: false,
  gcAutoJoin: false,
  gcDebug: false,
  gcStatus: { status: 'Aguardando partida', detail: '' },
  gcHistory: []
};
const controls = {
  gcAutoReady: document.getElementById('ready'),
  gcAutoJoin: document.getElementById('join')
};
const activationToggle = document.getElementById('activation-toggle');
const statusNode = document.getElementById('status');
const detailNode = document.getElementById('status-detail');
const historyNode = document.getElementById('history');
const powerIndicator = document.getElementById('power-indicator');
let activeState = false;
let activationPending = false;
let statusRequestId = 0;

function updateActivationDisplay(active) {
  activeState = active;
  powerIndicator.classList.toggle('on', active);
  powerIndicator.setAttribute('aria-label', active ? 'Extensão ativada' : 'Extensão desativada');
  activationToggle.textContent = active ? 'Desativar' : 'Ativar';
  activationToggle.setAttribute('aria-pressed', String(active));
  activationToggle.disabled = activationPending;
}

function formatTime(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function render(data) {
  const isActive = Boolean(data.gcActive);
  Object.entries(controls).forEach(([key, input]) => { input.checked = Boolean(data[key]); });
  updateActivationDisplay(isActive);

  refreshLiveStatus(data);

  const entries = Array.isArray(data.gcHistory) ? data.gcHistory.slice(0, 2) : [];
  historyNode.replaceChildren();
  if (!entries.length) {
    const empty = document.createElement('li');
    empty.className = 'empty';
    const icon = document.createElement('span');
    icon.className = 'empty-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = '◷';
    const message = document.createElement('span');
    message.textContent = 'Nenhuma ação registrada ainda.';
    empty.append(icon, message);
    historyNode.append(empty);
    return;
  }
  for (const entry of entries) {
    const item = document.createElement('li');
    const label = document.createElement('span');
    label.className = 'event';
    label.textContent = entry.result || entry.text || 'Evento da extensão';
    const time = document.createElement('time');
    time.dateTime = entry.time || '';
    time.textContent = formatTime(entry.time);
    item.append(label, time);
    historyNode.append(item);
  }
}

function isGamersClubUrl(value) {
  try {
    const host = new URL(value).hostname.toLowerCase();
    return ['gamersclub.com.br', 'gamersclub.gg'].some(root => host === root || host.endsWith(`.${root}`));
  } catch { return false; }
}

function refreshLiveStatus(data) {
  const requestId = ++statusRequestId;
  chrome.tabs.query({ active: true, lastFocusedWindow: true }, tabs => {
    const tab = tabs && tabs[0];
    if (requestId !== statusRequestId) return;
    if (!isGamersClubUrl(tab?.url)) {
      statusNode.textContent = data.gcActive ? 'Aguardando abrir a Gamers Club' : 'Automação pausada';
      detailNode.textContent = data.gcActive
        ? 'Abra a Gamers Club nesta aba para iniciar o acompanhamento.'
        : 'Ative a extensão e abra a Gamers Club para começar.';
      return;
    }
    if (!data.gcActive) {
      statusNode.textContent = 'Automação pausada';
      detailNode.textContent = 'Ative para acompanhar o lobby nesta aba.';
      return;
    }
    chrome.tabs.sendMessage(tab.id, { type: 'GC_AUTO_READY_GET_PROGRESS' }, progress => {
      if (requestId !== statusRequestId) return;
      if (chrome.runtime.lastError || !progress) {
        statusNode.textContent = 'Aguardando encontrar partida';
        detailNode.textContent = 'Acompanhando o lobby da Gamers Club.';
        return;
      }
      statusNode.textContent = progress.status || 'Aguardando encontrar partida';
      detailNode.textContent = progress.detail || 'Acompanhando o lobby da Gamers Club.';
    });
  });
}

chrome.storage.local.get(DEFAULTS, data => {
  if (!data.gcActive && (data.gcAutoReady || data.gcAutoJoin)) {
    chrome.storage.local.set({ gcAutoReady: false, gcAutoJoin: false }, () => {
      chrome.storage.local.get(DEFAULTS, render);
    });
    return;
  }
  render(data);
});

for (const [key, input] of Object.entries(controls)) {
  input.addEventListener('change', () => {
    const anyFeatureEnabled = Object.entries(controls).some(([featureKey, control]) =>
      featureKey === key ? input.checked : control.checked
    );
    const nextActive = input.checked || anyFeatureEnabled;
    updateActivationDisplay(nextActive);
    chrome.storage.local.set({ [key]: input.checked, gcActive: nextActive }, () => {
      chrome.storage.local.get(DEFAULTS, render);
    });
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

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local') chrome.storage.local.get(DEFAULTS, render);
});

document.getElementById('clear-history').addEventListener('click', () => {
  chrome.storage.local.set({ gcHistory: [], gcLastEvent: null });
});

chrome.runtime.getManifest && (document.getElementById('version').textContent = `v${chrome.runtime.getManifest().version}`);
