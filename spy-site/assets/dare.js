'use strict';

/*
 * Challenge a friend. After a round the server keeps it for 30 days and gives a
 * link. Whoever opens the link plays exactly the same round, with the same spy,
 * also without an account and in a city that is still locked. There are no
 * points and no stars for it, because friends can tell each other the answer.
 */
const Dare = (() => {
  let usual = null;     // the player's own level, while a challenge uses another one
  let revenge = false;  // the next round is meant for the friend who sent a challenge

  const kept = (key) => keep.get(key, []);
  const remember = (key, entry) => keep.set(key, [...kept(key).filter((e) => e[0] !== entry[0]), entry].slice(-40));
  const played = (id) => { const e = kept('dares').find((x) => x[0] === id); return e && { stars: e[1], sec: e[2] }; };
  const friend = (d) => d.name || T.dare.friend;
  const score = (r) => (r.stars ? `${'⭐'.repeat(r.stars)} ${T.dare.time(r.sec)}` : T.dare.none);
  const address = (id) => `${Share.home}share.php?k=${id}&l=${T === WORDS.en ? 'en' : 'mk'}`;

  /** More stars win, and with the same stars the faster one. 1 = a is better, -1 = b is better, 0 = the same. */
  const compare = (a, b) => Math.sign(a.stars - b.stars || (a.stars ? b.sec - a.sec : 0));

  /** Both players next to each other. mine is empty before the round. */
  function versus(d, mine, parent) {
    const box = add('div', '', parent), best = mine ? compare(mine, d) : 0;
    box.className = 'versus';
    for (const [who, face, r, won] of [[T.dare.you, me ? me.name : 'you', mine, best > 0], [friend(d), d.name || 'friend', d, best < 0]]) {
      const card = add('div', (won ? CROWN : '') + cartoon(face, true), box);
      card.className = won ? 'won' : '';
      add('b', '', card).textContent = who; // names are always text, never code
      if (!r) add('strong', '?', card);
      else {
        card.insertAdjacentHTML('beforeend', starRow(r.stars));
        add('small', '', card).textContent = r.stars ? `${r.sec} ${T.sec}` : T.dare.none;
      }
    }
    return box;
  }

  // --------------------------------------------------------- sending one
  /** The button on the result screen. */
  function button() {
    const b = btn(revenge ? T.dare.back : T.dare.button, revenge ? 'go' : 'line', async () => {
      if (b.disabled) return;
      const game = g, label = b.textContent;
      b.disabled = true;
      b.textContent = T.loading;
      const answer = await ask('dare', { round: game.round });
      b.disabled = false;
      b.textContent = label;
      if (g !== game) return;
      if (answer.error) { b.textContent = problem(answer.error); return; }
      revenge = false;
      remember('mydares', [answer.dare]);
      const r = { stars: game.over === 'caught' ? game.stars : 0, sec: game.sec };
      send(T.dare.title, T.dare.hint, T.dare.ask(T.cities[stageNo - 1][0], r.stars && score(r)), address(answer.dare));
    });
    return b;
  }

  const INVITE = '<svg viewBox="0 0 40 40" aria-hidden="true"><g stroke="#33203a" stroke-width="3" stroke-linejoin="round"><path d="M3 36q0-13 13-13t13 13z" fill="#ff8a3d"/><circle cx="16" cy="14" r="8.500" fill="#f6cfae"/></g><path d="M31 5v14M24 12h14" stroke="#33203a" stroke-width="8" stroke-linecap="round"/><path d="M31 5v14M24 12h14" stroke="#3fc46b" stroke-width="4" stroke-linecap="round"/></svg>';
  /** A plain invitation to the game, without playing first. */
  const invite = () => send(T.invite.name, T.invite.hint, T.invite.text, `${Share.home}share.php?i=1&l=${T === WORDS.en ? 'en' : 'mk'}`);

  /** Where to send a message with the link. The game sends nothing by itself. */
  function send(title, hint, text, link) {
    const page = openSheet(title), sheet = page.parentNode, all = `${text} ${link}`;
    sheet.classList.add('sharing', 'sending');
    const says = add('div', MASCOT, page);
    says.className = 'says';
    add('p', '', says).textContent = hint;
    const letter = add('div', '', page);
    letter.className = 'letter';
    add('p', '', letter).textContent = text;
    add('b', '', letter).textContent = link;
    const note = add('p', '', page);
    note.className = 'note';
    note.setAttribute('role', 'status');
    if (Share.athome) note.textContent = T.dare.atHome;
    const foot = add('div', '', sheet);
    foot.className = 'foot';
    const copied = btn(T.dare.copy, 'plain', () => Share.copy(all).then((ok) => { note.textContent = ok ? T.dare.copied : link; }));
    foot.append(
      btn('Viber', 'viber', () => { location.href = 'viber://forward?text=' + encodeURIComponent(all); }),
      btn('WhatsApp', 'whatsapp', () => Share.visit('https://wa.me/?text=' + encodeURIComponent(all))),
      ...(navigator.share ? [btn(T.otherApps, 'plain', () => navigator.share({ text, url: link }).catch(() => {}))] : []),
      copied);
  }

  // ------------------------------------------------------- receiving one
  /** The challenge in the address, once. The link also knows the language, for somebody who has not chosen one yet. */
  function link() {
    const [, id, lang] = location.hash.match(/^#dare=([0-9a-f]{12})(?:-(mk|en))?$/) || [];
    if (!id) return '';
    history.replaceState(null, '', location.pathname + location.search);
    if (lang && !keep.get('lang')) { keep.set('lang', lang); speak(lang); }
    return id;
  }

  /** An invitation only knows the language, for somebody who has not chosen one yet. */
  function hello() {
    const lang = location.hash.match(/^#hello-(mk|en)$/)?.[1];
    if (!lang) return false;
    history.replaceState(null, '', location.pathname + location.search);
    if (!keep.get('lang')) { keep.set('lang', lang); speak(lang); }
    return true;
  }

  async function open(id) {
    const page = openSheet(T.dare.one), sheet = page.parentNode;
    sheet.classList.add('mission', 'dared');
    add('p', T.loading, page).className = 'wait';
    const answer = await ask('dared', { dare: id });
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
    const d = answer.dare, city = T.cities[d.stage - 1][0], before = played(id), mine = d.mine || kept('mydares').some((e) => e[0] === id);
    add('div', STAGES[d.stage - 1].scene, page).className = 'picture';
    add('span', '', page.firstChild).className = 'stamp';
    page.firstChild.lastChild.textContent = `${city} · ${T.levels[d.level]}`;
    add('h2', '', page).textContent = mine ? T.dare.mine : before ? T.dare.done : T.dare.calls(friend(d));
    if (!mine) versus(d, before, page);
    add('p', '', page).textContent = mine ? T.dare.mineHint : before ? T.dare.doneHint : d.stars ? T.dare.same : T.dare.sameLost;
    if (mine) foot.append(btn(T.play, 'plain', leave), btn(T.dare.sendAgain, 'go', () => send(T.dare.title, T.dare.hint, T.dare.ask(city, d.stars && score(d)), address(id))));
    else if (before) foot.append(btn(T.play, 'plain', leave), btn(T.dare.back, 'go', strikeBack));
    else foot.append(btn(T.accept, 'go', () => { closeSheet(); Intro.hide(); borrow(d, { dare: d }); }));
  }

  /** A round in the city and on the level of somebody else. special goes to brief(). */
  function borrow(d, special) {
    clearTimeout(timer);
    usual ??= level;
    level = d.level;
    stageNo = d.stage;
    brief('detective', true, special);
  }
  /** Back on the map the player has the own level again. */
  function restore() {
    if (usual) level = usual;
    usual = null;
    revenge = false;
  }
  /** A new round of the player's own, to send back. */
  function strikeBack() {
    closeSheet();
    Intro.hide();
    home();
    revenge = true;
    brief('detective');
  }

  /** The end of a round that belongs to a challenge: who was better? */
  function end(text) {
    const d = g.dare, mine = { stars: g.over === 'caught' ? g.stars : 0, sec: g.sec || 0 }, best = compare(mine, d);
    remember('dares', [d.id, mine.stars, mine.sec]);
    if (mine.stars) Music.win(mine.stars, .75);
    panel.replaceChildren();
    add('h2', '', panel).textContent = best > 0 ? T.dare.won : best < 0 ? T.dare.lost(friend(d)) : T.dare.draw;
    versus(d, mine, panel);
    add('p', text, panel);
    const row = add('div', '', panel);
    row.className = 'two';
    row.append(
      btn(T.dare.tell, 'line', () => send(T.dare.tell, T.dare.tellHint, T.dare.result(best, score(mine), score(d)), address(d.id))),
      btn(T.play, '', home));
    panel.append(btn(T.dare.back, 'go', strikeBack));
  }

  return { INVITE, invite, hello, button, link, open, borrow, send, restore, end, first: (d) => T.dare.beat(friend(d), score(d), d.stars) };
})();
