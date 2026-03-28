// background.js - Service Worker
// 管理扩展状态

chrome.runtime.onInstalled.addListener(() => {
  // 初始化默认状态
  chrome.storage.local.set({
    virtualCameraEnabled: false,
    virtualImageDataUrl: null
  });
  console.log('[虚拟摄像头] 扩展已安装');
});

// 监听来自 popup 的消息，转发到所有活跃的标签页
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.source !== 'virtual-camera-extension') return;

  if (message.target === 'broadcast') {
    // 广播到所有标签页
    chrome.tabs.query({}, (tabs) => {
      tabs.forEach(tab => {
        chrome.tabs.sendMessage(tab.id, message).catch(() => {
          // 某些标签页可能没有 content script，忽略错误
        });
      });
    });
    sendResponse({ success: true });
  }

  return true; // 保持消息通道开放
});
