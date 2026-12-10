/* Gemensam presentationsmodell för demodata och live-data från PLL (se pll.js). */
(function (root) {
  'use strict';
  const E = root.SSFEngine;
  root.SSFViewModel = function (state, now) {
    if (state && state.mode === 'live') {
      const seconds = E.remainingSeconds(state, now === undefined ? Date.now() : now);
      return {
        ...(state.view || {}),
        competitionTitle: state.competition.title,
        platform: 'Plattform ' + state.competition.platform,
        clockText: E.formatClock(seconds),
        clockSeconds: seconds,
        demo: false
      };
    }
    const active = E.current(state);
    const upcoming = E.next(state);
    const rawRows = E.getRows(state);
    const activeBase = active ? rawRows.find(r => r.id === active.lifterId) : null;
    const disciplineKey = state.competition.discipline;
    const best = activeBase && activeBase.bests ? activeBase.bests[disciplineKey] : 0;
    const delta = active && active.status === 'pending' ? Math.max(0,active.weight-best) : 0;
    // PLACERING VID GODKÄNT: enbart godkända resultat + det förestående försöket.
    const immediate = rawRows.map(row => ({...row, comparisonTotal: row.total + (active && row.id === active.lifterId ? delta : 0)}))
      .sort((a,b) => b.comparisonTotal-a.comparisonTotal || a.bodyweight-b.bodyweight || a.lot-b.lot);
    const immediateRank = new Map(immediate.map((row,index) => [row.id,index+1]));

    // PROGNOS: bästa godkända lyft och högsta framtida anmälda vikt per delgren.
    // Detta är en separat demo, inte ett officiellt PLL-resultat.
    const forecast = rawRows.map(row => {
      const lifter = state.lifters.find(l => l.id === row.id);
      let projectedTotal = 0;
      ['squat','bench','deadlift'].forEach(key => {
        const attempts = lifter.attempts[key];
        const achieved = row.bests[key];
        const future = attempts.filter(a => a.status === 'pending').reduce((max,a) => Math.max(max, Number(a.weight)||0),0);
        projectedTotal += Math.max(achieved,future);
      });
      return {...row, prognosis:projectedTotal};
    });
    const forecastSorted = forecast.slice().sort((a,b) => b.prognosis-a.prognosis || a.bodyweight-b.bodyweight || a.lot-b.lot);
    const forecastRank = new Map(forecastSorted.map((row,index) => [row.id,index+1]));
    const forecastTotal = new Map(forecast.map(row => [row.id,row.prognosis]));
    const discipline = state.competition.discipline;
    const rows = rawRows.map(row => ({
      ...row,
      attempts: row.attempts[discipline].map((a,index) => ({...a,
        status: row.isCurrent && active && index === active.number-1 && a.status === 'pending' ? 'current' : a.status,
        record: Boolean(row.isCurrent && active && index===active.number-1 && state.recordAttempt)
      })),
      prognosisPlace: forecastRank.get(row.id),
      prognosis: forecastTotal.get(row.id)
    }));
    const activeRow = active ? rows.find(row => row.id === active.lifterId) : null;
    const seconds = E.remainingSeconds(state, now === undefined ? Date.now() : now);
    const done = state.lifters.reduce((n,lifter) => n + lifter.attempts[discipline].filter(a => a.status !== 'pending').length,0);
    return {
      competitionTitle: state.competition.title,
      platform: 'Plattform ' + state.competition.platform,
      categoryLabel: 'Herrar –83 kg',
      ageCategory: state.competition.category,
      discipline: state.competition.disciplineLabel.toUpperCase(),
      group: state.competition.group,
      round: active ? active.number : 3,
      progressText: '',
      current: active ? {...activeRow,...active, id:active.lifterId, weightclass:'83', attempts:activeRow.attempts, projectedPlace:immediateRank.get(active.lifterId), isRecord:state.recordAttempt} : null,
      next: upcoming,
      rows,
      disciplineKey:disciplineKey,
      clockText: E.formatClock(seconds),
      clockSeconds: seconds,
      referee: state.referees,
      isFinished: state.finished,
      demo:true
    };
  };
}(window));
