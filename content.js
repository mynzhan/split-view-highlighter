// Скрипт внутри страницы: рисует синюю полосу сверху, когда эта вкладка активна
// в разделённом экране (или всегда — в режиме «always»).
(() => {
  // Защита от повторного запуска (после установки скрипт встраивается ещё раз).
  if (window.__splitHighlightLoaded) return;
  window.__splitHighlightLoaded = true;

  const DEFAULTS = { color: "#1a73e8", width: 3, mode: "split" };
  const GLOW_PX = 18; // высота затухающего свечения под линией
  let settings = { ...DEFAULTS };
  let inSplit = false;

  // Рамка живёт в отдельном элементе с закрытым Shadow DOM,
  // чтобы стили сайта её не трогали, а наши стили не трогали сайт.
  const host = document.createElement("split-highlight-frame");
  const shadow = host.attachShadow({ mode: "closed" });
  const box = document.createElement("div");
  shadow.append(box);

  const hostStyle = {
    all: "initial",
    position: "fixed",
    top: "0",
    left: "0",
    right: "0",
    "z-index": "2147483647",
    "pointer-events": "none", // клики проходят сквозь полосу
    display: "block",
  };
  for (const [prop, value] of Object.entries(hostStyle)) {
    host.style.setProperty(prop, value, "important");
  }
  // Полоса: яркая линия сверху и под ней свечение, которое растворяется вниз.
  // Появляется и исчезает плавно через opacity.
  box.style.cssText =
    "display:block; pointer-events:none; opacity:0; transition:opacity .15s ease;";

  // После перезагрузки или обновления расширения старый скрипт остаётся
  // на странице «осиротевшим»: связи с расширением у него больше нет.
  // Он должен заметить это и убрать свою рамку.
  let destroyed = false;
  function isAlive() {
    try {
      return Boolean(chrome.runtime?.id);
    } catch {
      return false;
    }
  }
  function destroy() {
    destroyed = true;
    observer.disconnect();
    host.remove();
  }

  function attach() {
    if (destroyed) return;
    if (!isAlive()) return destroy();
    if (!host.isConnected) document.documentElement.append(host);
  }

  // Рамки, оставшиеся от прежних версий скрипта на этой странице, удаляем.
  document.querySelectorAll("split-highlight-frame").forEach((el) => el.remove());

  // Некоторые сайты перерисовывают документ целиком — возвращаем рамку на место.
  const observer = new MutationObserver(attach);
  attach();
  observer.observe(document.documentElement, { childList: true });

  function sanitize(s) {
    const color = /^#[0-9a-f]{6}$/i.test(s.color) ? s.color : DEFAULTS.color;
    const width = Math.min(12, Math.max(1, Number(s.width) || DEFAULTS.width));
    const mode = s.mode === "always" ? "always" : "split";
    return { color, width, mode };
  }

  function render() {
    if (destroyed) return;
    if (!isAlive()) return destroy();
    const enabled = settings.mode === "always" || inSplit;
    const show = enabled && document.hasFocus() && !document.fullscreenElement;
    const { color, width } = settings;
    box.style.height = `${width + GLOW_PX}px`;
    // color + "55" / "00" — тот же цвет с прозрачностью (#rrggbbaa).
    box.style.background =
      `linear-gradient(to bottom, ${color} 0, ${color} ${width}px, ` +
      `${color}55 ${width}px, ${color}00 100%)`;
    box.style.opacity = show ? "1" : "0";
  }

  function askSplitState() {
    try {
      chrome.runtime.sendMessage({ type: "get-split-state" }).then(
        (res) => {
          inSplit = Boolean(res?.inSplit);
          render();
        },
        () => {}
      );
    } catch {
      // Расширение перезагрузили, а страница осталась со старым скриптом.
    }
  }

  // Фокус: показываем рамку сразу и уточняем состояние у фоновой части.
  window.addEventListener("focus", () => {
    render();
    askSplitState();
  });
  // При переходе фокуса во iframe страницы окно получает blur,
  // но document.hasFocus() остаётся true — проверяем после события.
  window.addEventListener("blur", () => setTimeout(render, 0));
  document.addEventListener("visibilitychange", render);
  document.addEventListener("fullscreenchange", render);

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type !== "split-state") return;
    inSplit = Boolean(msg.inSplit);
    render();
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "sync") return;
    const next = { ...settings };
    for (const key of Object.keys(DEFAULTS)) {
      if (key in changes) next[key] = changes[key].newValue;
    }
    settings = sanitize(next);
    render();
  });

  chrome.storage.sync.get(DEFAULTS).then((stored) => {
    settings = sanitize(stored);
    render();
  });
  askSplitState();
})();
