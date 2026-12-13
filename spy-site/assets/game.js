'use strict';

/*
 * The stage you play on: drawing, moving and tapping.
 *
 * When you are the detective, the server knows who the spy is and this phone
 * does not. See app/Crowd.php and online.js. When you are the spy, you play
 * against the computer right here, and nothing is counted.
 */

// ------------------------------------------------------------------ setup
// The level sizes must match app/Crowd.php. people = around the spy you look for, crowd = around you as the spy,
// late = the alarm comes after the job, hold = ms everybody stops at an alarm
const LEVELS = {
  relaxed: { points: 1, people: 12, crowd: 15, beat: 1700, late: 0, hold: 2500, surprise: 4, guess: .12, forget: .3 },
  normal:  { points: 2, people: 14, crowd: 18, beat: 1350, late: 0, hold: 1800, surprise: 5, guess: .16, forget: .12 },
  expert:  { points: 3, people: 16, crowd: 20, beat: 1150, late: 2, hold: 1300, surprise: 6, guess: .2, forget: .06 },
};
const ARRESTS = 2;
const closing = () => 45 + 15 * (g.jobs.length - 1); // seconds until the stage closes when you are the spy

const $ = (id) => document.getElementById(id);
const stage = $('stage'), panel = $('panel'), head = $('head');
const rand = (n) => Math.floor(Math.random() * n);
const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const far = (a, b) => Math.max(Math.abs(a.r - b.r), Math.abs(a.c - b.c));
const solid = (r, c) => Object.values(g.places).some((p) => p.r === r && p.c === c);
const inside = (r, c) => r >= 0 && c >= 0 && r < g.S.rows && c < g.S.cols;

const keep = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('spycrowd:' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('spycrowd:' + k, JSON.stringify(v)); } catch { /* not allowed here */ } },
};
let level = LEVELS[keep.get('level')] ? keep.get('level') : 'relaxed';
let stageNo = 1;
let guest = {}; // stars collected without an account: {stage: {stage, stars, proof}}. Only for this visit, the next one starts again at the first city.
let g = null, timer = 0, T;
const worth = (lv) => (LEVELS[lv].points + stageNo - 1) * 2; // most points for a spy, caught with the first arrest. The server does the counting.

// Cities open one after another: collect enough stars in one, and the next one opens. A catch gives one star, one more
// for the first arrest and one more for being quick. All of them count double on Normal and three times on Expert.
const needs = (n) => Math.min(36, 12 + 6 * n); // the same numbers are in app/Crowd.php
const QUICK = 2; // secret jobs, at most
const starsOf = (n) => (me ? me.stars[n] : guest[n]?.stars) || 0;
const travel = (n) => { stageNo = n; if (me) keep.set('stage', n); }; // the phone remembers the city only for players with an account
const isOpen = (n) => n === 1 || (n <= STAGES.length && (starsOf(n - 1) >= needs(n - 1) || starsOf(n) > 0 || !!me?.opened?.includes(n - 1))); // opened = since fewer stars were enough
const starsLeft = (n) => (isOpen(n + 1) ? 0 : Math.max(0, needs(n) - starsOf(n)));
const STAR = '<svg viewBox="0 0 40 38" aria-hidden="true"><path d="M20 3l5 11 12 1.5-9 8.5 2.5 12L20 30 9.5 36 12 24 3 15.5 15 14z" stroke="#33203a" stroke-width="3.5" stroke-linejoin="round"/></svg>';
const starRow = (n) => `<span class="stars" role="img" aria-label="${T.stars(n, 3)}">${[1, 2, 3].map((i) => STAR.replace('<svg', `<svg class="${i <= n ? 'won' : ''}"`)).join('')}</span>`;

const tally = (n) => STAR + (starsLeft(n) ? starsOf(n) + '/' + needs(n) : starsOf(n));
/** The stars of a city as a bar that fills up. from = what it was before this round. */
function starBar(n, from = starsOf(n)) {
  const part = (stars, full) => (full ? 100 : Math.min(100, stars / needs(n) * 100)) + '%', open = !starsLeft(n);
  return `<span class="fill" role="img" aria-label="${T.stars(starsOf(n), needs(n))}"><i style="width:${part(starsOf(n), open)};--from:${part(from, open && !g?.opened)}"></i><em>${tally(n)}</em></span>`;
}

function speak(lang) {
  T = WORDS[lang] || WORDS.mk;
  document.documentElement.lang = T === WORDS.en ? 'en' : 'mk';
  document.title = T.title;
}
speak(keep.get('lang', 'mk'));

