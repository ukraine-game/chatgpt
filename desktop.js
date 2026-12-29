// ПК-версія: перебудовує наявний інтерфейс, логіка лишається в app.js
(() => {
  const root = document.documentElement;
  if (!root.classList.contains('pc')) return;
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const icon = n => `<svg class="icon" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  const make = (tag, cls, html) => Object.assign(document.createElement(tag), { className: cls, innerHTML: html });
  const nav = $('.primary-nav'), panel = p => nav.querySelector(`[data-panel="${p}"]`);

  // Бічна панель
  $('.sidebar-head strong').textContent = 'FakeCopyGPT';
  const side = make('button', 'pc-side', icon('side'));
  side.title = 'Згорнути панель (Ctrl+B)';
  side.onclick = () => { root.classList.add('pc-min'); $('#sidebar').classList.remove('open'); $('#scrim').classList.add('hidden'); };
  $('.sidebar-head').append(side);
  $('#menuBtn').addEventListener('click', () => root.classList.remove('pc-min'));
  const fresh = make('button', 'on', icon('pencil') + '<span>Новий чат</span>');
  fresh.onclick = () => $('#newChatBtn').click();
  const more = make('button', '', icon('grid') + '<span>Додатково</span>');
  const fly = make('div', 'pc-fly hidden', '');
  [['tasks', 'clock', 'Заплановано'], ['projects', 'folder', 'Проєкти'], ['configure', 'sliders', 'Налаштувати'], ['remote', 'laptop', 'Віддалено']].forEach(([p, i, t]) => {
    const b = make('button', '', icon(i) + `<span>${t}</span>`);
    b.onclick = () => { fly.classList.add('hidden'); panel(p).click(); };
    fly.append(b);
    panel(p).hidden = true;
  });
  more.onclick = e => { e.stopPropagation(); fly.classList.toggle('hidden'); };
  document.addEventListener('click', () => fly.classList.add('hidden'));
  nav.prepend(fresh);
  nav.append(panel('images'), panel('library'), panel('plugins'), more, fly);
  nav.addEventListener('click', e => {
    const b = e.target.closest('.primary-nav>button');
    if (b && b !== more) [...nav.children].forEach(x => x.classList.toggle('on', x === b));
  });
  const projects = make('div', 'sidebar-section', '<h3>Проєкти</h3><button class="view-all">Відкрити проєкти</button>');
  projects.querySelector('button').onclick = () => panel('projects').click();
  $('#recentSection').before(projects);

  // Головний екран
  $('#emptyState').prepend(make('h1', 'pc-title', 'З чого почнемо?'));
  const [voice, image, write] = $$('.quick-action');
  voice.dataset.prompt = 'Знайди в інтернеті: ';
  voice.innerHTML = icon('globe') + '<span>Шукати в Інтернеті</span>';
  $('.quick-actions').append(image, write, voice);
  const think = make('button', 'pc-think', icon('brain') + '<span>Міркування</span>');
  think.type = 'button';
  think.setAttribute('aria-pressed', 'false');
  think.onclick = () => think.setAttribute('aria-pressed', String(think.getAttribute('aria-pressed') !== 'true'));
  $('#modelPicker').before(think);

  // Власні ілюстрації для «Зображень»
  const svg = body => `<svg viewBox="0 0 320 390" preserveAspectRatio="xMidYMid slice">${body}</svg>`;
  const bg = c => `<path fill="${c}" d="M0 0h320v390H0z"/>`;
  const own = $$('#galleryGrid .gallery-art').map(n => n.innerHTML);
  const art = {
    'GIF-реакція': own[0], 'Вид із висоти': own[1], 'Колекційна бляшанка': own[2], 'Повернення у 80-ті': own[3], 'Карикатура': own[4], 'Ескіз': own[5],
    'Стікери': svg(bg('#eee') + '<circle cx="95" cy="105" r="65" fill="#ffd43b"/><path d="M60 100l5-45 30 25 30-25 5 45q-35 55-70 0z" fill="#222"/><circle cx="225" cy="180" r="62" fill="#2f8f46"/><path d="M205 190h40l-8 35h-24zM225 190q-40-60 0-40 40-20 0 40" fill="#f49ac1"/><rect x="70" y="235" width="130" height="120" rx="28" fill="#e8590c" transform="rotate(8 135 295)"/>'),
    'Фотобудка': svg(bg('#222') + [20, 140, 260].map(y => `<rect x="80" y="${y}" width="160" height="110" fill="#bbb"/><circle cx="135" cy="${y + 50}" r="28" fill="#555"/><circle cx="190" cy="${y + 58}" r="28" fill="#777"/>`).join('')),
    'Цифровик із нульових': svg(bg('#9fb0c8') + '<rect x="50" y="110" width="220" height="150" rx="24" fill="#f5a3c7"/><circle cx="185" cy="185" r="55" fill="#334"/><circle cx="185" cy="185" r="30" fill="#8ad"/><rect x="72" y="130" width="50" height="28" rx="6" fill="#fff"/>'),
    'Аніме': svg(bg('#34427c') + '<circle cx="160" cy="180" r="80" fill="#f2b98c"/><path d="M70 180l-10-70 45 20 10-70 45 45 50-50 5 65 50-5-25 70q-80-70-170-5" fill="#1c1a24"/><path d="M120 190h30M175 180q18-18 36 0M135 230q30 25 60-5" stroke="#222" stroke-width="7" fill="none"/>'),
    'Портрет у стилі 70-х': svg(bg('#d9a066') + '<circle cx="160" cy="150" r="120" fill="#e8590c"/><circle cx="160" cy="175" r="90" fill="#4a2a1a"/><ellipse cx="160" cy="195" rx="50" ry="65" fill="#c98965"/><path d="M75 390q20-110 85-100t85 100z" fill="#2b8a7e"/>'),
    'Імпресіоністична картина': svg(bg('#f6a65a') + '<circle cx="230" cy="90" r="40" fill="#fff3bf"/><path d="M0 230l90-80 80 70 60-50 90 70v150H0z" fill="#8d6cab"/><path d="M0 280q160-50 320 0v110H0z" fill="#4677b8"/><path d="M30 310h70m40 20h90m-150 30h80" stroke="#ffd8a8" stroke-width="10"/>')
  };
  const plug = { 'Google Drive': 'drive', 'Google Calendar': 'calendar', 'Gmail': 'mail', 'Outlook Email': 'mail', 'Shop': 'archive', 'iCloud Mail': 'mail', 'iCloud Calendar': 'calendar', 'ElevenLabs': 'wave', 'Dropbox': 'folder', 'HubSpot': 'share', 'Stripe': 'lock', 'Canva': 'pencil' };

  // Динамічний вміст: назва, ілюстрації, значки плагінів
  function polish() {
    const walk = document.createTreeWalker($('#app'), NodeFilter.SHOW_TEXT);
    for (let n; (n = walk.nextNode());) {
      if (/(^|[^a-zA-Z])ChatGPT/.test(n.data) && !n.parentElement.closest('#messages, #recentList, textarea')) n.data = n.data.replace(/ChatGPT/g, 'FakeCopyGPT');
    }
    $$('#scr .s-card').forEach(c => {
      const i = c.querySelector('i'), name = c.querySelector('b')?.textContent;
      if (i && art[name]) i.outerHTML = `<span class="pc-art">${art[name]}</span>`;
    });
    $$('#scr .s-item .s-ico:not([data-i])').forEach(t => {
      const name = t.nextElementSibling?.querySelector('b')?.textContent;
      if (plug[name]) { t.dataset.i = 1; t.innerHTML = icon(plug[name]); }
    });
  }
  new MutationObserver(polish).observe($('#app'), { childList: true, subtree: true });
  polish();
  document.title = 'FakeCopyGPT';

  // Клавіші, перетягування та вставка файлів
  document.addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey)) return;
    if (e.code === 'KeyB') { e.preventDefault(); root.classList.toggle('pc-min'); }
    if (e.shiftKey && e.code === 'KeyO') { e.preventDefault(); fresh.click(); }
  });
  const attach = files => {
    if (!files?.length || $('#composerArea').classList.contains('hidden')) return;
    const input = $('#fileInput');
    input.files = files;
    input.dispatchEvent(new Event('change'));
  };
  document.addEventListener('dragover', e => e.preventDefault());
  document.addEventListener('drop', e => { e.preventDefault(); attach(e.dataTransfer.files); });
  document.addEventListener('paste', e => attach(e.clipboardData.files));
})();
