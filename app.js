(() => {
  'use strict';
  const isPC = document.documentElement.classList.contains('pc');
  const ASK = isPC ? 'Запитати ChatGPT' : 'Запитати ChatGPT';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const KEY = { chats:'ChatGPT.sessions', tasks:'ChatGPT.tasks', files:'ChatGPT.library', prefs:'ChatGPT.preferences' };
  const defaults = {
    plan:'Free', profileName:'Користувач ChatGPT', profileEmail:'', ageVerified:false,
    style:'Стандартно', personality:'Дружній', customInstructions:'', memoryEnabled:true,
    chatHistoryReference:true, improveModel:false, notifications:true, emailNotifications:true,
    voiceLanguage:'uk-UA', voicePlayback:true, voiceSpeed:'1', theme:'dark', language:'Українська',
    compactMode:false, saveHistory:true, shareUsage:false, confirmSensitive:true, remoteControl:false,
    selectedModel:'GPT-6.3 Astra', modelHasBeenChosen:false, reasoningLevel:'Max',
    personalizedAds:false, location:'Вимкнено', temporaryPersonalized:true, memoryNote:'',
    connected:{}, plugins:{ browser:true, calculator:true, notes:false }
  };
  const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
  const el = {
    menu:$('#menuBtn'), sidebar:$('#sidebar'), scrim:$('#scrim'), topbar:$('#topbar'), upgrade:$('#upgradeBtn'), topActions:$('#topActions'),
    empty:$('#emptyState'), chat:$('#chatArea'), temp:$('#temporaryState'), voice:$('#voiceState'), composerArea:$('#composerArea'),
    input:$('#messageInput'), send:$('#sendBtn'), mic:$('#micBtn'), voiceBtn:$('#voiceBtn'), plus:$('#plusBtn'), attachMenu:$('#attachmentMenu'),
    fileInput:$('#fileInput'), messages:$('#messages'), attachmentPreview:$('#attachmentPreview'), modelPicker:$('#modelPicker'), modelPickerBtn:$('#modelPickerBtn'), modelPickerLabel:$('#modelPickerLabel'), modelMenu:$('#modelMenu'), settings:$('#settingsScreen'), search:$('#searchScreen'), searchInput:$('#searchInput'),
    searchResults:$('#searchResults'), modal:$('#modalLayer'), modalContent:$('#modalContent'), toast:$('#toast'), recentList:$('#recentList'),
    recentSection:$('#recentSection'), section:$('#sectionScreen'), sectionTitle:$('#sectionTitle'), imagePrompt:$('#imagePrompt'),
    taskEmpty:$('#tasksEmpty'), taskList:$('#taskList'), libraryEmpty:$('#libraryEmpty'), libraryItems:$('#libraryItems')
  };
  let chats = read(KEY.chats, []).filter(x => x?.id && Array.isArray(x.messages));
  let tasks = read(KEY.tasks, []).filter(x => x?.id && x.title);
  let files = read(KEY.files, []).filter(x => x?.id && x.name);
  let prefs = { ...defaults, ...read(KEY.prefs, {}) };
  prefs.connected = { ...defaults.connected, ...(prefs.connected || {}) };
  prefs.plugins = { ...defaults.plugins, ...(prefs.plugins || {}) };
  let activeId = null, temporary = false, voiceMode = false, recognition = null, voiceDraft = '', currentPage = null;
  let temporaryMessages = [], selectedMessage = null, speakingButton = null;
  let pendingAttachments = [];
  let toastTimer = null, taskFilter = 'upcoming', libraryFilter = 'all';
  const save = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { notify('Не вдалося зберегти дані в браузері'); return false; } };
  if (prefs.uiScaleVersion !== '3.7') { prefs.compactMode = false; prefs.uiScaleVersion = '3.7'; save(KEY.prefs, prefs); }
  if (prefs.modelHasBeenChosen === undefined) prefs.modelHasBeenChosen = false;
  const MODELS=['GPT-6.3 Astra','GPT-6.2 Astra','GPT-6.1 Sol','GPT-6 Astra','GPT-6 Sol','GPT-6 Luna','GPT-5.6 Sol','GPT-5.6 Terra','GPT-5.6 Luna','GPT-5.5'];
  const LEVELS=['Low','Medium','High','Very high','Max','Ultra'], LEVEL_NAMES=['Легке','Середнє','Високе','Дуже високе','Max','Ultra'];
  let menuView='effort', dictation=null, session=null;
  if(!MODELS.includes(prefs.selectedModel)){prefs.selectedModel=MODELS[0];prefs.reasoningLevel='Max';}
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const icon = (name, cls='icon') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
  function notify(message) { el.toast.textContent = message; el.toast.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.toast.classList.remove('show'), 2400); }
  function savePrefs() { save(KEY.prefs, prefs); syncPrefs(); updateConfigValues(); }
  function syncPrefs() {
    document.body.classList.toggle('compact-ui', !!prefs.compactMode);
    const systemLight = prefs.theme === 'system' && window.matchMedia?.('(prefers-color-scheme: light)').matches;
    document.body.dataset.theme = (prefs.theme === 'light' || systemLight) ? 'light' : 'dark';
    document.documentElement.lang = 'uk';
    const label = el.upgrade?.querySelector('span');
    if (label) label.textContent = prefs.plan && prefs.plan !== 'Free' ? `${prefs.plan} · активний` : 'Підвищити рівень';
    const promo = $('#promoUpgrade');
    if (promo) promo.textContent = prefs.plan && prefs.plan !== 'Free' ? 'Керувати рівнем' : 'Підвищити рівень';
    if (isPC) {
      const free = !prefs.plan || prefs.plan === 'Free', name = String(prefs.profileName || 'Користувач').replace('ChatGPT','ChatGPT');
      document.documentElement.classList.toggle('free', free);
      if (label) label.textContent = free ? 'Перейти на вищий тариф' : `${prefs.plan} · активний`;
      $('#profileBtn').innerHTML = `<span>${esc(name[0])}</span><div><b>${esc(name)}</b><small>${esc(prefs.plan || 'Free')}</small></div>`;
    }
    if (typeof updateComposer === 'function') updateComposer();
  }
  function closeSidebar() { el.sidebar.classList.remove('open'); el.scrim.classList.add('hidden'); }
  function closeOverlays() { if(dictation)endDictation(false); closeSidebar(); el.settings.classList.add('hidden'); el.search.classList.add('hidden'); el.attachMenu.classList.add('hidden'); el.modal.classList.add('hidden'); }
  function openSidebar() { closeOverlays(); el.sidebar.classList.add('open'); el.scrim.classList.remove('hidden'); }
  function backToChat() { ui.rec?.stop();ui.rec=null; currentPage = null; el.section.classList.add('hidden'); el.topbar.classList.remove('hidden'); el.composerArea.classList.remove('hidden'); }
  function openSection(page) {
    stopSpeech(); closeOverlays(); if (voiceMode) endVoice(false); currentPage = page;
    el.section.classList.remove('hidden'); el.topbar.classList.add('hidden'); el.composerArea.classList.add('hidden'); showScreen(page);
  }
  function openSettings() { closeOverlays(); el.settings.classList.remove('hidden'); }
  function openSearch() { closeOverlays(); el.search.classList.remove('hidden'); el.searchInput.value=''; searchChats(''); setTimeout(() => el.searchInput.focus(),70); }
  function getChat() { return chats.find(x => x.id === activeId); }
  function saveChats() { const snapshot=chats.slice(0,60).map(chat=>({...chat,messages:(chat.messages||[]).filter(message=>!message.pending)})); save(KEY.chats, prefs.saveHistory ? snapshot : []); }
  function renderRecent() {
    el.recentList.innerHTML=''; const items = [...chats].sort((a,b)=>(b.updated||0)-(a.updated||0)).slice(0,8);
    el.recentSection.classList.toggle('hidden', !items.length);
    items.forEach(chat => { const b=document.createElement('button'); b.className='recent-item'; b.textContent=chat.title; b.addEventListener('click',()=>loadChat(chat.id)); el.recentList.appendChild(b); });
  }
  function setTopActions() {
    const has = !temporary && !!getChat()?.messages?.length;
    el.topbar.classList.toggle('in-chat', has); el.upgrade.classList.toggle('hidden', has);
    if (temporary) el.topActions.innerHTML=`<button class="round-btn" id="temporaryBtn" aria-label="Вийти з тимчасового чату">${icon('temporary')}</button>`;
    else if (has) {
      el.topActions.innerHTML=`<div class="conversation-top-actions"><button class="combo-action" id="newTopBtn" aria-label="Новий чат">${icon('pencil')}</button><span></span><button class="combo-action" id="moreTopBtn" aria-label="Інші дії">${icon('more')}</button></div>`;
      $('#newTopBtn').onclick=newChat; $('#moreTopBtn').onclick=moreChatMenu; return;
    } else el.topActions.innerHTML=`<div class="top-pill"><button class="round-btn" id="topVoiceBtn" aria-label="Голосовий чат">${icon('wave')}</button><button class="round-btn" id="temporaryBtn" aria-label="Тимчасовий чат">${icon('temporary')}</button></div>`;
    $('#temporaryBtn').onclick=toggleTemporary;
  }
  function updateComposer() {
    const box=$('#composer'),before=box.offsetHeight;
    const has=!!el.input.value.trim();
    const hasAttachments=pendingAttachments.length>0;
    const canSend=has||hasAttachments;
    el.send.classList.toggle('hidden',!canSend); el.empty.classList.toggle('typing',canSend);
    el.voiceBtn.classList.toggle('hidden',canSend);
    el.mic.classList.remove('hidden');
    const composer=$('#composer');
    composer?.classList.toggle('is-typing',canSend);
    // Keep the textarea visible and at a usable height even before the first character.
    el.input.style.height='auto';
    el.input.style.height=`${Math.max(32,Math.min(el.input.scrollHeight,126))}px`;
    el.input.placeholder=temporary?'Тимчасовий чат':ASK;
    el.modelPicker.classList.remove('hidden');renderPill();
    renderAttachmentPreview();
    const after=box.offsetHeight;if(before&&after!==before)box.animate([{height:before+'px'},{height:after+'px'}],{duration:220,easing:'cubic-bezier(.2,.8,.2,1)'});
  }
  function renderAttachmentPreview(){
    const host=el.attachmentPreview;if(!host)return;
    const hasItems=pendingAttachments.length>0;
    host.innerHTML='';host.classList.toggle('hidden',!hasItems);
    $('#composer')?.classList.toggle('has-attachments',hasItems);
    pendingAttachments.forEach(item=>{
      const tile=document.createElement('div');tile.className='attachment-thumb';
      if(item.dataUrl){const img=document.createElement('img');img.src=item.dataUrl;img.alt=item.name||'Вкладене зображення';tile.appendChild(img);}
      else {tile.classList.add('file-thumb');const label=document.createElement('span');label.textContent=(item.name||'Файл').slice(0,18);tile.appendChild(label);}
      const remove=document.createElement('button');remove.type='button';remove.className='attachment-remove';remove.setAttribute('aria-label',`Видалити ${item.name}`);remove.innerHTML=icon('close');remove.addEventListener('click',()=>{pendingAttachments=pendingAttachments.filter(x=>x.id!==item.id);updateComposer();});tile.appendChild(remove);host.appendChild(tile);
    });
  }
  function readAsDataURL(file){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result));r.onerror=()=>reject(r.error||new Error('Read failed'));r.readAsDataURL(file);});}
  async function makeAttachment(file){
    const item={id:`att-${Date.now()}-${Math.random().toString(16).slice(2,7)}`,name:file.name||'Файл',type:file.type||'application/octet-stream',size:file.size||0,dataUrl:null};
    if(file.type?.startsWith('image/')){
      try{
        const src=await readAsDataURL(file);
        const img=await new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=reject;image.src=src;});
        const scale=Math.min(1,1200/Math.max(img.naturalWidth,img.naturalHeight));
        const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
        const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
        item.dataUrl=canvas.toDataURL('image/jpeg',.78);item.type='image/jpeg';
      }catch{ item.dataUrl=await readAsDataURL(file).catch(()=>null); }
    }
    return item;
  }
  function toggleModelMenu(force){const open=typeof force==='boolean'?force:el.modelMenu.classList.contains('hidden');if(open){menuView='effort';renderModelMenu();}el.modelMenu.classList.toggle('hidden',!open);el.modelPickerBtn.setAttribute('aria-expanded',String(open));}
  const effortIndex=()=>Math.max(0,LEVELS.indexOf(prefs.reasoningLevel||'Low'));
  function renderPill(){
    if(!MODELS.includes(prefs.selectedModel))prefs.selectedModel=MODELS[0];
    el.modelPickerLabel.innerHTML=`${prefs.fastMode?ni('bolt'):''}<b><span class="gpt">GPT-</span>${prefs.selectedModel.slice(4)}</b> <em>${LEVEL_NAMES[effortIndex()]}</em>`;
  }
  function renderModelMenu(){
    const i=effortIndex(), m=el.modelMenu;
    m.dataset.effort=i;
    m.innerHTML=menuView==='list'
      ?`<div class="mm-title">Вибрати модель</div><button type="button" class="mm-item mm-default" data-model="${MODELS[0]}"><span>За замовчуванням<small>Рекомендований набір моделей</small></span></button>`+MODELS.map(n=>`<button type="button" class="mm-item" data-model="${n}" aria-pressed="${n===prefs.selectedModel}"><span>${n}</span>${n===prefs.selectedModel?ni('check'):''}</button>`).join('')
      :`<div class="mm-head"><button type="button" data-act="fast" aria-pressed="${!!prefs.fastMode}" aria-label="Швидкий режим">${ni('bolt')}</button><div><strong id="mmLevel">${LEVEL_NAMES[i]}</strong><button type="button" data-act="list">${prefs.selectedModel} ›</button></div><button type="button" data-act="reset" aria-label="Скинути">${ni('reset')}</button></div><p class="mm-warn">Вищий рівень може збільшити час і вартість API-запиту</p><div class="mm-row"><input id="mmRange" type="range" min="0" max="5" step="0.001" value="${i}" aria-label="Рівень міркування" style="--p:${i/5}"><button type="button" data-act="max" aria-label="Максимальний рівень">${ni('inf')}</button></div>`;
  }
  function glide(r,to){const from=Number(r.value),t0=performance.now();cancelAnimationFrame(r.raf);(function step(now){const k=Math.min(1,Math.max(0,(now-t0)/180)),v=from+(to-from)*(1-Math.pow(1-k,3));r.value=v;r.style.setProperty('--p',v/5);if(k<1)r.raf=requestAnimationFrame(step);})(t0);}
  function setEffort(i,drag){prefs.reasoningLevel=LEVELS[i];savePrefs();el.modelMenu.dataset.effort=i;renderPill();const t=$('#mmLevel'),r=$('#mmRange');if(t)t.textContent=LEVEL_NAMES[i];if(r&&!drag)glide(r,i);}
  function createChat(title) {
    const chat={id:`chat-${Date.now()}-${Math.random().toString(16).slice(2,7)}`,title:title.slice(0,64),messages:[],updated:Date.now()};
    chats.unshift(chat); activeId=chat.id; saveChats(); renderRecent(); return chat;
  }
  function newChat() {
    stopSpeech();
    if(voiceMode) endVoice(false); backToChat(); activeId=null; temporary=false; el.input.value=''; el.input.placeholder=ASK;
    el.messages.innerHTML=''; temporaryMessages=[]; pendingAttachments=[]; el.chat.classList.add('hidden'); el.temp.classList.add('hidden'); el.voice.classList.add('hidden'); el.empty.classList.remove('hidden');
    el.composerArea.classList.remove('hidden'); closeOverlays(); setTopActions(); updateComposer(); el.input.blur();
  }
  function toggleTemporary() {
    if(temporary){newChat();return;} if(voiceMode) endVoice(false); backToChat(); temporary=true; activeId=null;
    el.messages.innerHTML=''; temporaryMessages=[]; pendingAttachments=[]; el.input.value=''; el.input.placeholder='Тимчасовий чат'; el.temp.classList.remove('hidden'); el.empty.classList.add('hidden');
    el.chat.classList.add('hidden'); el.voice.classList.add('hidden'); el.composerArea.classList.remove('hidden'); closeOverlays(); setTopActions(); updateComposer();
  }
  function loadChat(id) { stopSpeech(); backToChat(); pendingAttachments=[]; activeId=id; temporary=false; el.input.placeholder=ASK; renderConversation(); closeOverlays(); updateComposer(); }
  function renderConversation() {
    const chat=getChat(); el.messages.innerHTML='';
    if(!chat?.messages?.length){el.chat.classList.add('hidden');el.empty.classList.remove('hidden');setTopActions();return;}
    el.empty.classList.add('hidden');el.temp.classList.add('hidden');el.voice.classList.add('hidden');el.chat.classList.remove('hidden');
    chat.messages.forEach(m=>addMessage(m.role,m.text,m)); requestAnimationFrame(()=>el.chat.scrollTop=el.chat.scrollHeight); setTopActions();
  }
  async function writeClipboard(value) {
    const text=String(value??'');
    if(navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; }
    const field=document.createElement('textarea'); field.value=text; field.setAttribute('readonly','');
    field.style.position='fixed'; field.style.opacity='0'; field.style.pointerEvents='none'; field.style.left='-9999px'; field.style.top='0';
    document.body.appendChild(field); field.focus({preventScroll:true}); field.select(); field.setSelectionRange(0,field.value.length);
    let ok=false; try { ok=document.execCommand('copy'); } finally { field.remove(); }
    if(!ok) throw new Error('Clipboard unavailable'); return true;
  }
  function animateCopied(button) {
    if(!button) return;
    button.classList.remove('is-copied'); button.innerHTML=icon('check'); button.classList.add('is-copied');
    button.setAttribute('aria-label','Скопійовано'); button.setAttribute('title','Скопійовано');
    window.setTimeout(()=>{if(!button.isConnected)return;button.innerHTML=icon('copy');button.classList.remove('is-copied');button.setAttribute('aria-label','Копіювати');button.setAttribute('title','Копіювати');},1500);
  }
  async function copyMessage(text, button=null) {
    try { await writeClipboard(text); animateCopied(button); notify('Скопійовано'); }
    catch { notify('Не вдалося скопіювати текст'); }
  }
  async function shareMessage(text, button=null) {
    if(navigator.share) {
      try { await navigator.share({title:'ChatGPT',text}); notify('Меню поширення відкрито'); return; }
      catch(error) { if(error?.name==='AbortError') return; }
    }
    await copyMessage(text,button);
    notify('Текст скопійовано — тепер його можна надіслати');
  }
  function messageList() { return temporary ? temporaryMessages : (getChat()?.messages||[]); }
  function updateFeedback(message, action, tools) {
    message.feedback = message.feedback===action ? null : action;
    if(!temporary) saveChats();
    tools.querySelectorAll('[data-action="like"],[data-action="dislike"]').forEach(btn=>{
      const active=message.feedback===btn.dataset.action; btn.classList.toggle('is-selected',active); btn.setAttribute('aria-pressed',String(active));
    });
    notify(message.feedback==='like'?'Дякую за оцінку!':message.feedback==='dislike'?'Дякую за відгук!':'Оцінку скасовано');
  }
  function stopSpeech() {
    if('speechSynthesis' in window) window.speechSynthesis.cancel();
    if(speakingButton?.isConnected){speakingButton.classList.remove('is-speaking');speakingButton.setAttribute('aria-label','Прочитати вголос');speakingButton.innerHTML=icon('volume');}
    speakingButton=null;
  }
  function speakMessage(text, button) {
    if(!prefs.voicePlayback){notify('Увімкни озвучення в налаштуваннях');return;}
    if(!('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)){notify('Озвучення не підтримується цим браузером');return;}
    if(speakingButton===button){stopSpeech();notify('Озвучення зупинено');return;}
    stopSpeech();
    const utterance=new SpeechSynthesisUtterance(String(text)); utterance.lang=prefs.voiceLanguage||'uk-UA'; utterance.rate=Number(prefs.voiceSpeed||1);
    speakingButton=button; button.classList.add('is-speaking'); button.setAttribute('aria-label','Зупинити озвучення'); button.innerHTML=icon('wave');
    const reset=()=>{if(speakingButton===button){button.classList.remove('is-speaking');button.setAttribute('aria-label','Прочитати вголос');button.innerHTML=icon('volume');speakingButton=null;}};
    utterance.onend=reset; utterance.onerror=reset; window.speechSynthesis.speak(utterance);
  }
  function openMessageMenu(message) {
    selectedMessage=message;
    openModal('Дії з відповіддю',`<div class="modal-menu-list message-menu-list"><button data-action="message-copy">${icon('copy')} Копіювати відповідь</button><button data-action="message-share">${icon('share')} Поділитися</button><button data-action="message-regenerate">${icon('refresh')} Створити іншу відповідь</button><button data-action="message-select">${icon('pencil')} Виділити текст</button><button data-action="message-report">${icon('alert')} Повідомити про проблему</button></div>`);
  }
  async function regenerateMessage(message) {
    const list=messageList(), index=list.indexOf(message);
    if(index<0){notify('Не вдалося знайти повідомлення');return;}
    const context=list.slice(0,index).filter(m=>m.role==='user'||m.role==='assistant');
    if(!context.some(m=>m.role==='user')){notify('Для цієї відповіді немає запиту');return;}
    message.revision=(message.revision||0)+1; message.text=''; message.pending=true; message._streamStarted=false; delete message.feedback;
    renderCurrentMessages();
    const wrapper=$$('.message.assistant').find(x=>x.dataset.messageId===message.id);
    try {
      const answer=await requestAssistant(context, delta=>appendAssistantDelta(message,wrapper,delta), status=>updateThinkingLabel(message,wrapper,status));
      if(!answer.trim()) throw new Error('Модель повернула порожню відповідь. Спробуй ще раз.');
      finishAssistantMessage(message,wrapper);
      if(!temporary) saveChats();
      notify('Відповідь оновлено');
    } catch(error) {
      failAssistantMessage(message,wrapper,error);
      if(!temporary) saveChats();
      notify(error.message||'Не вдалося створити іншу відповідь');
    }
  }
  function renderCurrentMessages() {
    el.messages.innerHTML=''; messageList().forEach(m=>addMessage(m.role,m.text,m));
    el.chat.classList.remove('hidden'); requestAnimationFrame(()=>el.chat.scrollTop=el.chat.scrollHeight);
  }
  function selectMessageText(message) {
    const wrapper=$$('.message.assistant').find(x=>x.dataset.messageId===message.id); const node=wrapper?.querySelector('.message-bubble');
    if(!node){notify('Не вдалося виділити текст');return;}
    const range=document.createRange();range.selectNodeContents(node);const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);notify('Текст виділено');
  }
  function appendInlineMarkdown(parent,text) {
    const pattern=/(`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|(?<!\*)\*[^*]+\*|https?:\/\/[^\s<>]+)/g;
    let last=0,match;
    while((match=pattern.exec(text))){
      if(match.index>last)parent.appendChild(document.createTextNode(text.slice(last,match.index)));
      const token=match[0];let node;
      if(token.startsWith('`')){node=document.createElement('code');node.textContent=token.slice(1,-1);}
      else if(token.startsWith('**')||token.startsWith('__')){node=document.createElement('strong');node.textContent=token.slice(2,-2);}
      else if(token.startsWith('*')){node=document.createElement('em');node.textContent=token.slice(1,-1);}
      else {
        const trailing=token.match(/[),.!?:;]+$/)?.[0]||'';const href=trailing?token.slice(0,-trailing.length):token;
        node=document.createElement('a');node.href=href;node.textContent=href;node.target='_blank';node.rel='noopener noreferrer';
        if(trailing)parent.appendChild(node),parent.appendChild(document.createTextNode(trailing));
        else parent.appendChild(node);
        last=pattern.lastIndex;continue;
      }
      parent.appendChild(node);last=pattern.lastIndex;
    }
    if(last<text.length)parent.appendChild(document.createTextNode(text.slice(last)));
  }
  function renderAssistantContent(container,text) {
    container.replaceChildren();
    const lines=String(text||'').replace(/\r\n?/g,'\n').split('\n');
    let i=0,paragraph=[];
    const flushParagraph=()=>{
      if(!paragraph.length)return;
      const p=document.createElement('p');
      paragraph.forEach((line,index)=>{if(index)p.appendChild(document.createElement('br'));appendInlineMarkdown(p,line);});
      container.appendChild(p);paragraph=[];
    };
    while(i<lines.length){
      const line=lines[i];
      if(/^\s*```/.test(line)){
        flushParagraph();const lang=line.trim().slice(3).trim().split(/\s+/)[0]||'';const codeLines=[];i++;
        while(i<lines.length&&!/^\s*```/.test(lines[i]))codeLines.push(lines[i++]);
        if(i<lines.length)i++;
        const pre=document.createElement('pre'),code=document.createElement('code');if(lang)code.className=`language-${lang.replace(/[^a-z0-9_-]/gi,'')}`;
        code.textContent=codeLines.join('\n');pre.appendChild(code);container.appendChild(pre);continue;
      }
      const heading=line.match(/^(#{1,3})\s+(.+)$/);
      if(heading){flushParagraph();const h=document.createElement(`h${heading[1].length}`);appendInlineMarkdown(h,heading[2]);container.appendChild(h);i++;continue;}
      if(/^\s*(---+|___+|\*\*\*+)\s*$/.test(line)){flushParagraph();container.appendChild(document.createElement('hr'));i++;continue;}
      if(/^\s*>\s?/.test(line)){
        flushParagraph();const quote=document.createElement('blockquote');appendInlineMarkdown(quote,line.replace(/^\s*>\s?/,''));container.appendChild(quote);i++;continue;
      }
      const unordered=line.match(/^\s*[-*+]\s+(.+)$/),ordered=line.match(/^\s*\d+[.)]\s+(.+)$/);
      if(unordered||ordered){
        flushParagraph();const list=document.createElement(ordered?'ol':'ul');
        while(i<lines.length){const current=lines[i],item=current.match(ordered?/^\s*\d+[.)]\s+(.+)$/:/^\s*[-*+]\s+(.+)$/);if(!item)break;const li=document.createElement('li');appendInlineMarkdown(li,item[1]);list.appendChild(li);i++;}
        container.appendChild(list);continue;
      }
      if(!line.trim()){flushParagraph();i++;continue;}
      paragraph.push(line);i++;
    }
    flushParagraph();
  }
  function addMessage(role,text,message={}) {
    if(!message.id) message.id=`message-${Date.now()}-${Math.random().toString(16).slice(2,7)}`;
    message.text=String(text??''); message.role=role;
    const wrap=document.createElement('article'); wrap.className=`message ${role}`; wrap.dataset.messageId=message.id;
    const bubble=document.createElement('div'); bubble.className='message-bubble';
    if(role==='assistant'&&message.pending){
      const statusButton=document.createElement('button');statusButton.type='button';statusButton.className='thinking-status';statusButton.setAttribute('aria-expanded','false');
      const spinner=document.createElement('span');spinner.className='thinking-spinner';spinner.setAttribute('aria-hidden','true');
      const label=document.createElement('span');label.className='thinking-label';label.textContent=message.status||'Аналізується';
      const chevron=document.createElement('span');chevron.className='thinking-chevron';chevron.innerHTML=icon('chevron');
      statusButton.append(spinner,label,chevron);
      const details=document.createElement('div');details.className='thinking-details';details.hidden=true;details.textContent='Модель обробляє контекст діалогу та готує відповідь. Текст з’явиться тут, щойно генерація почнеться.';
      statusButton.addEventListener('click',()=>{details.hidden=!details.hidden;statusButton.setAttribute('aria-expanded',String(!details.hidden));statusButton.classList.toggle('expanded',!details.hidden);});
      bubble.append(statusButton,details);
      if(message.text) {const partial=document.createElement('div');partial.className='thinking-partial';partial.textContent=message.text;bubble.appendChild(partial);}
    } else if(role==='assistant') renderAssistantContent(bubble,message.text||'');
    else bubble.textContent=message.text||'';
    if(role==='user'&&Array.isArray(message.attachments)&&message.attachments.length){
      const media=document.createElement('div');media.className='message-attachments';
      message.attachments.forEach(item=>{const tile=document.createElement('div');tile.className='message-attachment';if(item.dataUrl){const img=document.createElement('img');img.src=item.dataUrl;img.alt=item.name||'Вкладене зображення';tile.appendChild(img);}else{tile.classList.add('file-thumb');tile.textContent=item.name||'Файл';}media.appendChild(tile);});bubble.appendChild(media);
    }
    wrap.appendChild(bubble);
    if(role==='assistant') {
      const tools=document.createElement('div'); tools.className='message-tools'; tools.hidden=!!message.pending;
      tools.innerHTML=`<button aria-label="Копіювати" title="Копіювати" data-action="copy">${icon('copy')}</button><button aria-label="Подобається" title="Подобається" aria-pressed="${message.feedback==='like'}" class="${message.feedback==='like'?'is-selected':''}" data-action="like">${icon('thumb-up')}</button><button aria-label="Не подобається" title="Не подобається" aria-pressed="${message.feedback==='dislike'}" class="${message.feedback==='dislike'?'is-selected':''}" data-action="dislike">${icon('thumb-down')}</button><button aria-label="Прочитати вголос" title="Прочитати вголос" data-action="speak">${icon('volume')}</button><button aria-label="Поділитися" title="Поділитися" data-action="share">${icon('share')}</button><button aria-label="Інші дії" title="Інші дії" data-action="more">${icon('more')}</button>`;
      tools.addEventListener('click',event=>messageAction(event,message,tools)); wrap.appendChild(tools);
    }
    el.messages.appendChild(wrap); return wrap;
  }
  async function messageAction(event,message,tools) {
    const button=event.target.closest('[data-action]'); if(!button)return; const action=button.dataset.action;
    if(action==='copy') await copyMessage(message.text,button);
    else if(action==='like'||action==='dislike') updateFeedback(message,action,tools);
    else if(action==='speak') speakMessage(message.text,button);
    else if(action==='share') await shareMessage(message.text,button);
    else if(action==='more') openMessageMenu(message);
  }
  function apiMessages(messages) {
    return messages.filter(m=>m&&['user','assistant'].includes(m.role)&&!m.pending).slice(-36).map(message=>{
      if(message.role==='assistant') return {role:'assistant',content:String(message.text||'')};
      const parts=[];
      const text=String(message.text||'');
      const files=(message.attachments||[]).filter(item=>!item.dataUrl||!String(item.type||'').startsWith('image/'));
      const textWithFiles=text+(files.length?`${text?'\n\n':''}Вкладені файли (вміст яких не передано для аналізу): ${files.map(x=>x.name||'Файл').join(', ')}.`:'');
      if(textWithFiles) parts.push({type:'input_text',text:textWithFiles});
      (message.attachments||[]).filter(item=>item.dataUrl&&String(item.type||'').startsWith('image/')).forEach(item=>parts.push({type:'input_image',image_url:item.dataUrl}));
      if(!parts.length) parts.push({type:'input_text',text:'Користувач надіслав вкладення.'});
      return {role:'user',content:parts};
    });
  }
  async function requestAssistant(messages,onDelta=()=>{},onStatus=()=>{}) {
    const response=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
      messages:apiMessages(messages),model:prefs.selectedModel,reasoningLevel:prefs.reasoningLevel,fastMode:!!prefs.fastMode,
      style:prefs.style,personality:prefs.personality,customInstructions:prefs.customInstructions,
      memoryNote:prefs.memoryEnabled?prefs.memoryNote:''
    })});
    if(!response.ok){let message=`Помилка API (${response.status}).`;try{const data=await response.json();message=data.error||message;}catch{}throw new Error(message);}
    if(!response.body) throw new Error('Браузер не підтримує потокову відповідь.');
    const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='',answer='',completed=false,streamError='';
    const processFrame=frame=>{
      const line=frame.split(/\r?\n/).find(x=>x.startsWith('data:'));
      if(!line)return;
      let data;try{data=JSON.parse(line.slice(5).trim());}catch{return;}
      if(data.type==='delta'&&typeof data.delta==='string'){answer+=data.delta;onDelta(data.delta);}
      else if(data.type==='status')onStatus(data.status||'Міркує над запитом');
      else if(data.type==='done')completed=true;
      else if(data.type==='error')streamError=data.error||'Помилка генерації відповіді.';
    };
    while(true){
      const {value,done}=await reader.read();
      if(done)break;
      buffer+=decoder.decode(value,{stream:true});
      const frames=buffer.split(/\r?\n\r?\n/);buffer=frames.pop()||'';
      for(const frame of frames)processFrame(frame);
      if(completed||streamError)break;
    }
    buffer+=decoder.decode();if(buffer.trim())processFrame(buffer);
    if(streamError)throw new Error(streamError);
    if(!completed)throw new Error('З’єднання завершилося до підтвердження повної відповіді. Спробуй ще раз.');
    return answer;
  }
  function updateThinkingLabel(message,wrapper,status){
    message.status=status;
    const label=wrapper?.querySelector('.thinking-label');if(label)label.textContent=status;
  }
  function appendAssistantDelta(message,wrapper,delta){
    message.text=(message.text||'')+delta;message._streamStarted=true;
    const bubble=wrapper?.querySelector('.message-bubble');
    if(bubble)bubble.textContent=message.text;
    if(wrapper&&el.chat.contains(wrapper))el.chat.scrollTop=el.chat.scrollHeight;
  }
  function finishAssistantMessage(message,wrapper){
    message.pending=false;delete message.status;delete message._streamStarted;
    const bubble=wrapper?.querySelector('.message-bubble');if(bubble)renderAssistantContent(bubble,message.text||'');
    const tools=wrapper?.querySelector('.message-tools');if(tools)tools.hidden=false;
  }
  function failAssistantMessage(message,wrapper,error){
    message.pending=false;message.error=true;delete message.status;delete message._streamStarted;
    message.text=`Не вдалося отримати відповідь.\n\n${error?.message||'Невідома помилка.'}`;
    const bubble=wrapper?.querySelector('.message-bubble');if(bubble)renderAssistantContent(bubble,message.text);
    const tools=wrapper?.querySelector('.message-tools');if(tools)tools.hidden=false;
  }
  async function sendMessage(text=el.input.value) {
    const prompt=String(text||'').trim();
    const attachments=pendingAttachments.map(item=>({...item}));
    if(!prompt&&!attachments.length)return;
    if(voiceMode)endVoice(false);closeOverlays();toggleModelMenu(false);
    const userText=prompt;pendingAttachments=[];renderAttachmentPreview();
    const isTemporary=temporary;
    let chat=null,targetList;
    if(isTemporary){
      el.empty.classList.add('hidden');el.temp.classList.add('hidden');el.chat.classList.remove('hidden');targetList=temporaryMessages;
    } else {
      chat=getChat();if(!chat)chat=createChat(prompt||'Вкладення');targetList=chat.messages;
      el.empty.classList.add('hidden');el.temp.classList.add('hidden');el.chat.classList.remove('hidden');
    }
    const userMessage={id:`message-${Date.now()}-u`,role:'user',text:userText,attachments};
    targetList.push(userMessage);addMessage('user',userText,userMessage);
    const assistantMessage={id:`message-${Date.now()}-a`,role:'assistant',text:'',pending:true,status:'Аналізується'};
    targetList.push(assistantMessage);const assistantNode=addMessage('assistant','',assistantMessage);
    el.input.value='';updateComposer();setTopActions();
    if(!isTemporary){chat.updated=Date.now();saveChats();renderRecent();}
    el.chat.scrollTop=el.chat.scrollHeight;
    try{
      const answer=await requestAssistant(targetList.filter(m=>m!==assistantMessage),delta=>appendAssistantDelta(assistantMessage,assistantNode,delta),status=>updateThinkingLabel(assistantMessage,assistantNode,status));
      if(!answer.trim())throw new Error('Модель повернула порожню відповідь. Спробуй ще раз.');
      assistantMessage.text=answer;finishAssistantMessage(assistantMessage,assistantNode);
      if(!isTemporary){chat.updated=Date.now();saveChats();renderRecent();}
    }catch(error){
      failAssistantMessage(assistantMessage,assistantNode,error);
      if(!isTemporary){chat.updated=Date.now();saveChats();}
      notify(error.message||'Помилка під час запиту до OpenAI');
    }
    if(assistantNode?.isConnected)el.chat.scrollTop=el.chat.scrollHeight;
  }

  function moreChatMenu(){const chat=getChat();if(!chat)return;openModal('Дії з чатом',`<div class="modal-menu-list"><button data-action="rename-chat">${icon('pencil')} Перейменувати чат</button><button data-action="export-chat">${icon('share')} Експортувати чат</button><button data-action="clear-chat">${icon('archive')} Очистити повідомлення</button><button class="danger-text" data-action="delete-chat">${icon('archive')} Видалити чат</button></div>`);}

  // Modal system and upgrade / checkout flow
  function openModal(title, html, note='') {
    el.modalContent.innerHTML=`<h2>${esc(title)}</h2>${note?`<p class="modal-subtitle">${esc(note)}</p>`:''}${html}`;
    el.modal.classList.remove('hidden');
  }
  function showModal(title, body, actionLabel='') {
    openModal(title,`<p>${esc(body)}</p>${actionLabel?`<div class="modal-actions"><button class="modal-action" data-action="close-modal">${esc(actionLabel)}</button></div>`:''}`);
  }
  const plans={
    Plus:{price:'$20',benefits:['Вищі ліміти повідомлень','Розширені голосові функції','Генерація зображень і робота з файлами','Доступ до додаткових інструментів']},
    Pro:{price:'$100',benefits:['Усе з Plus','Ще вищі ліміти використання','Пріоритет для складних завдань','Розширені можливості роботи й досліджень']}
  };
  function openUpgrade(){
    const current=prefs.plan||'Free';
    const card=(name,caption)=>{const p=plans[name],active=current===name;return `<article class="plan-card ${name.toLowerCase()} ${active?'plan-current':''}"><div class="plan-card-head"><div><h3>${name}</h3><p>${caption}</p></div>${active?'<span class="plan-current-badge">Поточний</span>':''}</div><div class="plan-price">${p.price}<small> / місяць</small></div><ul>${p.benefits.map(x=>`<li>${icon('check')}<span>${esc(x)}</span></li>`).join('')}</ul><button class="${active?'secondary-action':'modal-action'} plan-select" data-plan="${name}" ${active?'disabled':''}>${active?'Активний план':`Обрати ${name}`}</button></article>`;};
    openModal('Підвищити рівень',`<div class="current-plan-line">Ваш план: <strong>${esc(current)}</strong></div><div class="plan-grid">${card('Plus','Для щоденних завдань')}${card('Pro','Для інтенсивної роботи')}</div>${current!=='Free'?'<button class="secondary-action free-plan-action" data-action="free-plan">Перейти на безкоштовний план</button>':''}<p class="billing-note">Онлайн-оплата потребує підключення платіжного сервісу.</p>`);
  }
  function checkout(planName){const p=plans[planName];if(!p)return;openModal(`Оформлення ${planName}`,`<div class="checkout-summary"><div><span>План</span><strong>ChatGPT ${planName}</strong></div><div><span>Період</span><strong>Щомісяця</strong></div><div class="checkout-total"><span>Вартість</span><strong>${p.price} / міс.</strong></div></div><div class="billing-callout">${icon('info')}<span>Онлайн-оплата ще не налаштована. Кошти не списуються.</span></div><div class="modal-actions modal-actions-stack"><button class="modal-action" data-action="confirm-plan" data-plan="${planName}">Продовжити</button><button class="secondary-action" data-action="back-plans">Повернутися до тарифів</button></div>`);}
  function activatePlan(name){prefs.plan=name;savePrefs();openModal('План активовано',`<div class="success-state">${icon('check')}<h3>ChatGPT ${esc(name)}</h3><p>План позначено активним тільки в цьому браузері. Гроші не списувалися, реальної підписки немає.</p><button class="modal-action" data-action="close-modal">Чудово</button></div>`);notify(`План ${name} вибрано`);}

  // Settings details use real local controls and persist to this browser.
  function toggleRow(key,label,desc='') {const on=key.startsWith('plugin')?!!prefs.plugins[key.slice(6).toLowerCase()]:!!prefs[key];return `<div class="pref-row"><div><strong>${esc(label)}</strong>${desc?`<small>${esc(desc)}</small>`:''}</div><button class="switch ${on?'on':''}" role="switch" aria-checked="${on}" data-pref-toggle="${esc(key)}" aria-label="${esc(label)}"><i></i></button></div>`;}
  function selectRow(key,label,values,desc='') {const labels={theme:{dark:'Темна',light:'Світла',system:'Системна'},voiceLanguage:{'uk-UA':'Українська','en-US':'English','pl-PL':'Polski'},voiceSpeed:{'0.8':'Повільна','1':'Звичайна','1.2':'Швидша','1.5':'Швидка'}};return `<label class="pref-field"><span><strong>${esc(label)}</strong>${desc?`<small>${esc(desc)}</small>`:''}</span><select data-pref-select="${esc(key)}">${values.map(v=>`<option value="${esc(v)}" ${prefs[key]===v?'selected':''}>${esc(labels[key]?.[v]||v)}</option>`).join('')}</select></label>`;}
  function settingDetail(name){
    const connections=['Електронна пошта','Календар','Контакти','Нагадування'];
    if(connections.includes(name)){const on=!!prefs.connected[name];const desc={'Електронна пошта':'Для доступу до поштової скриньки потрібно пройти авторизацію у відповідному сервісі.','Календар':'Для синхронізації календаря потрібна авторизація у відповідному сервісі.','Контакти':'Доступ до адресної книги потребує окремого дозволу.','Нагадування':'Синхронізація системних нагадувань потребує відповідного дозволу.'}[name];openModal(name,`<p>${desc}</p><div class="integration-status ${on?'connected':''}"><span class="status-dot"></span>${on?'Увімкнено':'Не підключено'}</div><div class="modal-actions"><button class="${on?'secondary-action':'modal-action'}" data-action="toggle-connection" data-name="${esc(name)}">${on?'Від’єднати':'Підключити'}</button></div>`);return;}
    const views={
      'Плагіни':`<p>Керуй доступними локальними перемикачами інструментів. Зовнішні сервіси не підключаються.</p>${toggleRow('pluginBrowser','Веб-пошук','Керує доступністю інструмента пошуку')}${toggleRow('pluginCalculator','Калькулятор','Локальний інструмент обчислень')}${toggleRow('pluginNotes','Нотатки','Перемикач нотаток')}`,
      'Пам’ять':`<p>Налаштуй персональну пам’ять ChatGPT.</p>${toggleRow('memoryEnabled','Використовувати пам’ять','Зберігати вподобання в цьому браузері')}${toggleRow('chatHistoryReference','Посилатися на історію чатів','Враховувати локальні розмови') }<label class="pref-field"><span><strong>Нотатка для пам’яті</strong><small>Зберігається тільки у цьому браузері.</small></span><textarea data-pref-text="memoryNote" rows="3" placeholder="Що варто пам’ятати">${esc(prefs.memoryNote)}</textarea></label>`,
      'Стиль спілкування':`${selectRow('style','Стиль відповідей',['Стандартно','Дружній','Професійний','Лаконічний','Докладний'])}${selectRow('personality','Тон',['Дружній','Нейтральний','Офіційний','Грайливий'])}<label class="pref-field"><span><strong>Власні інструкції</strong><small>Побажання до відповідей.</small></span><textarea data-pref-text="customInstructions" rows="4" placeholder="Як має відповідати асистент">${esc(prefs.customInstructions)}</textarea></label>`,
      'Паролі':`<div class="empty-panel compact-empty"><div class="empty-illustration">${icon('lock')}</div><h3>Немає збережених паролів</h3><p>ChatGPT не збирає й не зберігає паролі.</p></div>`,
      'Місцезнаходження':`<p>Рівень доступу до геолокації визначається налаштуваннями браузера.</p>${selectRow('location','Рівень доступу',['Вимкнено','Приблизне','Точне'])}`,
      'Обліковий запис':`<div class="profile-editor"><div class="avatar-large">F</div><div><strong>${esc(prefs.profileName)}</strong><small>${esc(prefs.profileEmail||'Електронну пошту не додано')}</small></div></div><label class="pref-field"><span><strong>Ім’я профілю</strong></span><input data-pref-text="profileName" value="${esc(prefs.profileName)}" maxlength="48"></label><label class="pref-field"><span><strong>Електронна пошта</strong></span><input data-pref-text="profileEmail" type="email" value="${esc(prefs.profileEmail)}" placeholder="name@example.com"></label>${toggleRow('ageVerified','Вік підтверджено','Позначка профілю')}<div class="modal-actions"><button class="modal-action" data-action="save-profile">Зберегти профіль</button></div>`,
      'Додати обліковий запис':`<p>Створи додатковий профіль на цьому пристрої.</p><label class="pref-field"><span><strong>Ім’я профілю</strong></span><input id="newProfileName" maxlength="48" placeholder="Мій профіль"></label><label class="pref-field"><span><strong>Електронна пошта (необов’язково)</strong></span><input id="newProfileEmail" type="email" placeholder="name@example.com"></label><div class="modal-actions"><button class="modal-action" data-action="add-profile">Створити локальний профіль</button></div>`,
      'Персоналізація ChatGPT':`<p>Налаштуй спосіб спілкування, локальну пам’ять і доступні інструменти.</p><div class="personalization-links"><button data-open-setting="Стиль спілкування">${icon('sliders')}<span><strong>Стиль спілкування</strong><small>${esc(prefs.style)} · ${esc(prefs.personality)}</small></span>${icon('chevron')}</button><button data-open-setting="Пам’ять">${icon('book')}<span><strong>Пам’ять</strong><small>${prefs.memoryEnabled?'Увімкнено':'Вимкнено'}</small></span>${icon('chevron')}</button><button data-open-setting="Плагіни">${icon('plugin')}<span><strong>Плагіни</strong><small>${Object.values(prefs.plugins).filter(Boolean).length} активні</small></span>${icon('chevron')}</button></div>${toggleRow('memoryEnabled','Використовувати пам’ять')}${toggleRow('chatHistoryReference','Посилатися на історію чатів')}`,
      'Загальні':`${selectRow('theme','Тема',['dark','light','system'])}${selectRow('language','Мова інтерфейсу',['Українська'])}${toggleRow('compactMode','Компактний інтерфейс','Менші відступи й елементи')}${toggleRow('saveHistory','Зберігати історію чатів','Вимкнення не записуватиме нові чати')}`,
      'Сповіщення':`${toggleRow('notifications','Усі сповіщення')}${toggleRow('emailNotifications','Електронні сповіщення')}`,
      'Голосові функції':`${selectRow('voiceLanguage','Мова розпізнавання',['uk-UA','en-US','pl-PL'])}${selectRow('voiceSpeed','Швидкість озвучення',['0.8','1','1.2','1.5'])}${toggleRow('voicePlayback','Озвучувати відповіді')}`,
      'Захист':`${toggleRow('saveHistory','Зберігати історію чатів')}${toggleRow('shareUsage','Допомагати покращувати ChatGPT','Локальний перемикач' )}${toggleRow('confirmSensitive','Підтверджувати важливі дії')}<p class="settings-footnote">Ці параметри зберігаються локально та не замінюють серверний захист або автентифікацію.</p>`,
      'Вхід та авторизація':`<div class="integration-status connected"><span class="status-dot"></span>Профіль на цьому пристрої активний</div><p>Вхід через Google, Apple або пароль не підключений.</p><div class="modal-actions"><button class="secondary-action" data-action="reset-local-profile">Скинути локальний профіль</button></div>`,
      'Віддалене керування':`${toggleRow('remoteControl','Дозволити віддалене керування','Локальний перемикач інтерфейсу')}<p class="settings-footnote">Це не відкриває віддалений доступ до пристрою.</p>`,
      'Сховище':`<div class="storage-meter"><div><span>Чати</span><strong>${chats.length}</strong></div><div><span>Файли бібліотеки</span><strong>${files.length}</strong></div><div><span>Завдання</span><strong>${tasks.length}</strong></div></div><div class="modal-actions modal-actions-stack"><button class="secondary-action" data-action="clear-library">Очистити бібліотеку</button><button class="secondary-action" data-action="clear-tasks">Очистити завдання</button><button class="secondary-action danger-text" data-action="clear-chats-confirm">Очистити історію чатів</button></div>`,
      'Керування даними':`<p>Завантаж локальну копію ChatGPT або очисти дані, збережені в цьому браузері.</p><div class="modal-actions modal-actions-stack"><button class="modal-action" data-action="export-data">Експортувати всі дані JSON</button><button class="secondary-action" data-action="export-all">Експортувати лише чати</button><button class="secondary-action danger-text" data-action="clear-chats-confirm">Видалити всі чати</button></div><p class="settings-footnote">Експорт містить чати, завдання, список файлів і налаштування. Самі файли бібліотеки в JSON не вбудовуються.</p>`,
      'Налаштування реклами':`${toggleRow('personalizedAds','Персоналізована реклама','Керуй персоналізацією рекламного вмісту')}`
    };
    openModal(name,views[name]||`<p>Налаштування «${esc(name)}».</p><p class="settings-footnote">Зміни зберігаються локально в браузері.</p>`, 'Зміни зберігаються автоматично');
  }
  function updateConfigValues(){
    $$('[data-config]').forEach(b=>{const n=b.dataset.config,v=b.querySelector('.config-value,.config-connect');if(!v)return;
      if(['Електронна пошта','Календар','Контакти','Нагадування'].includes(n)){const on=!!prefs.connected[n];v.textContent=on?'Демо-підключено':'Підключити';v.classList.toggle('config-connect',!on);v.classList.toggle('config-value',on);}
      else if(n==='Стиль спілкування')v.textContent=prefs.style;else if(n==='Пам’ять')v.textContent=prefs.memoryEnabled?'Увімкнено':'Вимкнено';else if(n==='Паролі')v.textContent='Записів: 0';else if(n==='Місцезнаходження')v.textContent=prefs.location;else if(n==='Плагіни')v.textContent=`${Object.values(prefs.plugins).filter(Boolean).length} активні`;
    });
  }
  function downloadJson(filename,data){const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;a.click();URL.revokeObjectURL(url);notify('Експорт підготовлено');}

  // Tasks: create, complete, filter and delete local reminders.
  function renderTasks(){
    const list=tasks.filter(t=>t.completed===(taskFilter==='completed')).sort((a,b)=>(a.due||'').localeCompare(b.due||''));
    el.taskEmpty.classList.toggle('hidden',list.length>0);el.taskList.classList.toggle('hidden',!list.length);el.taskList.innerHTML='';
    list.forEach(t=>{const row=document.createElement('article');row.className=`task-card ${t.completed?'is-complete':''}`;const due=t.due?new Date(`${t.due}T${t.time||'09:00'}`).toLocaleString('uk-UA',{dateStyle:'medium',timeStyle:'short'}):'Без дати';row.innerHTML=`<button class="task-check ${t.completed?'checked':''}" data-task-action="toggle" data-id="${esc(t.id)}" aria-label="Змінити статус">${icon('check')}</button><div class="task-card-copy"><strong>${esc(t.title)}</strong><span>${esc(due)}</span>${t.note?`<small>${esc(t.note)}</small>`:''}</div><button class="task-delete" data-task-action="delete" data-id="${esc(t.id)}" aria-label="Видалити">${icon('close')}</button>`;el.taskList.appendChild(row);});
  }
  function createTaskDialog(){
    const d=new Date(),today=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    openModal('Нове завдання',`<form id="taskForm" class="modal-form"><label>Назва завдання<input name="title" maxlength="80" required placeholder="Наприклад, підготувати презентацію"></label><div class="form-two"><label>Дата<input name="due" type="date" min="${today}" value="${today}"></label><label>Час<input name="time" type="time" value="09:00"></label></div><label>Нотатка (необов’язково)<textarea name="note" rows="3" maxlength="240" placeholder="Деталі або контекст"></textarea></label><button class="modal-action" type="submit">Зберегти завдання</button></form>`);
    $('#taskForm').addEventListener('submit',e=>{e.preventDefault();const f=new FormData(e.currentTarget),title=String(f.get('title')||'').trim();if(!title)return;tasks.push({id:`task-${Date.now()}`,title,due:String(f.get('due')||''),time:String(f.get('time')||''),note:String(f.get('note')||'').trim(),completed:false,created:Date.now()});save(KEY.tasks,tasks);taskFilter='upcoming';$$('[data-task-filter]').forEach(b=>b.classList.toggle('selected',b.dataset.taskFilter==='upcoming'));el.modal.classList.add('hidden');renderTasks();notify('Завдання додано');});
  }
  function addFile(file){files.unshift({id:`file-${Date.now()}-${Math.random().toString(16).slice(2,6)}`,name:file.name,size:file.size,type:file.type||'Файл',added:Date.now()});save(KEY.files,files);renderLibrary();}
  function renderLibrary(){
    const list=files.filter(f=>libraryFilter==='all'||(libraryFilter==='images'?f.type.startsWith('image/'):!f.type.startsWith('image/')));
    el.libraryEmpty.classList.toggle('hidden',list.length>0);el.libraryItems.classList.toggle('hidden',!list.length);el.libraryItems.innerHTML='';
    list.forEach(f=>{const row=document.createElement('article');row.className='library-file';const size=f.size<1024?`${f.size} Б`:f.size<1048576?`${(f.size/1024).toFixed(1)} КБ`:`${(f.size/1048576).toFixed(1)} МБ`;row.innerHTML=`<span class="library-file-icon">${icon(f.type.startsWith('image/')?'image':'file')}</span><span class="library-file-copy"><strong>${esc(f.name)}</strong><small>${esc(size)} · ${new Date(f.added).toLocaleDateString('uk-UA')}</small></span><button data-library-delete="${esc(f.id)}" aria-label="Видалити файл">${icon('close')}</button>`;el.libraryItems.appendChild(row);});
    $$('[data-library-filter]').forEach(b=>b.classList.toggle('selected',b.dataset.libraryFilter===libraryFilter));
  }
  function searchChats(query){
    const q=query.trim().toLowerCase();
    if(!q){el.searchResults.classList.add('hidden');el.searchResults.innerHTML='';$('#searchEmpty').classList.remove('hidden');return;}
    const chatHits=chats.filter(c=>c.title.toLowerCase().includes(q)||c.messages.some(m=>m.text.toLowerCase().includes(q))).slice(0,12);
    const fileHits=files.filter(f=>f.name.toLowerCase().includes(q)).slice(0,10);
    const projectHits=read('ChatGPT.projects',[]).filter(x=>String(x.name||'').toLowerCase().includes(q)).slice(0,10);
    $('#searchEmpty').classList.add('hidden');el.searchResults.classList.remove('hidden');el.searchResults.innerHTML='';
    if(!chatHits.length&&!fileHits.length&&!projectHits.length){el.searchResults.innerHTML='<p class="no-results">Нічого не знайдено. Спробуй інші слова.</p>';return;}
    const group=(label,items)=>{if(!items.length)return '';return `<div class="search-result-group"><h3 class="search-section-label">${label}</h3>${items.join('')}</div>`;};
    const chatsHtml=chatHits.map(c=>{const match=c.messages.find(m=>m.text.toLowerCase().includes(q));return `<button class="search-result-item" data-search-chat="${esc(c.id)}">${icon('chat')}<span><strong>${esc(c.title)}</strong><small>${esc((match?.text||'Розмова').slice(0,110))}</small></span>${icon('chevron')}</button>`;});
    const filesHtml=fileHits.map(f=>`<button class="search-result-item" data-search-file="${esc(f.id)}">${icon(f.type.startsWith('image/')?'image':'file')}<span><strong>${esc(f.name)}</strong><small>Файл у бібліотеці</small></span>${icon('chevron')}</button>`);
    const projectsHtml=projectHits.map(x=>`<button class="search-result-item" data-search-project="${esc(x.id)}">${icon('folder')}<span><strong>${esc(x.name)}</strong><small>Проєкт</small></span>${icon('chevron')}</button>`);
    el.searchResults.innerHTML=group('Чати',chatsHtml)+group('Файли',filesHtml)+group('Проєкти',projectsHtml);
  }

  // Голос: спільний слухач для диктування та голосового чату.
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  const ERR={'not-allowed':'Дозволь доступ до мікрофона в налаштуваннях браузера','service-not-allowed':'Розпізнавання вимкнене в браузері або системі','audio-capture':'Мікрофон не знайдено','network':'Для розпізнавання потрібен інтернет','language-not-supported':'Ця мова не підтримується'};
  function listen(onText,onFail){
    if(!SR){onFail('Цей браузер не підтримує розпізнавання голосу. Спробуй Chrome, Edge або Safari');return null;}
    let alive=true,base='',done='',rec,quick=0,started=0;
    const run=()=>{rec=new SR();rec.lang=prefs.voiceLanguage||'uk-UA';rec.continuous=true;rec.interimResults=true;started=Date.now();
      rec.onresult=e=>{if(!alive)return;let f='',t='';for(const r of e.results){if(r.isFinal)f+=r[0].transcript+' ';else t+=r[0].transcript;}done=f;onText((base+f+t).replace(/\s+/g,' ').trim());};
      rec.onerror=e=>{if(alive&&ERR[e.error]){alive=false;onFail(ERR[e.error]);}};
      rec.onend=()=>{if(!alive)return;base+=done;done='';quick=Date.now()-started<800?quick+1:0;if(quick>4){alive=false;onFail('Мікрофон постійно вимикається');return;}setTimeout(()=>alive&&run(),150);};
      try{rec.start();}catch{alive=false;onFail('Не вдалося запустити мікрофон');}};
    run();
    return {stop(){alive=false;try{rec.abort();}catch{}}};
  }
  function speechInput(){
    if(dictation)return;
    const bar=$('#dictateBar'),out=$('#dictateText'),wave=$('#dictateWave');
    const d=dictation={text:''};
    out.textContent='Говори…';wave.innerHTML='<i></i>'.repeat(28);wave.classList.remove('live');bar.classList.remove('hidden');
    d.l=listen(t=>{d.text=t;out.textContent=t||'Говори…';},m=>{notify(m);endDictation(true);});
    if(!d.l){endDictation(false);return;}
    // Жива хвиля лише на комп’ютері: на телефонах другий доступ до мікрофона заважає розпізнаванню.
    if(!/Android|iPhone|iPad/i.test(navigator.userAgent)&&navigator.mediaDevices?.getUserMedia)navigator.mediaDevices.getUserMedia({audio:true}).then(stream=>{
      if(dictation!==d){stream.getTracks().forEach(t=>t.stop());return;}
      d.stream=stream;d.ctx=new AudioContext();const an=d.ctx.createAnalyser();an.fftSize=64;d.ctx.createMediaStreamSource(stream).connect(an);
      const data=new Uint8Array(an.frequencyBinCount),bars=[...wave.children];wave.classList.add('live');
      (function draw(){if(dictation!==d)return;an.getByteFrequencyData(data);bars.forEach((b,i)=>b.style.height=`${4+data[i%24]/255*22}px`);requestAnimationFrame(draw);})();
    }).catch(()=>{});
  }
  function endDictation(keep){
    const d=dictation;if(!d)return;dictation=null;d.l?.stop();d.stream?.getTracks().forEach(t=>t.stop());d.ctx?.close();
    $('#dictateBar').classList.add('hidden');
    if(keep&&d.text){el.input.value=`${el.input.value.trim()} ${d.text}`.trim();updateComposer();el.input.focus();}
  }
  function voiceStatus(state,title,caption=''){el.voice.dataset.state=state;$('#voiceTitle').textContent=title;$('#voiceCaption').textContent=caption;}
  function startVoice(){
    endDictation(false);backToChat();closeOverlays();toggleModelMenu(false);stopSpeech();
    voiceMode=true;session={muted:false,text:''};
    $('#voiceMute').setAttribute('aria-pressed','false');el.voice.classList.remove('hidden');hearTurn();
  }
  function hearTurn(){
    const s=session;if(!s)return;clearTimeout(s.timer);s.l?.stop();s.text='';
    if(s.muted){voiceStatus('idle','Мікрофон вимкнено');return;}
    voiceStatus('listening','Слухаю','Говори, я відповім після паузи');
    s.l=listen(t=>{if(session!==s||!t)return;s.text=t;$('#voiceCaption').textContent=t;clearTimeout(s.timer);s.timer=setTimeout(answerTurn,1500);},
      m=>{if(session===s)voiceStatus('idle','Мікрофон недоступний',m);});
  }
  function pushMessage(role,text){
    const message={id:`message-${Date.now()}-${role}`,role,text,attachments:[]};
    if(temporary)temporaryMessages.push(message);
    else{const chat=getChat()||createChat(text);chat.messages.push(message);chat.updated=Date.now();saveChats();renderRecent();}
    el.empty.classList.add('hidden');el.temp.classList.add('hidden');el.chat.classList.remove('hidden');addMessage(role,text,message);
  }
  async function answerTurn(){
    const s=session;if(!s||!s.text)return;clearTimeout(s.timer);s.l?.stop();
    const prompt=s.text;s.text='';pushMessage('user',prompt);voiceStatus('thinking','Аналізується',prompt);
    try{
      const reply=await requestAssistant(messageList(),()=>voiceStatus('thinking','Формую відповідь',prompt),status=>voiceStatus('thinking',status,prompt));
      if(session!==s)return;
      if(!reply.trim())throw new Error('Модель повернула порожню відповідь.');
      pushMessage('assistant',reply);voiceStatus('speaking','Відповідаю',reply);
      const next=()=>{if(session===s&&el.voice.dataset.state==='speaking'){clearTimeout(s.timer);hearTurn();}};
      if(!window.speechSynthesis){s.timer=setTimeout(next,4000);return;}
      const u=s.utterance=new SpeechSynthesisUtterance(reply);u.lang=prefs.voiceLanguage||'uk-UA';u.rate=Number(prefs.voiceSpeed)||1;
      const v=speechSynthesis.getVoices().find(x=>x.lang.replace('_','-').startsWith(u.lang.slice(0,2)));if(v)u.voice=v;
      u.onend=u.onerror=next;speechSynthesis.speak(u);s.timer=setTimeout(next,4000+reply.length*120);
    }catch(error){if(session===s)voiceStatus('idle','Помилка запиту',error.message||'Не вдалося отримати відповідь.');}
  }
  function endVoice(){
    const s=session;session=null;voiceMode=false;if(s){clearTimeout(s.timer);s.l?.stop();}
    stopSpeech();el.voice.classList.add('hidden');if(!temporary&&activeId)renderConversation();updateComposer();
  }
  document.body.appendChild(el.voice);
  $('#dictateCancel').onclick=()=>endDictation(false);$('#dictateOk').onclick=()=>endDictation(true);
  $('#voiceOrb').onclick=()=>{const st=el.voice.dataset.state;if(st==='listening')answerTurn();else if(st!=='thinking'){stopSpeech();hearTurn();}};
  $('#voiceMute').onclick=e=>{const s=session;if(!s)return;s.muted=!s.muted;e.currentTarget.setAttribute('aria-pressed',String(s.muted));s.l?.stop();stopSpeech();hearTurn();};
  document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;endDictation(false);if(voiceMode)endVoice();});
  function sendImagePrompt(text=el.imagePrompt.value){text=String(text||'').trim();if(!text){el.imagePrompt.focus();return;}backToChat();newChat();el.input.value=`Створи зображення: ${text}`;updateComposer();sendMessage();}
  function imageSpeech(){const SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR){notify('Голосове введення не підтримується');return;}const r=new SR();r.lang=prefs.voiceLanguage||'uk-UA';r.onresult=e=>el.imagePrompt.value=`${el.imagePrompt.value}${el.imagePrompt.value?' ':''}${e.results[0][0].transcript}`;r.onerror=()=>notify('Не вдалося розпізнати голос');r.start();}

  function projectList(){const ps=read('ChatGPT.projects',[]);return ps.length?`<div class="project-list">${ps.map(p=>`<div>${icon('folder')}<span>${esc(p.name)}</span></div>`).join('')}</div>`:'<p class="settings-footnote">Проєктів ще немає.</p>';}
  function exploreCard(card){
    const type=card.dataset.explore;
    const html={
      gpts:`<p>Обери помічника, щоб почати розмову з готовим запитом.</p><div class="explore-modal-list"><button data-start-prompt="Допоможи мені навчатися: пояснюй складні теми простими словами.">${icon('book')}<span><strong>Навчальний помічник</strong><small>Пояснення, конспекти та тренування</small></span></button><button data-start-prompt="Допоможи написати, перевірити й покращити текст.">${icon('pencil')}<span><strong>Редактор текстів</strong><small>Граматика, тон і структура</small></span></button><button data-start-prompt="Допоможи спланувати мій проєкт поетапно.">${icon('grid')}<span><strong>Планувальник</strong><small>Плани та контрольні списки</small></span></button></div>`,
      apps:`<p>Керуй доступом до підключених сервісів.</p>${['Електронна пошта','Календар','Контакти','Нагадування'].map(n=>`<div class="pref-row"><div><strong>${esc(n)}</strong><small>${prefs.connected[n]?'Увімкнено':'Не підключено'}</small></div><button class="secondary-action compact-button" data-action="toggle-connection" data-name="${esc(n)}">${prefs.connected[n]?'Від’єднати':'Підключити'}</button></div>`).join('')}`,
      projects:`<p>Створи тематичний простір. Проєкти зберігаються локально в браузері.</p><label class="pref-field"><span><strong>Назва проєкту</strong></span><input id="projectName" maxlength="50" placeholder="Наприклад, Навчання"></label><div class="modal-actions"><button class="modal-action" data-action="create-project">Створити проєкт</button></div><div id="projectList">${projectList()}</div>`,
      learn:`<p>Спробуй один із готових запитів:</p><div class="explore-modal-list"><button data-start-prompt="Поясни мені цю тему простими словами та наведи приклад.">${icon('bulb')}<span><strong>Розібрати складну тему</strong><small>Просте пояснення з прикладами</small></span></button><button data-start-prompt="Перевір цей текст на помилки й запропонуй покращення.">${icon('pencil')}<span><strong>Покращити текст</strong><small>Граматика, тон і чіткість</small></span></button><button data-start-prompt="Склади план на тиждень для моїх цілей.">${icon('calendar')}<span><strong>Скласти план</strong><small>Розбий ціль на кроки</small></span></button></div>`
    };
    openModal(({gpts:'GPT',apps:'Застосунки',projects:'Проєкти',learn:'Навчання'})[type]||'Ознайомитися',html[type]||'<p>Вибери інструмент.</p>');
  }

  // Main event handlers
  el.menu.onclick=openSidebar;el.scrim.onclick=closeSidebar;el.upgrade.onclick=openUpgrade;
  el.input.addEventListener('input',updateComposer);el.input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();sendMessage();}});el.send.onclick=()=>sendMessage();el.voiceBtn.onclick=startVoice;el.mic.onclick=speechInput;
  $('#voiceClose').onclick=()=>endVoice(true);el.plus.onclick=()=>el.attachMenu.classList.toggle('hidden');
  el.modelPickerBtn.onclick=e=>{e.stopPropagation();toggleModelMenu();};
  el.modelMenu.addEventListener('click',e=>{e.stopPropagation();const b=e.target.closest('button');if(!b)return;const act=b.dataset.act;
    if(b.dataset.model){prefs.selectedModel=b.dataset.model;savePrefs();menuView='effort';renderPill();renderModelMenu();}
    else if(act==='list'){menuView='list';renderModelMenu();}
    else if(act==='fast'){prefs.fastMode=!prefs.fastMode;savePrefs();renderPill();renderModelMenu();}
    else if(act==='reset'){prefs.fastMode=false;setEffort(4);renderModelMenu();}
    else if(act==='max')setEffort(5);});
  el.modelMenu.addEventListener('input',e=>{if(e.target.id!=='mmRange')return;const r=e.target;cancelAnimationFrame(r.raf);r.style.setProperty('--p',r.value/5);setEffort(Math.round(r.value),true);});
  el.modelMenu.addEventListener('change',e=>{if(e.target.id==='mmRange')glide(e.target,effortIndex());});
  el.modelMenu.addEventListener('keydown',e=>{const d={ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1}[e.key];if(e.target.id==='mmRange'&&d){e.preventDefault();setEffort(Math.min(5,Math.max(0,effortIndex()+d)));}});
  document.addEventListener('click',e=>{if(!el.modelPicker.contains(e.target))toggleModelMenu(false);});
  $('#composer').addEventListener('click',e=>{
    if(e.target.closest('button, .model-picker, .attachment-preview, input'))return;
    if(document.activeElement!==el.input)el.input.focus({preventScroll:true});
  });
  el.input.addEventListener('focus',()=>$('#composer').classList.add('is-focused'));
  el.input.addEventListener('blur',()=>$('#composer').classList.remove('is-focused'));
  $('#attachFile').onclick=()=>{el.attachMenu.classList.add('hidden');el.fileInput.accept='*/*';el.fileInput.multiple=true;el.fileInput.click();};
  $('#attachImage').onclick=()=>{el.attachMenu.classList.add('hidden');el.fileInput.accept='image/*';el.fileInput.multiple=true;el.fileInput.click();};
  $('#attachText').onclick=()=>{el.attachMenu.classList.add('hidden');el.input.focus();};
  el.fileInput.addEventListener('change',async()=>{
    const chosen=[...(el.fileInput.files||[])];if(!chosen.length)return;
    if(currentPage==='images'||currentPage==='library'){
      chosen.forEach(f=>addFile(f));
      if(currentPage==='images')el.imagePrompt.value=`${el.imagePrompt.value}${el.imagePrompt.value?' ':''}${chosen.map(f=>`[Додано файл: ${f.name}]`).join(' ')}`;
      notify(`Додано файлів: ${chosen.length}`);
    }else{
      const room=Math.max(0,6-pendingAttachments.length);const accepted=chosen.slice(0,room);
      for(const f of accepted){const attachment=await makeAttachment(f);pendingAttachments.push(attachment);addFile(f);}
      updateComposer();
      if(chosen.length>room)notify('Можна додати не більше шести вкладень до одного повідомлення');
      else notify(`Додано вкладень: ${accepted.length}`);
    }
    el.fileInput.value='';
  });
  el.attachmentPreview.addEventListener('click',e=>{const b=e.target.closest('.attachment-remove');if(!b)return;const tile=b.closest('.attachment-thumb');const index=[...el.attachmentPreview.children].indexOf(tile);if(index>=0)pendingAttachments.splice(index,1);updateComposer();});

  $$('.quick-action').forEach(b=>b.onclick=()=>{const p=b.dataset.prompt||'';if(p.toLowerCase().includes('голосовий'))startVoice();else{el.input.value=p;updateComposer();el.input.focus();}});

  $('#sidebarSearch').onclick=openSearch;$('#newChatBtn').onclick=newChat;$('#profileBtn').onclick=openSettings;$('#viewAll').onclick=openSearch;
  $$('.primary-nav [data-panel]').forEach(b=>b.onclick=()=>{closeSidebar();openSection(b.dataset.panel);});
  $('#sectionMenu').onclick=openSidebar;$('#sectionNewChat').onclick=newChat;$('#advancedSettings').onclick=()=>settingDetail('Керування даними');
  $$('[data-config]').forEach(b=>b.onclick=()=>settingDetail(b.dataset.config));$$('[data-setting]').forEach(b=>b.onclick=()=>settingDetail(b.dataset.setting));
  $('#promoUpgrade').onclick=openUpgrade;$('#settingsInfo').onclick=()=>showModal('Про застосунок','Це незалежний інтерфейс, який генерує відповіді через OpenAI API за твоїм ключем. Ключ зберігається на локальному сервері у файлі .env, а не в браузері. Підписка ChatGPT та оплата API обліковуються окремо.','Зрозуміло');
  $('#settingsClose').onclick=()=>el.settings.classList.add('hidden');
  $('#logoutBtn').onclick=()=>openModal('Вийти з профілю?','<p>Завершити сеанс і очистити локальний профіль?</p><div class="modal-actions"><button class="secondary-action" data-action="close-modal">Скасувати</button><button class="modal-action danger-button" data-action="reset-local-profile">Вийти</button></div>');

  $$('[data-image-tab]').forEach(b=>b.onclick=()=>{$$('[data-image-tab]').forEach(t=>{t.classList.toggle('active',t===b);t.setAttribute('aria-selected',String(t===b));});const templates=b.dataset.imageTab==='templates';$$('.gallery-card').forEach((c,i)=>c.classList.toggle('template-hidden',templates?i<3:i>=6));});
  $$('.gallery-card').forEach(b=>b.onclick=()=>{el.imagePrompt.value=b.dataset.prompt||'';el.imagePrompt.focus();});
  $('#imageSend').onclick=()=>sendImagePrompt();el.imagePrompt.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();sendImagePrompt();}});$('#imageAttach').onclick=()=>{el.fileInput.accept='image/*';el.fileInput.click();};$('#imageMic').onclick=imageSpeech;

  $('#createTask').onclick=createTaskDialog;
  $$('[data-task-filter]').forEach(b=>b.onclick=()=>{taskFilter=b.dataset.taskFilter;$$('[data-task-filter]').forEach(x=>x.classList.toggle('selected',x===b));renderTasks();});
  el.taskList.addEventListener('click',e=>{const b=e.target.closest('[data-task-action]');if(!b)return;const t=tasks.find(x=>x.id===b.dataset.id);if(!t)return;if(b.dataset.taskAction==='toggle')t.completed=!t.completed;else tasks=tasks.filter(x=>x.id!==t.id);save(KEY.tasks,tasks);renderTasks();notify(b.dataset.taskAction==='delete'?'Завдання видалено':t.completed?'Завдання завершено':'Завдання повернено до майбутніх');});
  $('#libraryUpload').onclick=()=>{el.fileInput.accept='*/*';el.fileInput.click();};
  $$('[data-library-filter]').forEach(b=>b.onclick=()=>{libraryFilter=b.dataset.libraryFilter;renderLibrary();});
  el.libraryItems.addEventListener('click',e=>{const b=e.target.closest('[data-library-delete]');if(!b)return;files=files.filter(x=>x.id!==b.dataset.libraryDelete);save(KEY.files,files);renderLibrary();notify('Файл видалено з бібліотеки');});
  $('#exploreSearch').addEventListener('input',()=>{const q=$('#exploreSearch').value.trim().toLowerCase();$$('.explore-card').forEach(c=>c.classList.toggle('hidden',!c.textContent.toLowerCase().includes(q)));});
  $$('.explore-card').forEach(b=>b.onclick=()=>exploreCard(b));

  el.searchInput.addEventListener('input',()=>searchChats(el.searchInput.value));
  el.searchResults.addEventListener('click',e=>{
    const chat=e.target.closest('[data-search-chat]');if(chat){loadChat(chat.dataset.searchChat);return;}
    const file=e.target.closest('[data-search-file]');if(file){const f=files.find(x=>x.id===file.dataset.searchFile);libraryFilter=f?.type?.startsWith('image/')?'images':'files';openSection('library');renderLibrary();if(f)notify(`Знайдено у бібліотеці: ${f.name}`);return;}
    const project=e.target.closest('[data-search-project]');if(project){const p=read('ChatGPT.projects',[]).find(x=>x.id===project.dataset.searchProject);openSection('explore');exploreCard({dataset:{explore:'projects'}});if(p)notify(`Проєкт: ${p.name}`);}
  });
  $('#searchClose').onclick=()=>{el.search.classList.add('hidden');el.searchInput.value='';searchChats('');};
  $('#modalClose').onclick=()=>el.modal.classList.add('hidden');el.modal.addEventListener('click',e=>{if(e.target===el.modal)el.modal.classList.add('hidden');});
  $('#tempLearn').onclick=()=>showModal('Тимчасовий чат','Повідомлення цього режиму не додаються до історії ChatGPT. Вони залишаються лише у поточній відкритій вкладці.');
  $('#personalizedBtn').onclick=()=>{prefs.temporaryPersonalized=!prefs.temporaryPersonalized;savePrefs();$('#personalizedBtn').innerHTML=`${prefs.temporaryPersonalized?'Персоналізований':'Без персоналізації'} ${icon('chevron')}`;notify(prefs.temporaryPersonalized?'Персоналізацію ввімкнено':'Персоналізацію вимкнено');};

  // Modal click delegation handles forms, toggles, upgrades, confirmations and chat actions.
  el.modalContent.addEventListener('click',e=>{
    const sw=e.target.closest('[data-pref-toggle]');
    if(sw){const k=sw.dataset.prefToggle;if(k.startsWith('plugin')){const pk=k.slice(6).toLowerCase();prefs.plugins[pk]=!prefs.plugins[pk];}else prefs[k]=!prefs[k];savePrefs();settingDetail($('#modalContent h2')?.textContent||'Загальні');return;}
    const chosen=e.target.closest('.plan-select[data-plan]');if(chosen&&!chosen.disabled){checkout(chosen.dataset.plan);return;}
    const start=e.target.closest('[data-start-prompt]');if(start){const p=start.dataset.startPrompt;el.modal.classList.add('hidden');newChat();el.input.value=p;updateComposer();el.input.focus();return;}
    const openSetting=e.target.closest('[data-open-setting]');if(openSetting){settingDetail(openSetting.dataset.openSetting);return;}
    const b=e.target.closest('[data-action]');if(!b)return;const a=b.dataset.action;
    if(a==='close-modal')el.modal.classList.add('hidden');
    else if(a==='message-copy'){const m=selectedMessage;el.modal.classList.add('hidden');if(m)copyMessage(m.text);}
    else if(a==='message-share'){const m=selectedMessage;el.modal.classList.add('hidden');if(m)shareMessage(m.text);}
    else if(a==='message-regenerate'){const m=selectedMessage;el.modal.classList.add('hidden');if(m)regenerateMessage(m);}
    else if(a==='message-select'){const m=selectedMessage;el.modal.classList.add('hidden');if(m)selectMessageText(m);}
    else if(a==='message-report'){openModal('Повідомити про проблему',`<p>Що не так із цією відповіддю?</p><div class="modal-menu-list"><button data-action="report-reason" data-reason="incorrect">${icon('alert')} Неточна інформація</button><button data-action="report-reason" data-reason="unhelpful">${icon('thumb-down')} Не допомогла</button><button data-action="report-reason" data-reason="other">${icon('more')} Інша проблема</button></div>`);}
    else if(a==='report-reason'){const reports=read('ChatGPT.reports',[]);reports.unshift({reason:b.dataset.reason,text:selectedMessage?.text||'',created:Date.now()});save('ChatGPT.reports',reports.slice(0,50));el.modal.classList.add('hidden');notify('Відгук збережено');}
    else if(a==='confirm-plan')activatePlan(b.dataset.plan);
    else if(a==='free-plan'){prefs.plan='Free';savePrefs();openUpgrade();notify('Безкоштовний план активовано');}
    else if(a==='back-plans')openUpgrade();
    else if(a==='toggle-connection'){const n=b.dataset.name;prefs.connected[n]=!prefs.connected[n];savePrefs();if($('#modalContent h2')?.textContent==='Застосунки')exploreCard({dataset:{explore:'apps'}});else settingDetail(n);}
    else if(a==='create-project'){const name=$('#projectName')?.value.trim();if(!name){notify('Введи назву проєкту');return;}const ps=read('ChatGPT.projects',[]);ps.unshift({id:`project-${Date.now()}`,name});save('ChatGPT.projects',ps);exploreCard({dataset:{explore:'projects'}});notify('Проєкт створено');}
    else if(a==='rename-chat'){const c=getChat();if(c)openModal('Перейменувати чат',`<label class="pref-field"><span><strong>Нова назва</strong></span><input id="renameValue" maxlength="64" value="${esc(c.title)}"></label><div class="modal-actions"><button class="modal-action" data-action="save-rename">Зберегти</button></div>`);}
    else if(a==='save-rename'){const c=getChat(),v=$('#renameValue')?.value.trim();if(c&&v){c.title=v;c.updated=Date.now();saveChats();renderRecent();}el.modal.classList.add('hidden');notify('Назву оновлено');}
    else if(a==='export-chat'){const c=getChat();if(c)downloadJson(`${c.title||'chat'}.json`,c);}
    else if(a==='clear-chat'){const c=getChat();if(c)c.messages=[];saveChats();renderRecent();el.modal.classList.add('hidden');newChat();notify('Повідомлення очищено');}
    else if(a==='delete-chat'){chats=chats.filter(c=>c.id!==activeId);saveChats();renderRecent();el.modal.classList.add('hidden');newChat();notify('Чат видалено');}
    else if(a==='save-profile'){ $$('[data-pref-text]').forEach(f=>prefs[f.dataset.prefText]=f.value.trim());savePrefs();el.modal.classList.add('hidden');notify('Профіль збережено');}
    else if(a==='add-profile'){const n=$('#newProfileName')?.value.trim(),mail=$('#newProfileEmail')?.value.trim();if(!n){notify('Вкажи ім’я профілю');return;}prefs.profileName=n;prefs.profileEmail=mail||'';savePrefs();el.modal.classList.add('hidden');notify('Локальний профіль створено');}
    else if(a==='reset-local-profile'){chats=[];tasks=[];files=[];activeId=null;prefs={...defaults,connected:{},plugins:{...defaults.plugins}};save(KEY.chats,chats);save(KEY.tasks,tasks);save(KEY.files,files);savePrefs();renderRecent();renderTasks();renderLibrary();newChat();el.modal.classList.add('hidden');el.settings.classList.add('hidden');notify('Локальний профіль скинуто');}
    else if(a==='clear-library'){files=[];save(KEY.files,files);renderLibrary();el.modal.classList.add('hidden');notify('Бібліотеку очищено');}
    else if(a==='clear-tasks'){tasks=[];save(KEY.tasks,tasks);renderTasks();el.modal.classList.add('hidden');notify('Усі завдання видалено');}
    else if(a==='export-data'){downloadJson('chatgpt-data.json',{chats,tasks,files,preferences:prefs});}
    else if(a==='clear-chats-confirm')openModal('Видалити всі чати?','<p>Цю дію не можна скасувати. Усі розмови буде видалено з цього браузера.</p><div class="modal-actions"><button class="secondary-action" data-action="close-modal">Скасувати</button><button class="modal-action danger-button" data-action="confirm-clear-chats">Видалити все</button></div>');
    else if(a==='confirm-clear-chats'){chats=[];activeId=null;save(KEY.chats,chats);renderRecent();newChat();settingDetail('Керування даними');notify('Історію чатів видалено');}
    else if(a==='export-all')downloadJson('chatgpt-chats.json',chats);
    else if(a==='open-search'){el.modal.classList.add('hidden');openSearch();}
  });
  el.modalContent.addEventListener('change',e=>{const s=e.target.closest('[data-pref-select]');if(!s)return;prefs[s.dataset.prefSelect]=s.value;savePrefs();notify('Налаштування збережено');});
  el.modalContent.addEventListener('input',e=>{const f=e.target.closest('[data-pref-text]');if(f){prefs[f.dataset.prefText]=f.value;save(KEY.prefs,prefs);}});

  document.addEventListener('keydown',e=>{if(e.key==='Escape')closeOverlays();if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();openSearch();}});
  window.matchMedia?.('(prefers-color-scheme: light)').addEventListener?.('change',()=>{if(prefs.theme==='system')syncPrefs();});
  // Сторінки (v5)
  const ICONS={menu:'M4 8h16M4 16h10',close:'M6 6l12 12M18 6 6 18',plus:'M12 4v16M4 12h16',dots:'M5 12h.1M12 12h.1M19 12h.1',check:'M5 13l4 4L19 7',up:'M12 20V5M6 11l6-6 6 6',gear:'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2',clip:'M20 11l-8.5 8.5a5 5 0 0 1-7-7L13 4a3.4 3.4 0 0 1 5 5l-8.500 8.500a1.800 1.800 0 0 1-2.500-2.500L15 7',mic:'M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v3',search:'M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13M15.500 15.500 21 21',folder:'M3 7a2 2 0 0 1 2-2h4l2 3h8a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 11h18|#e8b04a',plug:'M8 3v5M16 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4|#2fbf71',laptop:'M6 4h12v9H6zM3 16h18M8 20h.1M12 20h.1M16 20h.1|#6ea8fe',book:'M12 6C10 4 6 4 3 5v14c3-1 7-1 9 1 2-2 6-2 9-1V5c-3-1-7-1-9 1zM12 6v14|#ff7a3d',chat:'M12 4a8 8 0 1 1-4 15l-4 1 1-4A8 8 0 0 1 12 4zM9 13q3 3 6 0|#56c8f5',mail:'M3 6h18v12H3zM3 7l9 7 9-7|#cfd6e4',calendar:'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5|#4a9bff',user:'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8M4 21c1-8 15-8 16 0|#5aa7ff',clock:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5l3 3|#a66bff',lock:'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3M12 15v2|#c49cff',pin:'M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11zM12 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4|#ff6b9a',cards:'M9 4h11v13H9zM9 7H4v13h11v-3M14.500 8a2 2 0 1 0 .1 0|#ff6f61',film:'M4 10h16v10H4zM4 10l-1-4 15-3 1 4zM8 5l3 3M13 4l3 3|#b8c0cc',broom:'M19 3l-7 9M9 10l6 5-4 6-8-6zM8 15l-2 3M11 17l-2 3|#e6a23c',weight:'M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12|#37c2c9',sheet:'M5 3h10l4 4v14H5zM8 11h8v7H8zM8 14.500h8M12 11v7|#43b96a',news:'M4 5h13v14H4zM17 9h3v8a2 2 0 0 1-3 2M7 9h7M7 13h7M7 16h4|#d8d8d8',shirt:'M8 4l-5 4 3 4 2-1v9h8v-9l2 1 3-4-5-4c-1 3-7 3-8 0z|#9ec5ff',spark:'M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2zM19 3v4M17 5h4|#f178d6',gift:'M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7C7 7 7 2 12 7c5-5 5 0 0 0|#ff5c5c',ticket:'M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4zM14 7v10|#9d6bff',tag:'M3 3h9l9 9-9 9-9-9zM8 8h.1|#f5c542',pot:'M5 10h14v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM2 11h3M19 11h3M9 7V4M15 7V4|#ff8f5a',sun:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2|#ffc233',trend:'M3 20h18M4 16l5-5 4 3 7-8M15 6h5v5|#4f9dff',file:'M6 3h8l5 5v13H6zM14 3v5h5|#3d9bff',star:'M12 3l2.700 5.600 6.100.900-4.400 4.300 1 6.100L12 17l-5.400 2.900 1-6.100-4.400-4.300 6.100-.900z|#ffc233',bolt:'M13 2 5 14h6l-1 8 9-13h-6z',reset:'M5 9a8 8 0 1 1-1 5M4 4v6h6',inf:'M12 12c-5-7-12-4-9 1s7 2 9-1 6-6 9-1-4 8-9 1'};
  const ni=(n,cls='')=>{const [d,c]=ICONS[n].split('|');return `<svg class="ni ${cls}" viewBox="0 0 24 24" aria-hidden="true"${c?` style="color:${c}"`:''}><path d="${d}"/></svg>`;};
  const scr=document.createElement('div');scr.id='scr';el.section.appendChild(scr);
  const PJ='ChatGPT.projects', ui={img:'pop',lib:'all',q:''};
  const cards=[['anime-gif','GIF-реакція','😍','#f7b267,#3b6fd8'],['top-view','Вид із висоти','🐶','#8cbf3f,#2f6b1d'],['tin','Колекційна бляшанка','🧰','#c3d8bb,#7e9c78'],['eighties','Повернення у 80-ті','🕶️','#c98ba0,#54688a'],['caricature','Карикатура','🎨','#76aef0,#d99a6c'],['sketch','Ескіз','🌼','#f4f4f4,#bdbdbd'],['stickers','Стікери','🐈‍⬛','#ffd966,#e06a2c'],['booth','Фотобудка','📸','#999,#222'],['y2k','Цифровик із нульових','🎧','#f5a3c7,#8b9bb4'],['anime','Аніме','😉','#4b5da8,#1d2444'],['seventies','Портрет у стилі 70-х','🌴','#d9a066,#7a4a2a'],['impression','Імпресіоністична картина','🌅','#f6a65a,#4677b8']];
  const ideas='cards:Допоможи мені вивчити мову|film:Порадь, що подивитися|broom:Допоможи мені навести лад удома|weight:Сплануй тренування відповідно до моїх цілей|sheet:Склади мій місячний бюджет|news:Тримай мене в курсі новин|shirt:Ідеї образів із речей мого гардероба|book:Знайди мені нову улюблену книжку|spark:Знайди мені щось цікаве на вихідні|book:Знайди мені щось почитати на вихідні|gift:Допоможи завчасно готуватися до днів народження|search:Знайди нові дослідження, варті моєї уваги|ticket:Шукай концерти, на які мені хотілося б піти|tag:Шукай знижки в моїх улюблених магазинах|pot:Сплануй мені вечері на тиждень|sun:Допоможи планувати з урахуванням погоди|trend:Тримай мене в курсі подій у моїй галузі'.split('|');
  const plug=[['Популярні','Google Drive:Файли, документи й таблиці|Google Calendar:Події календаря|Gmail:Читання й керування поштою|Outlook Email:Сортування вхідних'],['Нові й варті уваги','Shop:Покупки в магазинах|iCloud Mail:Пошта iCloud|iCloud Calendar:Події iCloud|ElevenLabs:Голосові агенти й медіа'],['Малий бізнес','Dropbox:Пошук і створення файлів|HubSpot:Аналітика клієнтів|Stripe:Приймання платежів|Canva:Редаговані дизайни']];
  const names={images:'Зображення',tasks:'',library:'Бібліотека',configure:'Налаштувати',projects:'Проєкти',plugins:'Плагіни',remote:''};
  const btn=(act,txt,cls='',v='')=>`<button type="button" class="${cls}" data-s="${act}" data-v="${esc(v)}">${txt}</button>`;
  const tabs=(key,list)=>`<div class="s-tabs">${list.map(([v,t])=>btn('tab-'+key,t,ui[key]===v?'on':'',v)).join('')}</div>`;
  const find=ph=>`<label class="s-bar">${ni('search')}<input id="sFind" placeholder="${ph}" aria-label="${ph}"></label>`;
  const ago=t=>{const m=Math.round((Date.now()-new Date(t||Date.now()))/60000);return m<1?'щойно':m<60?`${m} хв тому`:m<1440?`${Math.round(m/60)} год тому`:`${Math.round(m/1440)} дн. тому`;};
  const newId=()=>`id-${Date.now()}`;
  function pageBody(p){
    const added=prefs.installed||[];
    if(p==='images'&&ui.img==='mine')return tabs('img',[['pop','Популярні'],['tpl','Templates'],['mine','Мої зображення']])+(files.filter(f=>String(f.type).startsWith('image')).map(f=>`<div class="s-item"><span class="s-ico">${ni('file')}</span><div><b>${esc(f.name)}</b></div></div>`).join('')||'<p class="s-empty">Ще немає зображень.</p>');
    if(p==='images')return tabs('img',[['pop','Популярні'],['tpl','Templates'],...(isPC?[['mine','Мої зображення']]:[])])+`<div class="s-grid">${(ui.img==='pop'?cards:[...cards].reverse()).map(([f,t,e,g])=>btn('card',`<i>${e}</i><img src="img/${f}.jpg" alt="" onerror="this.remove()"><b>${t}</b>`,'s-card" style="background:linear-gradient(160deg,'+g+')',t)).join('')}</div>`;
    if(p==='tasks')return `<h2>Доручайте ChatGPT постійні завдання</h2>${tasks.map(t=>`<div class="s-row"><span>${ni('check')}</span><b>${esc(t.title)}</b>${btn('deltask',ni('close'),'',t.id)}</div>`).join('')}${ideas.map(s=>{const [k,t]=s.split(':');return btn('task',`<span>${ni(k)}</span><b>${t}</b>`,'s-row',t)}).join('')}`;
    if(p==='library'){const list=files.filter(f=>ui.lib==='all'||(ui.lib==='fav'?f.fav:String(f.type).startsWith('image')));
      return tabs('lib',[['all','Рекомендоване'],['fav','Обране'],['img','Зображення']])+(list.map(f=>`<div class="s-item" data-q><span class="s-ico">${ni('file')}</span><div><b>${esc(f.name)}</b><small>${ago(f.added||f.created||f.updated)}</small></div>${btn('fav',ni('star',f.fav?'on':''),'',f.id)}${btn('delfile',ni('close'),'',f.id)}</div>`).join('')||'<p class="s-empty">Тут поки порожньо. Додай файл кнопкою +.</p>');}
    if(p==='configure'){const row=(e,t,v,a)=>btn(a,`<span>${ni(e)}</span><b>${t}</b><em>${v} ›</em>`,'',t);const link=(e,t)=>row(e,t,'<u>Підключити</u>','demo');
      return `<div class="s-group">${row('plug','Плагіни',`Додано ${added.length}`,'plugins')}${row('book','Пам’ять',prefs.memoryEnabled?'Увімкнено':'Вимкнено','memory')}${row('chat','Стиль спілкування',prefs.tone||'Стандартно','tone')}</div><div class="s-group">${link('mail','Електронна пошта')}${link('calendar','Календар')}${link('user','Контакти')}${link('clock','Нагадування')}${row('lock','Паролі','Збережених: 0','demo')}</div><div class="s-group">${row('pin','Місцезнаходження',prefs.geo||'Вимкнено','geo')}</div>`;}
    if(p==='projects'){const ps=read(PJ,[]);return (ps.map(x=>`<div class="s-item" data-q><span class="s-ico">${ni('folder')}</span><div><b>${esc(x.name)}</b></div>${btn('delproject',ni('close'),'',x.id)}</div>`).join('')||`<div class="s-empty">${ni('folder','big')}<h3>Почніть свій перший проєкт</h3><p>Проєкти допомагають зібрати чати, файли й інструменти в одному місці</p>${btn('project','Новий проєкт','s-white')}</div>`);}
    if(p==='plugins'){const tile=n=>`<span class="s-ico" style="background:hsl(${[...n].reduce((s,c)=>s+c.charCodeAt(0)*7,0)%360} 55% 42%)">${n[0]}</span>`;
      return `<h3>Встановлені ›</h3><div class="s-inst">${added.map(tile).join('')||'<small>Ще нічого не додано</small>'}</div>`+plug.map(([h,l])=>`<h3>${h} ›</h3>${l.split('|').map(x=>{const [n,d]=x.split(':');return `<div class="s-item" data-q>${tile(n)}<div><b>${n}</b><small>${d}</small></div>${btn('plug',added.includes(n)?'✓':'+','s-add',n)}</div>`}).join('')}`).join('');}
    return `<div class="s-remote">${ni('laptop','big')}<h2>Налаштування Remote</h2><p>Користуйтеся можливостями ChatGPT для комп’ютера в дорозі.</p><p>Керуйте застосунком на комп’ютері, щоб створювати програми й виконувати більші завдання.</p><p>Щоб почати, увійдіть на комп’ютері у свій обліковий запис${prefs.profileEmail?` (${esc(prefs.profileEmail)})`:''}.</p>${btn('demo','На комп’ютері вже виконано вхід','s-white')}${btn('demo','Надіслати посилання для завантаження','s-line')}</div>`;
  }
  function showScreen(p){
    ui.rec?.stop();ui.rec=null;
    if(!(p in names))p='configure';
    scr.dataset.p=p;el.section.classList.add('has-scr');el.scrim.style.zIndex=39;
    scr.style.left=innerWidth>=900?Math.max(0,el.sidebar.getBoundingClientRect().right)+'px':'0';
    const right={library:btn('upload',ni('plus'))+btn('clearfav',ni('dots')),projects:btn('project',ni('plus')),plugins:btn('configure',ni('gear'))}[p]||'';
    const foot={images:`<div class="s-bar">${btn('upload',ni('clip'))}<input id="sPrompt" placeholder="Опишіть зображення" aria-label="Опис зображення">${btn('mic',ni('mic'))}${btn('send',ni('up'),'s-send')}</div>`,tasks:btn('newtask','Нове завдання','s-fab'),library:find('Пошук'),projects:find('Пошук проєктів'),plugins:find('Пошук плагінів')}[p]||'';
    scr.innerHTML=`<header>${p==='remote'?btn('close',ni('close')):btn('menu',ni('menu'))}<h1>${names[p]}</h1><nav>${right}</nav></header><main>${pageBody(p)}</main><footer>${foot}</footer>`;
  }
  const redraw=()=>{const y=scr.querySelector('main')?.scrollTop;showScreen(scr.dataset.p);scr.querySelector('main').scrollTop=y;};
  function ask(label,save_){const f=scr.querySelector('footer');f.innerHTML=`<div class="s-bar"><input id="sNew" placeholder="${label}" aria-label="${label}">${btn('ok',ni('check'),'s-send')}</div>`;const i=$('#sNew');i.focus();ui.ok=()=>{const v=i.value.trim();if(v){save_(v);redraw();}else redraw();};}
  const addTask=t=>{tasks.unshift({id:newId(),title:t,created:Date.now()});save(KEY.tasks,tasks);};
  const cycle=(k,l)=>{prefs[k]=l[(l.indexOf(prefs[k]||l[0])+1)%l.length];savePrefs();redraw();};
  const picker=Object.assign(document.createElement('input'),{type:'file',multiple:true});
  picker.onchange=()=>{[...picker.files].forEach((f,i)=>files.unshift({id:newId()+i,name:f.name,type:f.type,size:f.size,added:Date.now()}));save(KEY.files,files);picker.value='';if(scr.dataset.p==='library')redraw();else notify('Файл додано в Бібліотеку');};
  scr.addEventListener('click',e=>{const b=e.target.closest('[data-s]');if(!b)return;e.stopPropagation();const a=b.dataset.s,v=b.dataset.v;
    if(a.startsWith('tab-')){ui[a.slice(4)]=v;redraw();}
    else if(a==='menu')openSidebar();else if(a==='close')backToChat();
    else if(a==='plugins'||a==='configure')showScreen(a);
    else if(a==='card')sendImagePrompt(v);else if(a==='send')sendImagePrompt($('#sPrompt').value||' ');
    else if(a==='mic'){if(ui.rec){ui.rec.stop();ui.rec=null;b.classList.remove('on');}else{b.classList.add('on');ui.rec=listen(t=>{const i=$('#sPrompt');if(i)i.value=t;},m=>{notify(m);ui.rec=null;b.classList.remove('on');});}}
    else if(a==='upload')picker.click();
    else if(a==='task'){addTask(v);notify('Завдання додано');redraw();}
    else if(a==='newtask')ask('Що треба робити?',addTask);
    else if(a==='project')ask('Назва проєкту',n=>save(PJ,[{id:newId(),name:n},...read(PJ,[])]));
    else if(a==='ok')ui.ok?.();
    else if(a==='deltask'){tasks=tasks.filter(x=>x.id!==v);save(KEY.tasks,tasks);redraw();}
    else if(a==='delfile'){files=files.filter(x=>x.id!==v);save(KEY.files,files);redraw();}
    else if(a==='delproject'){save(PJ,read(PJ,[]).filter(x=>x.id!==v));redraw();}
    else if(a==='fav'){const f=files.find(x=>x.id===v);f.fav=!f.fav;save(KEY.files,files);redraw();}
    else if(a==='clearfav'){ui.lib='all';redraw();}
    else if(a==='plug'){const l=prefs.installed||[];prefs.installed=l.includes(v)?l.filter(x=>x!==v):[...l,v];savePrefs();redraw();}
    else if(a==='memory'){prefs.memoryEnabled=!prefs.memoryEnabled;savePrefs();redraw();}
    else if(a==='tone')cycle('tone',['Стандартно','Дружній','Стислий','Діловий']);
    else if(a==='geo')cycle('geo',['Вимкнено','Приблизне','Точне']);
    else notify('Демо: це підключення потребує backend');});
  scr.addEventListener('input',e=>{if(e.target.id!=='sFind')return;const q=e.target.value.toLowerCase();scr.querySelectorAll('[data-q]').forEach(n=>n.hidden=!n.textContent.toLowerCase().includes(q));});
  scr.addEventListener('keydown',e=>{if(e.key!=='Enter')return;if(e.target.id==='sNew')ui.ok?.();if(e.target.id==='sPrompt')sendImagePrompt(e.target.value||' ');});

  $$('[data-ni]').forEach(n=>n.innerHTML=ni(n.dataset.ni));
  el.topActions.addEventListener('click',e=>{if(e.target.closest('#topVoiceBtn'))startVoice();});
  // Кнопки не забирають фокус, тому клавіатура не ховається під час натискання.
  [el.send,el.modelPickerBtn].forEach(b=>b.addEventListener('pointerdown',e=>e.preventDefault()));
  // iPhone: тримаємо панель над клавіатурою.
  const vv=window.visualViewport,lift=()=>{const kb=innerWidth<=700&&document.activeElement===el.input?Math.max(0,innerHeight-vv.height-vv.offsetTop):0;el.composerArea.style.bottom=kb?kb+'px':'';};
  if(vv){vv.addEventListener('resize',lift);vv.addEventListener('scroll',lift);el.input.addEventListener('blur',lift);}
  syncPrefs();renderRecent();renderTasks();renderLibrary();updateConfigValues();setTopActions();updateComposer();
})();
