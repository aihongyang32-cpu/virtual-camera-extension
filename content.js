// content.js - 内容脚本
// 负责将 inject.js 注入页面主世界，并作为 popup 和 inject.js 之间的通信桥梁

(function () {
  'use strict';

  // 将 inject.js 注入到页面主世界（MAIN world），这样才能拦截 getUserMedia
  const script = document.createElement('script');
  script.src = chrome.runtime.getURL('inject.js');
  script.onload = function () {
    this.remove(); // 注入后移除 script 标签
  };
  (document.head || document.documentElement).appendChild(script);

  // 页面加载时，从 storage 读取状态并发送给 inject.js
  chrome.storage.local.get(['virtualCameraEnabled', 'virtualImageDataUrl'], (data) => {
    if (data.virtualImageDataUrl) {
      // 延迟发送，确保 inject.js 已经加载
      setTimeout(() => {
        window.postMessage({
          source: 'virtual-camera-extension',
          type: 'SET_IMAGE',
          payload: {
            imageDataUrl: data.virtualImageDataUrl,
            enabled: data.virtualCameraEnabled || false
          }
        }, '*');
      }, 100);
    }
  });

  // 监听来自 popup/background 的消息
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.source !== 'virtual-camera-extension') return;

    // 转发消息到页面主世界的 inject.js
    window.postMessage({
      source: 'virtual-camera-extension',
      type: message.type,
      payload: message.payload
    }, '*');

    sendResponse({ success: true });
  });
})();
