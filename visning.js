(function () {
  'use strict';
  const p = new URLSearchParams(location.search);
  const token = p.get('session') || '';
  const preview = p.get('preview') === '1';
  const views = ['lower','results','split','hall'];
  let view = views.includes(p.get('vy')) ? p.get('vy') : 'lower';
  const owner = window.parent !== window ? window.parent : window.opener;
  let state = window.SSFEngine.createState(token || 'standalone-demo');
  state.competition.title = 'SM KLASSISK STYRKELYFT';
  let hasReceived = false;
  let lastReceived = Date.now();
  let frozenAt = null;
  let stamp = '';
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
    if (event.source !== owner || !msg || msg.session !== token) return;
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
      disconnected('Kontrollpanelen är stängd. Öppna STARTA-SSF.html och ett nytt visningsfönster.');
    }
  });
  function ready() {
    try { if(owner && !owner.closed) owner.postMessage({type:'SSF/READY',session:token},'*'); } catch (_) { /* Fristående fil visar fortfarande exempelgrafiken. */ }
  }
  window.addEventListener('resize',resize);
  resize();
  render();
  ready();
  setTimeout(ready,250);
  setTimeout(ready,900);
  if (!owner) disconnected('Statisk exempelvisning. Öppna STARTA-SSF.html för att styra demon.');
  setInterval(() => {
    if (owner && hasReceived && Date.now()-lastReceived > 4000) ready();
    if (owner && hasReceived && Date.now()-lastReceived > 6500) disconnected('Kontakten med kontrollpanelen har pausats. Exempelvisningen är fryst.');
    if (owner && !hasReceived && Date.now()-lastReceived > 4000) disconnected('Öppna visningsfönstret från STARTA-SSF.html för att styra demon.');
    render();
  },180);
}());
