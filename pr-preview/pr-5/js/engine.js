/* SSF tävlingsgrafik 0.2 — fristående demomotor.
 * Alla lyftare, föreningar och resultat i denna fil är påhittade exempel.
 * Placering sorteras enbart efter total, kroppsvikt och lottnummer för demon.
 * Detta är inte en implementation eller garanti för officiella tävlingsregler.
 * PLL ska leverera officiella försök, totaler, poäng och placeringar senare.
 * Ingen DOM, nätverk, lagring eller bakgrundstimer används här.
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SSFEngine = api;
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var CLOCK_MS = 60000;
  var VERSION = 3;

  function attempt(weight, status) {
    return { weight: weight, status: status };
  }

  function seedLifters() {
    return [
      { id: 'demo-01', lot: 11, name: 'Albin Lindevall', team: 'Björkvik SK', bodyweight: 81.35,
        squat: [[180, 'good'], [190, 'good'], [197.5, 'bad']], bench: [[115, 'good'], [122.5, 'good'], [127.5, 'good']], deadlift: [205, 215, 225] },
      { id: 'demo-02', lot: 12, name: 'Erik Sandqvist', team: 'Bergadal AK', bodyweight: 82.6,
        squat: [[185, 'good'], [195, 'good'], [202.5, 'good']], bench: [[120, 'good'], [127.5, 'good'], [132.5, 'bad']], deadlift: [215, 225, 235] },
      { id: 'demo-03', lot: 13, name: 'Filip Sjögren', team: 'Norrängs SK', bodyweight: 81.8,
        squat: [[190, 'good'], [200, 'good'], [207.5, 'good']], bench: [[125, 'good'], [132.5, 'good'], [137.5, 'bad']], deadlift: [220, 230, 240] },
      { id: 'demo-04', lot: 14, name: 'Hugo Berglind', team: 'Sjöstad KK', bodyweight: 82.25,
        squat: [[195, 'good'], [205, 'good'], [212.5, 'bad']], bench: [[130, 'good'], [137.5, 'good'], [142.5, 'good']], deadlift: [225, 235, 245] },
      { id: 'demo-05', lot: 15, name: 'Jonas Ekström', team: 'Södervik AK', bodyweight: 80.95,
        squat: [[200, 'good'], [210, 'good'], [217.5, 'good']], bench: [[135, 'good'], [142.5, 'good'], [147.5, 'bad']], deadlift: [230, 240, 250] },
      { id: 'demo-06', lot: 16, name: 'Lukas Dahlberg', team: 'Tallhedens SK', bodyweight: 82.7,
        squat: [[205, 'good'], [215, 'good'], [222.5, 'bad']], bench: [[140, 'good'], [147.5, 'good'], [152.5, 'good']], deadlift: [235, 245, 255] },
      { id: 'demo-07', lot: 17, name: 'Nils Holmgren', team: 'Västerdal KK', bodyweight: 81.5,
        squat: [[210, 'good'], [220, 'good'], [227.5, 'good']], bench: [[145, 'good'], [152.5, 'good'], [157.5, 'bad']], deadlift: [240, 250, 260] },
      { id: 'demo-08', lot: 18, name: 'Viktor Lundell', team: 'Österhamns AK', bodyweight: 82.85,
        squat: [[215, 'good'], [225, 'good'], [232.5, 'good']], bench: [[150, 'good'], [157.5, 'good'], [162.5, 'good']], deadlift: [245, 255, 265] }
    ].map(function (lifter) {
      return {
        id: lifter.id, lot: lifter.lot, name: lifter.name, team: lifter.team,
        bodyweight: lifter.bodyweight, weightclass: '-83 kg', category: 'Senior',
        sex: 'M', group: 'A', isFictional: true,
        attempts: {
          squat: lifter.squat.map(function (a) { return attempt(a[0], a[1]); }),
          bench: lifter.bench.map(function (a) { return attempt(a[0], a[1]); }),
          deadlift: lifter.deadlift.map(function (weight, index) {
            return attempt(weight, index === 0 ? 'good' : 'pending');
          })
        }
      };
    });
  }

  var disciplines = { squat: 'Knäböj', bench: 'Bänkpress', deadlift: 'Marklyft' };
  function prepareDiscipline(state, discipline) {
    if (!disciplines[discipline]) return false;
    state.competition.discipline = discipline;
    state.competition.disciplineLabel = disciplines[discipline];
    var list = [];
    // Vid test av knäböj och bänkpress startar vi om den delgrenens exempeldata.
    // Avslutade delgrenar har sina tidigare godkända resultat kvar.
    if (discipline !== 'deadlift') {
      state.lifters.forEach(function(lifter) {
        lifter.attempts[discipline].forEach(function(a) { a.status = 'pending'; });
        if (discipline === 'squat') lifter.attempts.bench.forEach(function(a) { a.status = 'pending'; });
        lifter.attempts.deadlift.forEach(function(a) { a.status = 'pending'; });
      });
    }
    var firstRound = discipline === 'deadlift' ? 2 : 1;
    for (var number = firstRound; number <= 3; number++) {
      var round = state.lifters.map(function(lifter) {
        return { lifterId: lifter.id, discipline: discipline, number: number,
          weight: lifter.attempts[discipline][number - 1].weight, lot: lifter.lot };
      });
      round.sort(function(a,b) { return a.weight - b.weight || a.lot - b.lot; });
      list = list.concat(round);
    }
    state.queue = list;
    state.cursor = 0;
    state.finished = false;
    state.clock = { running:false,endsAt:null,remainingMs:CLOCK_MS,durationMs:CLOCK_MS };
    state.referees = { state:'idle',votes:[null,null,null] };
    return true;
  }
  function createState(instanceId) {
    var state = {
      schemaVersion: VERSION, mode:'demo',
      instanceId: typeof instanceId === 'string' && instanceId.trim() ? instanceId.trim() : 'demo-a',
      revision: 0,
      competition: { title:'SM I STYRKELYFT',group:'A',discipline:'deadlift',
        disciplineLabel:'Marklyft',weightclass:'-83 kg',category:'Senior',sex:'M',
        categoryLabel:'Herrar senior · -83 kg',platform:'A' },
      lifters:seedLifters(),queue:[],cursor:0,finished:false,
      clock:{running:false,endsAt:null,remainingMs:CLOCK_MS,durationMs:CLOCK_MS},
      referees:{state:'idle',votes:[null,null,null]}, recordAttempt:false
    };
    prepareDiscipline(state,'deadlift');
    return state;
  }
  function setDiscipline(state,discipline) {
    if (!state || !disciplines[discipline] || state.competition.discipline === discipline) return false;
    var oldTitle = state.competition.title;
    var id = state.instanceId;
    var fresh = createState(id);
    fresh.competition.title = oldTitle;
    fresh.competition.platform = state.competition.platform;
    prepareDiscipline(fresh,discipline);
    Object.keys(state).forEach(function(key) { delete state[key]; });
    Object.keys(fresh).forEach(function(key) { state[key] = fresh[key]; });
    return bump(state);
  }
  function setRecordAttempt(state,value) {
    if (!state || state.recordAttempt === Boolean(value)) return false;
    state.recordAttempt = Boolean(value); return bump(state);
  }

  function lifterById(state, id) {
    return state.lifters.find(function (lifter) { return lifter.id === id; }) || null;
  }

  function entryAt(state, index) {
    if (!state || state.finished || index < 0 || index >= state.queue.length) return null;
    var queued = state.queue[index];
    var lifter = lifterById(state, queued.lifterId);
    if (!lifter) return null;
    var value = lifter.attempts[queued.discipline][queued.number - 1];
    return {
      lifterId: lifter.id, lifter: lifter,
      id: lifter.id, lot: lifter.lot, name: lifter.name, team: lifter.team,
      bodyweight: lifter.bodyweight, weightclass: lifter.weightclass, category: lifter.category,
      sex: lifter.sex, group: lifter.group,
      discipline: queued.discipline, disciplineLabel: disciplines[queued.discipline],
      number: queued.number, attempt: queued.number, weight: value.weight, status: value.status
    };
  }

  function current(state) { return entryAt(state, state ? state.cursor : -1); }
  function next(state) { return entryAt(state, state ? state.cursor + 1 : -1); }

  function remainingMs(state, now) {
    if (!state || !state.clock) return 0;
    var clock = state.clock;
    var value = clock.running && Number.isFinite(clock.endsAt)
      ? clock.endsAt - now : clock.remainingMs;
    return Math.max(0, Number.isFinite(value) ? value : 0);
  }

  function remainingSeconds(state, now) {
    return Math.ceil(remainingMs(state, now === undefined ? Date.now() : now) / 1000);
  }

  function bump(state) { state.revision += 1; return true; }
  function pendingCurrent(state) {
    var item = current(state);
    return item && item.status === 'pending' ? item : null;
  }

  function startClock(state, now) {
    if (!pendingCurrent(state) || state.clock.running || state.clock.remainingMs <= 0) return false;
    var at = now === undefined ? Date.now() : now;
    if (!Number.isFinite(at)) return false;
    state.clock.endsAt = at + state.clock.remainingMs;
    state.clock.running = true;
    return bump(state);
  }

  function pauseClock(state, now) {
    if (!state || !state.clock || !state.clock.running) return false;
    var at = now === undefined ? Date.now() : now;
    if (!Number.isFinite(at)) return false;
    state.clock.remainingMs = remainingMs(state, at);
    state.clock.running = false;
    state.clock.endsAt = null;
    return bump(state);
  }

  function resetClock(state) {
    if (!pendingCurrent(state)) return false;
    state.clock.running = false;
    state.clock.endsAt = null;
    state.clock.remainingMs = CLOCK_MS;
    return bump(state);
  }

  function decide(state, result, now) {
    if (result !== 'good' && result !== 'bad') return false;
    var item = pendingCurrent(state);
    if (!item) return false;
    var at = now === undefined ? Date.now() : now;
    if (!Number.isFinite(at)) return false;
    var lifter = lifterById(state, item.lifterId);
    lifter.attempts[item.discipline][item.number - 1].status = result;
    state.clock.remainingMs = remainingMs(state, at);
    state.clock.running = false;
    state.clock.endsAt = null;
    state.referees = { state: 'decision',
      votes: result === 'good' ? ['white', 'white', 'white'] : ['red', 'white', 'red'] };
    return bump(state);
  }

  function nextAttempt(state) {
    var item = current(state);
    if (!item || (item.status !== 'good' && item.status !== 'bad')) return false;
    state.cursor += 1;
    state.finished = state.cursor >= state.queue.length;
    state.clock = { running: false, endsAt: null,
      remainingMs: state.finished ? 0 : CLOCK_MS, durationMs: CLOCK_MS };
    state.referees = { state: 'idle', votes: [null, null, null] };
    state.recordAttempt = false;
    return bump(state);
  }

  function setCompetitionTitle(state, title) {
    if (!state || !state.competition || typeof title !== 'string') return false;
    var cleaned = title.replace(/\s+/g, ' ').trim().slice(0, 160);
    if (!cleaned || cleaned === state.competition.title) return false;
    state.competition.title = cleaned;
    return bump(state);
  }

  function bestSuccessful(attempts) {
    return attempts.reduce(function (best, value) {
      return value.status === 'good' ? Math.max(best, value.weight) : best;
    }, 0);
  }

  function cloneAttempts(attempts) {
    var result = {};
    ['squat', 'bench', 'deadlift'].forEach(function (discipline) {
      result[discipline] = attempts[discipline].map(function (value) {
        return { weight: value.weight, status: value.status };
      });
    });
    return result;
  }

  function getRows(state) {
    if (!state || !Array.isArray(state.lifters)) return [];
    var active = current(state);
    var rows = state.lifters.map(function (lifter) {
      var squat = bestSuccessful(lifter.attempts.squat);
      var bench = bestSuccessful(lifter.attempts.bench);
      var deadlift = bestSuccessful(lifter.attempts.deadlift);
      var declared = state.queue.slice(state.cursor).find(function (queued) {
        return queued.lifterId === lifter.id &&
          lifter.attempts[queued.discipline][queued.number - 1].status === 'pending';
      });
      return {
        id: lifter.id, lot: lifter.lot, name: lifter.name, team: lifter.team,
        bodyweight: lifter.bodyweight, weightclass: lifter.weightclass, category: lifter.category,
        attempts: cloneAttempts(lifter.attempts),
        total: squat + bench + deadlift,
        place: null,
        bests: {squat:squat,bench:bench,deadlift:deadlift},
        // Prognos är ett visningsexempel, inte en officiell placering från PLL.
        prognosis: squat + bench + deadlift + (declared ? Math.max(0,declared.weight - bestSuccessful(lifter.attempts[declared.discipline])) : 0),
        isCurrent: Boolean(active && active.lifterId === lifter.id)
      };
    });
    // Avsiktligt enkel demoordning. PLL blir källa för officiell placering.
    rows.sort(function (a, b) { return b.total - a.total || a.bodyweight - b.bodyweight || a.lot - b.lot; });
    rows.forEach(function (row, index) { row.place = index + 1; });
    return rows;
  }

  function fmt(value) {
    if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
    return String(Math.round(value * 100) / 100).replace('.', ',');
  }

  function formatClock(seconds) {
    var value = Number.isFinite(seconds) ? Math.max(0, Math.ceil(seconds)) : 0;
    return Math.floor(value / 60) + ':' + String(value % 60).padStart(2, '0');
  }

  return Object.freeze({
    createState: createState, current: current, next: next,
    remainingSeconds: remainingSeconds, startClock: startClock,
    pauseClock: pauseClock, resetClock: resetClock,
    decide: decide, nextAttempt: nextAttempt,
    setCompetitionTitle: setCompetitionTitle, setDiscipline:setDiscipline, setRecordAttempt:setRecordAttempt, getRows: getRows,
    fmt: fmt, formatClock: formatClock
  });
}));
