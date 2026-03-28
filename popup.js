// popup.js - 弹窗交互逻辑

document.addEventListener('DOMContentLoaded', () => {
  const toggleSwitch = document.getElementById('toggleSwitch');
  const uploadArea = document.getElementById('uploadArea');
  const fileInput = document.getElementById('fileInput');
  const uploadPlaceholder = document.getElementById('uploadPlaceholder');
  const previewContainer = document.getElementById('previewContainer');
  const previewImg = document.getElementById('previewImg');
  const removeBtn = document.getElementById('removeBtn');
  const statusBar = document.getElementById('statusBar');
  const statusText = document.getElementById('statusText');
  const refreshNotice = document.getElementById('refreshNotice');

  // 从 storage 加载状态
  chrome.storage.local.get(['virtualCameraEnabled', 'virtualImageDataUrl'], (data) => {
    if (data.virtualImageDataUrl) {
      showPreview(data.virtualImageDataUrl);
    }
    if (data.virtualCameraEnabled) {
      toggleSwitch.checked = true;
    }
    updateStatus();
  });

  // 点击上传区域
  uploadArea.addEventListener('click', (e) => {
    if (e.target === removeBtn || e.target.closest('#removeBtn')) return;
    fileInput.click();
  });

  // 文件选择
  fileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;

    // 检查文件大小（最大 5MB）
    if (file.size > 5 * 1024 * 1024) {
      alert('图片文件过大，请选择小于 5MB 的图片');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const imageDataUrl = event.target.result;

      // 压缩图片以适应 storage 限制
      compressImage(imageDataUrl, 1280, 0.85, (compressedDataUrl) => {
        // 保存到 storage
        chrome.storage.local.set({ virtualImageDataUrl: compressedDataUrl }, () => {
          showPreview(compressedDataUrl);
          broadcastUpdate();
          updateStatus();
          showRefreshNotice();
        });
      });
    };
    reader.readAsDataURL(file);
  });

  // 移除图片
  removeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    chrome.storage.local.set({
      virtualImageDataUrl: null,
      virtualCameraEnabled: false
    }, () => {
      hidePreview();
      toggleSwitch.checked = false;
      broadcastUpdate();
      updateStatus();
      showRefreshNotice();
    });
  });

  // 开关切换
  toggleSwitch.addEventListener('change', () => {
    const enabled = toggleSwitch.checked;

    // 检查是否有图片
    chrome.storage.local.get(['virtualImageDataUrl'], (data) => {
      if (enabled && !data.virtualImageDataUrl) {
        alert('请先上传一张照片');
        toggleSwitch.checked = false;
        return;
      }

      chrome.storage.local.set({ virtualCameraEnabled: enabled }, () => {
        broadcastUpdate();
        updateStatus();
        showRefreshNotice();
      });
    });
  });

  // 显示预览
  function showPreview(dataUrl) {
    previewImg.src = dataUrl;
    previewContainer.classList.add('show');
    uploadPlaceholder.style.display = 'none';
    uploadArea.classList.add('has-image');
  }

  // 隐藏预览
  function hidePreview() {
    previewContainer.classList.remove('show');
    uploadPlaceholder.style.display = '';
    uploadArea.classList.remove('has-image');
    previewImg.src = '';
  }

  // 更新状态栏
  function updateStatus() {
    chrome.storage.local.get(['virtualCameraEnabled', 'virtualImageDataUrl'], (data) => {
      if (data.virtualCameraEnabled && data.virtualImageDataUrl) {
        statusBar.className = 'status-bar active';
        statusText.textContent = '虚拟摄像头已启用';
      } else if (data.virtualImageDataUrl) {
        statusBar.className = 'status-bar inactive';
        statusText.textContent = '图片已就绪 - 请打开开关启用';
      } else {
        statusBar.className = 'status-bar inactive';
        statusText.textContent = '未启用 - 请上传图片并开启';
      }
    });
  }

  // 显示刷新提示
  function showRefreshNotice() {
    refreshNotice.classList.add('show');
    setTimeout(() => {
      refreshNotice.classList.remove('show');
    }, 5000);
  }

  // 广播更新到所有标签页
  function broadcastUpdate() {
    chrome.storage.local.get(['virtualCameraEnabled', 'virtualImageDataUrl'], (data) => {
      const message = {
        source: 'virtual-camera-extension',
        target: 'broadcast',
        type: 'SET_IMAGE',
        payload: {
          imageDataUrl: data.virtualImageDataUrl,
          enabled: data.virtualCameraEnabled || false
        }
      };

      // 通过 background 广播
      chrome.runtime.sendMessage(message).catch(() => {});

      // 也直接发送到当前活跃标签页
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0]) {
          chrome.tabs.sendMessage(tabs[0].id, {
            source: 'virtual-camera-extension',
            type: 'SET_IMAGE',
            payload: {
              imageDataUrl: data.virtualImageDataUrl,
              enabled: data.virtualCameraEnabled || false
            }
          }).catch(() => {});
        }
      });
    });
  }

  // 压缩图片
  function compressImage(dataUrl, maxSize, quality, callback) {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;

      // 缩放
      if (width > maxSize || height > maxSize) {
        if (width > height) {
          height = (height / width) * maxSize;
          width = maxSize;
        } else {
          width = (width / height) * maxSize;
          height = maxSize;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);

      callback(canvas.toDataURL('image/jpeg', quality));
    };
    img.src = dataUrl;
  }
});
