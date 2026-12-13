'use strict';

/*
 * The first thing people see: one comic page that tells who Don Mustachio is
 * and what to do about him, with the way to the game, the rules, the
 * scoreboard and the account. It stays underneath while those are open.
 */
const Intro = (() => {
  const LINE = 'stroke="#33203a" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';
  const put = (art, x, y, w, h, box = '0 0 60 80', turn = 0) => `<g transform="rotate(${turn} ${x + w / 2} ${y + h})"><svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="${box}" overflow="visible">${art}</svg></g>`;
  const inside = (svg) => svg.replace(/^<svg[^>]*>|<\/svg>$/g, '');
  const rays = (x, y, colour) => `<path fill="${colour}" d="${Array.from({ length: 14 }, (_, i) => { const a = i * Math.PI / 7, far = 500; return `M${x} ${y}L${(x + Math.cos(a) * far).toFixed(0)} ${(y + Math.sin(a) * far).toFixed(0)}L${(x + Math.cos(a + .22) * far).toFixed(0)} ${(y + Math.sin(a + .22) * far).toFixed(0)}z`; }).join('')}"/>`;

  // The villain with both hands on the globe, which turns slowly. The sights of the first cities stand on it.
  function world() {
    const land = '<path d="M14 150q-8-30 16-44 22-12 40 2 6 14-8 20 10 8 2 20-14 4-16 22-14 2-20-8zM78 196q16-12 26 2 4 22-10 40-18-6-16-42zM118 118q20-18 44-8 14 14 2 26-18 2-20 14-20-2-26-32zM170 170q18-10 34 0 10 16-6 26-22 2-28-26z" fill="#5fae63" stroke="#33203a" stroke-width="2.500" stroke-linejoin="round"/>';
    const around = [['eiffel', -56, 50], ['colosseum', -33, 48], ['bigben', 33, 46], ['parthenon', 57, 50]]
      .map(([id, turn, w]) => `<g transform="rotate(${turn} 180 216)">${put(ART[id], 180 - w / 2, 110 - w * 1.2, w, w * 1.33)}</g>`).join('');
    return `<svg viewBox="0 0 360 230" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><path fill="#ffb938" d="M-200-200h800v800h-800z"/>${rays(180, 150, '#ffd23f')}
      ${around}${inside(MASCOT).replace('<g ', '<g transform="translate(102 -4) scale(1.74)" ')}
      <clipPath id="globe"><circle cx="180" cy="216" r="104"/></clipPath><circle cx="180" cy="216" r="106" fill="#39a9c4" ${LINE}/>
      <g clip-path="url(#globe)"><g class="spin">${[0, 1, 2].map((i) => `<g transform="translate(${i * 208 + 60} 0)">${land}</g>`).join('')}</g><path d="M84 150q20-32 56-40" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" opacity=".5"/><path d="M286 130q22 60-20 130h40V130z" fill="#33203a" opacity=".14"/></g>
      <g fill="#fff8ee" ${LINE}><path d="M96 152q-12-14 0-22 5-12 14-6 8-6 12 4 10 2 6 13-4 14-18 18-9 2-14-7z"/><path d="M264 152q12-14 0-22-5-12-14-6-8-6-12 4-10 2-6 13 4 14 18 18 9 2 14-7z"/><path d="M107 128l5 10M118 130l1 9M253 128l-5 10M242 130l-1 9" fill="none" stroke-width="2"/></g></svg>`;
  }
  // What he has packed so far
  function loot() {
    return `<svg viewBox="0 0 170 120" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><path fill="#8edbe6" d="M-200-200h600v600h-600z"/>${rays(85, 90, '#a9e6ee')}<path fill="#d99a6a" d="M-200 102h600v200h-600z"/>
      ${put(ART.gate, 94, 22, 50, 60, '0 0 60 78', 14)}${put(ART.eiffel, 16, 4, 58, 78, '0 0 60 78', -16)}${put(ART.bigben, 58, -4, 52, 80, '0 0 60 78', 2)}
      <g ${LINE}><path d="M14 74h142v42q0 4-5 4H19q-5 0-5-4z" fill="#8a5a34"/><path d="M14 74h142v10H14z" fill="#a8743f"/><path d="M40 74v46M130 74v46" stroke-width="5"/><path d="M76 84h18v14H76z" fill="#ffd23f"/></g>
      <g transform="rotate(-8 112 102)"><rect x="98" y="94" width="28" height="17" rx="3" fill="#fff8ee" stroke="#33203a" stroke-width="2"/><path d="M112 102q-2-2.500-5.500-.5 2 3.500 5.500 1.600 3.500 1.900 5.500-1.600-3.500-2-5.500.5z" fill="#33203a"/></g></svg>`;
  }
  // Tourists, and one of them has a moustache
  function crowd() {
    const tash = '<path d="M30 29.500q-2.500-3-7-.500 2.500 4.500 7 2 4.500 2.500 7-2-4.500-2.500-7 .5z" fill="#33203a"/>';
    const one = (coat, head, skin, hair, hat, more = '') => inside(draw({ coat: COATS[coat], head, skin: SKINS[skin], hair: HAIRS[hair], hat: COATS[hat], extra: 0 })).replace(/<\/g>$/, more + '</g>');
    const spy = one(4, 3, 0, 0, 0, tash);
    return `<svg viewBox="0 0 170 120" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><path fill="#f3c690" d="M-200-200h600v600h-600z"/>${rays(85, 70, '#f9d7a8')}
      ${put(one(1, 1, 2, 1, 3), -2, 34, 54, 72)}${put(one(2, 2, 3, 0, 0), 30, 26, 54, 72)}${put(one(5, 4, 1, 1, 1), 122, 32, 54, 72)}${put(spy, 76, 40, 60, 80)}${put(one(3, 0, 1, 4, 0), 10, 52, 54, 72)}
      <path d="M134 92l22 26" stroke="#33203a" stroke-width="13" stroke-linecap="round"/><path d="M134 92l22 26" stroke="#8a5a34" stroke-width="7" stroke-linecap="round"/>
      <clipPath id="lens"><circle cx="108" cy="62" r="34"/></clipPath><circle cx="108" cy="62" r="36" fill="#dff6fa"/><g clip-path="url(#lens)">${put(spy, 44, 10, 128, 170)}</g><circle cx="108" cy="62" r="35" fill="none" stroke="#33203a" stroke-width="9"/><circle cx="108" cy="62" r="35" fill="none" stroke="#ffd23f" stroke-width="4"/><path d="M84 52q4-12 15-16" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".85"/></svg>`;
  }

  const ASK = '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="16" fill="#ff8a3d" stroke="#33203a" stroke-width="3"/><path d="M14.500 16q0-6 6-6 5.500 0 5.500 5 0 3-3 4.500-2.500 1.500-2.500 4" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/><circle cx="20.500" cy="29.500" r="2.500" fill="#fff"/></svg>';
  let box = null;

  /** While the page is in front, nothing behind it can be reached with a keyboard. */
  const behind = (off) => { for (const e of $('game').children) if (!e.matches('.intro,.sheet')) e.inert = off; };

  function show() {
    box?.remove();
    const I = T.intro;
    box = add('section', '', $('game'));
    box.className = 'intro';
    box.setAttribute('aria-label', T.title);
    const top = add('div', '', box);
    top.className = 'top';
    add('h1', '', top).textContent = T.title;
    const lang = btn(T.other, 'lang', () => { switchLanguage(); show(); });
    lang.lang = T === WORDS.en ? 'mk' : 'en';
    lang.setAttribute('aria-label', T.otherName);
    top.append(Music.button(), lang);
    const page = add('div', '', box);
    page.className = 'comic';
    [[world(), I.one, I.bubble], [loot(), I.two], [crowd(), I.three]].forEach(([art, text, bubble]) => {
      const part = add('div', art, page);
      add('p', '', part).textContent = text;
      if (bubble) add('b', '', part).textContent = bubble;
    });
    const goal = add('p', STAR, box);
    goal.className = 'goal';
    goal.append(I.goal);
    const plays = add('div', '', box);
    plays.className = 'plays';
    plays.append(btn(T.play, 'go', hide), btn('', '', Daily.open));
    add('div', '', box).className = 'doors';
    doors();
    behind(true);
  }
  /** The last button changes after logging in, and the mission of the day after playing it. */
  function doors() {
    Daily.dress(box.querySelector('.plays').lastChild);
    const row = box.lastChild;
    row.replaceChildren();
    for (const [icon, text, go] of [[ASK, T.howTo, openRules], [CUP, T.board, openBoard], [Dare.INVITE, T.invite.name, Dare.invite], [me ? cartoon(me.name, true) : PERSON, me ? me.name : T.login, () => (me ? openAccount() : openForm('login'))]]) {
      const b = btn('', '', go);
      b.innerHTML = `${icon}<span></span>`;
      b.lastChild.textContent = text; // names are always text, never code
      row.append(b);
    }
  }
  function hide() {
    box?.remove();
    box = null;
    behind(false);
  }

  /** How to play, in five pictures. */
  function openRules() {
    const page = openSheet(T.howTo), sheet = page.parentNode;
    sheet.classList.add('rules');
    const person = (n) => draw({ coat: COATS[n], head: n % 5, skin: SKINS[n % 4], hair: HAIRS[n % 5], hat: COATS[(n + 3) % 8], extra: 0 });
    const pictures = [
      `<i class="spot"></i><svg viewBox="0 0 60 80">${ART.gelato}</svg>`, `${person(4)}<q>!</q>`,
      MASCOT + '<u></u><u></u><u></u>', `<span class="stars">${STAR.repeat(3)}</span>`, MASCOT,
    ];
    const list = add('ol', '', page);
    T.intro.rules.forEach(([title, text], i) => {
      const li = add('li', `<div class="pic p${i}" aria-hidden="true">${pictures[i]}</div><p><b>${title}</b> ${text}</p>`, list);
      li.value = i + 1;
    });
    const foot = add('div', '', sheet);
    foot.className = 'foot';
    foot.append(btn(T.play, 'go', () => {
      keep.set('rules', { ...keep.get('rules', {}), detective: 1 }); // no need to explain it twice
      closeSheet();
      hide();
    }));
  }

  return { show, hide, refresh() { if (box) doors(); } };
})();
