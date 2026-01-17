// Background service worker
console.log('Floating Assistant Background Script Loaded');

function canRunOnUrl(url) {
  return typeof url === 'string' && (url.startsWith('http') || url.startsWith('file'));
}

function sendToggleWithRetry(tabId, attempt = 0) {
  chrome.tabs.sendMessage(tabId, { action: 'toggle_ui' }).catch((err) => {
    // 常见原因：页面刚刷新，content script 还没注入/还没 ready
    if (attempt < 10) {
      setTimeout(() => sendToggleWithRetry(tabId, attempt + 1), 300);
      return;
    }
    console.log('无法发送消息 (可能页面还未完成加载):', err);
  });
}

// 监听插件图标点击事件
chrome.action.onClicked.addListener((tab) => {
  // 排除 chrome:// 等特殊页面，防止报错
  if (!tab || !canRunOnUrl(tab.url)) return;

  // 刷新后立刻点击：tab 可能还在 loading，等到 complete 再发一次
  chrome.tabs.get(tab.id, (t) => {
    if (chrome.runtime.lastError) {
      sendToggleWithRetry(tab.id);
      return;
    }

    if (t && t.status === 'complete') {
      sendToggleWithRetry(tab.id);
      return;
    }

    const onUpdated = (updatedTabId, info) => {
      if (updatedTabId !== tab.id) return;
      if (info.status === 'complete') {
        chrome.tabs.onUpdated.removeListener(onUpdated);
        sendToggleWithRetry(tab.id);
      }
    };

    chrome.tabs.onUpdated.addListener(onUpdated);
    // 兜底：即使 onUpdated 没触发，也会重试
    sendToggleWithRetry(tab.id);
  });
});