// ------------------------------------------------------------------ people
const COATS = ['#e4572e', '#2f6fb3', '#3c9d5b', '#f2a900', '#8f4fb5', '#e66a9c', '#45515f', '#1fa3a3'];
const SKINS = ['#f6cfae', '#e0a77c', '#a86b42', '#70452c'];
const HAIRS = ['#33203a', '#7a4a2b', '#e0b04c', '#c9c4c4', '#b4482a'];
const HEADS = [
  (h) => `<path d="M19 22q0-14 11-14t11 14l-3-6H22z" fill="${h}"/>`,                                                   // short hair
  (h) => `<path d="M17 36V20q1-13 13-13t13 13v16h-5V19H22v17z" fill="${h}"/>`,                                          // long hair
  (h, x) => `<path d="M19 18q0-12 11-12t11 12z" fill="${x}"/><path d="M36 15h13v4H36z" fill="${x}"/>`,                  // cap
  (h, x) => `<ellipse cx="30" cy="16" rx="18" ry="4" fill="${x}"/><path d="M21 15q0-11 9-11t9 11z" fill="${x}"/><path d="M21 12h18v3H21z" fill="#fff8ee"/>`, // sun hat
  (h, x) => `<path d="M18 19q0-13 12-13t12 13z" fill="${x}"/><circle cx="30" cy="5" r="4" fill="#fff8ee"/><path d="M18 16h24v5H18z" fill="#fff8ee"/>`, // woolly hat
];
function looks(n) {
  const all = [];
  COATS.forEach((coat, i) => HEADS.forEach((_, j) => all.push({ coat, head: j, i })));
  return shuffle(all).slice(0, n).map((l) => ({ ...l, skin: SKINS[rand(4)], hair: HAIRS[rand(5)], hat: COATS[(l.i + 2 + rand(5)) % 8], glasses: rand(2), extra: rand(3) }));
}
/** How the server writes a look: coat, head, skin, hair, colour of the hat, sunglasses, bag. */
const lookOf = ([coat, head, skin, hair, hat, glasses, bag]) => ({ coat: COATS[coat], head, skin: SKINS[skin], hair: HAIRS[hair], hat: COATS[hat], glasses, extra: bag ? 2 : 0 });
function draw(l) {
  const extra = ['', '<path d="M22 37h16v5H22z" fill="#fff8ee"/><path d="M33 40h5v12h-5z" fill="#fff8ee"/>', '<path d="M42 54h11v11H42z" fill="#7a4a2b"/><path d="M45 54v-4h5v4" fill="none" stroke="#7a4a2b" stroke-width="2"/>'][l.extra];
  return `<svg viewBox="0 0 60 80" preserveAspectRatio="xMidYMax meet" aria-hidden="true"><ellipse cx="33" cy="76" rx="17" ry="4" fill="#33203a" opacity=".16"/><g class="leg"><path d="M22 60h7v16h-7z" fill="#33203a"/></g><g class="leg"><path d="M31 60h7v16h-7z" fill="#33203a"/></g><g class="top"><path d="M16 66V48q0-12 14-12t14 12v18z" fill="${l.coat}"/><path d="M35 37q9 2 9 11v18h-8z" fill="#33203a" opacity=".2"/>${extra}<circle cx="30" cy="24" r="11" fill="${l.skin}"/><circle cx="26" cy="25" r="1.5" fill="#33203a"/><circle cx="34" cy="25" r="1.5" fill="#33203a"/><path d="M26.5 29.5q3.5 3 7 0" fill="none" stroke="#33203a" stroke-width="1.5" stroke-linecap="round"/>${l.glasses ? '<path d="M19 22h22" stroke="#33203a" stroke-width="2"/><path d="M20 22h9v3q-1 4-4.5 4T20 25zM31 22h9v3q-1 4-4.5 4T31 25z" fill="#33203a"/><path d="M22 23.5l2 2M33 23.5l2 2" stroke="#fff" stroke-width="1.2" stroke-linecap="round"/>' : ''}${HEADS[l.head](l.hair, l.hat)}</g></svg>`;
}

const UMBRELLA = '<svg class="umbrella" viewBox="0 0 60 80" preserveAspectRatio="xMidYMax meet" aria-hidden="true"><path d="M30-8v66" stroke="#33203a" stroke-width="3" stroke-linecap="round"/><path d="M1 38Q2-3 30-4 58-3 59 38q-7.3-8-14.5 0-7.3-8-14.5 0-7.3-8-14.5 0-7.3-8-14.5 0z" fill="#3a4c8c" stroke="#33203a" stroke-width="2.5" stroke-linejoin="round"/><path d="M30-4Q17 8 15.5 38M30-4q13 12 14.5 42" fill="none" stroke="#33203a" stroke-width="1.5" opacity=".55"/><path d="M9 24q2-14 12-19" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".5"/></svg>';

const SUNHAT = '<svg class="umbrella sunhat" viewBox="0 0 60 80" preserveAspectRatio="xMidYMax meet" aria-hidden="true"><g stroke="#33203a" stroke-width="2.5" stroke-linejoin="round"><ellipse cx="30" cy="18" rx="25" ry="6.5" fill="#f4d67c"/><path d="M16 17q-1-18 14-18t14 18q-14 5-28 0z" fill="#f4d67c"/></g><path d="M16.500 12.500q13.500 5 27 0v4.500q-13.500 5-27 0z" fill="#d62f2f"/></svg>';
/** Cairo: bandages from head to toe. Only the eyes and a little of the coat can be seen. */
const BANDAGES = '<svg class="umbrella wrap" viewBox="0 0 60 80" preserveAspectRatio="xMidYMax meet" aria-hidden="true"><g stroke="#33203a" stroke-width="2.2" stroke-linejoin="round"><path d="M14.5 24Q13 1 30 1t15.5 23q-1 14-15.5 14T14.5 24z" fill="#f6eed8"/><path d="M15 41q15-7 30 0v6q-15 5-31-1zM14 51q16 6 32 0v7q-16 5-32 0zM14.5 62q15 5 31 0v6q-15 4-31 0z" fill="#f6eed8"/><path d="M19 21h22v7H19z" fill="#33203a"/></g><path d="M17 11q13 5 26-1M16 17q14 4 28 0M18 33q12 4 24 0M22 5q8 3 17 1M16 44q14-4 29 1M15 55q15 4 30 0" fill="none" stroke="#b9a98a" stroke-width="1.8" stroke-linecap="round"/><circle cx="25" cy="24.5" r="2.3" fill="#fff"/><circle cx="35" cy="24.5" r="2.3" fill="#fff"/></svg>';
/** Amsterdam: cyclists, and nobody brakes. */
const riders = () => looks(4).map((l, i) => `<div class="ride r${i}"><div>${draw({ ...l, extra: 0 }).replace('<svg', '<svg class="rider"')}<svg viewBox="0 0 60 80">${ART.bike}</svg></div></div>`).join('');

