'use strict';

/*
 * Everything that talks to the server: rounds, accounts and the scoreboard.
 * Loaded last, and starts the game.
 */

let me = null; // {name, points, caught, played, place, email, stars} when logged in

async function ask(action, data = {}) {
  const stop = new AbortController();
  const limit = setTimeout(() => stop.abort(), 12000);
  try {
    const res = await fetch('api.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...data }),
      signal: stop.signal,
    });
    const answer = await res.json();
    if ('me' in answer) me = answer.me;
    return answer;
  } catch {
    return { error: 'net' };
  } finally {
    clearTimeout(limit);
  }
}
const problem = (code) => T.errors[code] || T.errors.server;

// ------------------------------------------------------------------ a round

async function startRound() {
  const game = g, button = panel.querySelector('.go');
  if (game.asking) return;
  game.asking = true;
  button.textContent = T.loading;
  const answer = await ask('start', game.dare ? { dare: game.dare.id } : game.daily ? { daily: true } : { level, stage: stageNo });
  if (g !== game) return; // left while waiting
  game.asking = false;
  if (answer.error) {
    button.textContent = T.start;
    news(problem(answer.error), true);
    return;
  }
  Object.assign(game, { round: answer.round, arrests: answer.arrests, spy: -1, steps: answer.steps, have: answer.steps.length });
  // The server has its own layout for this round
  const { all } = layOut(game.S);
  place(game, all, Object.fromEntries(Object.entries(answer.places).map(([id, [r, c]]) => [id, { r, c }])));
  const first = game.steps.shift();
  game.people = answer.looks.map((look, id) => ({ id, look: lookOf(look), r: first.p[id][0], c: first.p[id][1] }));
  build();
  paint();
  drawHead();
  controls();
  timer = setTimeout(loop, LEVELS[level].beat);
}

/** Gets the next few steps a little before they are needed. */
async function fetchSteps() {
  const game = g;
  if (game.fetching || game.complete) return;
  game.fetching = true;
  const answer = await ask('more', { round: game.round, have: game.have });
  game.fetching = false;
  if (g !== game || game.over) return;
  if (answer.error === 'net' || answer.error === 'server') {
    if (!game.steps.length) news(T.net, true);
    return; // loop() asks again
  }
  if (answer.error) {
    news(problem(answer.error), true);
    clearTimeout(timer);
    timer = setTimeout(home, 2500);
    return;
  }
  for (const s of answer.steps) if (s.e === game.S.exit) game.complete = true;
  game.steps.push(...answer.steps);
  game.have += answer.steps.length;
}

/** The next step is the spy getting away. Only now may we know who it was. */
async function finale() {
  const game = g;
  const answer = await ask('escaped', { round: game.round });
  if (g !== game) return;
  if (answer.error === 'net' || answer.error === 'server') {
    news(T.net, true);
    timer = setTimeout(loop, 1500);
    return;
  }
  if (answer.error) { home(); return; }
  step();
  game.spy = answer.spy;
  game.lost = answer.lost;
  game.over = 'escaped';
  show();
}

async function accuse(id) {
  const game = g;
  if (game.asking) return;
  game.asking = true;
  clearTimeout(timer);
  news(T.checking);
  const wasOpen = isOpen(stageNo + 1);
  const answer = await ask('arrest', { round: game.round, person: id, step: game.beat, total: starsOf(stageNo), proof: guest[stageNo]?.proof || '' });
  if (g !== game) return;
  game.asking = false;
  if (answer.error === 'net' || answer.error === 'server') {
    news(problem(answer.error), true); // still frozen, so the player can tap again
    return;
  }
  if (answer.error) { home(); return; }
  game.aim = false;
  game.event = null;
  game.arrests = answer.left;
  game.won = answer.points;
  game.lost = answer.lost;
  game.sec = answer.sec;
  game.firstTry = answer.firstTry;
  if (answer.right) {
    game.stars = answer.stars;
    game.quick = answer.quick;
    game.gain = answer.gain;
    Album.collect(answer);
    if (answer.proof) guest[stageNo] = { stage: stageNo, stars: answer.total, proof: answer.proof }; // also for an account made later in this visit
  }
  game.opened = !wasOpen && isOpen(stageNo + 1);
  if (answer.right) game.over = 'caught';
  else {
    game.wrong = id;
    game.people[id].cleared = true;
    if (!answer.left) game.over = 'free';
  }
  if (game.over) game.spy = answer.spy;
  show();
}

