const DEFAULTS = { color: "#1a73e8", width: 3, mode: "split" };

const color = document.getElementById("color");
const width = document.getElementById("width");
const widthValue = document.getElementById("widthValue");
const mode = document.getElementById("mode");
const saved = document.getElementById("saved");
const status = document.getElementById("status");

chrome.storage.sync.get(DEFAULTS).then((s) => {
  color.value = s.color;
  width.value = s.width;
  widthValue.textContent = s.width;
  mode.value = s.mode;
});

let savedTimer;
function save(patch) {
  chrome.storage.sync.set(patch).then(() => {
    saved.style.opacity = "1";
    clearTimeout(savedTimer);
    savedTimer = setTimeout(() => (saved.style.opacity = "0"), 800);
  });
}

color.addEventListener("input", () => save({ color: color.value }));
width.addEventListener("input", () => {
  widthValue.textContent = width.value;
  save({ width: Number(width.value) });
});
mode.addEventListener("change", () => save({ mode: mode.value }));

// Проверка: отдаёт ли эта версия Chrome расширениям свойство splitViewId.
const version = navigator.userAgent.match(/Chrome\/(\d+)/)?.[1] ?? "?";
chrome.tabs.query({}).then((tabs) => {
  const supported = tabs.some((t) => "splitViewId" in t);
  status.textContent = supported
    ? `Chrome ${version}: разделённый экран поддерживается.`
    : `Chrome ${version}: расширение не видит разделённый экран. ` +
      `Выберите «Всегда на активной вкладке» или обновите Chrome.`;
});