// ------------------------------------------------------------------- rules
/** A new layout: no place in a corner, and never two side by side. Same rule as app/Crowd.php. */
function layOut(S) {
  const all = [], names = [...S.places, S.exit];
  for (let r = 0; r < S.rows; r++) for (let c = 0; c < S.cols; c++) all.push({ r, c });
  for (;;) {
    const spots = [];
    for (const x of shuffle(all)) {
      const corner = (x.r === 0 || x.r === S.rows - 1) && (x.c === 0 || x.c === S.cols - 1);
      if (!corner && spots.length < names.length && spots.every((y) => far(x, y) > 1)) spots.push(x);
    }
    if (spots.length === names.length) return { all, places: Object.fromEntries(names.map((n, i) => [n, spots[i]])) };
  }
}
function newGame(mode) {
  const L = LEVELS[level], S = STAGES[stageNo - 1], { all, places } = layOut(S);
  const jobs = [...shuffle(S.places).slice(0, S.jobs[0] + rand(S.jobs[1] - S.jobs[0] + 1)), S.exit];
  const game = { mode, L, S, jobs, done: [], clues: [], arrests: ARRESTS, beat: 0, over: null, steps: [], have: 0, target: null, hush: 0, joke: rand(2) };
  place(game, all, places);
  const free = shuffle(game.cells);
  game.people = looks(mode === 'spy' ? L.crowd + 2 * S.more : L.people + S.more).map((l, i) => ({ id: i, look: l, ...free[i], goal: null, linger: rand(4), stuck: 0 }));
  game.spy = mode === 'spy' ? rand(game.people.length) : -1; // for the detective only the server knows
  game.cands = game.people.map((p) => p.id);
  game.from = 6 + rand(6); // when the surprise comes if you are the spy. For the detective the server says when.
  return game;
}
function place(game, all, places) {
  const taken = Object.values(places);
  game.places = places;
  game.cells = all.filter((x) => !taken.some((p) => p.r === x.r && p.c === x.c));
}
/** Neighbours dance in pairs and change places, new partners after three turns. Same rule as app/Crowd.php. */
function waltz(turn) {
  const me = g.people[g.spy], walking = (p) => p === me && g.target;
  if (turn % 3 === 0 || !g.couples) {
    g.couples = [];
    const single = new Set(shuffle(g.people));
    for (const p of single) {
      single.delete(p);
      const partner = shuffle([...single]).find((x) => far(x, p) === 1);
      if (!partner) continue;
      single.delete(partner);
      g.couples.push([p, partner]);
    }
  }
  for (const [a, b] of g.couples) if (!walking(a) && !walking(b) && far(a, b) === 1) [a.r, a.c, b.r, b.c] = [b.r, b.c, a.r, a.c];
}
/** Everybody jumps aside, to any free spot next to them. */
function jumpAside() {
  for (const p of shuffle(g.people)) {
    const to = p.id === g.spy && g.target ? null : shuffle(around(p))[0];
    if (to) { p.r = to.r; p.c = to.c; }
  }
}
/** Everybody walks back the way they came. */
function backwards() {
  const past = g.past.pop();
  if (!past) return;
  for (const p of g.people) if (!(p.id === g.spy && g.target)) { p.r = -9; p.goal = null; }
  for (const p of g.people) if (p.r === -9) {
    const [r, c] = past[p.id];
    if (at(r, c)) Object.assign(p, g.cells.find((x) => !at(x.r, x.c))); else { p.r = r; p.c = c; }
  }
}
/** Everybody hurries to the carpets, the nearest ones first. */
function sale() {
  const to = g.places.carpets, beside = g.cells.filter((x) => far(x, to) === 1);
  for (const p of shuffle(g.people).sort((a, b) => far(a, to) - far(b, to))) {
    if (p.id === g.spy && g.target) continue;
    p.goal = null;
    if (far(p, to) === 1 && rand(3)) continue;
    const n = route(p, shuffle(beside.filter((x) => !at(x.r, x.c)))[0] || shuffle(beside)[0]);
    p.r = n.r; p.c = n.c;
  }
}
const MOVERS = { waltz, bikes: jumpAside, backwards, sale };
const at = (r, c) => g.people.find((p) => p.r === r && p.c === c);
const near = (place) => g.people.filter((p) => far(p, g.places[place]) === 1);
/** Every place has two jobs. Which one it is today is chosen once for the whole round. */
const joke = (place) => { const { acts } = T.jobs[place]; return acts[g.joke % acts.length]; };
const openJobs = () => { const left = g.jobs.slice(0, -1).filter((j) => !g.done.includes(j)); return left.length ? left : [g.S.exit]; };

function around(p) {
  const out = [];
  for (let r = p.r - 1; r <= p.r + 1; r++) for (let c = p.c - 1; c <= p.c + 1; c++) {
    if ((r !== p.r || c !== p.c) && inside(r, c) && !solid(r, c) && !at(r, c)) out.push({ r, c });
  }
  return out;
}
function spot(place) { return shuffle(g.cells.filter((x) => far(x, g.places[place]) === 1))[0]; }
function anySpot() { return rand(5) ? spot(shuffle(Object.keys(g.places))[0]) : g.cells[rand(g.cells.length)]; }

/** One step towards p.goal. The spy and everyone else walk by exactly this rule. */
function walk(p) {
  const n = route(p, p.goal);
  if (n.r === p.r && n.c === p.c) p.stuck++; else { p.r = n.r; p.c = n.c; p.stuck = 0; }
}
function stroll(p) {
  if (p.linger > 0) { p.linger--; return; }
  if (!p.goal) p.goal = anySpot();
  walk(p);
  if ((p.r === p.goal.r && p.c === p.goal.c) || p.stuck > 1) { p.goal = null; p.stuck = 0; p.linger = 1 + rand(4); }
}

/** Finds the first step of a path around other people. */
function route(p, to) {
  const key = (x) => x.r * g.S.cols + x.c, from = new Map([[key(p), null]]), queue = [{ r: p.r, c: p.c }];
  let best = queue[0];
  const d = (x) => Math.hypot(x.r - to.r, x.c - to.c);
  for (let x; (x = queue.shift());) {
    if (d(x) < d(best)) best = x;
    for (const n of around(x)) if (!from.has(key(n))) { from.set(key(n), x); queue.push(n); }
  }
  let step = best;
  while (from.get(key(step)) && key(from.get(key(step))) !== key(p)) step = from.get(key(step));
  return step;
}

function doJob(place) {
  const there = near(place);
  g.done.push(place);
  const forget = g.strange ? .7 : g.L.forget; // the computer detective is only human, and sees little during a surprise
  g.cands = g.cands.filter((id) => there.some((p) => p.id === id) || (g.mode === 'spy' && Math.random() < forget));
  g.event = place;
  if (place === g.S.exit) g.over = 'escaped';
}

function computerDetective() {
  const c = g.cands;
  if (g.strange || !g.done.length || !c.length || c.length > 1 + g.done.length) return;
  if (Math.random() < g.L.guess * (c.length === 1 ? 2 : 1)) arrest(c[rand(c.length)]);
}