/** What leaving now costs: a round left after the first alarm is a lost one. */
const stake = () => (me && g.round && !g.dare && !g.daily && g.mode === 'detective' && !g.over && g.done.length ? Math.min(me.points, worth(level) / 2) : 0);

/** The ✕ of a round. When it costs points, or the only try of the day, it has to be tapped twice. */
async function leave() {
  const game = g, cost = stake(), warn = cost ? T.leave(cost) : me && g.daily && g.round && !g.over && g.done.length ? T.daily.leave : '';
  if (warn && !game.leaving) {
    game.leaving = warn;
    surprise();
    setTimeout(() => { game.leaving = ''; if (g === game) surprise(); }, 3500);
    return;
  }
  home();
  if (me && game.round && !game.dare && !game.over) {
    await ask('quit', { round: game.round });
    refreshLinks();
  }
}

const amount = (n) => `${n} ${T.points(n)}`;

/** On the result screen: what you won, or a reason to make an account. */
function addResult() {
  const p = add('p', '', panel);
  const won = g.over === 'caught' ? `+${amount(g.won)}${g.firstTry ? ' ' + T.firstTry : ''}` : g.lost ? `−${amount(g.lost)}` : '';
  const b = add('b', '', p);
  b.textContent = won;
  if (g.lost) b.className = 'lost';
  if (me) {
    p.append(`${won ? '. ' : ''}${T.total}: ${amount(me.points)}. ${me.points ? T.place(me.place) : T.noPlace}`);
    p.append(' ', btn(T.board, 'inline', openBoard));
  } else {
    p.append(`${won ? '. ' : ''}${T.guest}`);
    p.append(' ', btn(T.login, 'inline', () => openForm('login')));
  }
  const room = Rooms.line();
  if (room) panel.append(room);
  addShare(Dare.button());
}

/** The share button after every round, next to another button. */
function addShare(other) {
  const row = add('div', '', panel);
  row.className = 'two social';
  row.append(Share.button(), other);
}

// ------------------------------------------------------- sheets over the game

function openSheet(title) {
  closeSheet();
  const sheet = add('section', '');
  sheet.className = 'sheet';
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-label', title);
  const bar = add('div', '', sheet);
  bar.className = 'bar';
  add('h1', '', bar).textContent = title;
  const x = btn('✕', '', closeSheet);
  x.setAttribute('aria-label', T.close);
  bar.append(x);
  const page = add('div', '', sheet);
  page.className = 'page';
  $('game').append(sheet);
  page.tabIndex = -1;
  page.focus({ preventScroll: true });
  return page;
}
function closeSheet() {
  document.querySelector('.sheet')?.remove();
  refreshLinks();
}
addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });

const CUP = '<svg viewBox="0 0 40 40" aria-hidden="true"><g fill="#ffd23f" stroke="#33203a" stroke-width="3" stroke-linejoin="round"><path d="M11 9H4q0 12 10 13M29 9h7q0 12-10 13" fill="none"/><path d="M10 5h20v9q0 12-10 12T10 14z"/><path d="M17 26h6v5h-6zM11 31h18v5H11z"/></g></svg>';
const PERSON = '<svg viewBox="0 0 40 40" aria-hidden="true"><g fill="#8edbe6" stroke="#33203a" stroke-width="3" stroke-linejoin="round"><path d="M5 37q0-14 15-14t15 14z"/><circle cx="20" cy="13" r="9"/></g></svg>';

