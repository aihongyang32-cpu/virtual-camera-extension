// inject.js - 注入到页面主世界（MAIN world）
// 拦截 navigator.mediaDevices.getUserMedia，将静态图片转为视频流

(function () {
  'use strict';

  // 保存原始的 getUserMedia
  const originalGetUserMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);

  // 虚拟摄像头状态
  let virtualCameraEnabled = false;
  let virtualImageDataUrl = null;

  // 监听来自 content script 的消息
  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    if (!event.data || event.data.source !== 'virtual-camera-extension') return;

    const { type, payload } = event.data;

    switch (type) {
      case 'SET_IMAGE':
        virtualImageDataUrl = payload.imageDataUrl;
        virtualCameraEnabled = payload.enabled;
        console.log('[虚拟摄像头] 图片已设置, 启用状态:', virtualCameraEnabled);
        break;
      case 'SET_ENABLED':
        virtualCameraEnabled = payload.enabled;
        console.log('[虚拟摄像头] 启用状态:', virtualCameraEnabled);
        break;
    }
  });

  /**
   * 将静态图片转为 MediaStream（视频流）
   * 通过 canvas 不断绘制图片帧来模拟摄像头
   */
  function createStreamFromImage(imageDataUrl, constraints) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';

      img.onload = () => {
        // 从 constraints 获取期望的分辨率，默认 640x480
        let width = 640;
        let height = 480;

        if (constraints && constraints.video && typeof constraints.video === 'object') {
          const vc = constraints.video;
          if (vc.width) {
            width = vc.width.ideal || vc.width.exact || vc.width.max || vc.width;
          }
          if (vc.height) {
            height = vc.height.ideal || vc.height.exact || vc.height.max || vc.height;
          }
        }

        // 保持图片宽高比
        const imgRatio = img.width / img.height;
        const targetRatio = width / height;

        let drawWidth, drawHeight, offsetX, offsetY;

        if (imgRatio > targetRatio) {
          // 图片更宽，以高度为基准
          drawHeight = height;
          drawWidth = height * imgRatio;
          offsetX = -(drawWidth - width) / 2;
          offsetY = 0;
        } else {
          // 图片更高，以宽度为基准
          drawWidth = width;
          drawHeight = width / imgRatio;
          offsetX = 0;
          offsetY = -(drawHeight - height) / 2;
        }

        // 创建 canvas
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');

        // 持续绘制帧（模拟视频流）
        function drawFrame() {
          ctx.drawImage(img, offsetX, offsetY, drawWidth, drawHeight);
        }

        // 先画一帧
        drawFrame();

        // 每秒30帧持续刷新
        const intervalId = setInterval(drawFrame, 1000 / 30);

        // 从 canvas 捕获视频流
        const fps = constraints?.video?.frameRate?.ideal ||
                    constraints?.video?.frameRate?.exact ||
                    constraints?.video?.frameRate || 30;
        const stream = canvas.captureStream(fps);

        // 让 stream 可以被停止时清理定时器
        const originalStop = stream.getTracks()[0].stop.bind(stream.getTracks()[0]);
        stream.getTracks()[0].stop = function () {
          clearInterval(intervalId);
          originalStop();
        };

        console.log('[虚拟摄像头] 视频流已创建:', width, 'x', height, '@', fps, 'fps');
        resolve(stream);
      };

      img.onerror = () => {
        reject(new Error('[虚拟摄像头] 图片加载失败'));
      };

      img.src = imageDataUrl;
    });
  }

  // 覆盖 getUserMedia
  navigator.mediaDevices.getUserMedia = async function (constraints) {
    // 只拦截视频请求，音频请求不管
    const requestsVideo = constraints && constraints.video;

    if (requestsVideo && virtualCameraEnabled && virtualImageDataUrl) {
      console.log('[虚拟摄像头] 拦截 getUserMedia 请求，使用静态图片');

      try {
        const videoStream = await createStreamFromImage(virtualImageDataUrl, constraints);

        // 如果同时请求了音频，获取真实音频流并合并
        if (constraints.audio) {
          try {
            const audioStream = await originalGetUserMedia({ audio: constraints.audio });
            const audioTracks = audioStream.getAudioTracks();
            audioTracks.forEach(track => videoStream.addTrack(track));
          } catch (e) {
            console.warn('[虚拟摄像头] 无法获取音频流:', e);
          }
        }

        return videoStream;
      } catch (err) {
        console.error('[虚拟摄像头] 创建虚拟视频流失败，回退到真实摄像头:', err);
        return originalGetUserMedia(constraints);
      }
    }

    // 未启用虚拟摄像头时，使用原始方法
    return originalGetUserMedia(constraints);
  };

  // 同时覆盖旧版 API (兼容性)
  if (navigator.getUserMedia) {
    const originalGetUserMediaLegacy = navigator.getUserMedia.bind(navigator);
    navigator.getUserMedia = function (constraints, successCb, errorCb) {
      navigator.mediaDevices.getUserMedia(constraints)
        .then(successCb)
        .catch(errorCb);
    };
  }

  console.log('[虚拟摄像头] 扩展已注入页面');
})();