function arrest(id) {
  g.arrests--;
  if (id === g.spy) { g.over = 'caught'; return; }
  g.wrong = id;
  g.people[id].cleared = true;
  g.cands = g.cands.filter((x) => x !== id);
  if (!g.arrests) g.over = 'free';
}

/** One step of the whole stage. No drawing here. */
function step() {
  g.beat++;
  g.event = null;
  g.wrong = null;
  if (g.mode === 'detective') {
    const s = g.steps.shift();
    g.people.forEach((p, i) => { [p.r, p.c] = s.p[i]; });
    g.strange = !!s.s;
    if (s.e) { g.done.push(s.e); g.event = s.e; }
    g.clue = s.c || null; // only while the alarm rings
    g.lie = s.l || 0;
    if (s.c) g.clues.push(s.c);
    return;
  }
  const spy = g.people[g.spy], turn = g.beat - g.from;
  g.strange = !!g.S.surprise && turn >= 0 && turn < g.L.surprise;
  const mover = g.strange && MOVERS[g.S.surprise];
  if (mover) mover(turn);
  else g.past = [...(g.past || []), g.people.map((p) => [p.r, p.c])].slice(-g.L.surprise);
  for (const p of shuffle(g.people)) {
    if (p !== spy) { if (!mover) stroll(p); }
    else if (g.target) { const n = route(p, g.target); p.r = n.r; p.c = n.c; if (far(p, g.target) === 0) g.target = null; }
  }
  computerDetective();
  if (!g.over && g.beat * g.L.beat >= closing() * 1000) g.over = 'late';
}

// ----------------------------------------------------------------- drawing
const els = new Map();
function build() {
  CityMap.hide();
  stage.replaceChildren();
  els.clear();
  dress();
  stage.style.setProperty('--w', 100 / g.S.cols + '%');
  stage.style.setProperty('--h', 100 / g.S.rows + '%');
  for (const [id, p] of Object.entries(g.places)) {
    const el = document.createElement('div');
    el.className = 'place';
    el.style.transform = `translate(${p.c * 100}%,${p.r * 100}%)`;
    el.style.zIndex = p.r * 2 + 1;
    el.innerHTML = `<svg viewBox="0 0 60 80" preserveAspectRatio="xMidYMax meet" aria-hidden="true">${ART[id]}</svg>` + (id === 'carpets' ? OFFER : '');
    stage.append(el);
    els.set(id, el);
  }
  const flag = document.createElement('div');
  flag.id = 'flag';
  stage.append(flag);
  const talk = add('q', '', stage);
  talk.id = 'talk';
  talk.hidden = true;
  talk.setAttribute('role', 'status');
  for (const p of g.people) {
    const el = document.createElement('button');
    el.innerHTML = draw(p.look) + ({ umbrellas: UMBRELLA, hats: SUNHAT, mummies: BANDAGES }[g.S.surprise] || '') + '<b hidden></b>';
    el.setAttribute('aria-label', T.person + ' ' + (p.id + 1));
    const tap = () => tapPerson(p.id);
    el.addEventListener('pointerdown', (e) => { if (g.mode === 'detective') { e.preventDefault(); tap(); } });
    el.addEventListener('click', (e) => { if (e.detail === 0) tap(); }); // keyboard
    if (g.mode !== 'detective') el.tabIndex = -1;
    stage.append(el);
    els.set(p.id, el);
  }
  add('div', g.S.ambient + (g.S.surprise === 'bikes' ? riders() : ''), stage).className = 'ambient';
  stage.style.setProperty('--odd', g.L.surprise * g.L.beat + 'ms');
  stage.classList.toggle('mine', g.mode === 'spy');
  const high = 34 + g.L.surprise * 5; // harder levels get more fog
  stage.style.setProperty('--fog', high + '%');
  stage.style.setProperty('--fogtop', (100 - high) * rand(3) / 2 + '%');
}

/** Colours, skyline and sound of the chosen stage. */
function dress() {
  const S = STAGES[stageNo - 1];
  document.documentElement.dataset.stage = S.id;
  $('skyline').innerHTML = S.skyline;
  document.querySelector('meta[name=theme-color]').content = S.sky;
  Music.mood(stageNo);
}

/** The surprise of the city begins or ends: the stage shows it, the banner tells it, the music plays along. */
function surprise() {
  const kind = g.strange && !g.over ? g.S.surprise : '', banner = $('banner');
  const tell = g.leaving || (kind ? T.surprises[kind][g.mode] : '');
  if (banner.textContent !== tell) banner.textContent = tell;
  banner.hidden = !tell;
  if ((stage.dataset.surprise || '') === kind) return;
  stage.dataset.surprise = kind;
  if (kind) Music.surprise(kind, g.L.surprise * g.L.beat / 1000); else Music.calm();
}

function paint() {
  const ended = g.over, wants = g.mode === 'spy' && !ended ? openJobs() : [];
  surprise();
  const dancing = stage.dataset.surprise === 'waltz', smooth = dancing || stage.dataset.surprise === 'backwards';
  stage.style.setProperty('--step', g.L.beat * (smooth ? .96 : .62) + 'ms');
  stage.classList.toggle('aim', !!g.aim);
  for (const id of Object.keys(g.places)) {
    const el = els.get(id);
    el.className = 'place' + (g.event === id ? ' hit' : wants.includes(id) ? ' want' : '');
  }
  for (const p of g.people) {
    const el = els.get(p.id), to = `translate(${p.c * 100}%,${p.r * 100}%)`;
    const moved = el.style.transform && el.style.transform !== to;
    const spy = p.id === g.spy;
    if (dancing && el.beat !== g.beat) { // two people who change places walk around each other, not through each other
      const was = el.at || p;
      el.style.setProperty('--ax', (p.r - was.r) * 34 + '%');
      el.style.setProperty('--ay', (was.c - p.c) * 24 + '%');
    }
    el.at = { r: p.r, c: p.c };
    el.beat = g.beat;
    el.style.transform = to;
    el.style.zIndex = g.mode === 'spy' && spy ? 40 : p.r * 2 + 2; // never lose sight of yourself
    el.className = 'who' + (dancing ? ' turn' + g.beat % 2 : '') + (moved ? ' walk' : '') + (p.mark && !ended ? ' mark' : '') + (g.mode === 'spy' && spy && !ended ? ' me' : '')
      + (ended ? (spy ? ' spy' : ' fade') : p.cleared ? ' fade' : '');
    if (moved) { clearTimeout(el.t); el.t = setTimeout(() => el.classList.remove('walk'), g.L.beat * (smooth ? .96 : .62)); }
    const tag = ended && spy ? T.spy : g.mode === 'spy' && spy ? T.you : p.cleared ? T.innocent : '';
    el.lastChild.textContent = tag;
    el.lastChild.hidden = !tag;
  }
  const flag = $('flag');
  flag.hidden = !g.target;
  if (g.target) flag.style.transform = `translate(${g.target.c * 100}%,${g.target.r * 100}%)`;
  placeTalk();
}