/** After logging in or out: other cities may be open now. */
function leaveSheet() {
  closeSheet();
  if (g.over || g.mode === 'map') home();
}

/** The buttons in the sky of the map. */
function addLinks() {
  const row = add('div', '', stage);
  row.id = 'links';
  add('div', '', row).append(btn('', '', openBoard), btn('', 'rooms', Rooms.open), btn('', '', () => (me ? openAccount() : openForm('login'))));
  add('div', '', row).append(btn('', 'book', () => Album.open(stageNo)), btn('', '', Daily.open));
  refreshLinks();
}
function refreshLinks() {
  Intro.refresh();
  const row = $('links');
  if (!row) return;
  const [board, rooms, account, book, day] = row.querySelectorAll('button');
  board.innerHTML = CUP + '<span></span>';
  rooms.innerHTML = `${Rooms.ICON}<span>${T.room.short}</span>`;
  rooms.setAttribute('aria-label', T.room.name);
  Daily.dress(day);
  account.innerHTML = (me ? cartoon(me.name, true) : PERSON) + '<span></span>';
  book.innerHTML = Album.ICON + '<span></span>';
  board.lastChild.textContent = T.board;
  account.lastChild.textContent = me ? me.name : T.login;
  book.lastChild.innerHTML = `<b>${T.album.name}</b> ${Album.count()}/${Album.ALL}`;
  book.setAttribute('aria-label', T.album.name);
}

/** Every player has a cartoon of their own. It comes from the name, so it is always the same one. */
function cartoon(name, headOnly) {
  let n = 7;
  for (const letter of name) n = Math.imul(n ^ letter.codePointAt(0), 16777619) >>> 0;
  const pick = (from) => { n = Math.imul(n ^ (n >>> 13), 1540483477) >>> 0; return n % from; };
  const coat = pick(8);
  const svg = draw({ coat: COATS[coat], head: pick(5), skin: SKINS[pick(4)], hair: HAIRS[pick(5)], hat: COATS[(coat + 2 + pick(5)) % 8], extra: pick(3) });
  return headOnly ? svg.replace('viewBox="0 0 60 80"', 'viewBox="10 -1 40 44"') : svg;
}
const CROWN = '<svg class="crown" viewBox="0 0 40 28" aria-hidden="true"><path d="M4 24L2 7l10 8 8-13 8 13 10-8-2 17z" fill="#ffd23f" stroke="#33203a" stroke-width="3" stroke-linejoin="round"/><circle cx="20" cy="18" r="3" fill="#d62f2f"/></svg>';

/** Characters of the game have a name in both languages, and say what they are instead of how much they played. */
const called = (row) => (row.rival && T.rivals?.[row.rival - 1]) || row.name;

/** The three best, standing on their steps. Empty steps invite new players. */
function podium(page, best) {
  const list = add('ol', '', page);
  list.className = 'podium';
  for (let i = 0; i < 3; i++) {
    const row = best[i], li = add('li', '', list);
    li.className = `step${i + 1}${row ? '' : ' free'}${row?.me ? ' me' : ''}`;
    const hero = add('div', (i === 0 && row ? CROWN : '') + cartoon(row ? row.name : 'x'), li);
    hero.className = 'hero';
    const name = add('b', '', li);
    name.textContent = row ? called(row) : T.freeSpot; // names are always text, never code
    const block = add('div', `<i>${i + 1}</i>`, li);
    block.className = 'block';
    if (!row) continue;
    const score = add('strong', '', block);
    score.textContent = row.points;
    add('small', '', score).textContent = T.points(row.points);
    add('small', '', block).textContent = row.rival ? T.rival : T.caughtTotal(row.caught);
    if (row.gold) name.classList.add('gold');
  }
}

