// Фоновая часть (service worker).
// Отвечает на вопрос вкладки «я в разделённом экране?» и сама сообщает,
// когда вкладка входит в разделённый экран или выходит из него.

// Значение splitViewId у вкладки, которая не в разделённом экране.
const NO_SPLIT = chrome.tabs.SPLIT_VIEW_ID_NONE ?? -1;

function isSplit(tab) {
  return typeof tab.splitViewId === "number" && tab.splitViewId !== NO_SPLIT;
}

function notifyTab(tab) {
  if (!tab.id) return;
  chrome.tabs
    .sendMessage(tab.id, { type: "split-state", inSplit: isSplit(tab) })
    // В вкладке может не быть нашего скрипта (chrome://, новая вкладка) — это нормально.
    .catch(() => {});
}

// Content script спрашивает состояние при загрузке и при каждом получении фокуса.
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type !== "get-split-state" || !sender.tab?.id) return;

  chrome.tabs.get(sender.tab.id).then(
    (tab) => sendResponse({ inSplit: isSplit(tab) }),
    () => sendResponse({ inSplit: false })
  );
  return true; // ответ придёт асинхронно
});

// Вкладку добавили в разделённый экран или убрали из него.
chrome.tabs.onUpdated.addListener((_tabId, changeInfo, tab) => {
  if ("splitViewId" in changeInfo) notifyTab(tab);
});

// Переключение активной вкладки — запасной путь, если onUpdated не пришёл.
chrome.tabs.onActivated.addListener(({ tabId }) => {
  chrome.tabs.get(tabId).then(notifyTab, () => {});
});

// Клик по иконке расширения открывает настройки.
chrome.action.onClicked.addListener(() => {
  chrome.runtime.openOptionsPage();
});

// После установки или обновления встраиваем скрипт в уже открытые вкладки,
// чтобы не перезагружать их вручную.
chrome.runtime.onInstalled.addListener(async () => {
  const tabs = await chrome.tabs.query({});
  for (const tab of tabs) {
    if (!tab.id) continue;
    chrome.scripting
      .executeScript({ target: { tabId: tab.id }, files: ["content.js"] })
      .catch(() => {}); // служебные страницы недоступны — пропускаем
  }
});