// --------------------------------------------------------- what people say
// Hints and clues come from the crowd: somebody says them in a bubble above his head, and the bubble goes away again.
// One bubble at a time. Sometimes one of them lies. A lie is said only once, and the truth at least twice: what you hear
// twice is true. Between two alarms people repeat what is true, so a missed clue always comes back.
const SIGNS = {
  hat: '<path d="M4 25q16 6 32 0M9 24q-1-16 11-16t11 16" fill="#ff8a3d"/><path d="M9 19q11 4 22 0v5q-11 4-22 0z" fill="#b3261e" stroke-width="2"/>',
  bag: '<path d="M14 14V9q0-2 2-2h8q2 0 2 2v5" fill="none"/><path d="M6 14h28v19H6z" fill="#a8683c"/><path d="M6 21h28" stroke-width="2"/>',
  glasses: '<path d="M3 15h34" fill="none"/><path d="M5 15h13v5q-1 7-6.500 7T5 20zM22 15h13v5q-1 7-6.500 7T22 20z" fill="#33203a"/><path d="M8.500 18l3 3M25.500 18l3 3" stroke="#fff" stroke-width="2" fill="none"/>',
};
const SILENCE = 2200, NEXT = 450; // ms between two bubbles, when people only repeat, and when somebody has something new to say
let talkTimer = 0;

/** A clue as a sentence: the sign as a picture, crossed out when the spy has none. */
const clueLine = ([sign, has]) => ({
  clue: true, text: T.says[sign][+has],
  icon: `<svg viewBox="0 0 40 40" aria-hidden="true"><g stroke="#33203a" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${SIGNS[sign]}</g>${has ? '' : '<path d="M5 35L35 5" stroke="#fff" stroke-width="9"/><path d="M5 35L35 5" stroke="#d62f2f" stroke-width="5" stroke-linecap="round"/>'}</svg>`,
});

/** An alarm: what people say now. The first three rounds explain themselves, one short sentence at a time. */
function tellAlarm() {
  const learning = keep.get('learnt', 0) < 3, first = g.done.length === 1, lines = [];
  if (first && g.L.late) lines.push({ text: T.late });
  else if (learning) lines.push({ text: first ? T.coach.one : T.coach.again });
  lines.push(...(g.lines || []).filter((line) => line.clue)); // what nobody has said yet since the last alarm
  const lie = keep.get('learnt', 0) ? g.lie : 0; // in the very first round nobody lies
  if (g.clue) {
    const [sign, has] = g.clue, truth = clueLine(g.clue);
    const says = [truth, truth];
    if (lie) says.splice(lie - 1, 0, clueLine([sign, !has]));
    if (lie && keep.get('lies', 0) < 3) { // explain it as soon as two people do not agree
      keep.set('lies', keep.get('lies', 0) + 1);
      says.splice(lie === 3 ? 3 : 2, 0, { text: T.coach.lie });
    }
    lines.push(...says);
  }
  if (learning && !lie) lines.splice(-1, 0, first ? { text: T.coach.mark, skip: () => g.people.some((p) => p.mark) } : { text: T.coach.arrest });
  quiet();
  g.lines = lines;
  g.repeat = 0;
  g.held = false;
  talkTimer = setTimeout(talk, 150);
}
function quiet() {
  clearTimeout(talkTimer);
  const el = $('talk');
  if (el) el.hidden = true;
  g.speaker = null;
}
function talk() {
  if (g.over || g.mode !== 'detective' || g.aim) return;
  while (g.lines[0]?.skip?.()) g.lines.shift();
  const line = g.lines.shift() || (g.clues.length && clueLine(g.clues[g.repeat++ % g.clues.length])), el = $('talk');
  if (!line || !el) return;
  el.innerHTML = line.icon || '';
  el.append(line.text);
  el.className = line.clue ? 'clue' : '';
  el.hidden = false;
  g.line = line;
  g.speaker = speaker(el);
  placeTalk(true);
  talkTimer = setTimeout(() => {
    quiet();
    talkTimer = setTimeout(talk, g.lines.length ? NEXT : SILENCE);
  }, line.clue ? 2300 : 2100);
}
/** Everybody freezes while the detective points at somebody, also in the middle of a sentence. */
function hold() {
  if (g.speaker && g.line.clue) g.lines.unshift(g.line);
  quiet();
  g.held = true;
}
/** Somebody, but with a bubble that hides no suspect and as few heads as possible. */
function speaker(el) {
  const w = stage.clientWidth / g.S.cols, h = stage.clientHeight / g.S.rows, last = g.places[g.done[g.done.length - 1]];
  const all = shuffle(g.people.filter((p) => !p.cleared && p.r)).map((p) => {
    const { x, y } = bubble(p, el);
    const hides = (q) => x < (q.c + .8) * w && x + el.offsetWidth > (q.c + .2) * w && y < (q.r + .5) * h && y + el.offsetHeight > (q.r - .1) * h;
    const cost = g.people.reduce((sum, q) => sum + (hides(q) ? (q.mark || far(q, last) === 1 ? 5 : 1) : 0), hides(last) ? 3 : 0);
    return { p, cost };
  });
  const least = Math.min(...all.map((a) => a.cost));
  return (all.find((a) => a.cost === least) || { p: g.people[0] }).p;
}
/** Where a bubble above this person goes. It never leaves the stage. */
function bubble(p, el) {
  const w = stage.clientWidth / g.S.cols, h = stage.clientHeight / g.S.rows, middle = (p.c + .5) * w;
  const x = Math.max(4, Math.min(stage.clientWidth - el.offsetWidth - 4, middle - el.offsetWidth / 2));
  return { x, y: Math.max(3, (p.r - .12) * h - el.offsetHeight - 7), tail: middle - x };
}
/** The bubble walks along with whoever is talking. */
function placeTalk(now) {
  const el = $('talk');
  if (!g.speaker || !el) return;
  const { x, y, tail } = bubble(g.speaker, el);
  el.style.transition = now ? 'none' : '';
  el.style.translate = `${x}px ${y}px`; // not transform: the bubble also grows with scale
  el.style.setProperty('--tail', Math.max(16, Math.min(el.offsetWidth - 16, tail)) + 'px');
  if (now) el.offsetWidth; // it starts here, and does not fly in from the last one
}

