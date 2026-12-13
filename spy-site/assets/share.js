'use strict';

/*
 * Sharing a result. The phone draws a picture of it, with the address of the
 * game on it. Nothing is posted by the game itself: Facebook and Instagram ask
 * players to log in with their own account, and they post it there themselves.
 * Instagram takes only pictures, from the phone's share menu or from the saved
 * ones. Facebook takes only a link, and gets the picture from share.php.
 */
const Share = (() => {
  const INK = '#33203a', SUN = '#ffd23f', PAPER = '#fff8ee';
  const home = location.origin + location.pathname.replace(/index\.html$/, '');
  const shown = home.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''); // how people read it

  // On a home network Facebook cannot open the link, so there is nothing to share yet.
  const athome = /^(localhost$|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(location.hostname);

  const image = (svg, w, h) => new Promise((done, fail) => {
    const i = new Image();
    i.onload = () => done(i);
    i.onerror = fail;
    i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace('<svg', `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" font-family="Arial,sans-serif"`));
  });

  function tools(c) {
    const font = (size, weight = 900) => { c.font = `${weight} ${size}px Rubik, sans-serif`; };
    const box = (x, y, w, h, r, fill, line = 8) => {
      for (const [dy, colour] of [[line * 1.2, INK], [0, fill]]) {
        c.beginPath(); c.roundRect(x, y + dy, w, h, r); c.fillStyle = colour; c.fill();
      }
      c.lineWidth = line; c.strokeStyle = INK; c.stroke();
    };
    const fit = (text, size, width, weight) => { do font(size, weight); while (c.measureText(text).width > width && (size -= 2) > 16); return size; };
    /** Breaks a text into lines, as large as it can be. */
    const lines = (text, size, width, most, weight) => {
      for (;; size -= 2) {
        font(size, weight);
        const out = [''];
        for (const word of text.split(' ')) {
          const longer = (out[out.length - 1] + ' ' + word).trim();
          if (c.measureText(longer).width <= width || !out[out.length - 1]) out[out.length - 1] = longer; else out.push(word);
        }
        if ((out.length <= most && out.every((l) => c.measureText(l).width <= width)) || size < 20) return { out, size };
      }
    };
    return {
      box, fit, lines, font,
      burst(w, h, x, y, sky) {
        c.fillStyle = sky; c.fillRect(0, 0, w, h);
        c.fillStyle = 'rgba(255,255,255,.22)';
        for (let i = 0; i < 18; i++) { const a = i * Math.PI / 9, far = w + h; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * far, y + Math.sin(a) * far); c.lineTo(x + Math.cos(a + .17) * far, y + Math.sin(a + .17) * far); c.fill(); }
      },
      /** Comic lettering: white with a thick ink edge and a shadow. */
      title(text, x, y, size, width) {
        size = fit(text, size, width);
        c.save(); c.translate(x, y); c.rotate(-.03);
        c.lineJoin = 'round'; c.lineWidth = size * .2; c.strokeStyle = c.fillStyle = INK;
        c.strokeText(text, size * .04, size * .09); c.strokeText(text, 0, 0);
        c.fillStyle = '#fff'; c.fillText(text, 0, 0);
        c.restore();
      },
      star(x, y, size, won) {
        c.save(); c.translate(x - size / 2, y - size / 2); c.scale(size / 40, size / 40);
        c.beginPath(); for (const [px, py] of [[20, 3], [25, 14], [37, 15.5], [28, 24], [30.5, 36], [20, 30], [9.5, 36], [12, 24], [3, 15.5], [15, 14]]) c.lineTo(px, py); c.closePath();
        c.lineJoin = 'round'; c.fillStyle = won ? SUN : PAPER; c.lineWidth = 3.5; c.strokeStyle = INK; c.fill(); c.stroke(); c.restore();
      },
      picture(i, x, y, w, h, r) {
        box(x, y, w, h, r, PAPER, 10);
        c.save(); c.beginPath(); c.roundRect(x + 4, y + 4, w - 8, h - 8, r - 4); c.clip(); c.drawImage(i, x, y, w, h); c.restore();
      },
      /** The villain, behind bars when he was caught. */
      villain(i, x, y, r, caught) {
        c.beginPath(); c.arc(x, y + r * .06, r, 0, 7); c.fillStyle = INK; c.fill();
        c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = caught ? '#b9a7c9' : '#ffb938'; c.fill();
        c.save(); c.clip(); c.drawImage(i, x - r * .88, y - r * .86, r * 1.76, r * 1.8);
        if (caught) for (const dx of [-.66, -.22, .22, .66]) { c.lineWidth = r * .15; c.strokeStyle = INK; c.beginPath(); c.moveTo(x + dx * r, y - r); c.lineTo(x + dx * r, y + r); c.stroke(); c.lineWidth = r * .07; c.strokeStyle = '#cfd6df'; c.stroke(); }
        c.restore();
        c.beginPath(); c.arc(x, y, r, 0, 7); c.lineWidth = r * .07; c.strokeStyle = INK; c.stroke();
      },
    };
  }

  async function prepare(stage) {
    const S = STAGES[stage - 1], scene = S.scene.replace(' class="scene"', '').replace(' aria-hidden="true"', '');
    await Promise.all(['900', '700'].map((w) => document.fonts.load(`${w} 40px Rubik`, 'ШabcШпион'))).catch(() => {});
    return { S, scene: await image(scene, 1080, 450), villain: await image(MASCOT, 540, 552) };
  }

  /** The tall picture for an Instagram story. The top and bottom edges stay empty, Instagram covers them. */
  async function tall({ stage, stars, headline, text, points }) {
    const canvas = document.createElement('canvas'), c = canvas.getContext('2d'), t = tools(c), W = canvas.width = 1080, H = canvas.height = 1920;
    const { S, scene, villain } = await prepare(stage);
    t.burst(W, H, W / 2, 860, S.sky);
    const ground = getComputedStyle(document.documentElement).getPropertyValue('--pave').trim() || '#f3c690';
    c.fillStyle = ground; c.fillRect(0, 1750, W, 170); c.fillStyle = INK; c.fillRect(0, 1744, W, 8);
    const spots = await Promise.all(S.places.map((id) => image(`<svg viewBox="0 0 60 80">${ART[id]}</svg>`, 150, 200)));
    spots.forEach((i, k) => c.drawImage(i, (k + .5) * W / spots.length - 75, 1625, 150, 200));
    c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    t.title(T.title.toUpperCase(), W / 2, 290, 104, 930);
    t.picture(scene, 70, 345, 940, 392, 44);
    const city = `${T.missionNo(stage)}: ${T.cities[stage - 1][0]}`, size = t.fit(city, 54, 620);
    const wide = c.measureText(city).width + 70;
    t.box((W - wide) / 2, 697, wide, 88, 44, '#d62f2f'); t.font(size); c.fillStyle = '#fff'; c.fillText(city, W / 2, 697 + 44 + size * .35);
    let y = 818;
    if (stars) { [-1, 0, 1].forEach((k) => t.star(W / 2 + k * 190, y + 92 - (k ? 0 : 16), k ? 165 : 195, stars >= k + 2)); y += 212; }
    t.box(70, y, 940, 310, 44, PAPER);
    t.villain(villain, 235, y + 155, 124, stars > 0);
    c.textAlign = 'left'; c.fillStyle = INK;
    const a = t.lines(headline, 50, 590, 2, 900), b = t.lines(text, 38, 590, points ? 2 : 3, 700), all = a.out.length * a.size * 1.12 + 18 + b.out.length * b.size * 1.22 + (points ? 58 : 0);
    let line = y + 155 - all / 2;
    t.font(a.size); for (const l of a.out) { line += a.size * 1.12; c.fillText(l, 392, line - a.size * .22); }
    line += 18; t.font(b.size, 700); for (const l of b.out) { line += b.size * 1.22; c.fillText(l, 392, line - b.size * .3); }
    if (points) { t.font(46); c.fillStyle = '#0b7a75'; c.fillText(points, 392, line + 50); }
    c.textAlign = 'center'; y += 346;
    const q = t.fit(T.shareAsk, 56, 780); t.box(W / 2 - 300, y, 600, 100, 50, SUN); t.fit(T.shareAsk, q, 540); c.fillStyle = INK; c.fillText(T.shareAsk, W / 2, y + 69);
    y += 120;
    const l = t.fit(shown, 50, 800), lw = Math.max(460, c.measureText(shown).width + 80);
    t.box((W - lw) / 2, y, lw, 92, 24, '#fff'); t.font(l); c.fillStyle = '#0b5f5b'; c.fillText(shown, W / 2, y + 46 + l * .35);
    return canvas;
  }

  /** The postcard he sends after he got away. */
  async function card({ stage, headline, text }) {
    const canvas = document.createElement('canvas'), c = canvas.getContext('2d'), t = tools(c), W = canvas.width = 1200, H = canvas.height = 860;
    const { S, scene, villain } = await prepare(stage), ride = await image(`<svg viewBox="0 0 60 80">${ART[S.exit]}</svg>`, 150, 200);
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
    c.lineWidth = 12; c.strokeStyle = INK; c.strokeRect(6, 6, W - 12, H - 12);
    c.fillStyle = S.sky; c.fillRect(36, 36, W - 72, 470);
    c.drawImage(scene, 36, 36, W - 72, 470);
    c.lineWidth = 8; c.strokeRect(36, 36, W - 72, 470);
    c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    t.title(headline.toUpperCase(), W / 2, 150, 112, 1040);
    // a stamp with the way he got away, and a postmark
    c.save(); c.translate(1035, 640); c.rotate(.05);
    c.fillStyle = INK; c.fillRect(-98, -118, 196, 236); c.fillStyle = SUN; c.fillRect(-90, -110, 180, 220); c.fillStyle = '#fff'; c.fillRect(-78, -98, 156, 196); c.fillStyle = S.sky; c.fillRect(-70, -90, 140, 180);
    c.drawImage(ride, -62, -84, 124, 165); c.restore();
    c.save(); c.translate(925, 590); c.rotate(-.2); c.globalAlpha = .55; c.strokeStyle = '#b3261e'; c.lineWidth = 6;
    for (const r of [72, 52]) { c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke(); }
    c.fillStyle = '#b3261e'; t.fit(T.don.stamp, 24, 92); c.fillText(T.don.stamp, 0, 8); c.restore();
    t.villain(villain, 190, 560, 140, false);
    c.textAlign = 'left'; c.fillStyle = INK;
    const a = t.lines(text, 44, 480, 4, 700), all = a.out.length * a.size * 1.22;
    let line = 640 - all / 2;
    t.font(a.size, 700); for (const l of a.out) { line += a.size * 1.22; c.fillText(l, 362, line - a.size * .3); }
    t.font(38); c.fillStyle = '#b3261e'; c.fillText(T.don.name, 362, line + 50);
    c.textAlign = 'right'; t.fit(shown, 32, 480); c.fillStyle = '#0b5f5b'; c.fillText(shown, W - 48, H - 34);
    return canvas;
  }

  /** The wide picture for Facebook, without words. tests/share-pictures.js saves these as files. */
  async function wide(stage, stars) {
    const canvas = document.createElement('canvas'), c = canvas.getContext('2d'), t = tools(c), W = canvas.width = 1200, H = canvas.height = 630;
    const { S, scene, villain } = await prepare(stage || 1);
    t.burst(W, H, 900, 300, stage ? S.sky : '#8ed4e6');
    c.textAlign = 'left';
    t.title(WORDS.mk.title.toUpperCase(), 60, 120, 78, 760);
    if (stage) t.picture(scene, 60, 170, 700, 292, 34);
    else {
      t.box(60, 170, 700, 292, 34, PAPER, 10);
      const signs = await Promise.all(STAGES.slice(0, 6).map((x) => image(`<svg viewBox="0 0 60 80">${ART[x.sign]}</svg>`, 150, 200)));
      signs.forEach((i, k) => c.drawImage(i, 78 + k * 111, 225, 112, 149));
    }
    t.font(44); c.lineJoin = 'round'; c.lineWidth = 10; c.strokeStyle = INK; c.strokeText(WORDS.en.title, 64, 552); c.fillStyle = '#fff'; c.fillText(WORDS.en.title, 64, 552);
    t.villain(villain, stars ? 970 : 980, stars ? 250 : 315, stars ? 185 : 190, stars > 0);
    if (stars) [-1, 0, 1].forEach((k) => t.star(970 + k * 118, 535 - (k ? 0 : 8), k ? 108 : 126, stars >= k + 2));
    return canvas;
  }

  // ------------------------------------------------------------ the screen
  const ICONS = {
    instagram: '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="3" width="18" height="18" rx="5.5"/><circle cx="12" cy="12" r="4.2"/></g><circle cx="17.2" cy="6.8" r="1.4" fill="currentColor"/></svg>',
    facebook: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.7 22v-8.700h3l.5-3.600h-3.500V7.500c0-1 .4-1.8 1.9-1.800h1.800V2.500C17 2.4 16 2.3 14.9 2.300c-2.9 0-4.8 1.7-4.8 4.800v2.600H7v3.600h3.100V22z" fill="currentColor"/></svg>',
  };
  function copy(text) {
    const old = () => { // without https there is only this way
      const e = document.createElement('textarea');
      e.value = text; e.style.cssText = 'position:fixed;opacity:0';
      document.body.append(e); e.select();
      const ok = document.execCommand('copy');
      e.remove();
      return ok;
    };
    return navigator.clipboard ? navigator.clipboard.writeText(text).then(() => true, old) : Promise.resolve(old());
  }
  function save(file) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file); a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 20000);
  }

  /** Opens Facebook or Instagram in a new tab, where people log in with their own account. */
  const visit = (url) => window.open(url, '_blank', 'noopener');

  /** What to tell about the round that has just ended. */
  function result() {
    const M = T.missions[stageNo - 1], city = T.cities[stageNo - 1][0], caught = g.over === 'caught' && g.mode === 'detective';
    const kind = g.mode === 'spy' ? (g.over === 'escaped' || g.over === 'free' ? 'spyWon' : 'spyLost') : caught ? (g.firstTry ? 'first' : 'caught') : 'lost';
    return {
      stage: stageNo, stars: caught ? g.stars : 0, points: caught ? `+${amount(g.won)}` : '',
      headline: caught || kind === 'spyLost' ? M.won : M.lost, text: T.shareText[kind], city,
      link: `${home}share.php?c=${stageNo}&s=${caught ? g.stars : 0}&l=${T === WORDS.en ? 'en' : 'mk'}`,
    };
  }

  function open(r = result(), draw = tall, title = T.share) {
    const page = openSheet(title), sheet = page.parentNode;
    sheet.classList.add('sharing');
    const frame = add('div', `<p>${T.loading}</p>`, page);
    frame.className = 'preview';
    const says = add('p', T.shareHint, page);
    says.className = 'note'; says.setAttribute('role', 'status');
    const link = add('div', '', page);
    link.className = 'address';
    add('b', '', link).textContent = shown;
    const copied = btn(T.copy, 'plain', () => copy(home).then((ok) => { copied.textContent = ok ? T.copied : T.copy; }));
    link.append(copied);
    let file = null;
    const button = (kind, text, fn) => { const b = btn('', kind, fn); b.innerHTML = `${ICONS[kind] || ''}<span>${text}</span>`; return b; };
    const insta = button('instagram', 'Instagram', async () => {
      copy(home); // a story takes the address separately, as a link sticker
      if (navigator.canShare?.({ files: [file] })) {
        says.textContent = T.shareInsta;
        try { await navigator.share({ files: [file] }); } catch { /* closed without sharing */ }
      } else {
        save(file);
        says.textContent = T.shareSaved;
        visit('https://www.instagram.com/');
      }
    });
    const face = button('facebook', 'Facebook', () => {
      says.textContent = athome ? T.shareAtHome : T.shareFace;
      if (!athome) visit('https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(r.link));
    });
    const keepIt = button('plain', T.savePicture, () => { save(file); says.textContent = T.pictureSaved; });
    const other = navigator.share && button('plain', T.otherApps, () => navigator.share({ title: T.title, text: `${r.headline} ${r.text} ${T.shareAsk}`, url: r.link }).catch(() => {}));
    const foot = add('div', '', sheet);
    foot.className = 'foot';
    foot.append(insta, face, ...(other ? [other] : []), keepIt);
    insta.disabled = keepIt.disabled = true;
    draw(r).then((canvas) => canvas.toBlob((blob) => {
      if (!blob || !sheet.isConnected) return;
      file = new File([blob], 'spy.jpg', { type: 'image/jpeg' });
      const img = new Image();
      img.alt = `${r.headline} ${r.text}`;
      img.onload = () => URL.revokeObjectURL(img.src);
      img.src = URL.createObjectURL(blob);
      frame.replaceChildren(img);
      insta.disabled = keepIt.disabled = false;
    }, 'image/jpeg', .9)).catch(() => { frame.firstChild.textContent = T.shareFailed; });
  }

  return {
    wide, tall, card, result, shown, home, athome, copy, visit,
    /** The postcard of a city, large, with the same buttons. */
    postcard(n) { open({ ...result(), headline: T.don.greetings(T.cities[n - 1][0]), text: T.don.cards[n - 1] }, card, T.don.card); },
    /** The button for the result screen. */
    button() { const b = btn('', 'line share', () => open()); b.innerHTML = `<span>${T.share}</span>${ICONS.instagram}${ICONS.facebook}`; return b; },
  };
})();
