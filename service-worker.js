'use strict';

function broadcastActiveTab() {
  chrome.tabs.query({ active: true, lastFocusedWindow: true }, activeTabs => {
    const activeId = activeTabs?.[0]?.id;
    chrome.tabs.query({}, tabs => {
      for (const tab of tabs) {
        if (tab.id == null) continue;
        chrome.tabs.sendMessage(tab.id, {
          type: 'GC_AUTO_READY_TAB_ACTIVITY',
          active: tab.id === activeId
        }, () => void chrome.runtime.lastError);
      }
    });
  });
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type !== 'GC_AUTO_READY_IS_ACTIVE_TAB') return;
  chrome.tabs.query({ active: true, lastFocusedWindow: true }, tabs => {
    sendResponse({ active: sender.tab?.id != null && sender.tab.id === tabs?.[0]?.id });
  });
  return true;
});

chrome.tabs.onActivated.addListener(broadcastActiveTab);
chrome.windows.onFocusChanged.addListener(windowId => {
  if (windowId !== chrome.windows.WINDOW_ID_NONE) broadcastActiveTab();
});