async function openBoard() {
  const page = openSheet(T.board);
  page.parentNode.classList.add('board');
  const foot = add('div', '', page.parentNode);
  foot.className = 'foot';
  const jump = btn('', 'plain', () => jump.go?.()); // to your own place, or back to the best three
  const buttons = () => {
    foot.replaceChildren();
    foot.append(me ? jump : btn(T.login, '', () => openForm('login')));
    jump.hidden = true;
    foot.append(btn(T.play, 'go', () => { closeSheet(); Intro.hide(); if (g.over) home(); }));
  };
  buttons();
  add('p', '', page).textContent = T.loading;
  let answer = await ask('board', { focus: true });
  if (!page.isConnected) return;
  page.replaceChildren();
  buttons();
  if (answer.error) {
    const p = add('p', '', page);
    p.className = 'wrong';
    p.textContent = problem(answer.error);
    return;
  }
  const says = add('div', MASCOT, page);
  says.className = 'says';
  add('p', '', says).textContent = !answer.best.length ? T.emptyBoard : !me ? T.guest : me.points ? `${T.place(me.place)} ${T.total}: ${amount(me.points)}.` : T.noPlace;
  podium(page, answer.best);

  const friends = btn('', 'one', Rooms.open);
  friends.innerHTML = `${Rooms.ICON}<span><b>${T.room.name}</b><small>${T.room.short2}</small></span>`;
  page.append(friends);

  // All players. A long ranking comes in parts: first the part around you, the rest while scrolling.
  const title = add('h2', '', page);
  const above = add('div', '', page), list = add('ol', '', page), below = add('div', '', page);
  list.className = 'rest';
  let first = 0, last = 0, busy = false;
  const line = (row, place) => {
    const li = add('li', '');
    li.value = place;
    if (row.me) li.className = 'me';
    add('i', '', li).textContent = place;
    const face = add('em', cartoon(row.name, true), li);
    if (row.gold) face.className = 'gold'; // a whole page of the album is full
    const name = add('span', '', li);
    name.textContent = called(row); // names are always text, never code
    add('small', '', name).textContent = row.rival ? T.rival : `${T.caughtTotal(row.caught)}, ${T.playedTotal(row.played).toLowerCase()}${row.gold ? `, ${T.album.gold(row.gold)}` : ''}`;
    const n = add('strong', '', li);
    n.textContent = row.points;
    if (row.points > 999) n.className = 'long';
    add('small', '', n).textContent = T.points(row.points);
    return li;
  };
  /** part = an answer of the server. Added before or after what is there, or instead of it. */
  const show = (part, where) => {
    const rows = part.board.map((row, i) => line(row, part.from + i + 1)), height = page.scrollHeight;
    title.textContent = T.players(part.players);
    if (where === 'before') list.prepend(...rows.slice(0, first - part.from));
    else if (where === 'after') list.append(...rows);
    else list.replaceChildren(...rows);
    if (where !== 'after') first = part.from;
    if (where !== 'before') last = part.from + rows.length;
    above.hidden = !first;
    below.hidden = last >= part.players || !rows.length;
    if (where === 'before') page.scrollTop += page.scrollHeight - height; // what the player is looking at stays where it is
  };
  const more = async (where) => {
    if (busy) return;
    busy = true;
    const part = await ask('board', { from: where === 'before' ? Math.max(0, first - 50) : last });
    if (!page.isConnected) return;
    if (part.error) { // no internet for a moment: try again a little later
      setTimeout(() => { busy = false; look(); }, 3000);
      return;
    }
    show(part, where);
    busy = false;
    look();
  };
  const reload = async (data) => {
    if (busy) return false;
    busy = true;
    const part = await ask('board', data);
    busy = false;
    if (part.error || !page.isConnected) return false;
    show(part);
    return true;
  };
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const mine = () => list.querySelector('.me');
  const toMe = (smooth) => mine()?.scrollIntoView({ block: 'center', behavior: smooth && !calm ? 'smooth' : 'auto' });
  const seeMe = () => { // is your own line on the screen?
    const box = page.getBoundingClientRect(), row = mine()?.getBoundingClientRect();
    return !!row && row.top >= box.top - 5 && row.bottom <= box.bottom + 5;
  };
  const look = () => {
    const there = seeMe();
    jump.hidden = !me || page.scrollHeight <= page.clientHeight + 4;
    jump.textContent = there ? T.toBest : T.toMe;
    jump.go = async () => {
      if (there) {
        if (first && !(await reload({ from: 0 }))) return;
        page.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
      } else if (mine() || await reload({ focus: true })) toMe(true);
    };
    const edge = 600; // the next part is fetched a little before it is needed
    if (first && above.getBoundingClientRect().bottom > page.getBoundingClientRect().top - edge) more('before');
    else if (!below.hidden && below.getBoundingClientRect().top < page.getBoundingClientRect().bottom + edge) more('after');
  };
  for (const gap of [above, below]) {
    gap.className = 'gap';
    gap.textContent = T.loading;
  }
  show(answer);
  note(page, T.boardNote);
  // Straight to your own place. The best three already see themselves on the podium.
  if (me && me.place > 3) {
    if (first) toMe(false);
    else setTimeout(() => { if (page.isConnected && page.scrollTop < 5) toMe(true); }, 700);
  }
  look();
  page.addEventListener('scroll', look, { passive: true });
}