/** The message above the crowd. about = the place it is about, shown as a small picture. */
function news(text, bad, about) {
  const el = $('news'), strip = $('strip');
  if (el.textContent !== (text || '')) el.textContent = text || ''; // the same text is not read out loud again
  strip.hidden = !text;
  strip.className = (bad ? 'bad' : '') + (about ? ' about' : '');
  strip.querySelector('.spot')?.remove();
  if (about) {
    const spot = add('i', `<svg viewBox="0 0 60 80" aria-hidden="true">${ART[about]}</svg>`);
    spot.className = 'spot';
    strip.prepend(spot);
  }
}

function btn(text, cls, fn, off) {
  const b = document.createElement('button');
  b.textContent = text; b.className = cls || ''; b.disabled = !!off;
  b.addEventListener('click', fn);
  return b;
}
function add(tag, html, parent) { const e = document.createElement(tag); e.innerHTML = html; if (parent) parent.append(e); return e; }

function switchLanguage() {
  const lang = T === WORDS.en ? 'mk' : 'en';
  keep.set('lang', lang);
  speak(lang);
  home();
}

function drawHead() {
  const info = g.mode === 'spy' ? `${Math.max(0, Math.round(closing() - g.beat * g.L.beat / 1000))} ${T.sec}` : '';
  const look = g.mode === 'map' ? '' : [g.mode, stageNo, g.done, g.jobs].join(); // a new button under the finger would lose the tap
  if (look && head.dataset.k === look) {
    if (info) $('info').textContent = info;
    return;
  }
  head.dataset.k = look;
  head.replaceChildren();
  if (g.mode === 'map') {
    add('h1', T.title, head).addEventListener('click', Intro.show);
    const b = btn(T.other, '', switchLanguage);
    b.id = 'lang';
    b.setAttribute('aria-label', T.otherName);
    b.lang = T === WORDS.en ? 'mk' : 'en';
    const friend = btn('', 'invite', Dare.invite);
    friend.innerHTML = Dare.INVITE;
    friend.setAttribute('aria-label', T.invite.name);
    head.append(friend, Music.button(), b);
    return;
  }
  // For the detective everything is a question mark until it happens. Their number is known only where it never changes.
  const [least, most] = g.S.jobs, left = least === most ? most + 1 - g.done.length : 1;
  const row = g.mode === 'spy' ? g.jobs : [...g.done, ...Array(g.done.includes(g.S.exit) ? 0 : left).fill('')];
  const jobs = add('div', row.map((j) => `<span class="${g.done.includes(j) ? 'done' : ''}">${j ? `<svg viewBox="0 0 60 80" aria-hidden="true">${ART[j]}</svg>` : '<strong>?</strong>'}</span>`).join(''), head);
  jobs.id = 'jobs';
  if (row.length > 4) jobs.className = row.length > 5 ? 'tight six' : 'tight';
  jobs.setAttribute('aria-label', T.jobsDone(g.done.length));
  if (info) add('span', info, head).id = 'info';
  head.append(Music.button());
  const q = btn('✕', '', leave);
  q.id = 'quit';
  q.setAttribute('aria-label', T.quit);
  head.append(q);
}

// ----------------------------------------------------------------- screens
/** The start screen: the road with all stages. */
function home() {
  clearTimeout(timer);
  clearTimeout(talkTimer);
  playing(false);
  news('');
  g = { mode: 'map', over: null };
  Dare.restore();
  surprise();
  if (me) stageNo = keep.get('stage', 1);
  while (!isOpen(stageNo)) stageNo = stageNo > 1 && stageNo <= STAGES.length ? stageNo - 1 : 1;
  dress();
  drawHead();
  CityMap.show(stage, stageNo, (n) => {
    if (isOpen(n)) {
      travel(n);
      dress();
    }
    homePanel(n);
  });
  addLinks();
  homePanel(stageNo);
}

/** n is the stage tapped last, which may still be locked. */
function homePanel(n) {
  const S = STAGES[n - 1], open = isOpen(n);
  panel.className = 'home'; // low, so the map gets the room
  panel.replaceChildren();
  const tip = add('div', MASCOT, panel), about = add('p', '', tip);
  tip.className = 'says';
  add('b', S ? T.missions[n - 1].title : `${n}. ${T.cities[n - 1].join(', ')}.`, about);
  about.append(open ? T.goal(starsLeft(n), STAGES[n] && T.cities[n][0]) : S ? T.catchIn(T.cities[n - 2][0], starsLeft(n - 1)) : T.soon);
  const row = add('div', '', panel);
  row.className = 'two';
  row.append(btn(T.find, 'go', () => brief('detective'), !open), btn(T.be, 'stop', () => brief('spy'), !open));
  const lv = add('div', '', panel);
  lv.id = 'levels';
  for (const id of Object.keys(LEVELS)) {
    const b = btn(T.levels[id], '', () => { level = id; keep.set('level', id); homePanel(n); });
    b.setAttribute('aria-pressed', String(id === level));
    if (open) {
      add('small', T.upTo(worth(id)), b);
      add('i', STAR + '×' + LEVELS[id].points, b);
    }
    b.disabled = !open;
    lv.append(b);
  }
}

