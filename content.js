(async function () {
  // Настройки таймингов (мс) (Да ну ёбанный тайминг блять!)
  const HOLD_TIME = 500; // Держать жест
  const COOLDOWN = 1500; // Пауза после листания

  // Создаем компактную херь в углу экрана
  const box = document.createElement("div");
  box.style.cssText = `
    position: fixed; bottom: 16px; right: 16px; z-index: 999999;
    width: 140px; background: rgba(18, 18, 18, 0.85); color: #fff;
    border-radius: 10px; padding: 6px; font-family: sans-serif;
    font-size: 11px; text-align: center; box-shadow: 0 4px 12px rgba(0,0,0,0.5);
    backdrop-filter: blur(4px); pointer-events: none;
  `;

  const video = document.createElement("video");
  video.autoplay = true;
  video.playsInline = true;
  video.style.cssText = "width: 100%; border-radius: 6px; transform: scaleX(-1); display: block;";

  const barBg = document.createElement("div");
  barBg.style.cssText = "width: 100%; height: 5px; background: #333; border-radius: 3px; margin-top: 5px; overflow: hidden;";
  const barFill = document.createElement("div");
  barFill.style.cssText = "width: 0%; height: 100%; background: #fe2c55; transition: width 0.05s linear;";
  barBg.appendChild(barFill);

  const statusText = document.createElement("div");
  statusText.style.cssText = "margin-top: 4px; color: #ccc;";
  statusText.innerText = "Загрузка ИИ...";

  box.append(video, barBg, statusText);
  document.body.appendChild(box);

  // Эмуляция нажатия стрелочки на клавиатурн
  function triggerArrowKey(isNext) {
    const key = isNext ? "ArrowDown" : "ArrowUp";
    const keyCode = isNext ? 40 : 38;
    const target = document.activeElement || document.body;

    ["keydown", "keyup"].forEach((eventType) => {
      target.dispatchEvent(
        new KeyboardEvent(eventType, {
          key: key,
          code: key,
          keyCode: keyCode,
          which: keyCode,
          bubbles: true,
          cancelable: true,
          view: window
        })
      );
    });
  }

  try {
    const visionLib = window.Vision || window.vision || window;
    const { HandLandmarker, FilesetResolver } = visionLib;

    // Берем пути к локальным файлам внутри этогои расширения
    const wasmUrl = chrome.runtime.getURL("wasm");
    const modelUrl = chrome.runtime.getURL("hand_landmarker.task");

    const vision = await FilesetResolver.forVisionTasks(wasmUrl);
    const handLandmarker = await HandLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath: modelUrl, delegate: "GPU" },
      runningMode: "VIDEO",
      numHands: 1
    });

    const stream = await navigator.mediaDevices.getUserMedia({ video: true });
    video.srcObject = stream;

    let currentGesture = null;
    let gestureStartTime = 0;
    let lastTriggerTime = 0;

    video.addEventListener("loadeddata", () => {
      statusText.innerText = "1 палец ▼ | 2 ▲";
      requestAnimationFrame(loop);
    });

    function loop() {
      const now = performance.now();
      const results = handLandmarker.detectForVideo(video, now);

      if (now - lastTriggerTime < COOLDOWN) {
        statusText.innerText = "Кулдаун...";
        barFill.style.width = "0%";
        requestAnimationFrame(loop);
        return;
      }

      let detected = null;
      if (results.landmarks && results.landmarks.length > 0) {
        const lm = results.landmarks[0];
        const indexUp = lm[8].y < lm[6].y;
        const middleUp = lm[12].y < lm[10].y;
        const ringUp = lm[16].y < lm[14].y;
        const pinkyUp = lm[20].y < lm[18].y;

        if (indexUp && !middleUp && !ringUp && !pinkyUp) detected = "NEXT";
        else if (indexUp && middleUp && !ringUp && !pinkyUp) detected = "PREV";
      }

      if (detected) {
        if (detected !== currentGesture) {
          currentGesture = detected;
          gestureStartTime = now;
        }
        const elapsed = now - gestureStartTime;
        barFill.style.width = `${Math.min((elapsed / HOLD_TIME) * 100, 100)}%`;
        statusText.innerText = detected === "NEXT" ? "Держи: Вниз" : "Держи: Вверх";

        if (elapsed >= HOLD_TIME) {
          triggerArrowKey(detected === "NEXT");
          lastTriggerTime = now;
          currentGesture = null;
          barFill.style.width = "0%";
          statusText.innerText = "Листанул!";
        }
      } else {
        currentGesture = null;
        barFill.style.width = "0%";
        statusText.innerText = "1 палец ▼ | 2 ▲";
      }

      requestAnimationFrame(loop);
    }
  } catch (err) {
    statusText.innerText = "Ошибка: " + err.message;
    console.error("TT Gesture Error:", err);
  }
})();