function field(form, id, label, props) {
  const l = add('label', '', form);
  l.textContent = label;
  const input = add('input', '', l);
  Object.assign(input, { id, name: id, required: true, ...props });
  return input;
}
function emailField(form, label) {
  return field(form, 'email', label, { type: 'email', maxLength: 254, autocomplete: 'email', autocapitalize: 'off', spellcheck: false, required: false });
}
/** The last part of every form: a place for problems and the button that sends it. */
function sending(page, form, label, action, data, done, look = 'go') {
  form.noValidate = true; // our own messages, in the right language
  const wrong = add('p', '', form);
  wrong.className = 'wrong';
  wrong.setAttribute('role', 'alert');
  const send = btn(label, look, () => {});
  form.append(send);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (send.disabled) return;
    wrong.textContent = '';
    send.disabled = true;
    const answer = await ask(action, data());
    send.disabled = false;
    if (!page.isConnected) return;
    if (answer.error) {
      wrong.textContent = problem(answer.error);
      wrong.scrollIntoView({ block: 'nearest' });
    } else done(answer);
  });
}
function passwordField(form, isNew, label = T.password) {
  const input = field(form, 'password', label, { type: 'password', autocomplete: isNew ? 'new-password' : 'current-password' });
  const eye = btn(T.showPassword, 'plain small', () => {
    const hidden = input.type === 'password';
    input.type = hidden ? 'text' : 'password';
    eye.textContent = hidden ? T.hidePassword : T.showPassword;
  });
  eye.type = 'button';
  form.append(eye);
  return input;
}

/** mode is 'login' or 'register'. after = where to go then, when it is not the game. */
function openForm(mode, after) {
  const isNew = mode === 'register';
  const page = openSheet(isNew ? T.register : T.login);
  const form = add('form', '', page);
  const name = field(form, 'username', T.name, { maxLength: 16, autocomplete: 'username', autocapitalize: 'words', spellcheck: false });
  if (isNew) note(form, T.nameNote);
  const password = passwordField(form, isNew);
  if (isNew) note(form, T.passwordNote);
  const email = isNew ? emailField(form, T.emailOptional) : null;
  if (isNew) note(form, T.emailNote);
  sending(page, form, isNew ? T.register : T.login, mode, () => ({ name: name.value, password: password.value, email: email?.value, wins: Object.values(guest), stickers: Album.mine() }), () => {
    if (guest[1]) keep.set('stage', stageNo); // go on from the same city
    guest = {}; // the stars and stickers belong to the account now
    Album.forget();
    leaveSheet();
    after?.();
  });
  if (!isNew) page.append(btn(T.forgot, 'plain', openForgot));
  page.append(btn(isNew ? T.haveAccount : T.noAccount, 'plain', () => openForm(isNew ? 'login' : 'register', after)));
}

