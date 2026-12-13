'use strict';

/*
 * Don Mustachio comes alive. At the end of a round he pops up on the stage: he
 * laughs when he is free, grumbles behind bars when he is caught, and after
 * three catches in one city he remembers the player. When he gets away he sends
 * a postcard. The phone counts the catches, only for the jokes.
 */
const Don = (() => {
  const OFTEN = 3; // catches in one city before he says "you again"
  const BARS = `<svg class="bars" viewBox="0 0 90 92" aria-hidden="true">${[12, 34, 56, 78].map((x) => `<path d="M${x} -2V94" stroke="#33203a" stroke-width="8"/><path d="M${x} -2V94" stroke="#cfd6df" stroke-width="3.500"/>`).join('')}</svg>`;

  const times = (n) => keep.get('caughtIn', {})[n] || 0;
  const knows = (n) => times(n) >= OFTEN;
  const one = (lines) => lines[rand(lines.length)];

  /** He is free, or not. Also when the player was Don Mustachio. */
  function react() {
    const free = g.over === 'escaped' || g.over === 'free', hunted = g.mode === 'detective', D = T.don;
    if (hunted && !free) keep.set('caughtIn', { ...keep.get('caughtIn', {}), [stageNo]: times(stageNo) + 1 });
    const text = !free ? (hunted && knows(stageNo) ? one(D.again(T.cities[stageNo - 1][0], times(stageNo))) : one(D[g.over])) : one(D[g.over]);
    Music.don(free ? 'laugh' : 'grumble');
    const low = stage.clientHeight < 90;
    if (stage.clientHeight < 44) return; // no room, but he can be heard
    const box = add('div', `<div>${MASCOT}${free ? '' : BARS}</div><q></q>`, stage), spy = g.people[g.spy];
    box.className = 'don' + (free ? ' free' : '') + (low ? ' low' : '') + (spy && spy.c >= g.S.cols / 2 ? '' : ' right'); // never in front of the spy
    box.lastChild.textContent = text;
    setTimeout(() => box.classList.add('gone'), 5000); // then everybody on the stage can be seen again
  }

  /** On the result screen after he got away: his postcard. It opens large, to keep or to share. */
  function card() {
    const n = stageNo, b = btn('', 'got mail', () => Share.postcard(n));
    add('span', `<i>${STAGES[n - 1].scene}</i>`, b).className = 'pile';
    const text = add('span', '', b);
    add('b', '', text).textContent = T.don.greetings(T.cities[n - 1][0]);
    add('em', '', text).textContent = `„${T.don.cards[n - 1]}“`;
    add('u', '', text).textContent = `${T.don.card} ›`;
    return b;
  }

  return { react, card, knows };
})();
