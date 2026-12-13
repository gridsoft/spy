// Checks accounts, counting and cheating against a running TEST copy of the game.
// It creates and deletes players, so never run it against the real website.
// Run:  node tests/accounts.js http://localhost:8080/
const URL_ = process.argv[2];
let failed = 0, passed = 0;
const check = (what, ok, extra) => { if (ok) passed++; else { failed++; console.log('FAILED:', what, extra === undefined ? '' : JSON.stringify(extra)); } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const run = String(Date.now()).slice(-6); // digits fit both alphabets

function browser() {
  let cookie = '';
  const ask = async (action, data = {}) => {
    const res = await fetch(URL_ + 'api.php', { method: 'POST', headers: { 'Content-Type': 'application/json', cookie }, body: JSON.stringify({ action, ...data }) });
    const set = res.headers.get('set-cookie');
    if (set) { ask.header = set; cookie = set.split(';')[0]; }
    const text = await res.text();
    ask.last = text;
    return JSON.parse(text);
  };
  return ask;
}

/** Watches a round like an honest player would, and returns who was at every job so far. */
const LATE = { relaxed: 0, normal: 0, expert: 2 }; // steps between a job and its alarm, as in app/Crowd.php
async function watch(ask, level, jobsWanted, stage = 1) {
  const round = await ask('start', { level, stage });
  if (round.error) throw new Error(round.error);
  const steps = [...round.steps];
  let suspects = steps[0].p.map((_, i) => i), jobs = 0, n = 0;
  for (;;) {
    for (; n < steps.length; n++) {
      if (!steps[n].e) continue;
      const [r, c] = round.places[steps[n].e];
      suspects = suspects.filter((i) => Math.max(Math.abs(steps[n - LATE[level]].p[i][0] - r), Math.abs(steps[n - LATE[level]].p[i][1] - c)) === 1);
      if (++jobs === jobsWanted) return { id: round.round, step: n, suspects, steps, round };
    }
    const more = await ask('more', { round: round.round, have: steps.length });
    if (more.error) throw new Error(more.error);
    steps.push(...more.steps);
    if (!more.steps.length) await wait(400);
  }
}

(async () => {
  const a = browser(), b = browser(), guest = browser();
  const A = 'Ana ' + run, B = 'Бобан ' + run;

  check('guest has no profile', (await a('me')).me === null);
  check('short name', (await a('register', { name: 'ab', password: 'long enough' })).error === 'badName');
  check('mixed alphabets', (await a('register', { name: 'Аna Petrova', password: 'long enough' })).error === 'badName');
  check('code as a name', (await a('register', { name: '<b>hello</b>', password: 'long enough' })).error === 'badName');
  check('numbers only', (await a('register', { name: '123456', password: 'long enough' })).error === 'badName');
  check('short password', (await a('register', { name: A, password: '1234567' })).error === 'shortPassword');
  const reg = await a('register', { name: '  ' + A + ' ', password: 'correct horse' });
  check('register', reg.me?.name === A && reg.me.points === 0, reg);
  check('cookie is protected', /httponly/i.test(a.header) && /samesite=lax/i.test(a.header), a.header);
  check('still logged in', (await a('me')).me?.name === A);
  check('same name, other capitals', (await b('register', { name: A.toUpperCase(), password: 'correct horse' })).error === 'nameTaken');
  check('cyrillic name', (await b('register', { name: B, password: 'лозинка123' })).me?.name === B);
  check('wrong password', (await guest('login', { name: A, password: 'wrong horse' })).error === 'wrongLogin');
  check('unknown player', (await guest('login', { name: 'Nobody ' + run, password: 'wrong horse' })).error === 'wrongLogin');
  check('plain form is refused', (await fetch(URL_ + 'api.php', { method: 'POST', body: '{"action":"me"}' })).status === 405);

  // The answer to "start" must not help a cheater
  const start = await a('start', { level: 'expert', stage: 1 });
  check('start keeps the spy secret', Object.keys(start).sort().join() === 'arrests,looks,me,places,round,steps' && !/spy|last|first|jobs|there|signs/.test(a.last));
  check('the next city is locked at first', (await a('start', { level: 'relaxed', stage: 2 })).error === 'locked');
  check('a city that is not built yet', (await guest('start', { level: 'expert', stage: 31 })).error === 'server');
  check('only a few steps are sent', start.steps.length === 6);
  check('no skipping ahead', (await a('more', { round: start.round, have: 6 })).steps.length === 0);
  check('no arrest before the first job', (await a('arrest', { round: start.round, person: 0, step: 1 })).error === 'roundOver');
  check('no asking who it was', (await a('escaped', { round: start.round })).error === 'roundOver');
  check('nobody else can play my round', (await b('more', { round: start.round, have: 6 })).error === 'roundOver');
  check('a guest cannot either', (await guest('more', { round: start.round, have: 6 })).error === 'roundOver');

  // Three honest rounds at the same time
  const [ra, rb, rg] = await Promise.all([watch(a, 'expert', 3), watch(b, 'expert', 2), watch(guest, 'relaxed', 2)]);
  check('starting again closed the old round', (await a('more', { round: start.round, have: 6 })).error === 'roundOver');
  check('no arrest at a step not shown yet', (await a('arrest', { round: ra.id, person: ra.suspects[0], step: 999 })).error === 'roundOver');
  check('no such person', (await a('arrest', { round: ra.id, person: 99, step: ra.step })).error === 'roundOver');


  // Catch the spy, with the same tap sent 6 times at once
  const beforeA = (await a('me')).me;
  let right = null, worth = 6; // expert on stage 1 is 3, doubled for the first arrest
  for (const person of ra.suspects.slice(0, 2)) {
    const taps = worth === 6 && ra.suspects.length === 1 || worth === 3
      ? await Promise.all(Array.from({ length: 6 }, () => a('arrest', { round: ra.id, person, step: ra.step })))
      : [await a('arrest', { round: ra.id, person, step: ra.step })];
    if (taps.some((t) => t.right)) { right = taps; break; }
    worth = 3;
    if (taps.some((t) => t.spy != null)) break;
  }
  const afterA = (await a('me')).me;
  if (right) {
    const win = right.find((t) => t.right), seenJobs = ra.steps.slice(0, ra.step + 1).filter((s) => s.e).map((s) => s.e);
    check('a sticker for every place he worked at', JSON.stringify([...win.fresh].sort()) === JSON.stringify([...seenJobs].sort()) && JSON.stringify(afterA.stickers) === JSON.stringify([...seenJobs].sort()), { win, seenJobs });
    check('six taps count once', right.filter((t) => t.right).length === 1 && afterA.caught === beforeA.caught + 1 && afterA.points === beforeA.points + worth, { right, afterA });
    // After 3 jobs there is no star for being quick: one for the catch, one for the first arrest, three times on Expert
    check('stars for the catch', afterA.stars[1] === worth, afterA);
    check('one catch does not open the next city', (await a('start', { level: 'relaxed', stage: 2 })).error === 'locked');
  } else console.log('note: the spy was not among the first tries, six-tap check skipped');
  check('played counts both rounds', afterA.played === 2, afterA);
  check('no stars without a catch', JSON.stringify((await b('me')).me.stars) === '{}');
  check('no stickers without a catch', (await b('me')).me.stickers.length === 0);

  // Two wrong arrests
  const wrong = rb.steps[0].p.map((_, i) => i).filter((i) => !rb.suspects.includes(i));
  const w1 = await b('arrest', { round: rb.id, person: wrong[0], step: rb.step });
  check('first wrong arrest', w1.right === false && w1.left === 1 && w1.spy === null, w1);
  const w2 = await b('arrest', { round: rb.id, person: wrong[1], step: rb.step });
  check('second one ends the round', w2.left === 0 && typeof w2.spy === 'number', w2);
  check('nothing after the end', (await b('arrest', { round: rb.id, person: w2.spy, step: rb.step })).error === 'roundOver');
  check('nobody goes below 0', w2.lost === 0 && (await b('me')).me.points === 0, w2);

  // Losing costs points: 3 on Expert in the first city
  if (right) {
    const two = await watch(a, 'expert', 1), strangers = two.steps[0].p.map((_, i) => i).filter((i) => !two.suspects.includes(i));
    await a('arrest', { round: two.id, person: strangers[0], step: two.step });
    const gone = await a('arrest', { round: two.id, person: strangers[1], step: two.step });
    if (!gone.me) console.log('gone', gone);
    check('a lost round costs points', gone.lost === 3 && gone.me.points === afterA.points - 3, gone);
    const early = await a('start', { level: 'expert', stage: 1 }), out = await a('quit', { round: early.round });
    check('leaving before the first alarm is free', out.lost === 0 && out.me.points === gone.me.points, out);
    const three = await watch(a, 'relaxed', 1);
    await wait(14000); // the steps come early, the alarm counts from when a phone shows it
    check('nobody else can end my round', (await b('quit', { round: three.id })).error === 'roundOver');
    const next = await a('start', { level: 'relaxed', stage: 1 });
    check('a round left in the middle is a lost one', next.me.points === Math.max(0, gone.me.points - 1), next.me);
    check('and it costs only once', (await a('quit', { round: three.id })).error === 'roundOver' && (await a('me')).me.points === next.me.points);
    worth = next.me.points;
  }

  const g1 = await guest('arrest', { round: rg.id, person: rg.suspects[0], step: rg.step });
  check('guests can play', typeof g1.right === 'boolean' && g1.me === null, g1);
  const g2 = g1.right ? g1 : g1.left && rg.suspects[1] !== undefined ? await guest('arrest', { round: rg.id, person: rg.suspects[1], step: rg.step }) : g1;
  if (g2.right) { // a guest's win moves into the new account, but only a real one
    const c = browser(), C = 'Gost ' + run, win = { stage: 1, stars: g2.total, proof: g2.proof };
    check('a quick guest gets every star', g2.quick && g2.total === (g2.firstTry ? 3 : 2), g2);
    const forged = await c('register', { name: C, password: 'long enough', wins: [{ ...win, stars: 9 }, { ...win, stage: 2 }, { stage: 1, stars: 1, proof: 'x' }, 'junk', null, { stage: [], stars: {}, proof: 5 }] });
    check('made-up wins are ignored', JSON.stringify(forged.me?.stars) === '{}', forged);
    check('a guest gets stickers too', Object.keys(g2.stickers).length === 2, g2.stickers);
    const [one, two] = Object.keys(g2.stickers), other = ['gelato', 'column', 'fountain', 'cafe'].find((x) => !g2.stickers[x]);
    const fake = await c('login', { name: C, password: 'long enough', stickers: { [one]: 'x', [two]: 5, [other]: g2.stickers[one], scooter: g2.stickers[one], '<b>': null } });
    check('made-up stickers are ignored', fake.me?.stickers.length === 0, fake);
    const kept = await c('login', { name: C, password: 'long enough', stickers: g2.stickers });
    check('real stickers move into the account', JSON.stringify(kept.me?.stickers) === JSON.stringify([one, two].sort()), kept);
    check('strange stickers do no harm', (await c('login', { name: C, password: 'long enough', stickers: 'junk' })).me?.stickers.length === 2);
    const real = await c('login', { name: C, password: 'long enough', wins: [win] });
    check('a real win is kept, without points', real.me?.stars[1] === g2.total && real.me.points === 0, real);
    const again = await c('login', { name: C, password: 'long enough', wins: [win, win] });
    check('the same win is never counted twice', again.me?.stars[1] === g2.total, again);
    await c('delete', { password: 'long enough' });
  } else console.log('note: the guest missed the spy, those checks were skipped');

  const board = await a('board');
  if (right) check('on the scoreboard', board.board.some((r) => r.name === A && r.me && r.caught === 1 && r.points === worth), board);
  check('best three have points', board.best.length <= 3 && board.best.every((r) => r.points > 0), board.best);
  // The whole ranking, read in parts: everybody once, in the right order, and everybody in their own place
  const all = [];
  for (let part; !part || part.board.length; all.push(...part.board)) part = await a('board', { from: all.length });
  check('the ranking has all players', all.length === board.players && new Set(all.map((r) => r.name)).size === all.length, [all.length, board.players]);
  check('also players without points', all.some((r) => r.name === B && r.points === 0));
  const rivals = all.filter((r) => r.rival);
  check('20 characters of the game, 150 points at most', rivals.length === 20 && Math.max(...rivals.map((r) => r.points)) === 150 && rivals.every((r) => r.name.length <= 16), rivals.length);
  check('nobody can log in as a character', (await browser()('login', { name: rivals[0]?.name, password: '-' })).error === 'wrongLogin');
  check('in order of points', all.every((r, i) => !i || all[i - 1].points >= r.points));
  for (const [ask, name] of [[a, A], [b, B]]) {
    const near = await ask('board', { focus: true }), i = near.board.findIndex((r) => r.me);
    check('the ranking opens around the player', near.board[i]?.name === name && near.from + i + 1 === near.me.place && all[near.me.place - 1].name === name, near.me);
  }
  check('strange places in the ranking', (await a('board', { from: -5 })).from === 0 && (await a('board', { from: 999999 })).board.length === 0 && (await guest('board', { focus: true })).from === 0);
  check('board shows no ids or passwords', !/password|"id"/.test(a.last));

  // Collecting stars until the next city opens. A guest keeps the stars on the phone.
  const collect = async (ask, kept) => {
    for (let total = kept.total || 0; total < 18;) {
      const r = await watch(ask, 'expert', 2);
      let got = await ask('arrest', { round: r.id, person: r.suspects[0], step: r.step, total, proof: kept.proof || '' });
      if (!got.right && r.suspects[1] !== undefined) got = await ask('arrest', { round: r.id, person: r.suspects[1], step: r.step, total, proof: kept.proof || '' });
      if (!got.right) continue;
      check('stars on Expert', got.gain === (got.firstTry ? 9 : 6), got);
      const now = got.me ? got.me.stars[1] : got.total;
      check('stars add up', now === total + got.gain, { total, got });
      total = now;
      kept = { total, proof: got.proof };
    }
    return kept;
  };
  const [, kept] = await Promise.all([collect(a, { total: (await a('me')).me.stars[1] }), collect(guest, { total: g2.total, proof: g2.proof })]);
  check('enough stars open the next city', !!(await a('start', { level: 'relaxed', stage: 2 })).round);
  check('but not the one after it', (await a('start', { level: 'relaxed', stage: 3 })).error === 'locked');
  const d = browser(), moved = await d('register', { name: 'Nov ' + run, password: 'long enough', wins: [{ stage: 1, stars: kept.total, proof: kept.proof }] });
  // A whole page of the album gives a gold frame on the scoreboard
  const catchOne = async () => { const r = await watch(a, 'relaxed', 2); let got; for (const person of r.suspects.slice(0, 2)) { got = await a('arrest', { round: r.id, person, step: r.step }); if (got.right) break; } };
  for (let i = 0; i < 25 && (await a('me')).me.stickers.filter((x) => ['gelato', 'column', 'fountain', 'cafe'].includes(x)).length < 4; i++) await catchOne();
  const row = (await a('board', { focus: true })).board.find((r) => r.me);
  check('a full page of the album shows on the scoreboard', row?.gold === 1, row);
  check('collected as a guest, kept in the account', moved.me?.stars[1] === kept.total, moved);
  check('and the next city is open there', !!(await d('start', { level: 'relaxed', stage: 2 })).round);
  await d('delete', { password: 'long enough' });

  // Challenge a friend: the same round again, without points
  const own = await watch(a, 'expert', 1, 2), spare = browser();
  check('no challenge of a round that still runs', (await a('dare', { round: own.id })).error === 'roundOver');
  for (const person of own.steps[0].p.map((_, i) => i).filter((i) => !own.suspects.includes(i)).slice(0, 2)) await a('arrest', { round: own.id, person, step: own.step });
  check('only the player can make the challenge', (await b('dare', { round: own.id })).error === 'roundOver' && (await guest('dare', { round: own.id })).error === 'roundOver');
  const dare = (await a('dare', { round: own.id })).dare;
  check('a challenge has a short address', /^[0-9a-f]{12}$/.test(dare), dare);
  check('asking again gives the same one', (await a('dare', { round: own.id })).dare === dare);
  const seen = await spare('dared', { dare });
  check('the friend sees who and what, but not the spy', seen.dare?.name === A && seen.dare.stage === 2 && seen.dare.level === 'expert' && seen.dare.stars === 0 && !seen.dare.mine && Object.keys(seen.dare).length === 7 && !/spy|plan|looks/.test(spare.last), seen);
  check('my own challenge is mine', (await a('dared', { dare })).dare.mine === true);
  check('an unknown challenge', (await spare('dared', { dare: '000000000000' })).error === 'oldDare' && (await spare('start', { dare: 'x' })).error === 'oldDare');
  const beforeB = JSON.stringify((await b('me')).me), twin = await watch((action, data) => b(action, action === 'start' ? { dare } : data), 'expert', 2, 2);
  check('exactly the same round', JSON.stringify([twin.round.places, twin.round.looks]) === JSON.stringify([own.round.places, own.round.looks]) && JSON.stringify(twin.steps.slice(0, own.step)) === JSON.stringify(own.steps.slice(0, own.step)));
  check('the start of a challenge keeps the spy secret', !/spy|last|first|jobs|there|signs/.test(JSON.stringify({ ...twin.round, me: 0 })));
  let end = await b('arrest', { round: twin.id, person: twin.suspects[0], step: twin.step });
  if (!end.right && end.left && twin.suspects[1] !== undefined) end = await b('arrest', { round: twin.id, person: twin.suspects[1], step: twin.step });
  check('a challenge has a time, but no points, stars or proof', end.sec > 0 && end.points === 0 && !end.gain && end.proof === undefined && end.lost === 0, end);
  check('nothing changes for the player', JSON.stringify((await b('me')).me) === beforeB, [beforeB, (await b('me')).me]);
  check('a challenge cannot be passed on as a new one', (await b('dare', { round: twin.id })).error === 'roundOver');
  const card = await (await fetch(`${URL_}share.php?k=${dare}&l=en`)).text(), gone = await fetch(`${URL_}share.php?k=000000000000`);
  check('the link has a card of its own', card.includes(A + ' challenges you! Venice') && card.includes('#dare=' + dare + '-en') && card.includes('2-0.jpg'));
  check('an old link still opens the game', gone.status === 200 && (await gone.text()).includes('#dare=000000000000-mk'));
  check('strange links are harmless', !(await (await fetch(`${URL_}share.php?k=<script>&l=%22`)).text()).includes('<script>&'));

  // The mission of the day: the same for everybody, one try, nothing to lose
  const asDaily = (who) => (action, data) => who(action, action === 'start' ? { daily: true } : data);
  const today = (await spare('daily')).daily;
  check('the day says the city, but not the spy', today.stage >= 1 && today.stage <= 12 && today.left > 0 && today.left <= 90000 && !/spy|plan|looks/.test(spare.last), today);
  const g3 = await watch(asDaily(spare), 'normal', 1);
  let free = await spare('arrest', { round: g3.id, person: g3.suspects[0], step: g3.step });
  if (!free.right) for (const person of g3.suspects.slice(1, 2)) free = await spare('arrest', { round: g3.id, person, step: g3.step });
  check('a guest plays the one of yesterday, and it is not counted', g3.round.day === undefined && (await spare('daily')).daily.players === today.players && free.proof === undefined);
  check('no try is used yet', (await a('me')).me.daily.played === false);
  const peek = await a('start', { daily: true });
  check('the start keeps the spy secret', !!peek.round && peek.me.daily.played === true && !/spy|last|first|jobs|there|signs/.test(JSON.stringify({ ...peek, me: 0 })));
  await a('quit', { round: peek.round });
  check('leaving before the first alarm gives the try back', (await a('me')).me.daily.played === false);
  // Two jobs: every city has that many. After a third alarm he may already be gone.
  const dayA = await watch(asDaily(a), 'normal', 2), dayB = await watch(asDaily(b), 'normal', 2);
  const bags = (r) => r.looks.map((l) => [l[1] > 1, l[5], l[6]].join()).sort().join(' '), alarms = (r) => r.steps.slice(0, r.step + 1).map((s) => s.e).join();
  check('the same mission for both', bags(dayA.round) === bags(dayB.round) && alarms(dayA) === alarms(dayB) && dayA.suspects.length === dayB.suspects.length);
  check('but the people look different', JSON.stringify(dayA.round.looks) !== JSON.stringify(dayB.round.looks));
  const rich = (await a('me')).me;
  let caught = {}, tries = 0;
  for (const person of dayA.suspects.slice(0, 2)) { tries++; caught = await a('arrest', { round: dayA.id, person, step: dayA.step }); if (caught.right) break; }
  const after = (await a('me')).me;
  check('points, but no stars of the city', caught.right ? caught.points > 0 && caught.gain === 0 && caught.proof === undefined && after.points === rich.points + caught.points && JSON.stringify(after.stars) === JSON.stringify(rich.stars) : after.points === rich.points, [caught, tries]);
  const poor = (await b('me')).me.points;
  let miss;
  for (const person of dayB.round.looks.map((_, i) => i).filter((i) => !dayB.suspects.includes(i)).slice(0, 2)) miss = await b('arrest', { round: dayB.id, person, step: dayB.step });
  check('losing costs no points', !miss.right && miss.left === 0 && miss.lost === 0 && (await b('me')).me.points === poor, miss);
  check('only one try', (await a('start', { daily: true })).error === 'dailyDone' && (await b('start', { daily: true })).error === 'dailyDone');
  check('it cannot become a challenge', (await a('dare', { round: dayA.id })).error === 'roundOver');
  const list = (await a('daily')).daily, names = list.board.map((r) => r.name);
  check('both are on the list of today', list.players === today.players + 2 && list.mine.name === A && list.mine.stars === (caught.stars || 0) && names.includes(A) && names.includes(B) && (!caught.right || names.indexOf(A) < names.indexOf(B)), list);
  check('one day in a row', after.daily.streak === 1 && after.daily.played === true, after.daily);
  const hello = await (await fetch(URL_ + 'share.php?i=1&l=en')).text();
  check('an invitation opens the game in its language', /#hello-en/.test(hello) && hello.includes('Come and play'));
  check('a card for the link', /#daily-en/.test(await (await fetch(URL_ + 'share.php?d=1&l=en')).text()));

  // Rooms: friends start from 0, and every point counts
  {
  check('a room needs an account', (await guest('newroom', { name: 'Friends', days: 7 })).error === 'needLogin' && (await guest('joinroom', { room: '123456' })).error === 'needLogin');
  check('a room needs a decent name', (await a('newroom', { name: '<b>', days: 7 })).error === 'badRoom' && (await a('newroom', { name: ' ', days: 7 })).error === 'badRoom');
  check('only the three lengths', (await a('newroom', { name: 'Friends', days: 400 })).error === 'server');
  const made = await a('newroom', { name: '  Друштво  ' + run + ' ', days: 7 }), room = made.room?.code;
  check('a room has a number and a name', /^\d{6}$/.test(room) && made.room.name === 'Друштво ' + run && made.room.owner === true && made.me.rooms[0].code === room, made);
  const look = await guest('room', { room });
  check('outside you see who invites, but no results', look.room?.host === A && look.room.players === 1 && look.room.member === false && look.room.board === undefined, look);
  check('a wrong number', (await b('joinroom', { room: '000000' })).error === 'noRoom' && (await b('room', { room: "1' OR 1" })).error === 'noRoom');
  const inside = await b('joinroom', { room });
  check('everybody starts from 0', inside.room?.players === 2 && inside.room.owner === false && inside.room.board.every((r) => r.points === 0), inside);
  check('coming in twice is once', (await b('joinroom', { room })).room.players === 2);
  const had = (await a('me')).me.points, r1 = await watch(a, 'relaxed', 2);
  let right = {};
  for (const person of r1.suspects.slice(0, 2)) { right = await a('arrest', { round: r1.id, person, step: r1.step }); if (right.right) break; }
  const then = right.me;
  check('points count in the room', !right.right || (then.rooms[0].points === right.points && then.points === had + right.points && then.rooms[0].place === 1), [right.points, then?.rooms]);
  const r2 = await watch(a, 'relaxed', 1);
  for (const person of r2.round.looks.map((_, i) => i).filter((i) => !r2.suspects.includes(i)).slice(0, 2)) right = await a('arrest', { round: r2.id, person, step: r2.step });
  check('lost points count too, but never below 0', right.lost > 0 && right.me.rooms[0].points === Math.max(0, then.rooms[0].points - right.lost), right);
  check('it cannot start again before the end', (await a('restartroom', { room })).error === 'roomOver');
  for (let i = 0; i < 4; i++) await a('newroom', { name: 'Room ' + i, days: 1 });
  check('five rooms at most', (await a('newroom', { name: 'Room 6', days: 1 })).error === 'manyRooms' && (await a('me')).me.rooms.length === 5);
  const door = await (await fetch(URL_ + 'share.php?l=en&r=' + room)).text();
  check('the link has a card with the name of the room', door.includes('Come into our room: Друштво ' + run) && door.includes('#room=' + room + '-en'));
  await a('leaveroom', { room });
  const later = await b('room', { room });
  check('when the owner leaves, the next one looks after the room', later.room?.players === 1 && later.room.owner === true, later);
  }

  // Leaving
  check('log out', (await a('logout')).me === null && (await a('me')).me === null);
  check('log in again', (await a('login', { name: A.toLowerCase(), password: 'correct horse' })).me?.name === A);
  check('delete needs the password', (await a('delete', { password: 'nope nope' })).error === 'wrongPassword');
  check('delete', (await a('delete', { password: 'correct horse' })).me === null);
  check('the challenge stays, without the name', (await guest('dared', { dare })).dare?.name === null);
  check('really gone', (await a('login', { name: A, password: 'correct horse' })).error === 'wrongLogin');
  check('delete the second player', (await b('delete', { password: 'лозинка123' })).me === null);
  let last;
  for (let i = 0; i < 11; i++) last = await guest('login', { name: B, password: 'guess number ' + i });
  check('password guessing is stopped', last.error === 'tooMany', last);

  console.log(`${passed} checks passed, ${failed} failed.`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('STOPPED', e); process.exit(1); });
