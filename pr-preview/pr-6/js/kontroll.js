(function () {
  'use strict';
  const E = window.SSFEngine;
  const PLL = window.SSFPLL;
  const $ = id => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const platform = params.get('plattform') === 'B' ? 'B' : 'A';
  const token = window.crypto && window.crypto.randomUUID ? crypto.randomUUID() : 'demo-' + Date.now() + '-' + Math.random().toString(36).slice(2);
  const storageKey = 'ssf-pll-source-' + platform;
  const DEFAULT_TITLE = 'SM KLASSISK STYRKELYFT';
  let liveDefaultTitle = '';
  let pendingTitle = params.get('titel') || '';
  let state = initialState();
  const DEFAULT_DISCIPLINE = state.competition.discipline;
  let activeView = 'lower';
  let outputs = [];
  let lastStatus = '';
  let noticeUntil = 0;
  // Live-läge: source.mode === 'live', liveState skickas i stället för demotillståndet.
  let source = { mode: 'demo', instance: 'test', competitionId: null, name: '' };
  let connection = null;
  let liveState = null;
  let liveTitle = '';
  let liveStatus = { value: 'connecting', message: '' };
  let competitions = [];
  let listRequest = 0;
  const views = {
    lower:{title:'Lyftargrafik',description:'Namnlist för kamerabilden. I visningsfönstret är området runt grafiken genomskinligt.'},
    results:{title:'Resultat – helskärm',description:'Bästa resultat från avslutade delgrenar, tre försök i aktuell delgren och total. Gult markerar aktuell lyftare.'},
    split:{title:'Resultat + bild',description:'Resultat till vänster och en stående kamerayta till höger, enligt ert valda förslag.'},
    hall:{title:'Hallvy',description:'Aktuell lyftare, vikt, klocka och domarljus visas större för publiken i arenan.'}
  };
  const disciplineNames = { squat:'knäböj', bench:'bänkpress', deadlift:'marklyft' };
  function initialState() {
    const s = E.createState(token);
    s.competition.title = DEFAULT_TITLE;
    s.competition.platform = platform;
    return s;
  }
  function isLive() { return source.mode === 'live'; }
  function outgoing() { return isLive() && liveState ? liveState : state; }
  function viewURL(view, preview) {
    const url = new URL('visning.html',location.href);
    url.searchParams.set('vy',view);
    if (isLive()) {
      // Livevisningar ansluter själva med en beständig tävlingsadress,
      // oberoende av kontrollpanelens sessions-ID.
      url.searchParams.delete('session');
      url.searchParams.set('instans',source.instance);
      url.searchParams.set('tavling',String(source.competitionId));
    } else {
      url.searchParams.delete('instans');
      url.searchParams.delete('tavling');
      url.searchParams.set('session',token);
    }
    if (preview) url.searchParams.set('preview','1');
    return url.href;
  }
  function send(target,type,extra) {
    try { if(target && !target.closed) target.postMessage({type,session:token,...extra},'*'); } catch (_) { /* Stängda visningar rensas vid nästa utskick. */ }
  }
  function sendState(target) { send(target,'SSF/STATE',{state:outgoing()}); }
  function broadcast() {
    sendState($('preview').contentWindow);
    outputs = outputs.filter(target => !target.closed);
    outputs.forEach(sendState);
    refreshControls();
  }
  function status(message, important) {
    if (important) noticeUntil = Date.now() + 8000;
    else if (Date.now() < noticeUntil) return;
    if (message !== lastStatus) { $('testStatus').textContent = message; lastStatus = message; }
  }

  function host() { return PLL.INSTANCES[source.instance].host; }
  function refreshSource() {
    const live = isLive();
    document.body.classList.toggle('live-mode', live);
    const dot = $('sourceDot');
    dot.className = 'demo-dot' + (live ? ' ' + liveStatus.value : '');
    $('sourceStatus').textContent = !live ? 'Exempeldata'
      : liveStatus.value === 'live' ? 'Live · ' + host()
      : liveStatus.value === 'offline' ? 'Ingen kontakt · ' + host()
      : 'Ansluter · ' + host();
    $('footerSource').textContent = live
      ? 'Live från PLL · ' + host() + ' · tävling ' + source.competitionId
      : 'Lokala exempeldata · Ingen anslutning till PLL';
    $('introText').textContent = live
      ? (source.name || 'Tävling ' + source.competitionId) + ' · data från Powerlifting Live.'
      : 'Tre vyer för streamen. En för hallen. Samma tävlingsinformation.';
    $('testHeading').textContent = live ? 'På plattformen' : 'Prova ett lyft';
    $('testEyebrow').textContent = live ? 'LIVE FRÅN PLL' : 'DEMONSTRATION';
    $('disciplineSelect').disabled = live;
    $('disciplineHelp').textContent = live
      ? 'Följer tävlingsmomentet i PLL. Resultatkolumnerna ändras automatiskt.'
      : 'Byter demonstrationsmoment och återställer provlyften. Resultatkolumnerna ändras automatiskt.';
    const otherPlatform = platform === 'A' ? 'B' : 'A';
    $('otherPlatform').textContent = (live ? 'Öppna kontrollpanel ' : 'Öppna separat demo ') + otherPlatform + ' ↗';
  }
  function refreshLiveControls() {
    const view = liveState ? liveState.view : null;
    const c = view && view.current;
    $('activeName').textContent = c ? c.name : !view ? 'Ansluter…' : view.isFinished ? 'Gruppen är klar' : 'Väntar på nästa lyftare';
    $('activeDetail').textContent = c
      ? [c.team, c.weight ? E.fmt(c.weight) + ' kg' : '', disciplineNames[c.discipline] + (c.number ? ', försök ' + c.number : '')].filter(Boolean).join(' · ')
      : view && view.group ? 'Grupp ' + view.group : '';
    $('controlClock').textContent = liveState ? E.formatClock(E.remainingSeconds(liveState)) : '1:00';
    if (view) $('disciplineSelect').value = view.disciplineKey;
    if (liveStatus.value !== 'live') status(liveStatus.message || 'Ansluter till PLL…');
    else if (view && !view.hasData) status('Ansluten, men PLL har inga flöden för den här tävlingen ännu. Grafiken uppdateras när sekretariatet startar en grupp.');
    else if (view && view.referee.state === 'decision') status('Domslut visas i grafiken. Alla visningsfönster från den här panelen följer med.');
    else status('Live från ' + host() + '. Grafiken uppdateras direkt när PLL registrerar lyft, klocka och domslut.');
  }
  function refreshControls() {
    if (isLive()) { refreshLiveControls(); return; }
    const c = E.current(state);
    const pending = Boolean(c && c.status === 'pending');
    $('activeName').textContent = c ? c.name : 'Demonstrationen är klar';
    $('activeDetail').textContent = c ? c.team + ' · ' + E.fmt(c.weight) + ' kg · ' + c.disciplineLabel.toLowerCase() + ', försök ' + c.number : 'Återställ demon för att prova igen.';
    $('controlClock').textContent = E.formatClock(E.remainingSeconds(state));
    $('disciplineSelect').value = state.competition.discipline;
    $('recordAttempt').checked = Boolean(state.recordAttempt);
    $('clockToggle').textContent = state.clock.running ? 'Pausa klockan' : 'Starta klockan';
    $('clockToggle').disabled = !pending || (!state.clock.running && E.remainingSeconds(state) === 0);
    $('clockReset').disabled = !pending;
    $('good').disabled = !pending;
    $('bad').disabled = !pending;
    $('next').disabled = !c || pending;
    $('next').textContent = c && state.cursor === state.queue.length-1 ? 'Avsluta demon →' : 'Nästa lyftare →';
    $('next').title = pending ? 'Ange först godkänt eller underkänt i demon.' : 'Gå vidare i den förberedda demonstrationen.';
    if (!c) status('Alla exempel i demonstrationen är klara. Klicka på ”Återställ hela demon” för att börja om.');
    else if (c.status === 'good') status('Godkänt lyft registrerat i demon. Resultatet och domarljusen är uppdaterade. Välj nästa lyftare.');
    else if (c.status === 'bad') status('Underkänt lyft registrerat i demon. Resultatet och domarljusen är uppdaterade. Välj nästa lyftare.');
    else if (E.remainingSeconds(state) === 0) status('Tiden är slut i demon. Prova ett domslut eller återställ klockan.');
    else status('Prova klockan och ett domslut. Välj sedan nästa lyftare. Alla visningsfönster från den här panelen följer med.');
  }

  function liveSnapshot(update) {
    const previous = liveState;
    return {
      schemaVersion: 3, mode: 'live', instanceId: token,
      revision: previous ? previous.revision + 1 : 1,
      competition: { title: liveTitle, platform },
      clock: update ? update.clock : previous.clock,
      view: update ? update.view : previous.view
    };
  }
  function saveSource() {
    try { localStorage.setItem(storageKey, JSON.stringify({ instance: source.instance, competitionId: isLive() ? source.competitionId : null })); } catch (_) { /* Lagring kan vara avstängd för lokala filer. */ }
    saveURLState();
  }
  // Adressen speglar panelens val (källa, flik, demomoment, egen titel) så att en omladdning öppnar samma läge.
  function saveURLState() {
    const url = new URL(location.href);
    const set = (key, value) => value ? url.searchParams.set(key, value) : url.searchParams.delete(key);
    const title = isLive() ? liveTitle : state.competition.title;
    set('instans', source.instance);
    set('tavling', isLive() ? String(source.competitionId) : '');
    set('vy', activeView === 'lower' ? '' : activeView);
    set('moment', !isLive() && state.competition.discipline !== DEFAULT_DISCIPLINE ? state.competition.discipline : '');
    set('titel', title && title !== (isLive() ? liveDefaultTitle : DEFAULT_TITLE) ? title : '');
    if (url.href === location.href) return;
    try { history.replaceState(null, '', url.href); } catch (_) { /* Vissa webbläsare tillåter inte adressändring för file://. */ }
  }
  function storedSource() {
    try { return JSON.parse(localStorage.getItem(storageKey) || 'null') || {}; } catch (_) { return {}; }
  }
  function disconnect() {
    if (connection) connection.close();
    connection = null;
    liveState = null;
  }
  function useDemo() {
    disconnect();
    source = { ...source, mode: 'demo', competitionId: null, name: '' };
    $('competitionTitle').value = state.competition.title;
    lastStatus = '';
    saveSource();
    refreshSource();
    broadcast();
  }
  function useCompetition(id) {
    const competition = competitions.find(c => String(c.id) === String(id));
    disconnect();
    source = { ...source, mode: 'live', competitionId: Number(id), name: competition ? competition.name : '' };
    liveDefaultTitle = (competition ? competition.name : 'Tävling ' + id).toUpperCase().slice(0, 65);
    liveTitle = pendingTitle || liveDefaultTitle;
    pendingTitle = '';
    $('competitionTitle').value = liveTitle;
    liveStatus = { value: 'connecting', message: 'Ansluter till ' + host() + '…' };
    lastStatus = '';
    saveSource();
    refreshSource();
    liveState = liveSnapshotEmpty();
    broadcast();
    connection = PLL.connect({
      instance: source.instance, competitionId: source.competitionId,
      onUpdate: update => { liveState = liveSnapshot(update); broadcast(); },
      onStatus: (value, message) => { liveStatus = { value, message }; refreshSource(); refreshControls(); }
    });
  }
  function liveSnapshotEmpty() {
    return {
      schemaVersion: 3, mode: 'live', instanceId: token, revision: 0,
      competition: { title: liveTitle, platform },
      clock: { running: false, endsAt: null, remainingMs: 60000, durationMs: 60000 },
      view: PLL.buildView({}, null, Date.now())
    };
  }

  function formatDate(value) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ''));
    return m ? Number(m[3]) + '/' + Number(m[2]) : '';
  }
  function competitionLabel(c) {
    const start = formatDate(c.start), end = formatDate(c.end);
    const dates = start && end && start !== end ? start + '–' + end : start;
    return c.name + (dates ? ' · ' + dates : '');
  }
  function fillCompetitions(list, message, selectId) {
    const select = $('competitionSelect');
    select.textContent = '';
    select.append(new Option('Exempeldata (demo)', 'demo'));
    list.forEach(c => select.append(new Option(competitionLabel(c), String(c.id))));
    if (selectId && !list.some(c => String(c.id) === String(selectId))) select.append(new Option('Tävling ' + selectId, String(selectId)));
    if (message) {
      const info = new Option(message, '');
      info.disabled = true;
      select.append(info);
    }
    select.value = selectId ? String(selectId) : 'demo';
  }
  function loadCompetitions(selectId) {
    const request = ++listRequest;
    const instance = source.instance;
    fillCompetitions([], 'Hämtar tävlingar…', null);
    $('competitionSelect').disabled = true;
    return PLL.listCompetitions(instance).then(list => {
      if (request !== listRequest) return;
      competitions = list.slice().sort((a, b) => String(a.startTime || a.start).localeCompare(String(b.startTime || b.start)));
      fillCompetitions(competitions, competitions.length ? '' : 'Inga aktuella tävlingar på ' + PLL.INSTANCES[instance].host, selectId);
      if (selectId) useCompetition(selectId);
      else if (isLive()) useDemo();
    }).catch(err => {
      if (request !== listRequest) return;
      competitions = [];
      fillCompetitions([], 'Kunde inte hämta tävlingar', selectId);
      status('Kunde inte hämta tävlingslistan från ' + PLL.INSTANCES[instance].host + ' (' + err.message + ').', true);
      if (selectId) useCompetition(selectId);
      else if (isLive()) useDemo();
    }).finally(() => {
      if (request === listRequest) $('competitionSelect').disabled = false;
    });
  }

  function showView(view) {
    if (!views[view]) return false;
    activeView = view;
    document.querySelectorAll('[data-view]').forEach(button => button.setAttribute('aria-pressed',String(button.dataset.view === view)));
    $('viewTitle').textContent = views[view].title;
    $('viewDescription').textContent = views[view].description;
    send($('preview').contentWindow,'SSF/VIEW',{view});
    return true;
  }
  function changeView(view) {
    if (showView(view)) saveURLState();
  }
  $('platformLabel').textContent = 'Plattform ' + platform;
  $('competitionTitle').value = state.competition.title;
  $('preview').src = viewURL(activeView,true);
  $('preview').addEventListener('load',() => {
    sendState($('preview').contentWindow);
    send($('preview').contentWindow,'SSF/VIEW',{view:activeView});
  });
  window.addEventListener('message',event => {
    const msg = event.data;
    if (!msg || msg.session !== token || msg.type !== 'SSF/READY') return;
    if (event.source !== $('preview').contentWindow && !outputs.includes(event.source)) return;
    sendState(event.source);
    if (event.source === $('preview').contentWindow) send(event.source,'SSF/VIEW',{view:activeView});
  });
  document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click',() => changeView(button.dataset.view)));
  $('openOutput').addEventListener('click',() => {
    const target = window.open(viewURL(activeView,false),'_blank');
    if (target) { outputs.push(target); setTimeout(() => sendState(target),100); }
    else { status('Webbläsaren blockerade visningsfönstret. Tillåt popupfönster för den lokala filen och prova igen.',true); }
  });
  $('fullscreen').addEventListener('click',() => {
    const frame = $('preview');
    if (frame.requestFullscreen) frame.requestFullscreen().catch(() => status('Använd ”Öppna visningsfönster” om helskärm inte stöds.',true));
    else status('Använd ”Öppna visningsfönster” och webbläsarens helskärmsläge.',true);
  });
  $('clockToggle').addEventListener('click',() => { state.clock.running ? E.pauseClock(state) : E.startClock(state); broadcast(); });
  $('clockReset').addEventListener('click',() => { E.resetClock(state); broadcast(); });
  $('good').addEventListener('click',() => { if(E.decide(state,'good')) broadcast(); });
  $('bad').addEventListener('click',() => { if(E.decide(state,'bad')) broadcast(); });
  $('next').addEventListener('click',() => { if(E.nextAttempt(state)) broadcast(); });
  $('reset').addEventListener('click',() => {
    const title = state.competition.title;
    const discipline = state.competition.discipline;
    state = initialState();
    state.competition.title = title;
    E.setDiscipline(state,discipline);
    broadcast();
  });
  $('disciplineSelect').addEventListener('change',event => { if(!isLive() && E.setDiscipline(state,event.target.value)) { broadcast(); saveURLState(); } });
  $('recordAttempt').addEventListener('change',event => { if(E.setRecordAttempt(state,event.target.checked)) broadcast(); });
  $('competitionTitle').addEventListener('input',event => {
    if (isLive()) {
      const cleaned = event.target.value.replace(/\s+/g, ' ').trim().slice(0, 160);
      if (cleaned && cleaned !== liveTitle && liveState) { liveTitle = cleaned; liveState = liveSnapshot(null); broadcast(); }
    } else if (E.setCompetitionTitle(state,event.target.value)) broadcast();
    saveURLState();
  });
  $('competitionTitle').addEventListener('blur',() => { $('competitionTitle').value = isLive() ? liveTitle : state.competition.title; });
  $('instanceSelect').addEventListener('change',event => {
    if (!PLL.INSTANCES[event.target.value]) return;
    disconnect();
    source = { ...source, instance: event.target.value };
    if (isLive()) { source.mode = 'demo'; source.competitionId = null; refreshSource(); broadcast(); }
    saveSource();
    loadCompetitions(null);
  });
  $('competitionSelect').addEventListener('change',event => {
    const value = event.target.value;
    if (value === 'demo') useDemo();
    else if (value) useCompetition(value);
  });
  const otherPlatform = platform === 'A' ? 'B' : 'A';
  $('otherPlatform').addEventListener('click',() => {
    const url = new URL('index.html',location.href);
    url.searchParams.set('plattform',otherPlatform);
    window.open(url.href,'_blank','noopener');
  });
  setInterval(() => {
    if (!isLive() && state.clock.running && E.remainingSeconds(state) === 0) { E.pauseClock(state); broadcast(); }
    else refreshControls();
  },200);
  // Endast kontrollpanelen skickar tillstånd. Visningsfönster skriver aldrig tillbaka.
  setInterval(broadcast,1200);
  window.addEventListener('beforeunload',() => { disconnect(); outputs.forEach(target => send(target,'SSF/CLOSED',{})); });

  // ?instans=test|prod&tavling=123 går före senast valda källa.
  const stored = storedSource();
  const startInstance = PLL.INSTANCES[params.get('instans')] ? params.get('instans') : PLL.INSTANCES[stored.instance] ? stored.instance : 'test';
  const startCompetition = /^\d+$/.test(params.get('tavling') || '') ? params.get('tavling') : stored.instance === startInstance && stored.competitionId ? String(stored.competitionId) : null;
  source.instance = startInstance;
  $('instanceSelect').value = startInstance;
  if (params.get('moment')) E.setDiscipline(state, params.get('moment'));
  if (!startCompetition && pendingTitle) { E.setCompetitionTitle(state, pendingTitle); pendingTitle = ''; }
  $('competitionTitle').value = state.competition.title;
  showView(params.get('vy'));
  refreshSource();
  refreshControls();
  loadCompetitions(startCompetition);
}());
