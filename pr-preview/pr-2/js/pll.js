/* Koppling till Powerlifting Live (PLL).
 * Tävlingslista: api_competitions.php. Data: feed.php vid start och återanslutning,
 * därefter MQTT över WebSocket (wss://{host}/ws) med ämnet competition/{id}/{flöde}.
 * Kräver att PLL skickar Access-Control-Allow-Origin för feed.php och api_competitions.php.
 */
(function (root) {
  'use strict';

  const INSTANCES = {
    test: { label: 'Test', host: 'se.test.powerliftinglive.com' },
    prod: { label: 'Produktion', host: 'se.powerliftinglive.com' }
  };
  const CLOCK_MS = 60000;
  // PLL:s egna skärmar visar domslutet i 8 sekunder.
  const DECISION_MS = 8000;
  const DISCIPLINES = {
    SQ: { key: 'squat', label: 'KNÄBÖJ' },
    BP: { key: 'bench', label: 'BÄNKPRESS' },
    DL: { key: 'deadlift', label: 'MARKLYFT' }
  };

  function baseURL(instance) { return 'https://' + INSTANCES[instance].host; }

  function getJSON(url) {
    return fetch(url, { cache: 'no-store' }).then(res => {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.text();
    }).then(body => JSON.parse(body));
  }

  function listCompetitions(instance) {
    if (!INSTANCES[instance]) return Promise.reject(new Error('Okänd instans'));
    return getJSON(baseURL(instance) + '/api_competitions.php').then(list => Array.isArray(list) ? list : []);
  }

  function num(value) {
    if (value === '' || value == null) return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  function positive(value) { const n = num(value); return n && n > 0 ? n : null; }
  function same(a, b) { return a != null && b != null && String(a) === String(b); }

  function attemptsFor(lifter, code, currentLift) {
    const lifts = (lifter && lifter.lifts) || {};
    return [1, 2, 3].map(n => {
      const lift = code + n;
      const raw = lifts[lift + '_status'];
      let status = raw === 'good' ? 'good' : raw === 'failed' ? 'bad' : 'pending';
      const isCurrent = lift === currentLift && status === 'pending';
      if (isCurrent) status = 'current';
      const records = lifts[lift + '_records'];
      return { weight: positive(lifts[lift]), status, record: isCurrent && Array.isArray(records) && records.length > 0 };
    });
  }

  function weightclassLabel(value) {
    const text = String(value == null ? '' : value).trim();
    return text.replace(/^-/, '');
  }
  function classLabel(lifter) {
    if (!lifter) return '';
    const sex = String(lifter.sex || '').toLowerCase() === 'f' ? 'Damer' : 'Herrar';
    if (lifter.category_scoring === 'points') return sex + ' ' + (lifter.category || '');
    const wc = String(lifter.weightclass || '').trim();
    if (!wc) return sex;
    return sex + ' ' + (/^\d+([.,]\d+)?$/.test(wc) ? '–' + wc : wc.replace(/^-/, '–')) + ' kg';
  }

  function buildView(feeds, decision, now) {
    const sheet = feeds.scoresheet || {};
    const order = feeds.nextLifters && Array.isArray(feeds.nextLifters.lifters) ? feeds.nextLifters.lifters : [];
    const upcoming = order.filter(entry => !entry.next_group);
    const lifters = Array.isArray(sheet.lifters) ? sheet.lifters : [];
    const byId = id => lifters.find(l => same(l.id, id)) || null;

    const holding = Boolean(decision && now - decision.at < DECISION_MS && decision.lifterId != null && decision.lift);
    let active = null;
    if (holding) active = { lifterId: decision.lifterId, lift: decision.lift, entry: null };
    else if (upcoming[0] && upcoming[0].lift) active = { lifterId: upcoming[0].lifter_id, lift: upcoming[0].lift, entry: upcoming[0] };

    const info = sheet.info || {};
    const code = active ? active.lift.slice(0, 2) : (DISCIPLINES[info.current_discipline] ? info.current_discipline : 'SQ');
    const discipline = DISCIPLINES[code] || DISCIPLINES.SQ;
    const currentLifter = active ? (byId(active.lifterId) || (active.entry && active.entry.lifter) || null) : null;

    // Resultattavlan visar hela gruppen i PLL:s ordning. Placering räknas per klass, så en blandad grupp kan ha flera ettor.
    const ref = currentLifter || lifters[0] || null;
    const groupLifters = lifters.slice();
    if (currentLifter && !groupLifters.some(l => same(l.id, currentLifter.id))) groupLifters.push(currentLifter);
    const classLabels = new Set(groupLifters.map(classLabel));
    const groupName = info.current_group || (feeds.nextLifters && feeds.nextLifters.info ? feeds.nextLifters.info.current_group : '');
    const placeOf = l => (String(l.category_remove_place) === '1' ? null : positive(l.place));
    const rows = groupLifters.map((l, index) => {
      const isCurrent = Boolean(active && same(l.id, active.lifterId));
      return {
        id: l.id, name: l.name, team: l.team, place: placeOf(l), index,
        bests: { squat: positive(l.sq_best), bench: positive(l.bp_best), deadlift: positive(l.dl_best) },
        attempts: attemptsFor(l, code, isCurrent && !holding ? active.lift : null),
        total: num(l.total), prognosis: positive(l.prog_total), prognosisPlace: positive(l.prog_place), isCurrent
      };
    });

    let current = null;
    if (currentLifter) {
      const row = rows.find(r => r.isCurrent);
      const entry = active.entry;
      const lifts = currentLifter.lifts || {};
      current = {
        id: currentLifter.id, name: currentLifter.name, team: currentLifter.team,
        weight: entry ? positive(entry.weight) : positive(lifts[active.lift]),
        weightclass: weightclassLabel(currentLifter.weightclass), category: currentLifter.category,
        attempts: row ? row.attempts : attemptsFor(currentLifter, code, holding ? null : active.lift),
        place: row ? row.place : placeOf(currentLifter),
        projectedPlace: entry ? positive(entry.predict_place) : null,
        isRecord: Boolean(entry && Array.isArray(entry.records) && entry.records.length > 0),
        number: Number(active.lift.slice(2)) || null,
        status: holding ? 'decided' : 'pending',
        discipline: discipline.key, disciplineLabel: discipline.label
      };
    }

    const rest = holding
      ? upcoming.filter(e => !(same(e.lifter_id, decision.lifterId) && e.lift === decision.lift))
      : upcoming.slice(1);
    const nextEntry = rest[0] || order.find(e => e.next_group) || null;
    const next = nextEntry && nextEntry.lifter
      ? { name: nextEntry.lifter.name, team: nextEntry.lifter.team, weight: positive(nextEntry.weight) }
      : null;

    return {
      categoryLabel: classLabels.size > 1 ? groupName : classLabel(ref),
      ageCategory: ref ? ref.category : '',
      discipline: discipline.label,
      disciplineKey: discipline.key,
      group: groupName,
      round: current ? current.number : null,
      progressText: '',
      current,
      next,
      rows,
      referee: decision && now - decision.at < DECISION_MS
        ? { state: 'decision', votes: decision.votes }
        : { state: 'idle', votes: [null, null, null] },
      isFinished: !current && lifters.length > 0,
      hasData: lifters.length > 0 || order.length > 0
    };
  }

  function connect(options) {
    const instance = options.instance;
    const id = Number(options.competitionId);
    const base = baseURL(instance);
    const prefix = 'competition/' + id + '/';
    const feeds = { scoresheet: null, nextLifters: null };
    let clock = { running: false, endsAt: null, remainingMs: CLOCK_MS, durationMs: CLOCK_MS };
    let decision = null;
    let decisionTimer = null;
    let closed = false;
    const received = {};

    function emit() {
      if (closed) return;
      options.onUpdate({ view: buildView(feeds, decision, Date.now()), clock: { ...clock } });
    }
    function status(value, message) { if (!closed && options.onStatus) options.onStatus(value, message); }

    function setClock(data) {
      const seconds = Math.max(0, Number(data && data.clock) || 0);
      clock = seconds > 0
        ? { running: true, endsAt: Date.now() + seconds * 1000, remainingMs: seconds * 1000, durationMs: Math.max(CLOCK_MS, seconds * 1000) }
        : { running: false, endsAt: null, remainingMs: CLOCK_MS, durationMs: CLOCK_MS };
    }
    function setDecision(data, fromFeed) {
      const votes = ['left', 'center', 'right'].map(p => typeof data[p] === 'string' && data[p] !== ''
        ? (data[p].indexOf('w') >= 0 ? 'white' : 'red') : null);
      if (votes.some(v => v === null)) return;
      // Domslutet kommer före PLL:s uppdatering av lyftordningen, så den aktuella posten är lyftet som bedömdes.
      const first = feeds.nextLifters && Array.isArray(feeds.nextLifters.lifters) ? feeds.nextLifters.lifters.find(e => !e.next_group) : null;
      decision = {
        votes, at: Date.now(),
        lifterId: fromFeed ? data.lifter_id : (first ? first.lifter_id : null),
        lift: fromFeed ? data.lift : (first ? first.lift : null)
      };
      clearTimeout(decisionTimer);
      decisionTimer = setTimeout(emit, DECISION_MS + 50);
    }

    const topics = {
      'scoresheet/current': { feed: 'scoresheet/current', apply: data => { feeds.scoresheet = data; } },
      'next_lifters': { feed: 'next_lifters', apply: data => { feeds.nextLifters = data; } },
      'clock': { feed: 'clock', apply: setClock },
      'referee/decision': { feed: 'referee_decision', query: '&expireSeconds=' + DECISION_MS / 1000, apply: (data, fromFeed) => setDecision(data, fromFeed) }
    };

    function recover(topic) {
      const t = topics[topic];
      received[topic] = false;
      return getJSON(base + '/feed.php?key=' + prefix + t.feed + (t.query || '')).then(data => {
        if (closed || received[topic]) return;
        t.apply(data && typeof data === 'object' ? data : {}, true);
        emit();
      });
    }
    function recoverAll() {
      return Promise.all(Object.keys(topics).map(recover)).catch(err => {
        status('offline', 'Kunde inte läsa flödena från ' + INSTANCES[instance].host + ' (' + err.message + ').');
        throw err;
      });
    }

    status('connecting', 'Ansluter till ' + INSTANCES[instance].host + '…');
    const client = root.mqtt.connect('wss://' + INSTANCES[instance].host + '/ws', { keepalive: 5, reconnectPeriod: 2000 });
    client.on('connect', () => {
      client.subscribe(Object.keys(topics).map(topic => prefix + topic), err => {
        if (err) { status('offline', 'Prenumerationen misslyckades: ' + err.message); return; }
        recoverAll().then(() => status('live', 'Live från ' + INSTANCES[instance].host + '.')).catch(() => {});
      });
    });
    client.on('close', () => status('offline', 'Ingen kontakt med ' + INSTANCES[instance].host + '. Försöker igen…'));
    client.on('message', (topic, payload) => {
      const key = topic.slice(prefix.length);
      if (!topic.startsWith(prefix) || !topics[key]) return;
      let data;
      try { data = JSON.parse(payload.toString()); } catch (_) { return; }
      received[key] = true;
      topics[key].apply(data && typeof data === 'object' ? data : {}, false);
      emit();
    });

    return {
      close() {
        closed = true;
        clearTimeout(decisionTimer);
        try { client.end(true); } catch (_) { /* Redan stängd. */ }
      }
    };
  }

  root.SSFPLL = Object.freeze({ INSTANCES, listCompetitions, connect, buildView });
}(window));
