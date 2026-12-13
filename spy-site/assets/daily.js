'use strict';

/*
 * The mission of the day: the same round for everybody, one try, and a
 * scoreboard of its own until midnight in Skopje. The server dresses the people
 * differently for every player, so nobody can tell who the spy was. Nothing can
 * be lost here. Guests play the mission of yesterday.
 */
const Daily = (() => {
  const ICON = '<svg viewBox="0 0 40 40" aria-hidden="true"><g stroke="#33203a" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"><rect x="4" y="7" width="32" height="29" rx="5" fill="#fff"/><path d="M4 16V12q0-5 5-5h22q5 0 5 5v4z" fill="#d62f2f"/><path d="M13 3.500v7M27 3.500v7" fill="none"/></g><path d="M20 18l2.600 5.300 5.900.8-4.300 4.100 1 5.800-5.200-2.800-5.200 2.800 1-5.800-4.300-4.100 5.900-.8z" fill="#ffb300"/></svg>';
  const address = () => `${Share.home}share.php?d=1&l=${T === WORDS.en ? 'en' : 'mk'}`;
  const result = (r) => `${'⭐'.repeat(r.stars)} ${T.dare.time(r.sec)}`;
  const flame = () => (me?.daily?.streak > 1 ? `🔥 ${me.daily.streak}` : ''); // one day is not a row yet

  /** The button on the first page and on the map. It is yellow until today's mission is played. */
  function dress(b) {
    b.innerHTML = `${ICON}<span><b>${T.daily.name}</b> <i>${flame()}</i></span>`;
    b.classList.add('day');
    b.classList.toggle('new', !me?.daily?.played);
  }

  /** The address #daily, from a link somebody shared. */
  function link() {
    const [all, lang] = location.hash.match(/^#daily(?:-(mk|en))?$/) || [];
    if (!all) return false;
    history.replaceState(null, '', location.pathname + location.search);
    if (lang && !keep.get('lang')) { keep.set('lang', lang); speak(lang); }
    return true;
  }

  async function open() {
    const page = openSheet(T.daily.name), sheet = page.parentNode, D = T.daily;
    sheet.classList.add('mission', 'dared', 'daily');
    add('p', T.loading, page).className = 'wait';
    const answer = await ask('daily');
    if (!page.isConnected) return;
    page.replaceChildren();
    const foot = add('div', '', sheet);
    foot.className = 'foot';
    const leave = () => { closeSheet(); Intro.hide(); home(); };
    if (answer.error) {
      const says = add('div', MASCOT, page);
      says.className = 'says';
      add('p', '', says).textContent = problem(answer.error);
      foot.append(btn(T.play, 'go', leave));
      return;
    }
    const d = answer.daily, played = !!me?.daily.played, city = T.cities[d.stage - 1][0], minutes = Math.ceil(d.left / 60);
    add('div', STAGES[d.stage - 1].scene, page).className = 'picture';
    add('span', '', page.firstChild).className = 'stamp';
    page.firstChild.lastChild.textContent = `${city} · ${d.date}`;
    const title = add('h2', '', page);
    title.textContent = !played ? T.missions[d.stage - 1].title : !d.mine ? D.used : d.mine.stars ? D.place(d.mine.place, d.players) : D.escaped;
    if (d.mine?.stars) title.insertAdjacentHTML('beforeend', starRow(d.mine.stars));
    add('p', '', page).textContent = !me ? D.guest : played ? D.tomorrow : D.rule;
    const facts = add('div', '', page);
    facts.className = 'facts';
    if (flame()) add('b', '', facts).textContent = `🔥 ${D.streak(me.daily.streak)}`;
    add('b', '', facts).textContent = `⏳ ${D.next(Math.floor(minutes / 60), minutes % 60)}`;
    if (d.board.length) {
      const list = add('ol', '', page);
      list.className = 'rest';
      for (const row of d.board) list.append(line(row));
    } else add('p', D.nobody, page).className = 'note';
    if (!me) foot.append(btn(D.yesterday, 'plain', () => play(d, d.before)), btn(T.login, 'go', () => openForm('login', open)));
    else if (!played) foot.append(btn(T.accept, 'go', () => play(d, d.stage)));
    else foot.append(...(d.mine ? [btn(T.share, 'plain', () => tell(d))] : []), btn(T.play, 'go', leave));
  }
  function line(row) {
    const li = add('li', '');
    li.value = row.place;
    if (row.me) li.className = 'me';
    add('i', '', li).textContent = row.place;
    add('em', cartoon(row.name, true), li);
    const name = add('span', '', li);
    name.textContent = row.name; // names are always text, never code
    add('small', '', name).textContent = row.stars ? T.dare.time(row.sec) : T.dare.none;
    li.insertAdjacentHTML('beforeend', starRow(row.stars));
    return li;
  }

  function play(d, stage) {
    closeSheet();
    Intro.hide();
    Dare.borrow({ level: d.level, stage }, { daily: true });
  }

  /** Tells friends how it went, but never who the spy was. */
  function tell(d) {
    const r = d.mine;
    Dare.send(T.daily.name, T.daily.hint, T.daily.tell(d.date, T.cities[d.stage - 1][0], r.stars && result(r), r.place, d.players), address());
  }

  /** The end of the round. Where it puts the player today comes from the server a moment later. */
  async function end(text) {
    const game = g, D = T.daily, won = g.over === 'caught';
    if (won) Music.win(g.stars, .75);
    panel.replaceChildren();
    const title = add('h2', won ? T.win : T.lose, panel);
    if (won) title.insertAdjacentHTML('beforeend', starRow(g.stars));
    const now = add('p', '', panel);
    now.className = 'today';
    now.textContent = me ? T.loading : D.was;
    add('p', text, panel);
    const extra = won ? Album.news(stageNo) : Don.card();
    if (extra) panel.append(extra);
    const row = add('div', '', panel);
    row.className = 'two';
    if (!me) {
      row.append(btn(T.map, '', home), btn(T.login, 'go', () => openForm('login', open)));
      return;
    }
    const share = btn(T.share, 'line', () => {}, true);
    row.append(btn(D.list, 'line', open), share);
    panel.append(btn(T.play, 'go', home));
    const gain = won && g.won ? `+${amount(g.won)}. ` : '', d = (await ask('daily')).daily;
    if (g !== game) return;
    now.textContent = gain;
    if (!d?.mine) return;
    add('b', '', now).textContent = won ? D.place(d.mine.place, d.players) : '';
    if (flame()) now.append(` 🔥 ${D.streak(me.daily.streak)}`);
    now.hidden = !now.textContent;
    share.disabled = false;
    const room = Rooms.line();
    if (room) row.before(room);
    share.addEventListener('click', () => tell(d));
  }

  return { dress, link, open, end };
})();
