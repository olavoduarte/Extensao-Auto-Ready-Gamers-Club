'use strict';

const DEFAULTS = {
  gcActive: false,
  gcAutoReady: true,
  gcAutoJoin: false,
  gcDebug: false,
  gcStatus: { status: 'Aguardando partida', detail: '' },
  gcHistory: []
};
const controls = {
  gcActive: document.getElementById('active'),
  gcAutoReady: document.getElementById('ready'),
  gcAutoJoin: document.getElementById('join')
};
const statusNode = document.getElementById('status');
const detailNode = document.getElementById('status-detail');
const historyNode = document.getElementById('history');
const powerIndicator = document.getElementById('power-indicator');

function formatTime(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function render(data) {
  Object.entries(controls).forEach(([key, input]) => { input.checked = Boolean(data[key]); });
  powerIndicator.classList.toggle('on', Boolean(data.gcActive));
  powerIndicator.setAttribute('aria-label', data.gcActive ? 'Automação ativada' : 'Automação pausada');

  const current = data.gcStatus || DEFAULTS.gcStatus;
  statusNode.textContent = data.gcActive ? current.status : 'Automação pausada';
  detailNode.textContent = data.gcActive
    ? (current.detail || (data.gcAutoJoin ? 'Auto Join aguarda o botão real de entrada ficar liberado.' : 'A extensão só monitora esta aba da Gamers Club.'))
    : 'Ative para monitorar a página atual da Gamers Club.';

  const entries = Array.isArray(data.gcHistory) ? data.gcHistory.slice(0, 6) : [];
  historyNode.replaceChildren();
  if (!entries.length) {
    const empty = document.createElement('li');
    empty.className = 'empty';
    empty.textContent = 'Nenhuma ação registrada ainda.';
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

chrome.storage.local.get(DEFAULTS, render);

for (const [key, input] of Object.entries(controls)) {
  input.addEventListener('change', () => chrome.storage.local.set({ [key]: input.checked }));
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local') chrome.storage.local.get(DEFAULTS, render);
});

document.getElementById('clear-history').addEventListener('click', () => {
  chrome.storage.local.set({ gcHistory: [], gcLastEvent: null });
});

chrome.runtime.getManifest && (document.getElementById('version').textContent = `v${chrome.runtime.getManifest().version}`);
