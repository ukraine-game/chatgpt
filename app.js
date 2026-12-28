(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const el = {
    menuBtn: $('#menuBtn'), sidebar: $('#sidebar'), scrim: $('#scrim'), topbar: $('#topbar'), upgradePill: $('#upgradeBtn'),
    upgradeBtn: $('#upgradeBtn'), temporaryBtn: $('#temporaryBtn'), topActions: $('#topActions'),
    emptyState: $('#emptyState'), chatArea: $('#chatArea'), temporaryState: $('#temporaryState'), voiceState: $('#voiceState'),
    composerArea: $('#composerArea'), composer: $('#composer'), input: $('#messageInput'), sendBtn: $('#sendBtn'), micBtn: $('#micBtn'), voiceBtn: $('#voiceBtn'),
    plusBtn: $('#plusBtn'), attachmentMenu: $('#attachmentMenu'), fileInput: $('#fileInput'), messages: $('#messages'),
    settingsScreen: $('#settingsScreen'), settingsOpen: $('#settingsOpen'), settingsClose: $('#settingsClose'),
    searchScreen: $('#searchScreen'), searchInput: $('#searchInput'), searchResults: $('#searchResults'),
    modalLayer: $('#modalLayer'), modalContent: $('#modalContent'), toast: $('#toast'), recentList: $('#recentList')
  };

  const defaultRecent = [
    { id: 'seed-game', title: 'Скорочення правил гри', seed: true },
    { id: 'seed-sleep', title: 'Як годинник визначає сон', seed: true },
    { id: 'seed-safety', title: 'Захищеність міст України', seed: true },
    { id: 'seed-hello', title: 'Привітання та відповідь', seed: true }
  ];
  let sessions = safeRead('fakecopygpt.sessions', []);
  let activeSessionId = null;
  let temporaryMode = false;
  let voiceMode = false;
  let toastTimer = null;

  function safeRead(key, fallback) {
    try { const value = JSON.parse(localStorage.getItem(key)); return value ?? fallback; }
    catch { return fallback; }
  }
  function saveSessions() {
    try { localStorage.setItem('fakecopygpt.sessions', JSON.stringify(sessions.slice(0, 40))); } catch { /* storage may be disabled */ }
  }
  function icon(name, className = 'icon') { return `<svg class="${className}" aria-hidden="true"><use href="#i-${name}"></use></svg>`; }
  function toast(message) {
    el.toast.textContent = message;
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove('show'), 2400);
  }
  function closeSidebar() {
    el.sidebar.classList.remove('open');
    el.scrim.classList.add('hidden');
  }
  function openSidebar() {
    closeOverlays();
    el.sidebar.classList.add('open');
    el.scrim.classList.remove('hidden');
  }
  function closeOverlays() {
    closeSidebar();
    el.settingsScreen.classList.add('hidden');
    el.searchScreen.classList.add('hidden');
    el.attachmentMenu.classList.add('hidden');
    el.modalLayer.classList.add('hidden');
  }
  function setTopActions() {
    const hasConversation = !temporaryMode && !!(activeSessionId && sessions.find(s => s.id === activeSessionId)?.messages?.length);
    el.topbar.classList.toggle('in-chat', hasConversation);
    el.upgradePill.classList.toggle('hidden', hasConversation);
    if (temporaryMode) {
      el.topActions.innerHTML = `<button class="round-btn" id="temporaryBtn" aria-label="Вийти з тимчасового чату">${icon('temporary')}</button>`;
    } else if (activeSessionId && sessions.find(s => s.id === activeSessionId)?.messages?.length) {
      el.topActions.innerHTML = `<div class="conversation-top-actions"><button class="combo-action" id="newTopBtn" aria-label="Новий чат">${icon('pencil')}</button><span></span><button class="combo-action" id="moreTopBtn" aria-label="Інші дії">${icon('more')}</button></div>`;
      $('#newTopBtn').addEventListener('click', newChat);
      $('#moreTopBtn').addEventListener('click', showMoreMenu);
      return;
    } else {
      el.topActions.innerHTML = `<button class="round-btn" id="temporaryBtn" aria-label="Тимчасовий чат">${icon('temporary')}</button>`;
    }
    $('#temporaryBtn').addEventListener('click', toggleTemporaryMode);
  }
  function toggleTemporaryMode() {
    temporaryMode = !temporaryMode;
    voiceMode = false;
    activeSessionId = null;
    el.messages.innerHTML = '';
    el.input.value = '';
    el.input.placeholder = temporaryMode ? 'Тимчасовий чат' : 'Запитати FakeCopyGPT';
    el.temporaryState.classList.toggle('hidden', !temporaryMode);
    el.emptyState.classList.toggle('hidden', temporaryMode);
    el.chatArea.classList.add('hidden');
    el.voiceState.classList.add('hidden');
    el.composerArea.classList.remove('hidden');
    el.input.disabled = false;
    setTopActions();
    closeOverlays();
    updateComposer();
  }
  function showVoiceMode() {
    voiceMode = true;
    temporaryMode = false;
    el.emptyState.classList.add('hidden');
    el.chatArea.classList.add('hidden');
    el.temporaryState.classList.add('hidden');
    el.voiceState.classList.remove('hidden');
    el.composerArea.classList.add('hidden');
    closeOverlays();
    setTopActions();
  }
  function exitVoiceMode() {
    voiceMode = false;
    el.voiceState.classList.add('hidden');
    el.composerArea.classList.remove('hidden');
    if (activeSessionId && sessions.find(s => s.id === activeSessionId)?.messages?.length) el.chatArea.classList.remove('hidden');
    else el.emptyState.classList.remove('hidden');
  }
  function newChat() {
    activeSessionId = null;
    temporaryMode = false;
    voiceMode = false;
    el.input.value = '';
    el.input.placeholder = 'Запитати FakeCopyGPT';
    el.messages.innerHTML = '';
    el.chatArea.classList.add('hidden');
    el.temporaryState.classList.add('hidden');
    el.voiceState.classList.add('hidden');
    el.emptyState.classList.remove('hidden');
    el.composerArea.classList.remove('hidden');
    closeOverlays();
    setTopActions();
    updateComposer();
    el.input.blur();
  }
  function openSettings() {
    closeOverlays();
    el.settingsScreen.classList.remove('hidden');
  }
  function openSearch() {
    closeOverlays();
    el.searchScreen.classList.remove('hidden');
    $('#searchEmpty');
    setTimeout(() => el.searchInput.focus(), 80);
  }
  function updateComposer() {
    const hasText = el.input.value.trim().length > 0;
    el.sendBtn.classList.toggle('hidden', !hasText);
    el.voiceBtn.classList.toggle('hidden', hasText);
    el.micBtn.classList.toggle('hidden', hasText);
    el.input.style.height = 'auto';
    el.input.style.height = `${Math.min(el.input.scrollHeight, 124)}px`;
  }
  function createSession(title, messages = []) {
    const session = { id: `chat-${Date.now()}-${Math.random().toString(16).slice(2, 7)}`, title: title.slice(0, 48), messages, updated: Date.now() };
    sessions.unshift(session);
    activeSessionId = session.id;
    saveSessions();
    renderRecent();
    return session;
  }
  function getActiveSession() { return sessions.find(s => s.id === activeSessionId); }
  function demoReply(prompt) {
    const text = prompt.toLowerCase();
    if (/привіт|вітаю|ку\b|добрий день/.test(text)) return 'Привіт! Радий тебе бачити. Напиши, із чим допомогти.';
    if (/код|сайт|html|css|javascript|програм/.test(text)) return 'Можу допомогти зі структурою, кодом і поясненням. Це локальний демонстраційний режим: щоб отримувати справжні відповіді мовної моделі, потрібно під’єднати API до FakeCopyGPT.';
    if (/зображ|стікер|намалюй/.test(text)) return 'У цьому макеті кнопка створення зображення показує сценарій інтерфейсу. Для реальної генерації зображень потрібно підключити відповідний сервіс.';
    if (/дякую|спасибі/.test(text)) return 'Будь ласка! Звертайся, коли знадобиться допомога.';
    return 'Я — демонстраційна версія FakeCopyGPT. Інтерфейс чату працює, але відповіді зараз формуються локально, без підключення зовнішньої ШІ-моделі. Щоб отримати повноцінний AI-чат, додай серверний API-запит у app.js.';
  }
  function addMessage(role, text) {
    const wrap = document.createElement('article');
    wrap.className = `message ${role}`;
    const bubble = document.createElement('div');
    bubble.className = 'message-bubble';
    bubble.textContent = text;
    wrap.appendChild(bubble);
    if (role === 'assistant') {
      const tools = document.createElement('div');
      tools.className = 'message-tools';
      tools.innerHTML = `<button aria-label="Копіювати" data-action="copy">${icon('copy')}</button><button aria-label="Подобається" data-action="like">${icon('thumb-up')}</button><button aria-label="Не подобається" data-action="dislike">${icon('thumb-down')}</button><button aria-label="Прочитати вголос" data-action="speak">${icon('volume')}</button><button aria-label="Поділитися" data-action="share">${icon('share')}</button><button aria-label="Інші дії" data-action="more">${icon('more')}</button>`;
      tools.addEventListener('click', (event) => handleMessageAction(event, text));
      wrap.appendChild(tools);
    }
    el.messages.appendChild(wrap);
    return wrap;
  }
  function handleMessageAction(event, text) {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const action = button.dataset.action;
    if (action === 'copy') {
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(() => toast('Скопійовано')).catch(() => toast('Не вдалося скопіювати'));
      else toast('Копіювання недоступне у цьому браузері');
    } else if (action === 'speak') {
      if ('speechSynthesis' in window) { speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance(text)); }
      else toast('Озвучення не підтримується браузером');
    } else if (action === 'share') {
      if (navigator.share) navigator.share({ title: 'FakeCopyGPT', text }).catch(() => {});
      else toast('Поділитися можна через копіювання відповіді');
    } else if (action === 'like') toast('Дякую за оцінку');
    else if (action === 'dislike') toast('Відгук враховано в макеті');
    else showModal('Інші дії', 'Це демонстраційний елемент меню повідомлення.');
  }
  function renderConversation() {
    const session = getActiveSession();
    el.messages.innerHTML = '';
    if (!session || !session.messages.length) {
      el.chatArea.classList.add('hidden');
      el.emptyState.classList.remove('hidden');
      setTopActions();
      return;
    }
    el.emptyState.classList.add('hidden');
    el.temporaryState.classList.add('hidden');
    el.voiceState.classList.add('hidden');
    el.chatArea.classList.remove('hidden');
    session.messages.forEach(m => addMessage(m.role, m.text));
    requestAnimationFrame(() => { el.chatArea.scrollTop = el.chatArea.scrollHeight; });
    setTopActions();
  }
  function sendMessage(text = el.input.value) {
    const prompt = text.trim();
    if (!prompt) return;
    if (voiceMode) exitVoiceMode();
    closeOverlays();
    if (temporaryMode) {
      el.emptyState.classList.add('hidden');
      el.temporaryState.classList.add('hidden');
      el.chatArea.classList.remove('hidden');
      addMessage('user', prompt);
      addMessage('assistant', demoReply(prompt));
      el.input.value = '';
      updateComposer();
      el.chatArea.scrollTop = el.chatArea.scrollHeight;
      return;
    }
    let session = getActiveSession();
    if (!session) session = createSession(prompt, []);
    session.messages.push({ role: 'user', text: prompt });
    addMessage('user', prompt);
    el.emptyState.classList.add('hidden');
    el.temporaryState.classList.add('hidden');
    el.chatArea.classList.remove('hidden');
    el.input.value = '';
    updateComposer();
    setTopActions();
    el.chatArea.scrollTop = el.chatArea.scrollHeight;
    const response = demoReply(prompt);
    window.setTimeout(() => {
      const current = getActiveSession();
      if (!current || current.id !== session.id) return;
      current.messages.push({ role: 'assistant', text: response });
      current.updated = Date.now();
      saveSessions();
      renderConversation();
      renderRecent();
    }, 460);
    session.updated = Date.now();
    saveSessions();
    renderRecent();
  }
  function renderRecent() {
    const items = [...sessions].sort((a, b) => (b.updated || 0) - (a.updated || 0)).slice(0, 8);
    const merged = items.length ? items : defaultRecent;
    el.recentList.innerHTML = '';
    merged.forEach(session => {
      const button = document.createElement('button');
      button.className = 'recent-item';
      button.textContent = session.title;
      button.addEventListener('click', () => {
        if (session.seed) openSeedSession(session);
        else loadSession(session.id);
      });
      el.recentList.appendChild(button);
    });
  }
  function openSeedSession(session) {
    const sample = {
      'seed-game': ['Скорочення правил гри', 'Надішли правила або фото сторінок, і я допоможу виділити найважливіше.'],
      'seed-sleep': ['Як годинник визначає сон', 'Смартгодинник оцінює сон за рухами, пульсом та іншими сигналами датчиків. Це приблизна оцінка, а не медичне вимірювання.'],
      'seed-safety': ['Захищеність міст України', 'Для порівняння безпеки потрібні чіткі критерії та актуальні дані. У цьому макеті відповіді демонстраційні.'],
      'seed-hello': ['Привітання та відповідь', 'Ку! Радий бачити тебе в FakeCopyGPT.']
    }[session.id];
    const created = createSession(sample[0], [{ role: 'user', text: sample[0] }, { role: 'assistant', text: sample[1] }]);
    renderConversation();
    closeSidebar();
  }
  function loadSession(id) {
    activeSessionId = id;
    temporaryMode = false;
    el.input.placeholder = 'Запитати FakeCopyGPT';
    renderConversation();
    closeSidebar();
    updateComposer();
  }
  function showModal(title, body, actionLabel = '') {
    el.modalContent.innerHTML = `<h2>${escapeHtml(title)}</h2><p>${escapeHtml(body)}</p>${actionLabel ? `<button class="modal-action" id="modalAction">${escapeHtml(actionLabel)}</button>` : ''}`;
    el.modalLayer.classList.remove('hidden');
    $('#modalAction')?.addEventListener('click', () => { el.modalLayer.classList.add('hidden'); toast('Це демонстраційний макет'); });
  }
  function escapeHtml(value) { return String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function showMoreMenu() {
    el.modalContent.innerHTML = `<h2>Дії з чатом</h2><div class="modal-list"><button id="renameChat">Перейменувати чат</button><button id="clearChat">Очистити повідомлення</button><button id="deleteChat">Видалити чат</button></div>`;
    el.modalLayer.classList.remove('hidden');
    $('#renameChat').addEventListener('click', () => {
      const session = getActiveSession();
      if (session) {
        const next = prompt('Нова назва чату', session.title);
        if (next?.trim()) { session.title = next.trim(); saveSessions(); renderRecent(); }
      }
      el.modalLayer.classList.add('hidden');
    });
    $('#clearChat').addEventListener('click', () => {
      const session = getActiveSession();
      if (session) { session.messages = []; saveSessions(); }
      el.modalLayer.classList.add('hidden'); newChat(); toast('Повідомлення очищено');
    });
    $('#deleteChat').addEventListener('click', () => {
      sessions = sessions.filter(s => s.id !== activeSessionId); saveSessions(); renderRecent(); el.modalLayer.classList.add('hidden'); newChat(); toast('Чат видалено');
    });
  }
  function searchChats(query) {
    const q = query.trim().toLowerCase();
    if (!q) { el.searchResults.classList.add('hidden'); el.searchResults.innerHTML = ''; return; }
    const results = [...sessions, ...defaultRecent].filter(s => s.title.toLowerCase().includes(q)).slice(0, 12);
    el.searchResults.classList.remove('hidden');
    el.searchResults.innerHTML = results.length ? '' : '<p class="no-results">Нічого не знайдено</p>';
    results.forEach(s => {
      const btn = document.createElement('button');
      btn.textContent = s.title;
      btn.addEventListener('click', () => {
        el.searchScreen.classList.add('hidden');
        if (s.seed) openSeedSession(s); else loadSession(s.id);
      });
      el.searchResults.appendChild(btn);
    });
  }
  function startSpeechInput() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) { toast('Голосове введення не підтримується цим браузером'); return; }
    const recognition = new SpeechRecognition();
    recognition.lang = 'uk-UA';
    recognition.interimResults = false;
    recognition.onresult = event => { el.input.value = `${el.input.value}${el.input.value ? ' ' : ''}${event.results[0][0].transcript}`; updateComposer(); };
    recognition.onerror = () => toast('Не вдалося розпізнати голос');
    recognition.start();
  }

  // Main navigation and chat composer.
  el.menuBtn.addEventListener('click', openSidebar);
  el.scrim.addEventListener('click', closeSidebar);
  el.upgradeBtn.addEventListener('click', () => showModal('Підвищити рівень', 'Це макет екрану підписки FakeCopyGPT. Оплата та тарифні плани тут не підключені.', 'Зрозуміло'));
  el.input.addEventListener('input', updateComposer);
  el.input.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); sendMessage(); }
  });
  el.sendBtn.addEventListener('click', () => sendMessage());
  el.voiceBtn.addEventListener('click', showVoiceMode);
  el.micBtn.addEventListener('click', startSpeechInput);
  $('#voiceClose').addEventListener('click', exitVoiceMode);
  el.plusBtn.addEventListener('click', () => el.attachmentMenu.classList.toggle('hidden'));
  $('#attachFile').addEventListener('click', () => { el.attachmentMenu.classList.add('hidden'); el.fileInput.click(); });
  $('#attachImage').addEventListener('click', () => { el.attachmentMenu.classList.add('hidden'); el.fileInput.accept = 'image/*'; el.fileInput.click(); });
  $('#attachText').addEventListener('click', () => { el.attachmentMenu.classList.add('hidden'); el.input.focus(); });
  el.fileInput.addEventListener('change', () => {
    if (el.fileInput.files?.[0]) { toast(`Додано: ${el.fileInput.files[0].name}`); el.input.value = `${el.input.value}${el.input.value ? '\n' : ''}[Файл: ${el.fileInput.files[0].name}]`; updateComposer(); }
  });
  $$('.quick-action').forEach(button => button.addEventListener('click', () => {
    const promptText = button.dataset.prompt;
    if (promptText.toLowerCase().includes('голосовий')) showVoiceMode();
    else { el.input.value = promptText; updateComposer(); el.input.focus(); }
  }));

  // Sidebar navigation.
  $('#sidebarSearch').addEventListener('click', openSearch);
  el.settingsOpen.addEventListener('click', openSettings);
  $('#newChatBtn').addEventListener('click', newChat);
  $('#profileBtn').addEventListener('click', () => showModal('Профіль', 'Профіль користувача демонстраційний. Авторизація не підключена.'));
  $('#viewAll').addEventListener('click', () => showModal('Нещодавні чати', `Збережено локально: ${sessions.length} чат(ів).`));
  $$('.primary-nav [data-panel]').forEach(button => button.addEventListener('click', () => {
    const panel = button.dataset.panel;
    closeSidebar();
    const titles = { images: 'Зображення', tasks: 'Завдання', library: 'Бібліотека', explore: 'Ознайомитися' };
    showModal(titles[panel], 'Цей розділ відтворено як елемент інтерфейсу. Додатковий функціонал можна підключити окремо.');
  }));
  $$('[data-setting]').forEach(button => button.addEventListener('click', () => {
    const name = button.dataset.setting;
    showModal(name, `Розділ «${name}» доступний у візуальному макеті. Налаштування зберігаються лише після окремої реалізації функціоналу.`, 'Гаразд');
  }));
  $('#promoUpgrade').addEventListener('click', () => showModal('Підвищити рівень', 'Екран тарифного плану в демонстраційному режимі.', 'Зрозуміло'));
  $('#settingsInfo').addEventListener('click', () => showModal('Налаштування', 'Демонстраційна копія інтерфейсу FakeCopyGPT.'));
  el.settingsClose.addEventListener('click', () => el.settingsScreen.classList.add('hidden'));
  $('#logoutBtn').addEventListener('click', () => showModal('Вийти', 'У цьому макеті немає активного облікового запису.'));

  // Search, modal and utility actions.
  el.searchInput.addEventListener('input', () => searchChats(el.searchInput.value));
  $('#searchClose').addEventListener('click', () => { el.searchScreen.classList.add('hidden'); el.searchInput.value = ''; searchChats(''); });
  $('#modalClose').addEventListener('click', () => el.modalLayer.classList.add('hidden'));
  el.modalLayer.addEventListener('click', event => { if (event.target === el.modalLayer) el.modalLayer.classList.add('hidden'); });
  $('#tempLearn').addEventListener('click', () => showModal('Тимчасовий чат', 'Це демонстрація тимчасового режиму. Повідомлення не зберігаються в історії чату.'));
  $('#personalizedBtn').addEventListener('click', () => showModal('Персоналізація', 'У демонстраційному макеті цей перемикач лише показує інформаційне вікно.'));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeOverlays();
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); openSearch(); }
  });

  renderRecent();
  setTopActions();
  updateComposer();
})();
