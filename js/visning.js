(function () {
  'use strict';
  const p = new URLSearchParams(location.search);
  const token = p.get('session') || '';
  const directInstance = p.get('instans') || '';
  const directCompetitionId = /^\\d+$/.test(p.get('tavling') || '') ? Number(p.get('tavling')) : null;
  const directLive = Boolean(directCompetitionId && window.SSFPLL && window.SSFPLL.INSTANCES[directInstance]);
  const preview = p.get('preview') === '1';
  const views = ['lower','results','split','hall'];
  let view = views.includes(p.get('vy')) ? p.get('vy') : 'lower';
  const owner = window.parent !== window ? window.parent : window.opener;
  let state = window.SSFEngine.createState(token || 'standalone-demo');
  state.competition.title = 'SM KLASSISK STYRKELYFT';
  if (directLive) {
    state = {
      schemaVersion: 3, mode: 'live', instanceId: 'url:' + directInstance + ':' + directCompetitionId,
      revision: 0, competition: { title: 'TÄVLING ' + directCompetitionId, platform: 'A' },
      clock: { running: false, endsAt: null, remainingMs: 60000, durationMs: 60000 },
      view: window.SSFPLL.buildView({}, null, Date.now())
    };
  }
  let hasReceived = false;
  let lastReceived = Date.now();
  let frozenAt = null;
  let stamp = '';
  let connection = null;
  const graphic = document.getElementById('graphic');
  const notice = document.getElementById('connectionNotice');
  function resize() {
    const scale = Math.min(window.innerWidth/1920,window.innerHeight/1080);
    graphic.style.transform = 'translate(-50%, -50%) scale(' + scale + ')';
  }
  function disconnected(message) {
    if (frozenAt === null) frozenAt = Date.now();
    notice.hidden = false;
    notice.textContent = message;
  }
  function render() {
    const vm = window.SSFViewModel(state,frozenAt === null ? Date.now() : frozenAt);
    const nextStamp = JSON.stringify([state.mode,state.revision,state.cursor,state.competition.title,view,vm.clockText,hasReceived]);
    if (nextStamp === stamp) return;
    stamp = nextStamp;
    window.SSFGraphics.render(graphic,vm,view,{preview});
    document.title = 'SSF · ' + ({lower:'Lyftargrafik',results:'Resultat',split:'Resultat + bild',hall:'Hallvy'})[view] + (state.mode === 'live' ? ' · Live' : ' · Exempeldata');
  }
  window.addEventListener('message',event => {
    const msg = event.data;
    if (!token || event.source !== owner || !msg || msg.session !== token) return;
    if (msg.type === 'SSF/STATE' && msg.state && msg.state.schemaVersion === 3 && msg.state.instanceId === token && (Array.isArray(msg.state.lifters) || msg.state.mode === 'live')) {
      state = msg.state;
      lastReceived = Date.now();
      frozenAt = null;
      hasReceived = true;
      notice.hidden = true;
      render();
    } else if (msg.type === 'SSF/VIEW' && preview && views.includes(msg.view)) {
      view = msg.view;
      stamp = '';
      render();
    } else if (msg.type === 'SSF/CLOSED') {
      disconnected('Kontrollpanelen är stängd. Öppna index.html och ett nytt visningsfönster.');
    }
  });
  function ready() {
    if (!token) return;
    try { if(owner && !owner.closed) owner.postMessage({type:'SSF/READY',session:token},'*'); } catch (_) { /* Fristående fil visar fortfarande exempelgrafiken. */ }
  }
  function connectDirectly() {
    notice.hidden = false;
    notice.textContent = 'Ansluter till ' + window.SSFPLL.INSTANCES[directInstance].host + ' · tävling ' + directCompetitionId + '…';
    connection = window.SSFPLL.connect({
      instance: directInstance,
      competitionId: directCompetitionId,
      onUpdate: update => {
        state = { ...state, revision: state.revision + 1, clock: update.clock, view: update.view };
        lastReceived = Date.now();
        frozenAt = null;
        hasReceived = true;
        notice.hidden = true;
        render();
      },
      onStatus: (value, message) => {
        if (value === 'live') {
          notice.hidden = true;
        } else {
          notice.hidden = false;
          notice.textContent = message || 'Ansluter till Powerlifting Live…';
        }
      }
    });
    window.SSFPLL.listCompetitions(directInstance).then(list => {
      const competition = list.find(item => String(item.id) === String(directCompetitionId));
      if (competition && competition.name) {
        state = { ...state, competition: { ...state.competition, title: competition.name.toUpperCase().slice(0, 65) }, revision: state.revision + 1 };
        render();
      }
    }).catch(() => { /* Flödesanslutningen visar eventuella anslutningsfel. */ });
  }
  window.addEventListener('resize',resize);
  resize();
  render();
  ready();
  setTimeout(ready,250);
  setTimeout(ready,900);
  if (directLive) connectDirectly();
  else if (!owner) disconnected('Statisk exempelvisning. Öppna index.html för att styra demon.');
  else if (directInstance || p.has('tavling')) disconnected('Ogiltig liveadress. Ange instans=test|prod och ett numeriskt tävlings-ID.');
  setInterval(() => {
    if (!directLive && owner && hasReceived && Date.now()-lastReceived > 4000) ready();
    if (!directLive && owner && hasReceived && Date.now()-lastReceived > 6500) disconnected('Kontakten med kontrollpanelen har pausats. Exempelvisningen är fryst.');
    if (!directLive && owner && !hasReceived && Date.now()-lastReceived > 4000) disconnected('Öppna visningsfönstret från index.html för att styra demon.');
    render();
  },180);
  window.addEventListener('beforeunload',() => { if (connection) connection.close(); });
}());