/** Before a round: the mission, and the rules for whoever has not read them. again = straight into the next round. special = {dare} for the challenge of a friend, {daily} for the mission of the day. */
function brief(mode, again, special) {
  clearTimeout(timer);
  clearTimeout(talkTimer);
  playing(false);
  news('');
  g = newGame(mode);
  Object.assign(g, special);
  Album.calm();
  panel.className = '';
  build(); paint(); drawHead();
  const known = keep.get('rules', {})[mode];
  const go = btn(T.start, 'go', () => {
    keep.set('rules', { ...keep.get('rules', {}), [mode]: 1 });
    if (mode === 'detective') return startRound();
    controls();
    timer = setTimeout(loop, 700);
  });
  const show = (rules) => {
    panel.replaceChildren();
    add('h2', rules ? (mode === 'spy' ? T.youSpy : T.youDetective) : T.missions[stageNo - 1].title, panel);
    if (rules) add('ul', (mode === 'spy' ? T.spyRules(g.jobs.length - 1, g.S.exit) : T.detectiveRules(g.S.jobs, g.L.late)).map((t) => `<li>${t}</li>`).join(''), panel);
    panel.append(go);
  };
  show(!known);
  if (again && known) go.click();
  else if (!again) openMission(mode, known ? () => go.click() : null, () => show(true));
}

/** The briefing: the villain's plan, why it matters, and what to do. start is missing when the rules come next. */
function openMission(mode, start, rules) {
  const S = g.S, M = T.missions[stageNo - 1], spy = mode === 'spy';
  const page = openSheet(T.cities[stageNo - 1][0]), sheet = page.parentNode;
  sheet.classList.add('mission');
  sheet.querySelector('.bar button').addEventListener('click', home);
  const picture = add('div', S.scene, page);
  picture.className = 'picture';
  add('span', `<b>${T.missionNo(stageNo)}</b>${T.secret}`, picture).className = 'stamp';
  const says = add('div', MASCOT, page);
  says.className = 'says';
  add('p', '', says).textContent = (!spy && Don.knows(stageNo) ? T.don.hello + ' ' : '') + M.plan;
  if (!spy) add('h2', '', page).textContent = M.title;
  if (!spy) add('p', '', page).textContent = M.story;
  const task = add('div', '', page);
  task.className = 'task';
  add('b', '', task).textContent = spy ? T.yourPlan : T.yourMission;
  add('p', '', task).textContent = (spy ? T.missionBe(g.jobs.length - 1, S.exit) : T.missionFind(S.exit)) + (S.surprise ? ' ' + T.surprises[S.surprise][spy ? 'help' : 'warn'] : '');
  if (spy) {
    add('small', '', task).textContent = T.yourPlaces;
    add('div', g.jobs.slice(0, -1).map((id) => `<svg viewBox="0 0 60 80" aria-hidden="true">${ART[id]}</svg>`).join(''), task).className = 'spots';
  } else { // what gives stars, how many there are already, and which city they open
    const next = starsLeft(stageNo) && STAGES[stageNo] && T.cities[stageNo][0];
    add('ol', T.starGoals.map((goal) => `<li><b>+${LEVELS[level].points}${STAR}</b>${goal}</li>`).join(''), task).className = 'goals';
    add('div', starBar(stageNo) + (next ? `<b>${T.opens(next)}</b>` : ''), task).className = 'way';
  }
  const foot = add('div', '', sheet);
  foot.className = 'foot';
  if (start) foot.append(btn(T.howTo, 'plain', () => { closeSheet(); rules(); }));
  foot.append(btn(spy ? T.acceptSpy : T.accept, 'go', () => { closeSheet(); start?.(); }));
  for (const size of ['tight', 'tighter']) if (page.scrollHeight > page.clientHeight) sheet.classList.add(size); // everything on one screen
}

/** During a round everything around the crowd gets smaller. */
const playing = (on) => $('game').classList.toggle('playing', on);

function controls() {
  if (g.over) return;
  playing(true);
  if (g.mode === 'detective') {
    if (g.aim) news(T.freeze);
    else if (!g.event && g.wrong == null) {
      if (g.said) news(joke(g.said)[1], false, g.said); // stays until the next job, so there is time to read it
      else news(g.dare ? Dare.first(g.dare) : g.daily ? T.daily.first : T.watch);
    }
    const early = !g.done.length; // nothing to go on yet, so no guessing
    const sure = !early && !g.aim && g.done.length > 1 && keep.get('learnt', 0) < 3;
    const look = ['d', !!g.aim, early, g.arrests, sure].join();
    if (panel.dataset.k !== look || !panel.querySelector('#arrest')) {
      panel.replaceChildren();
      const b = btn(g.aim ? T.cancel : early ? T.waitJob : T.arrest, g.aim ? '' : 'stop' + (sure ? ' pulse' : ''), () => {
        if (g.asking) return;
        g.aim = !g.aim;
        clearTimeout(timer);
        if (g.aim) hold(); else timer = setTimeout(loop, 700);
        controls();
        paint();
      }, early);
      b.id = 'arrest';
      if (!g.aim && !early) add('small', T.left(g.arrests), b);
      panel.append(b);
      panel.dataset.k = look;
    }
    return;
  }
  const me = g.people[g.spy], job = openJobs().find((j) => far(me, g.places[j]) === 1);
  const others = job ? near(job).length - 1 : 0;
  const tip = job ? `${T.here(others)} ${others >= 4 ? T.great : others >= 2 ? T.some : T.risky}`
    : openJobs()[0] === g.S.exit ? T.toExit(g.S.exit) : T.toYellow;
  if (job || g.beat - g.saidAt > 3) g.said = null; // the spy needs the tips again
  if (!g.event && g.wrong == null) {
    if (g.said) news(joke(g.said)[1], false, g.said);
    else news(tip);
  }
  let b = $('act');
  if (!b) {
    panel.replaceChildren();
    b = btn('', 'stop', () => {
      const now = openJobs().find((j) => far(g.people[g.spy], g.places[j]) === 1);
      if (!now || g.over || g.hush > Date.now()) return;
      clearTimeout(timer);
      doJob(now);
      show();
    });
    b.id = 'act';
    panel.append(b);
  }
  b.textContent = job ? joke(job)[0] : T.noJob;
  b.disabled = !job;
}

function tapPerson(id) {
  if (g.mode !== 'detective' || g.over || !$('arrest')) return;
  const p = g.people[id];
  if (p.cleared) return;
  if (g.aim) {
    accuse(id);
  } else { // remember somebody who may be the spy
    p.mark = !p.mark;
    paint();
  }
}

