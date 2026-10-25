/* TeyTey AutoReady | execução local, limitada à Gamers Club. */
(() => {
  'use strict';

  const DEFAULTS = { gcActive: false, gcAutoReady: true, gcAutoJoin: false, gcDebug: false };
  const READY_SELECTOR = 'button[data-test="btn:ready"]';
  const JOIN_SELECTOR = 'button.EntryServerButton-sc-1ylcea4-4';
  const DEBOUNCE_MS = 180;
  const REARM_AFTER_ABSENT_MS = 2500;
  const state = { ...DEFAULTS };
  let scanTimer = 0;
  let readyConsumed = false;
  let readyMissingSince = 0;
  let joinConsumed = false;
  let joinMissingSince = 0;
  let lastUrl = location.href;
  let lastReported = '';

  const log = (message, details) => {
    if (state.gcDebug) console.debug('[TeyTey AutoReady]', message, details || '');
  };

  function saveEvent(event) {
    chrome.storage.local.get({ gcHistory: [] }, ({ gcHistory }) => {
      const history = [{ ...event, time: new Date().toISOString(), url: location.href }, ...gcHistory].slice(0, 50);
      chrome.storage.local.set({ gcHistory, gcLastEvent: history[0] });
    });
  }

  function report(status, detail = '') {
    const key = `${status}\n${detail}`;
    if (key === lastReported) return;
    lastReported = key;
    chrome.storage.local.set({ gcStatus: { status, detail, time: new Date().toISOString() } });
  }

  function isVisibleAndEnabled(button) {
    if (!button?.isConnected || button.disabled || button.getAttribute('aria-disabled') === 'true') return false;
    if (button.closest('[inert], [aria-hidden="true"], fieldset[disabled]')) return false;
    const style = getComputedStyle(button);
    if (style.display === 'none' || style.visibility === 'hidden' || style.pointerEvents === 'none') return false;
    const rect = button.getBoundingClientRect();
    if (rect.width < 4 || rect.height < 4 || rect.bottom <= 0 || rect.right <= 0 || rect.top >= innerHeight || rect.left >= innerWidth) return false;
    const x = Math.max(0, Math.min(innerWidth - 1, rect.left + rect.width / 2));
    const y = Math.max(0, Math.min(innerHeight - 1, rect.top + rect.height / 2));
    const top = document.elementFromPoint(x, y);
    return Boolean(top && (top === button || button.contains(top)));
  }

  function scan() {
    if (!document.body) return;
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      readyConsumed = false;
      readyMissingSince = 0;
      joinConsumed = false;
      joinMissingSince = 0;
      report(state.gcActive ? 'Aguardando partida' : 'Automação desativada');
      log('Navegação SPA detectada');
    }

    const ready = document.querySelector(READY_SELECTOR);
    if (!ready) {
      if (readyMissingSince === 0) readyMissingSince = Date.now();
      if (readyConsumed && Date.now() - readyMissingSince >= REARM_AFTER_ABSENT_MS) readyConsumed = false;
    } else {
      readyMissingSince = 0;
      if (!state.gcActive) {
        report('Ready detectado; automação desativada');
        return;
      }
      if (state.gcAutoReady && !readyConsumed) {
        if (!isVisibleAndEnabled(ready)) {
          report('Ready detectado, aguardando ficar disponível');
        } else {
          readyConsumed = true;
          try {
            ready.click();
            report('Confirmação enviada');
            saveEvent({ kind: 'ready', result: 'Clique enviado ao botão Ready' });
            log('Clique enviado ao seletor confirmado', READY_SELECTOR);
            return;
          } catch (error) {
            readyConsumed = false;
            report('Falha ao confirmar', String(error));
            saveEvent({ kind: 'error', result: 'Falha ao clicar em Ready' });
            log('Erro ao clicar', error);
          }
        }
      } else if (!state.gcAutoReady) {
        report('Ready detectado; Auto Ready desativado');
      }
    }

    const join = document.querySelector(JOIN_SELECTOR);
    if (!join) {
      if (joinMissingSince === 0) joinMissingSince = Date.now();
      if (joinConsumed && Date.now() - joinMissingSince >= REARM_AFTER_ABSENT_MS) joinConsumed = false;
      if (state.gcActive && !ready) report('Aguardando partida');
      return;
    }

    joinMissingSince = 0;
    const joinLabel = String(join.innerText || join.textContent || '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('pt-BR');
    if (!join.matches(JOIN_SELECTOR) || joinLabel !== 'entrar no servidor') {
      log('Elemento com classe de entrada não corresponde ao rótulo confirmado');
      return;
    }
    if (!state.gcActive) {
      report('Entrada disponível; automação desativada');
      return;
    }
    if (!state.gcAutoJoin) {
      report('Entrada disponível; Auto Join desativado');
      return;
    }
    if (joinConsumed) return;
    if (!isVisibleAndEnabled(join)) {
      report('Aguardando liberação da entrada', 'A extensão só age quando o botão real estiver visível e habilitado.');
      return;
    }

    joinConsumed = true;
    try {
      join.click();
      report('Tentando abrir CS2', 'Se o navegador não abrir o jogo, clique manualmente em “Entrar no servidor”.');
      saveEvent({ kind: 'join', result: 'Tentativa automática de entrada enviada' });
      log('Clique enviado ao botão real de entrada', JOIN_SELECTOR);
    } catch (error) {
      joinConsumed = false;
      report('Falha ao entrar na partida', 'Tente clicar manualmente no botão de entrada.');
      saveEvent({ kind: 'error', result: 'Falha ao clicar em Entrar no servidor' });
      log('Erro ao clicar para entrar', error);
    }
  }

  function scheduleScan() {
    if (scanTimer) return;
    scanTimer = setTimeout(() => {
      scanTimer = 0;
      try { scan(); } catch (error) { log('Falha na leitura da página', error); }
    }, DEBOUNCE_MS);
  }

  chrome.storage.local.get(DEFAULTS, settings => {
    Object.assign(state, settings);
    report(state.gcActive ? 'Aguardando partida' : 'Automação desativada');
    scheduleScan();
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    for (const key of Object.keys(DEFAULTS)) {
      if (changes[key]) state[key] = changes[key].newValue;
    }
    if (changes.gcActive?.newValue === false) report('Automação desativada');
    else if (changes.gcActive?.newValue === true) report('Aguardando partida');
    scheduleScan();
  });

  const observer = new MutationObserver(scheduleScan);
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['disabled', 'aria-disabled', 'aria-hidden', 'class', 'style']
  });
  // A checagem espaçada cobre mudanças de rota em SPAs sem mutação observável.
  setInterval(scheduleScan, 2000);

})();