function openForgot() {
  const page = openSheet(T.newPassword);
  add('p', '', page).textContent = T.forgotNote;
  const form = add('form', '', page);
  const email = emailField(form, T.email);
  sending(page, form, T.sendLink, 'forgot', () => ({ email: email.value, lang: document.documentElement.lang }), () => {
    page.replaceChildren();
    add('p', '', page).textContent = T.linkSent;
    page.append(btn(T.login, 'go', () => openForm('login')));
  });
}

/** Opened by the link in the email. */
function openReset(token) {
  const page = openSheet(T.newPassword);
  const form = add('form', '', page);
  const password = passwordField(form, true, T.newPassword);
  note(form, T.passwordNote);
  sending(page, form, T.save, 'reset', () => ({ token, password: password.value }), () => (me ? openAccount() : closeSheet()));
  page.append(btn(T.forgot, 'plain', openForgot));
}
function resetLink() {
  const token = location.hash.match(/^#reset=([0-9a-f]{64})$/)?.[1];
  if (token) history.replaceState(null, '', location.pathname + location.search); // do not leave it in the address bar
  return token;
}

function openEmail() {
  const page = openSheet(T.email);
  if (me.email) add('p', '', page).textContent = `${me.email}. ${T.emailEmpty}`;
  const form = add('form', '', page);
  const email = emailField(form, T.email);
  note(form, T.emailNote);
  const password = passwordField(form, false);
  sending(page, form, T.save, 'email', () => ({ email: email.value, password: password.value }), openAccount);
}
function note(parent, text) {
  const p = add('p', '', parent);
  p.className = 'note';
  p.textContent = text;
}

async function openAccount() {
  const page = openSheet(T.account);
  add('h2', '', page).textContent = me.name;
  const n = add('p', '', page);
  add('span', '', n).textContent = me.points;
  n.firstChild.className = 'big';
  n.append(' ' + T.points(me.points));
  add('p', '', page).textContent = `${T.caughtTotal(me.caught)}. ${T.playedTotal(me.played)}. ${me.points ? T.place(me.place) : T.noPlace}`;
  add('p', '', page).textContent = T.stars(STAGES.reduce((sum, _, i) => sum + starsOf(i + 1), 0)) + '.';
  if (me.email) add('p', '', page).textContent = `${T.email}: ${me.email}`;
  page.append(btn(T.board, 'go', openBoard), btn(`${T.album.name} ${Album.count()}/${Album.ALL}`, '', () => Album.open(stageNo)), btn(T.room.name, '', Rooms.open), btn(T.invite.name, '', Dare.invite), btn(me.email ? T.changeEmail : T.addEmail, '', openEmail), btn(T.logout, '', async () => {
    const answer = await ask('logout');
    if (!answer.error) leaveSheet();
  }), btn(T.remove, 'plain', openRemove));
}

function openRemove() {
  const page = openSheet(T.remove);
  add('p', '', page).textContent = T.removeNote;
  const form = add('form', '', page);
  const password = passwordField(form, false);
  sending(page, form, T.remove, 'delete', () => ({ password: password.value }), leaveSheet, 'stop');
}

// -------------------------------------------------------------------- start
home();
const token = resetLink();
Intro.show();
const dared = Dare.link(), daily = Daily.link(), room = Rooms.link();
if (Dare.hello() || dared || daily || room) Intro.show(); // maybe in another language now
if (token) openReset(token); else if (dared) Dare.open(dared); else if (daily) Daily.open(); else if (room) Rooms.show(room);
ask('board').then(() => { // now we know who is playing
  if (g.mode === 'map') home();
  Intro.refresh();
});
addEventListener('hashchange', () => {
  const again = resetLink(), dare = Dare.link(), day = Daily.link(), friends = Rooms.link();
  if (again || dare || day || friends) home();
  if (again) openReset(again); else if (dare) Dare.open(dare); else if (day) Daily.open(); else if (friends) Rooms.show(friends);
});