stage.addEventListener('pointerdown', (e) => {
  if (g.mode !== 'spy' || g.over || !$('act')) return;
  const box = stage.getBoundingClientRect();
  const r = Math.min(g.S.rows - 1, Math.max(0, Math.floor((e.clientY - box.top) / box.height * g.S.rows)));
  const c = Math.min(g.S.cols - 1, Math.max(0, Math.floor((e.clientX - box.left) / box.width * g.S.cols)));
  goTo(r, c);
});
function goTo(r, c) {
  const me = g.people[g.spy];
  if (solid(r, c)) { // tapped a place: walk to the nearest free spot beside it
    const free = g.cells.filter((x) => far(x, { r, c }) === 1 && (!at(x.r, x.c) || at(x.r, x.c) === me));
    if (!free.length) return;
    ({ r, c } = free.sort((a, b) => Math.hypot(a.r - me.r, a.c - me.c) - Math.hypot(b.r - me.r, b.c - me.c))[0]);
  }
  g.target = { r, c };
  paint();
}
addEventListener('keydown', (e) => {
  const d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
  if (!d || g.mode !== 'spy' || g.over || !$('act')) return;
  e.preventDefault();
  const me = g.people[g.spy], r = me.r + d[0], c = me.c + d[1];
  if (inside(r, c) && !solid(r, c)) goTo(r, c);
});

/** Draws the newest step, then plans the next one. */
function show() {
  paint();
  drawHead();
  let pause = g.L.beat;
  if (g.over) { end(); return; }
  if (g.event) {
    g.said = g.event;
    g.saidAt = g.beat;
    news(joke(g.event)[1], true, g.event);
    if (g.mode === 'detective') tellAlarm();
    Music.don('sneak');
    if (navigator.vibrate && navigator.userActivation?.hasBeenActive) navigator.vibrate(80);
    pause = g.L.beat + (g.mode === 'spy' ? 1900 : g.L.hold); // everybody stops for a moment, so there is time to look
    g.hush = Date.now() + 600;
  } else if (g.wrong != null) {
    news(g.mode === 'spy' ? T.wrongSpy : T.wrong);
    pause = g.L.beat + 1200;
  }
  controls();
  if (g.held && !g.aim) { // and now they go on talking
    g.held = false;
    talkTimer = setTimeout(talk, 500);
  }
  timer = setTimeout(loop, pause);
}
function loop() {
  if (document.hidden) { timer = setTimeout(loop, 500); return; }
  if (g.mode === 'detective') {
    if (g.steps.length <= 3) fetchSteps();
    if (!g.steps.length) { timer = setTimeout(loop, 400); return; }
    if (g.steps[0].e === g.S.exit) { finale(); return; }
  }
  step();
  show();
}

function end() {
  playing(false);
  news('');
  quiet();
  if (g.mode === 'detective') keep.set('learnt', keep.get('learnt', 0) + 1);
  const won = (g.over === 'caught') === (g.mode === 'detective') && g.over !== 'late';
  let text = T.end[g.mode][g.over];
  if (typeof text === 'function') text = text(g.done.length);
  if (g.mode === 'detective' && g.over === 'escaped') text = joke(g.S.exit)[1];
  // How the mission ended: the spy either got what he came for, or not.
  const M = T.missions[stageNo - 1], saved = g.over === 'caught' || g.over === 'late';
  text = (saved && won ? `<b>${M.won}</b> ${M.cheer}${g.mode === 'detective' ? '' : ' ' + text}` : `${text} <b>${saved ? M.won : M.lost}</b>`);
  if (g.dare || g.daily) { (g.dare ? Dare : Daily).end(text); Don.react(); return; }
  panel.replaceChildren();
  const title = add('h2', won ? T.win : T.lose, panel), nextCity = STAGES[stageNo] && T.cities[stageNo][0];
  if (won) Music.win(g.stars || 1, .75); // he grumbles first
  if (g.stars) title.insertAdjacentHTML('beforeend', starRow(g.stars));
  if (g.opened) {
    add('p', T.opened(nextCity), panel).className = 'opened';
  }
  const got = g.mode === 'detective' && won ? Album.news(stageNo) : null;
  if (g.opened || got?.matches('.gold')) add('div', Array.from({ length: 26 }, (_, i) => `<i style="left:${(i * 41 + 7) % 100}%;background:${COATS[i % 8]};animation-delay:${(i * .37) % 1.4}s"></i>`).join(''), stage).className = 'confetti';
  add('p', text, panel);
  if (g.mode === 'detective') { // the stars of this city, and how to get more of them
    const left = starsLeft(stageNo);
    const tip = won ? (!g.firstTry ? T.tipFirst : !g.quick ? T.tipQuick : g.opened ? '' : T.perfect) : left ? T.goal(left, nextCity) : '';
    const way = add('div', (won ? `<b>+${g.gain}${STAR}</b>` : '') + starBar(stageNo, starsOf(stageNo) - (g.gain || 0)) + (tip ? `<small>${tip}</small>` : ''));
    way.className = 'way';
    title.after(way);
  }
  if (g.mode === 'detective') addResult();
  const last = g.done[g.done.length - 1];
  const extra = got || (g.mode === 'detective' && !won ? Don.card() : null);
  if (extra) [...panel.querySelectorAll('p')].pop().after(extra);
  else if (last) {
    const fact = add('p', `<b>${T.didYouKnow}</b> ${T.jobs[last].fact}`);
    fact.className = 'fact';
    [...panel.querySelectorAll('p')].pop().after(fact);
  }
  const row = add('div', '', panel), mode = g.mode, next = won && isOpen(stageNo + 1);
  row.className = 'two';
  row.append(btn(T.again, next ? '' : 'go', () => brief(mode, true)));
  if (next) row.append(btn(T.next, 'go', () => { travel(stageNo + 1); brief(mode); }));
  else row.append(btn(T.map, '', home));
  if (mode === 'spy') addShare(btn(T.beDetective, 'line', () => brief('detective')));
  add('p', '', panel).textContent = Share.shown;
  panel.lastChild.className = 'gamelink';
  Don.react();
}
