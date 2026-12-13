'use strict';

/*
 * Rooms: friends play against each other for a day, a week or a month. Everybody
 * starts from 0, and every point won in the game counts. A room has a name, a
 * number to type in, and a link to send. The server does all the counting.
 */
const Rooms = (() => {
  const ICON = '<svg viewBox="0 0 40 40" aria-hidden="true"><g stroke="#33203a" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"><path d="M7 17v19h26V17" fill="#fff8ee"/><path d="M3 19L20 4l17 15z" fill="#ff8a3d"/><path d="M15 36V25q0-5 5-5t5 5v11z" fill="#39a9c4"/></g><circle cx="22" cy="29" r="1.700" fill="#33203a"/></svg>';
  const address = (code) => `${Share.home}share.php?r=${code}&l=${T === WORDS.en ? 'en' : 'mk'}`;
  const spaced = (code) => `${code.slice(0, 3)} ${code.slice(3)}`;
  const left = (s) => (!s ? T.room.over : s >= 172800 ? T.room.days(Math.floor(s / 86400)) : s >= 3600 ? T.room.hours(Math.floor(s / 3600)) : T.room.minutes(Math.ceil(s / 60)));
  const running = () => (me?.rooms || []).filter((r) => r.left);

  /** The room in the address, from a link a friend sent. */
  function link() {
    const [, code, lang] = location.hash.match(/^#room=(\d{6})(?:-(mk|en))?$/) || [];
    if (!code) return '';
    history.replaceState(null, '', location.pathname + location.search);
    if (lang && !keep.get('lang')) { keep.set('lang', lang); speak(lang); }
    return code;
  }

  function sheetOf(title) {
    const page = openSheet(title), foot = add('div', '', page.parentNode);
    page.parentNode.classList.add('room', 'board');
    foot.className = 'foot';
    return { page, foot };
  }
  function says(page, text) {
    const box = add('div', MASCOT, page);
    box.className = 'says';
    add('p', '', box).textContent = text;
  }
  const playNow = () => { closeSheet(); Intro.hide(); if (g.over || g.mode === 'map') home(); };

  /** All rooms of the player. */
  async function open() {
    const { page, foot } = sheetOf(T.room.name), R = T.room;
    if (!me) {
      says(page, `${R.what} ${R.login}`);
      foot.append(btn(R.code, 'plain', enter), btn(T.login, 'go', () => openForm('login', open)));
      return;
    }
    const list = () => {
      page.replaceChildren();
      says(page, me.rooms.length ? R.what2 : R.what);
      for (const r of me.rooms) {
        const b = btn('', 'one' + (r.left ? '' : ' over'), () => show(r.code));
        b.innerHTML = `${ICON}<span><b></b><small></small></span><strong>${r.place}.</strong>`;
        b.querySelector('b').textContent = r.name; // names are always text, never code
        b.querySelector('small').textContent = `${R.people(r.players)} · ${left(r.left)}`;
        page.append(b);
      }
    };
    list();
    foot.append(btn(R.code, 'plain', enter), btn(R.create, 'go', create));
    const answer = await ask('me'); // how it stands now
    if (page.isConnected && !answer.error) if (me) list(); else open();
  }

  function create() {
    const page = openSheet(T.room.create), R = T.room;
    page.parentNode.classList.add('room');
    const form = add('form', '', page);
    const name = field(form, 'room', R.called, { maxLength: 24, autocomplete: 'off', value: R.usual(me.name).slice(0, 24) });
    const how = add('p', '', form);
    how.textContent = R.long;
    const choice = add('div', '', form);
    choice.className = 'choice';
    choice.setAttribute('role', 'group');
    choice.setAttribute('aria-label', R.long);
    let days = 7;
    const all = [1, 7, 30].map((n, i) => {
      const b = btn(R.lengths[i], '', () => { days = n; mark(); });
      b.type = 'button';
      return [n, b];
    });
    const mark = () => { for (const [n, b] of all) b.setAttribute('aria-pressed', n === days); };
    mark();
    choice.append(...all.map(([, b]) => b));
    note(form, R.rule);
    sending(page, form, R.make, 'newroom', () => ({ name: name.value, days }), (answer) => draw(answer.room));
  }

  /** The number of a room, when friends are sitting next to each other. */
  function enter() {
    const page = openSheet(T.room.code);
    page.parentNode.classList.add('room');
    const form = add('form', '', page);
    const code = field(form, 'code', T.room.number, { maxLength: 9, autocomplete: 'off', inputMode: 'numeric', placeholder: '123 456' });
    sending(page, form, T.room.look, 'room', () => ({ room: code.value.replace(/\D/g, '') }), (answer) => draw(answer.room));
    code.focus({ preventScroll: true });
  }

  async function show(code) {
    const { page, foot } = sheetOf(T.room.one);
    add('p', T.loading, page).className = 'wait';
    const answer = await ask('room', { room: code });
    if (!page.isConnected) return;
    if (answer.room) { draw(answer.room); return; }
    page.replaceChildren();
    says(page, problem(answer.error));
    foot.append(btn(T.play, 'go', playNow));
  }

  async function join(code) {
    const { page, foot } = sheetOf(T.room.one);
    add('p', T.loading, page).className = 'wait';
    const answer = await ask('joinroom', { room: code });
    if (!page.isConnected) return;
    if (answer.room) { draw(answer.room); return; }
    page.replaceChildren();
    says(page, problem(answer.error));
    foot.append(btn(T.room.name, 'plain', open), btn(T.play, 'go', playNow));
  }

  const invite = (r) => Dare.send(T.room.invite, T.room.inviteHint, T.room.ask(r.name, spaced(r.code)), address(r.code));

  function draw(r) {
    const { page, foot } = sheetOf(T.room.one), R = T.room;
    add('h2', '', page).textContent = r.name; // names are always text, never code
    if (!r.member) { // somebody who was invited
      says(page, !r.left ? T.errors.roomOver : R.calls(r.host, r.players - 1));
      const face = add('div', cartoon(r.host), page);
      face.className = 'host';
      if (!r.left) { foot.append(btn(R.create, 'plain', () => (me ? create() : open())), btn(T.play, 'go', playNow)); return; }
      add('p', '', page).textContent = `${R.rule} ${me ? '' : R.login}`;
      const facts = add('div', '', page);
      facts.className = 'facts';
      add('b', '', facts).textContent = `⏳ ${left(r.left)}`;
      if (me) foot.append(btn(R.join, 'go', () => join(r.code)));
      else foot.append(btn(T.login, 'plain', () => openForm('login', () => join(r.code))), btn(R.join, 'go', () => openForm('register', () => join(r.code))));
      return;
    }
    const facts = add('div', '', page);
    facts.className = 'facts';
    add('b', '', facts).textContent = `${r.left ? '⏳' : '🏁'} ${left(r.left)}`;
    if (r.left) add('b', '', facts).textContent = `🔑 ${spaced(r.code)}`;
    const best = r.board.slice(0, 3).filter((x) => x.points), alone = r.players === 1;
    if (best.length && !alone) add('b', '', facts).textContent = `🏅 ${R.stand(r.board.find((x) => x.me).place, r.players)}`;
    if (best.length) podium(page, best);
    else says(page, alone ? R.alone : r.left ? R.begin : R.nobody);
    const list = add('ol', '', page);
    list.className = 'rest';
    for (const row of r.board.slice(best.length)) {
      const li = add('li', '', list);
      li.value = row.place;
      if (row.me) li.className = 'me';
      add('i', '', li).textContent = row.place;
      add('em', cartoon(row.name, true), li);
      const name = add('span', '', li);
      name.textContent = row.name;
      add('small', '', name).textContent = T.caughtTotal(row.caught);
      const n = add('strong', '', li);
      n.textContent = row.points;
      if (row.points > 999) n.className = 'long';
      add('small', '', n).textContent = T.points(row.points);
    }
    let sure = false;
    const out = btn(R.leave, 'plain', async () => {
      if (!sure) { // two taps, because the points in the room are gone then
        sure = true;
        out.textContent = R.sure;
        setTimeout(() => { sure = false; out.textContent = R.leave; }, 3500);
        return;
      }
      const answer = await ask('leaveroom', { room: r.code });
      if (page.isConnected) if (answer.error) out.textContent = problem(answer.error); else open();
    });
    if (r.left) {
      foot.append(btn(alone ? T.play : R.invite, 'plain', alone ? playNow : () => invite(r)), btn(alone ? R.invite : T.play, 'go', alone ? () => invite(r) : playNow));
    } else {
      foot.append(btn(R.name, 'plain', open));
      foot.append(r.owner ? btn(R.again, 'go', async () => {
        const answer = await ask('restartroom', { room: r.code });
        if (page.isConnected && answer.room) draw(answer.room);
      }) : btn(T.play, 'go', playNow));
      if (r.owner) note(page, R.againHint);
    }
    page.append(out);
  }

  /** On the result screen: how the player stands in the room now. */
  function line() {
    const [r, ...more] = running();
    if (!r) return null;
    const b = btn('', 'inroom', () => (more.length ? open() : show(r.code)));
    b.innerHTML = `${ICON}<span><b></b> <em></em></span>`;
    b.querySelector('b').textContent = r.name;
    b.querySelector('em').textContent = `${T.room.stand(r.place, r.players)}, ${amount(r.points)}${more.length ? ` (+${more.length})` : ''}`;
    return b;
  }

  return { ICON, link, open, show, line };
})();
