/* TeyTey AutoReady | monitora apenas a aba ativa da Gamers Club. */
(() => {
  'use strict';

  const BUILD_TAG = '1.2.0-live-status-i';
  const INSTANCE_KEY = '__TEYTEY_AUTOREADY_CONTENT__';
  const existingInstance = globalThis[INSTANCE_KEY];
  if (existingInstance?.build === BUILD_TAG) {
    existingInstance.refresh?.();
    return;
  }
  const instance = { build: BUILD_TAG, refresh: null };
  globalThis[INSTANCE_KEY] = instance;

  const DEFAULTS = {
    gcActive: false, gcAutoReady: false, gcAutoJoin: false, gcDebug: false,
    gcCycle: null, gcHistory: [], gcStatus: { status: 'Aguardando acessar a Gamers Club', tone: 'neutral', detail: '' }
  };
  const READY_SELECTOR = 'button[data-test="btn:ready"]';
  const JOIN_SELECTOR = 'button.EntryServerButton-sc-1ylcea4-4';
  const MAP_SELECTOR = '[data-test^="div:mapCard:"]';
  const DEBOUNCE_MS = 180;
  const state = { ...DEFAULTS };
  let cycle = null;
  let currentProgress = { ...DEFAULTS.gcStatus };
  let scanTimer = 0;
  let isActiveTab = false;
  let lastReported = '';
  let lastCycleWrite = '';
  let writes = Promise.resolve();
  let lastPathname = location.pathname;

  const log = (message, details) => { if (state.gcDebug) console.debug('[TeyTey AutoReady]', message, details || ''); };
  const isMatchPage = () => /(?:^|\/)match(?:\/|$)/i.test(location.pathname);
  const isLobbyPath = pathname => /(?:^|\/)lobby(?:\/|$)/i.test(pathname || '');
  const isLobbyPage = () => isLobbyPath(location.pathname);
  const readLobbyName = () => (document.querySelector('.MyRoomHeader__title')?.textContent || '')
    .replace(/\s+/g, ' ').trim().slice(0, 80);
  const makeId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

  function queueStorageWrite(payload, event) {
    writes = writes.then(() => new Promise(resolve => {
      chrome.storage.local.get({ gcHistory: [] }, ({ gcHistory = [] }) => {
        let history = Array.isArray(gcHistory) ? gcHistory : [];
        if (event && !history.some(item => item.eventId === event.eventId)) history = [event, ...history].slice(0, 100);
        chrome.storage.local.set({ ...payload, ...(event ? { gcHistory: history, gcLastEvent: event } : {}) }, resolve);
      });
    }));
    return writes;
  }

  function setStatus(status, detail = '', tone = 'progress', eventLabel = '') {
    const key = `${status}\n${detail}\n${tone}`;
    const changed = key !== lastReported;
    const progress = { status, detail, tone, time: changed ? new Date().toISOString() : (currentProgress.time || new Date().toISOString()) };
    lastReported = key;
    currentProgress = progress;
    let nextCycle = cycle;
    let event = null;
    if (cycle) {
      const events = { ...(cycle.events || {}) };
      const activityKey = eventLabel && !events[eventLabel]
        ? eventLabel
        : (changed ? `status:${progress.time}` : '');
      if (activityKey && !events[activityKey]) {
        events[activityKey] = true;
        event = {
          eventId: `${cycle.id}:${activityKey}`, cycleId: cycle.id,
          kind: activityKey === eventLabel ? 'milestone' : 'status',
          result: activityKey === eventLabel ? eventLabel : status,
          detail, time: new Date().toISOString()
        };
      }
      nextCycle = { ...cycle, events, status: progress, updatedAt: changed || event ? progress.time : cycle.updatedAt };
      const serialized = JSON.stringify(nextCycle);
      if (!changed && !event && serialized === lastCycleWrite) return;
      cycle = nextCycle;
      lastCycleWrite = serialized;
    } else if (!changed && !eventLabel) {
      return;
    }
    queueStorageWrite({ gcStatus: progress, ...(nextCycle ? { gcCycle: nextCycle } : {}) }, event);
    log(status, detail);
  }

  function ensureCycle() {
    if (cycle) return cycle;
    const now = new Date().toISOString();
    cycle = {
      id: makeId(), stage: 'monitoring', startedAt: now, updatedAt: now,
      lobbyName: '',
      readyClicked: false, readyConfirmed: false, vetoIdentified: false,
      adIdentified: false, entryAvailable: false, entryClicked: false,
      entryConfirmed: false, completed: false, awaitingManualFinish: false, events: {}
    };
    setStatus('Gamers Club detectada', 'Gamers Club detectada. Iniciando monitoramento.', 'progress', 'Gamers Club detectada');
    return cycle;
  }

  function confirmEntryAutomatically(eventLabel = 'Partida confirmada') {
    if (!cycle || cycle.completed) return;
    cycle = {
      ...cycle, entryAvailable: true, entryClicked: true, entryConfirmed: true,
      completed: true, awaitingManualFinish: true, stage: 'completed'
    };
    setStatus('Partida confirmada', 'Quando terminar de jogar, clique em “Finalizei a partida” para iniciar outro ciclo.', 'success', eventLabel);
  }

  function visible(element) {
    if (!element?.isConnected || element.disabled || element.getAttribute?.('aria-disabled') === 'true') return false;
    if (element.closest?.('[inert], [aria-hidden="true"], fieldset[disabled]')) return false;
    const style = getComputedStyle(element);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0' || style.pointerEvents === 'none') return false;
    const rect = element.getBoundingClientRect();
    if (rect.width < 4 || rect.height < 4 || rect.bottom <= 0 || rect.right <= 0 || rect.top >= innerHeight || rect.left >= innerWidth) return false;
    const top = document.elementFromPoint(
      Math.max(0, Math.min(innerWidth - 1, rect.left + rect.width / 2)),
      Math.max(0, Math.min(innerHeight - 1, rect.top + rect.height / 2))
    );
    return !top || top === element || element.contains?.(top) || top.contains?.(element);
  }

  function visibleAll(selector) {
    return [...document.querySelectorAll(selector)].filter(visible);
  }

  function rendered(element) {
    if (!element?.isConnected) return false;
    const style = getComputedStyle(element);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
    const rect = element.getBoundingClientRect();
    return rect.width >= 4 && rect.height >= 4 && rect.bottom > 0 && rect.right > 0 && rect.top < innerHeight && rect.left < innerWidth;
  }

  function renderedAll(selector) {
    return [...document.querySelectorAll(selector)].filter(rendered);
  }

  function reportLobby() {
    const lobbyPlayers = document.querySelectorAll('.player .LobbyPlayerHorizontal');
    // Current Gamers Club lobby markup uses a room header and a MyRoomPlayers
    // roster; LobbyPlayerHorizontal is absent in this layout.
    const roomHeader = document.querySelector('.MyRoomHeader__title');
    const roomRoster = document.querySelector('.MyRoomPlayers');
    const lobbyKnown = isLobbyPage() && (lobbyPlayers.length > 0 || Boolean(roomHeader && roomRoster));
    if (lobbyKnown) {
      if (cycle.vetoIdentified || cycle.readyClicked || cycle.entryAvailable || cycle.entryClicked) return;
      const lobbyName = readLobbyName();
      const detectedName = lobbyName || cycle.lobbyName || '';
      if (!cycle.lobbyIdentified) {
        cycle = { ...cycle, lobbyIdentified: true, stage: 'lobby', lobbyName: detectedName };
        const detail = detectedName
          ? `Lobby “${detectedName}” identificado. Aguardando o início de uma partida.`
          : 'Lobby 5x5 detectado. Aguardando o início de uma partida.';
        setStatus('Lobby identificado', detail, 'progress', 'Lobby identificado');
      } else {
        cycle = { ...cycle, stage: 'waiting_match', lobbyName: detectedName };
        const detail = detectedName
          ? `No lobby “${detectedName}”, aguardando um desafio.`
          : 'Lobby 5x5 identificado. Aguardando um desafio.';
        setStatus('Aguardando encontrar partida', detail, 'progress');
      }
      return;
    }
    if (cycle.stage === 'monitoring' || cycle.stage === 'lobby' || cycle.stage === 'waiting_match') {
      cycle = { ...cycle, stage: 'waiting_lobby', lobbyName: '' };
      setStatus('Aguardando entrar em um lobby', 'Gamers Club detectada. Entre em um lobby 5x5 para iniciar o acompanhamento.', 'progress');
    }
  }

  function scanMatchPage() {
    const ready = document.querySelector(READY_SELECTOR);
    const join = document.querySelector(JOIN_SELECTOR);
    const visibleMaps = renderedAll(MAP_SELECTOR);
    const adVideo = isMatchPage() && renderedAll('video').find(video =>
      video.closest?.('[class*="Player-"]') || video.closest?.('[data-test*="ad"]')
    );
    const adNotice = isMatchPage() && renderedAll('.Informations-sjlq9j-1').find(info => {
      const title = info.querySelector('.Title-sjlq9j-2')?.textContent || '';
      return /servidor e o chat serão liberados após o anúncio/i.test(title);
    });
    const adTimerText = adNotice?.querySelector('.Timer-sjlq9j-3')?.textContent?.trim() || '';
    const adTimer = /^(\d{1,2}):(\d{2})$/.exec(adTimerText);
    const adTimerFinished = Boolean(adTimer && Number(adTimer[1]) === 0 && Number(adTimer[2]) === 0);
    const adIsActive = Boolean((adNotice && !adTimerFinished) || (adVideo && !adVideo.ended));
    const validJoin = join && String(join.innerText || join.textContent || '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('pt-BR') === 'entrar no servidor';

    // A tela de veto é uma evidência mais forte que um botão antigo de Join/Ready no DOM.
    if (isMatchPage() && visibleMaps.length) {
      const firstVeto = !cycle.vetoIdentified;
      cycle = { ...cycle, vetoIdentified: true, readyConfirmed: true, stage: 'map_veto' };
      setStatus('Aguardando escolha do mapa', 'A interface de veto foi identificada. A Gamers Club está conduzindo a seleção.', 'progress', firstVeto ? 'Partida confirmada — seleção de mapas iniciada' : '');
      return;
    }

    // O anúncio tem prioridade sobre botões Ready antigos que ainda possam estar no DOM.
    if (adIsActive) {
      const firstAd = !cycle.adIdentified;
      cycle = { ...cycle, adIdentified: true, stage: 'advertisement' };
      const detail = adNotice
        ? `O servidor e o chat serão liberados após o anúncio. Tempo restante: ${adTimerText || 'aguardando'}.`
        : 'Aguarde o anúncio terminar. A extensão não interfere na reprodução.';
      setStatus('Aguardando conclusão do anúncio', detail, 'progress', firstAd ? 'Tela de anúncio identificada' : '');
      return;
    }

    // Recupera ciclos antigos com clique já registrado e encerra automaticamente os novos.
    if (cycle.entryClicked && !cycle.completed) {
      confirmEntryAutomatically('Entrada no servidor confirmada automaticamente');
      return;
    }

    if (validJoin && visible(join)) {
      if (!cycle.entryAvailable) {
        cycle = { ...cycle, entryAvailable: true, stage: 'entry_available' };
        setStatus('Entrada liberada', 'O botão de entrada no servidor está disponível.', 'progress', 'Entrada no servidor liberada');
      }
      if (state.gcActive && state.gcAutoJoin && !cycle.entryClicked && visible(join)) {
        cycle = { ...cycle, entryClicked: true, stage: 'entry_attempted' };
        try {
          join.click();
          confirmEntryAutomatically('Auto Join acionado — partida confirmada');
        } catch (error) {
          cycle = { ...cycle, entryClicked: false, stage: 'entry_error' };
          setStatus('Falha ao entrar na partida', 'Não foi possível acionar o botão. Tente entrar manualmente.', 'error', 'Falha no Auto Join');
          log('Falha ao clicar no botão de entrada', error);
        }
        return;
      }
      if (!state.gcAutoJoin) {
        setStatus('Aguardando liberação da entrada', 'Entrada disponível. Ative o Auto Join ou entre pelo botão da página.', 'progress');
      }
      return;
    }

    // Depois de detectar um anúncio, mantém o fluxo na etapa de entrada até a página liberar o botão.
    if (cycle.adIdentified && !cycle.entryClicked) {
      cycle = { ...cycle, stage: 'waiting_entry' };
      setStatus('Aguardando liberação da entrada', 'Anúncio encerrado. Aguardando a página liberar o botão de entrada no servidor.', 'progress', 'Anúncio encerrado — aguardando liberação da entrada');
      return;
    }

    if (cycle.entryAvailable && !cycle.entryClicked && !cycle.entryConfirmed) {
      confirmEntryAutomatically('Botão de entrada acionado — partida confirmada');
      return;
    }

    if (!cycle.vetoIdentified && ready && visible(ready)) {
      const freshReady = !cycle.readyClicked;
      const shouldClickReady = state.gcActive && state.gcAutoReady && !cycle.readyClicked && !ready.disabled;
      cycle = { ...cycle, stage: 'confirming', readyClicked: cycle.readyClicked || Boolean(state.gcActive && state.gcAutoReady && !ready.disabled) };
      if (shouldClickReady && visible(ready)) {
        try {
          ready.click();
          setStatus('Confirmando partida', 'Ready acionado. Aguardando a tela de veto para reconhecer a confirmação.', 'progress', freshReady ? 'Ready acionado' : '');
        } catch (error) {
          cycle = { ...cycle, readyClicked: false, stage: 'ready_error' };
          setStatus('Falha ao confirmar a partida', 'Não foi possível acionar o Ready. Verifique a página da Gamers Club.', 'error', 'Falha ao confirmar Ready');
          log('Falha ao clicar Ready', error);
        }
      } else {
        const autoReadyAvailable = state.gcActive && state.gcAutoReady;
        setStatus('Confirmando partida', autoReadyAvailable ? 'Aguardando a confirmação ser processada pela Gamers Club.' : 'Partida encontrada. Confirme o Ready na página ou ative o Auto Ready.', 'progress', freshReady ? 'Partida encontrada' : '');
      }
      return;
    }

    if (cycle.vetoIdentified) {
      cycle = { ...cycle, stage: 'waiting_entry' };
      setStatus('Aguardando liberação da entrada', 'Veto encerrado. Aguardando a página liberar a entrada no servidor.', 'progress');
    } else if (cycle.stage === 'monitoring' || cycle.stage === 'lobby' || cycle.stage === 'waiting_lobby') {
      cycle = { ...cycle, stage: 'waiting_match' };
      setStatus('Aguardando encontrar partida', 'Lobby 5x5 identificado. Aguardando um desafio.', 'progress');
    } else if (cycle.readyClicked) {
      setStatus('Confirmando partida', 'Aguardando a confirmação da Gamers Club.', 'progress');
    } else {
      setStatus('Aguardando encontrar partida', 'Monitorando a página da partida.', 'progress');
    }
  }

  function scan() {
    if (!document.body || !isActiveTab) return;
    ensureCycle();
    const pathname = location.pathname;
    if (pathname !== lastPathname) {
      if (isLobbyPath(lastPathname) && isMatchPage()) {
        setStatus(currentProgress.status, currentProgress.detail, currentProgress.tone, 'Saiu do lobby — partida iniciada');
      } else if (isLobbyPath(lastPathname) && !isLobbyPage() && !cycle.readyClicked && !cycle.vetoIdentified && !cycle.entryClicked) {
        setStatus('Aguardando entrar em um lobby', 'A navegação saiu do lobby. Entre em outro lobby 5x5 para continuar.', 'progress', 'Saiu do lobby antes da partida');
      } else if (/(?:^|\/)match(?:\/|$)/i.test(lastPathname) && !isMatchPage()) {
        setStatus(currentProgress.status, currentProgress.detail, currentProgress.tone, 'Saiu da página da partida');
      }
      lastPathname = pathname;
    }
    if (cycle?.completed) {
      setStatus('Partida confirmada', 'Quando terminar de jogar, clique em “Finalizei a partida” para iniciar outro ciclo.', 'success');
      return;
    }
    if (isMatchPage()) scanMatchPage();
    else reportLobby();
  }

  function scheduleScan() {
    if (scanTimer) return;
    scanTimer = setTimeout(() => {
      scanTimer = 0;
      try { scan(); } catch (error) {
        log('Falha na leitura da página', error);
        setStatus('Erro no monitoramento', 'Ocorreu uma falha ao ler o estado da página.', 'error', 'Falha no monitoramento');
      }
    }, DEBOUNCE_MS);
  }

  instance.refresh = () => {
    isActiveTab = true;
    scheduleScan();
  };
  instance.readProgress = () => {
    isActiveTab = true;
    scan();
    return { ...currentProgress, cycle, active: state.gcActive, buildTag: BUILD_TAG };
  };

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === 'GC_AUTO_READY_GET_PROGRESS') {
      isActiveTab = true;
      scan();
      sendResponse({ ...currentProgress, cycle, active: state.gcActive });
      return;
    }
    if (message?.type === 'GC_AUTO_READY_TAB_ACTIVITY') {
      isActiveTab = Boolean(message.active);
      if (isActiveTab) scheduleScan();
    }
  });

  document.addEventListener('click', event => {
    if (!isActiveTab || cycle?.completed || !event.isTrusted) return;
    const button = event.target?.closest?.(JOIN_SELECTOR);
    if (!button || String(button.innerText || button.textContent || '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('pt-BR') !== 'entrar no servidor') return;
    ensureCycle();
    if (cycle.completed) return;
    confirmEntryAutomatically('Botão Entrar no servidor acionado — partida confirmada');
  }, true);

  chrome.runtime.sendMessage({ type: 'GC_AUTO_READY_IS_ACTIVE_TAB' }, response => {
    isActiveTab = response ? Boolean(response.active) : true;
    scheduleScan();
  });

  chrome.storage.local.get(DEFAULTS, settings => {
    Object.assign(state, settings);
    cycle = settings.gcCycle || null;
    lastCycleWrite = cycle ? JSON.stringify(cycle) : '';
    if (settings.gcStatus) {
      currentProgress = settings.gcStatus;
      lastReported = `${settings.gcStatus.status}\n${settings.gcStatus.detail || ''}\n${settings.gcStatus.tone || 'progress'}`;
    }
    scheduleScan();
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    for (const key of Object.keys(DEFAULTS)) if (changes[key]) state[key] = changes[key].newValue;
    if (changes.gcCycle) {
      cycle = changes.gcCycle.newValue;
      lastCycleWrite = cycle ? JSON.stringify(cycle) : '';
    }
    if (changes.gcStatus) currentProgress = changes.gcStatus.newValue;
    scheduleScan();
  });

  const observer = new MutationObserver(scheduleScan);
  observer.observe(document.documentElement, {
    childList: true, subtree: true, attributes: true,
    attributeFilter: ['disabled', 'aria-disabled', 'aria-hidden', 'class', 'style']
  });
  setInterval(scheduleScan, 1800);
})();
