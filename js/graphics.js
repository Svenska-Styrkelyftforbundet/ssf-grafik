(function (global) {
  'use strict';

  var numbers = new Intl.NumberFormat('sv-SE', { maximumFractionDigits: 2 });
  var instance = 0;
  function text(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function number(value) {
    if (value == null || value === '' || !Number.isFinite(Number(value))) return '–';
    return numbers.format(Number(value));
  }
  function label(value, fallback) { return text(value == null || value === '' ? fallback : value); }
  function badge(className) {
    return '<img class="' + className + '" src="assets/ssf-emblem-transparent.png" alt="Svensk Styrkelyft">';
  }
  function chips(attempts, small) {
    return '<span class="attempt-chips' + (small ? ' small-chips' : '') + '">' + [0, 1, 2].map(function (i) {
      var a = (attempts || [])[i] || {};
      var status = ['good', 'bad', 'pending', 'current', 'record'].indexOf(a.status) >= 0 ? a.status : 'pending';
      if (a.record && status === 'current') status = 'record';
      var state = { good: 'godkänt', bad: 'underkänt', pending: 'kommande', current: 'aktuellt', record:'svenskt rekordförsök' }[status];
      return '<span class="attempt-chip ' + status + '" aria-label="Försök ' + (i + 1) + ', ' + text(number(a.weight)) + ' kilo, ' + state + '">' + number(a.weight) + '</span>';
    }).join('') + '</span>';
  }
  function refereeLights(referee, compact) {
    var ref = referee || {};
    var votes = ref.votes || [];
    return '<div class="referee-lights' + (compact ? ' compact-lights' : '') + '" aria-label="Domarsignaler">' + [0, 1, 2].map(function (i) {
      var v = votes[i] === 'white' ? 'white' : votes[i] === 'red' ? 'red' : 'waiting';
      return '<span class="ref-light ' + v + '" role="img" aria-label="Domare ' + (i + 1) + ': ' + (v === 'white' ? 'godkänt' : v === 'red' ? 'underkänt' : 'väntar') + '"></span>';
    }).join('') + '</div>';
  }
  function backdrop(hole, id) {
    var cutout = hole ? ' M1251 271 H1777 V975 H1251 Z' : '';
    var panel = 'M81 45 H1839 Q1851 45 1851 57 V1023 Q1851 1035 1839 1035 H81 Q69 1035 69 1023 V57 Q69 45 81 45 Z';
    return '<svg class="board-background" viewBox="0 0 1920 1080" aria-hidden="true"><defs><linearGradient id="ssf-bg-' + id + '" x1="0" y1="0" x2=".8" y2="1"><stop stop-color="#03326B"/><stop offset="1" stop-color="#004289"/></linearGradient></defs><path d="M0 0 H1920 V1080 H0 Z' + cutout + '" fill="url(#ssf-bg-' + id + ')" fill-rule="evenodd"/><path d="' + panel + cutout + '" fill="#03326B" fill-rule="evenodd"/></svg>';
  }
  function boardHeader(vm) {
    return '<header class="board-header"><h1>' + label(vm.competitionTitle, 'SM KLASSISK STYRKELYFT') + '</h1>' + badge('board-emblem') + '</header>' +
      '<div class="board-class">' + label(vm.categoryLabel, 'Tävlingsgrupp') + '</div>' +
      '' +
      '<div class="board-underline"></div>';
  }
  function lifterCell(row) {
    return '<div class="person-cell"><strong class="' + (String(row.name || '').length > 26 ? 'long-name' : '') + '">' + label(row.name, '–') + '</strong><span>' + label(row.team, '–') + '</span></div>';
  }
  function metricCell(value, classes) {
    return '<div class="result-metric ' + (classes || '') + '"><strong>' + number(value) + '</strong></div>';
  }
  var DISCIPLINE_KEYS=['squat','bench','deadlift'];
  function currentDiscipline(vm) {
    return DISCIPLINE_KEYS.indexOf(vm.disciplineKey) >= 0 ? vm.disciplineKey : 'squat';
  }
  function bestValue(value) { return Number(value) > 0 ? number(value) : '–'; }
  function resultsTable(vm, mode) {
    var all=vm.rows||[];
    var currentIndex=all.findIndex(function(r){return r.isCurrent;});
    var offset=all.length>9 && currentIndex>8 ? Math.floor(currentIndex/9)*9 : 0;
    var rows=all.slice(offset,offset+9);
    var rowHeight=Math.min(mode==='hall'?78:86,Math.floor(620/Math.max(rows.length,1)));
    var active=currentDiscipline(vm);
    var labels={squat:'KNÄBÖJ',bench:'BÄNK',deadlift:'MARK'};
    var header='<span>PLAC</span><span class="person-heading">LYFTARE</span>';
    DISCIPLINE_KEYS.forEach(function(key){
      header+=key===active
        ? '<span class="attempt-heading"><span class="discipline-column-tag">' + label(vm.discipline, 'KNÄBÖJ') + '</span><span class="attempt-head-nums"><i>1</i><i>2</i><i>3</i></span></span>'
        : '<span class="best-heading">'+labels[key]+'</span>';
    });
    header+='<span class="metric-heading">TOTAL</span><span class="metric-heading">PROGNOS</span><span>PLAC</span>';
    var body=rows.map(function(row){
      var html='<div class="rank-cell">'+number(row.place)+'</div>';
      html+=lifterCell(row);
      DISCIPLINE_KEYS.forEach(function(key){
        html+=key===active
          ? '<div class="attempt-cell">'+chips(row.attempts,false)+'</div>'
          : '<div class="best-cell">'+bestValue(row.bests&&row.bests[key])+'</div>';
      });
      html+=metricCell(row.total,'');
      html+=metricCell(row.prognosis,'prognosis-metric')+'<div class="rank-cell prognosis-rank">'+number(row.prognosisPlace)+'</div>';
      return '<div class="result-row'+(row.isCurrent?' current-row':'')+'" role="row" data-lifter-id="'+text(row.id)+'">'+html+'</div>';
    }).join('');
    return '<section class="standings standings-'+mode+' prev-2 current-'+active+'" role="table" aria-label="Resultat, exempeldata" style="--ssf-row-height:'+rowHeight+'px"><div class="result-head" role="row">'+header+'</div>'+body+'</section>';
  }
  function placeTransition(c) {
    if(!c || !c.place || !c.projectedPlace)return '';
    return '<div class="placement-shift"><span>PLACERING VID GODKÄNT</span><strong>'+number(c.place)+' <em>→</em> '+number(c.projectedPlace)+'</strong></div>';
  }
  function lower(vm, preview) {
    var c = vm.current || {};
    var name = vm.isFinished || (!vm.current && vm.demo !== false) ? 'Gruppen är klar' : label(c.name,'Väntar på lyftare');
    var showLights = vm.referee && vm.referee.state !== 'idle' && (vm.referee.votes || []).some(Boolean);
    return (preview ? '<div class="preview-camera-field"><span>KAMERABILD</span><small>Förhandsvisning av grafik över bild</small></div>' : '') +
      badge('lower-emblem') +
      '<section class="lower-bar' + (c.isRecord?' record-attempt':'') + '">' +
      '<div class="weight-block"><span class="minor-label">' + label(vm.discipline,'LYFT') + '</span><div class="weight-and-place"><div class="weight-line"><strong>' + number(c.weight) + '</strong><span>KG</span></div>' + placeTransition(c) + '</div></div>' +
      '<div class="lower-info"><div class="lower-meta"><span>VIKTKLASS <b>' + label(c.weightclass,'–') + '</b></span><span>' + label(c.category||vm.ageCategory,'') + '</span></div>' +
      '<div class="lower-name' + (String(c.name||'').length>25?' long-lower-name':'') + '">' + name + '</div>' +
      '<div class="lower-base"><span class="lower-club">' + label(c.team,vm.isFinished?'Tack för idag':'') + '</span></div><div class="lower-extra-slot" aria-hidden="true"></div></div>' +
      '<div class="lower-attempts"><span class="minor-label">FÖRSÖK</span>' + chips(c.attempts,true) + '</div>' +
      '<div class="lower-clock"><span class="minor-label">TID KVAR</span><strong class="clock-value' + (vm.clockSeconds<=10&&vm.clockSeconds>0?' urgent-clock':'') + '">' + label(vm.clockText,'–') + '</strong></div></section>' +
      (showLights ? '<div class="lower-decision"><span>DOMSLUT</span>' + refereeLights(vm.referee,true) + '</div>' : '');
  }
  function hallHero(vm) {
    var c = vm.current || {};
    var next=vm.next;
    return '<section class="hall-hero' + (c.isRecord?' record-attempt':'') + '"><div class="hall-top"><span class="minor-label">' + (vm.isFinished?'GRUPPEN ÄR KLAR':'') + '</span></div>' +
      '<h2 class="hall-name' + (String(c.name||'').length>25?' long-hall-name':'') + '">' + (vm.isFinished||(!vm.current&&vm.demo!==false)?'Tack för idag':label(c.name,'Väntar på lyftare')) + '</h2><p class="hall-club">' + label(c.team,'') + '</p>' +
      '<div class="hall-weight">' + number(c.weight) + '<span>KG</span></div><div class="hall-placement"><span class="minor-label">PLACERING VID GODKÄNT</span>' + placeTransition(c) + '</div>' +
      '<div class="hall-attempt">' + chips(c.attempts,false) + '</div>' +
      '<div class="hall-timing"><div><span class="minor-label">TID KVAR</span><strong class="clock-value' + (vm.clockSeconds<=10&&vm.clockSeconds>0?' urgent-clock':'') + '">' + label(vm.clockText,'–') + '</strong></div><div class="hall-referees"><span class="minor-label">DOMARLJUS</span>' + refereeLights(vm.referee,false) + '</div></div>' +
      '<div class="hall-next"><span class="minor-label">NÄSTA LYFTARE</span><strong>' + (next?label(next.name,'–'):'–') + '</strong><span>' + (next?label(next.team,'')+' · '+number(next.weight)+' kg':(vm.demo === false ? 'Ingen ytterligare lyftare' : 'Ingen ytterligare lyftare i demon')) + '</span></div></section>';
  }
  function fitLowerName(container) {
    var element = container.querySelector('.lower-name');
    if (!element) return;
    var fontSize = parseFloat(window.getComputedStyle(element).fontSize) || 49;
    var minFontSize = 24;
    while (fontSize > minFontSize && element.scrollWidth > element.clientWidth + 1) {
      fontSize -= 1;
      element.style.fontSize = fontSize + 'px';
    }
  }
  function render(container, vm, view, options) {
    if (!container) return;
    vm = vm || {};
    options = options || {};
    var preview = options.preview !== false;
    if (['lower', 'results', 'split', 'hall'].indexOf(view) < 0) view = 'lower';
    var id = ++instance;
    var content = '';
    if (view === 'lower') content = lower(vm, preview);
    else {
      content = backdrop(view === 'split' && !preview, id) + boardHeader(vm);
      if (view === 'hall') content += hallHero(vm) + resultsTable(vm, 'hall');
      else content += resultsTable(vm, view === 'split' ? 'split' : 'full');
      if (view === 'split') content += '<div class="camera-space' + (preview ? ' camera-preview' : '') + '" aria-label="Yta för kamerabild">' + (preview ? '<span>LIVEBILD</span><small>Kameran läggs bakom grafiken</small>' : '') + '</div>';
    }
    container.innerHTML = '<div class="ssf-scene view-' + view + (preview ? ' is-preview' : ' is-output') + '">' + content + (vm.demo === false ? '' : '<span class="ssf-demo-tag">EXEMPELDATA · PROTOTYP 0.7</span>') + '</div>';
    if (view === 'lower') fitLowerName(container);
    if (view === 'lower' && vm.current && number(vm.current.weight).length > 4) {
      var weightNumber = container.querySelector('.weight-line > strong');
      if (weightNumber) weightNumber.classList.add('long-weight');
    }
  }
  global.SSFGraphics = { render: render };
})(window);
