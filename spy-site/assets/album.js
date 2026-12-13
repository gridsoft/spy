'use strict';

/*
 * The souvenir album. Catching the spy gives a sticker for every place where he
 * did a secret job in that round, with the true story of the place. The server
 * gives the stickers. Guests keep theirs on the phone, only for this visit, and
 * take them along when they make an account.
 */
const Album = (() => {
  let guest = {};  // place => proof from the server
  let fresh = [];  // the stickers of the last catch

  const ICON = '<svg viewBox="0 0 40 40" aria-hidden="true"><g stroke="#33203a" stroke-width="3" stroke-linejoin="round"><path d="M7 5h24q3 0 3 3v27H10q-4 0-4-4V8z" fill="#e4572e"/><path d="M6 31q0-4 4-4h24v8H10q-4 0-4-4z" fill="#fff8ee"/><path d="M20 9l2.800 5.600 6.200.800-4.600 4.200 1.200 6L20 22.500l-5.600 3.100 1.200-6-4.600-4.200 6.200-.800z" fill="#ffd23f" stroke-width="2"/></g></svg>';
  const ALL = STAGES.reduce((sum, S) => sum + S.places.length, 0);

  const has = (id) => (me ? me.stickers || [] : Object.keys(guest)).includes(id);
  const inCity = (n) => STAGES[n - 1].places.filter(has).length;
  const full = (n) => inCity(n) === STAGES[n - 1].places.length;
  const count = () => (me ? me.stickers || [] : Object.keys(guest)).length;
  const picture = (id) => `<svg viewBox="0 0 60 80" aria-hidden="true">${ART[id]}</svg>`;

  /** The server's answer to a catch. */
  function collect(answer) {
    fresh = answer.fresh || Object.keys(answer.stickers || {}).filter((id) => !guest[id]);
    Object.assign(guest, answer.stickers);
  }

  /** On the result screen: the new stickers, with the story of the last one. They open the album. */
  function news(n) {
    if (!fresh.length) return null;
    const last = fresh[fresh.length - 1], done = full(n);
    const b = btn('', 'got' + (done ? ' gold' : ''), () => open(n, last));
    add('span', fresh.map(picture).map((svg) => `<i>${svg}</i>`).join(''), b).className = 'pile';
    const text = add('span', '', b);
    add('b', '', text).textContent = done ? T.album.full(T.cities[n - 1][0]) : T.album.fresh(fresh.length);
    add('em', '', text).textContent = T.jobs[last].fact;
    add('u', '', text).textContent = `${T.album.name} ${inCity(n)}/${STAGES[n - 1].places.length} ›`;
    return b;
  }

  /** One page for each city. chosen = the sticker whose story is shown. */
  function open(n, chosen) {
    const page = openSheet(T.album.name), sheet = page.parentNode;
    sheet.classList.add('album');
    const foot = add('div', '', sheet);
    foot.className = 'foot';
    const turn = (by) => { n = (n - 1 + by + STAGES.length) % STAGES.length + 1; chosen = null; show(); };
    const back = btn('‹', 'plain', () => turn(-1)), total = add('span', ''), on = btn('›', 'plain', () => turn(1));
    back.setAttribute('aria-label', T.album.back);
    on.setAttribute('aria-label', T.album.on);
    foot.append(back, total, on);

    const show = () => {
      const S = STAGES[n - 1], city = T.cities[n - 1][0];
      page.replaceChildren();
      page.className = 'page' + (full(n) ? ' gold' : '');
      page.style.setProperty('--sky', S.sky);
      const top = add('div', '', page);
      top.className = 'top';
      add('h2', '', top).textContent = `${n}. ${city}`;
      add('b', '', top).textContent = full(n) ? T.album.done : `${inCity(n)}/${S.places.length}`;
      const grid = add('div', '', page);
      grid.className = 'grid n' + S.places.length;
      S.places.forEach((id, i) => {
        const b = btn('', 'sticker' + (has(id) ? '' : ' missing') + (fresh.includes(id) && has(id) ? ' fresh' : ''), () => { chosen = id; show(); grid.isConnected || page.querySelectorAll('.sticker')[i].focus({ preventScroll: true }); });
        b.innerHTML = picture(id) + (has(id) ? '' : '<strong>?</strong>');
        b.setAttribute('aria-label', `${T.album.sticker} ${i + 1}: ${has(id) ? T.album.have : T.album.missing}`);
        b.setAttribute('aria-pressed', String(id === chosen));
        grid.append(b);
      });
      const story = add('p', '', page);
      story.className = 'story';
      story.setAttribute('role', 'status');
      if (chosen && has(chosen)) {
        add('b', '', story).textContent = T.didYouKnow;
        story.append(' ' + T.jobs[chosen].fact);
      } else story.textContent = !isOpen(n) ? T.album.locked : chosen ? T.album.notYet : inCity(n) ? T.album.tap : T.album.how;
      if (!me && count()) {
        const p = add('p', '', page);
        p.className = 'keep';
        p.append(T.album.guest + ' ', btn(T.login, 'inline', () => openForm('login')));
      }
      total.textContent = T.album.total(count(), ALL);
    };
    show();

    let from = null; // turn the page with a finger
    page.addEventListener('touchstart', (e) => { from = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
    page.addEventListener('touchend', (e) => {
      if (!from) return;
      const x = e.changedTouches[0].clientX - from[0], y = e.changedTouches[0].clientY - from[1];
      if (Math.abs(x) > 60 && Math.abs(x) > 2 * Math.abs(y)) turn(x < 0 ? 1 : -1);
      from = null;
    }, { passive: true });
  }

  return {
    ICON, ALL, count, collect, news, open, full,
    /** For the server, when a guest logs in or makes an account. */
    mine: () => guest,
    forget() { guest = {}; },
    calm() { fresh = []; },
  };
})();
