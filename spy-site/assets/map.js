'use strict';

/*
 * The road around the world, drawn in perspective: near stages are large and
 * far ones shrink towards the horizon. Dragging scrolls a hidden, very long
 * box, so it feels like any other scrolling on the phone, and the scroll
 * position is simply how far along the road we stand.
 */
const CityMap = (() => {
  const TOTAL = 30;   // stages on the road, the ones missing in STAGES are locked
  const PULL = 150;   // pixels of dragging from one stage to the next
  const BACK = .36;   // how far we stand in front of a stage
  const DEPTH = 2.1;  // smaller = stronger perspective
  const HORIZON = .24; // part of the height that is sky
  const INK = '#33203a';

  // Ground, sky and what stands beside the road, for each city.
  const LANDS = [
    ['#edb981', '#8ed4e6', 'cypress house'], ['#7cc7c6', '#ffb98a', 'pole gondola'], ['#8d8fc6', '#3b3877', 'lamp tree'], // Rome, Venice, Paris
    ['#a9b8a0', '#b9c7d6', 'lamp tree'], ['#a3cf7c', '#a5d8ee', 'tulip house'], ['#b9c79a', '#ffe0a0', 'tree'],           // London, Amsterdam, Berlin
    ['#e0b48a', '#f3c9a8', 'house tree'], ['#e6eef7', '#cfe6f2', 'pine house'], ['#f3e3c3', '#7cc4ee', 'cypress house'],     // Prague, Vienna, Athens
    ['#b7a6cf', '#f6b7a0', 'cypress house'], ['#efcf8a', '#ffd9a0', 'palm'], ['#e0936a', '#ffc79a', 'cactus'],            // Istanbul, Cairo, Petra
    ['#f2dcae', '#a8dcf0', 'palm'], ['#dfe6cf', '#ffd3df', 'cypress blossom'], ['#f0c868', '#ffd98a', 'palm'],            // Dubai, Agra, Bangkok
    ['#8fcf9a', '#9fe0e6', 'palm tree'], ['#6fb3c4', '#f2a9b5', 'sail'], ['#b5c98a', '#e8dcc0', 'pine'],                  // Singapore, Hong Kong, Beijing
    ['#d5a9b8', '#d9e8f5', 'blossom pine'], ['#eeb0c6', '#ffd3df', 'blossom'], ['#6cc0d6', '#a9e0f5', 'sail'],            // Seoul, Tokyo, Sydney
    ['#9cc08a', '#f2b59a', 'pine'], ['#9aa5b8', '#f5cfa0', 'lamp tree'], ['#9fd08a', '#8fe0e0', 'palm'],                  // San Francisco, New York, Cancún
    ['#8fb86a', '#cfe3ea', 'pine cactus'], ['#86cf86', '#8fdcf2', 'palm'], ['#c9c07a', '#b9def2', 'tree'],                // Cusco, Rio, Cape Town
    ['#e08a64', '#ffc58f', 'palm'], ['#f3d79a', '#9fdcf2', 'house cypress'], ['#f2b48a', '#9ad9f0', 'palm house'],        // Marrakesh, Lisbon, Barcelona
  ].map(([ground, sky, things]) => ({ ground: rgb(ground), sky: rgb(sky), things: things.split(' ') }));
  const land = (i) => LANDS[Math.min(LANDS.length - 1, Math.max(0, i))];

  function rgb(hex) { return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); }
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const css = (c) => `rgb(${c.map(Math.round).join()})`;
  const blend = (z, key) => { // each stage keeps its own colour, with a short change in between
    const i = Math.floor(z + .5), t = Math.min(1, Math.max(0, (z + .5 - i - .75) * 4));
    return mix(land(i)[key], land(i + 1)[key], t);
  };
  const bend = (z) => .27 * Math.cos(z * 2.35) + .05 * Math.sin(z * .9);
  const luck = (n) => { const x = Math.sin(n * 91.7) * 4375.5; return x - Math.floor(x); };

  const LOCK = '<svg viewBox="0 0 60 60" aria-hidden="true"><path d="M18 28v-8q0-12 12-12t12 12v8" fill="none" stroke="#6d6280" stroke-width="6"/><rect x="11" y="27" width="38" height="27" rx="6" fill="#6d6280"/><circle cx="30" cy="38" r="4" fill="#cfc8d6"/><path d="M28 39h4v8h-4z" fill="#cfc8d6"/></svg>';

  let box = null, view, canvas, pins = [], queued = false, watcher = null;

  const cam = () => (box.scrollHeight - box.clientHeight - box.scrollTop) / PULL - BACK;

  /** Where something on the ground at distance z appears on the screen. */
  function project(z, x, w, h, at) {
    const size = DEPTH / Math.max(.2, z - at + DEPTH);
    return { size, x: w / 2 + (x - bend(at + BACK) * .45) * w * size, y: h * HORIZON + h * (1 - HORIZON) * size };
  }

  function paintThing(p, kind, x, y, s, n) {
    const ink = (colour) => { // solid things get a comic outline, shadows and shine do not
      p.fill();
      if (colour[0] !== '#' || s < .2) return;
      p.strokeStyle = INK; p.lineWidth = 2.6 * s; p.lineJoin = 'round'; p.stroke();
    };
    const oval = (cx, cy, rx, ry, colour) => { p.fillStyle = colour; p.beginPath(); p.ellipse(x + cx * s, y + cy * s, rx * s, ry * s, 0, 0, 7); ink(colour); };
    const shape = (colour, points) => { p.fillStyle = colour; p.beginPath(); points.forEach(([a, b], i) => p[i ? 'lineTo' : 'moveTo'](x + a * s, y + b * s)); p.closePath(); ink(colour); };
    oval(6, 0, 30, 6, 'rgba(51,32,58,.16)');
    if (kind === 'house') {
      const wall = ['#fff1dc', '#ffe0c2', '#f6e7e0'][n % 3];
      shape(wall, [[-26, 0], [-26, -44], [26, -44], [26, 0]]);
      shape('rgba(51,32,58,.12)', [[12, 0], [12, -44], [26, -44], [26, 0]]);
      shape(n % 2 ? '#d9573c' : '#b9442d', [[-32, -44], [0, -72], [32, -44]]);
      shape('#4b8f95', [[-18, -18], [-18, -34], [-6, -34], [-6, -18]]);
      shape('#7a4a2b', [[2, 0], [2, -24], [13, -24], [13, 0]]);
    } else if (kind === 'sail') {
      oval(0, 0, 40, 9, '#4fb0c2');
      shape('#7a3b4c', [[-28, -12], [28, -12], [18, 2], [-18, 2]]);
      shape('#fff8ee', [[-3, -16], [-3, -74], [-30, -16]]);
      shape('#ffd9c2', [[3, -16], [3, -62], [24, -16]]);
    } else if (kind === 'gondola') {
      oval(0, 0, 42, 9, '#4fb0c2');
      shape('#2a2233', [[-40, -14], [-24, -5], [18, -5], [34, -26], [39, -26], [30, 1], [14, 6], [-18, 6]]);
      shape('#d62f2f', [[-12, -16], [10, -16], [10, -5], [-12, -5]]);
    } else if (kind === 'pole') { // where gondolas are tied up
      oval(0, 0, 18, 6, '#4fb0c2');
      shape('#fff8ee', [[-5, 2], [-5, -62], [5, -62], [5, 2]]);
      for (let k = 0; k < 4; k++) shape('#d62f2f', [[-5, -4 - k * 16], [5, -11 - k * 16], [5, -3 - k * 16], [-5, 4 - k * 16]]);
      oval(0, -65, 7, 6, '#ffd23f');
    } else if (kind === 'cypress') {
      shape('#7a4a2b', [[-3, 0], [-3, -10], [3, -10], [3, 0]]);
      oval(0, -40, 12, 36, '#4d8a52');
      oval(-4, -46, 4, 22, 'rgba(255,255,255,.16)');
    } else if (kind === 'palm') {
      shape('#a9743f', [[-5, 0], [1, -58], [7, -58], [5, 0]]);
      for (const [a, b] of [[-32, -50], [-24, -72], [6, -84], [32, -70], [36, -48]]) shape('#4f9e58', [[0, -56], [a * .5, b - 4], [a, b], [a * .45, b + 12], [6, -56]]);
      oval(4, -56, 6, 6, '#7a4a2b');
    } else if (kind === 'blossom') {
      shape('#6b4440', [[-4, 0], [-4, -30], [4, -30], [4, 0]]);
      oval(0, -48, 28, 23, '#f7a8c4');
      oval(-9, -55, 12, 9, '#fcd0df');
    } else if (kind === 'tulip') {
      for (let k = -1; k < 2; k++) {
        shape('#4f9e58', [[k * 15 - 2, 0], [k * 15 - 2, -20], [k * 15 + 2, -20], [k * 15 + 2, 0]]);
        shape(['#e4572e', '#ffd23f', '#e66a9c'][(n + k + 3) % 3], [[k * 15 - 8, -38], [k * 15 - 3, -32], [k * 15, -40], [k * 15 + 3, -32], [k * 15 + 8, -38], [k * 15 + 6, -20], [k * 15 - 6, -20]]);
      }
    } else if (kind === 'lamp') {
      oval(0, -74, 34, 34, 'rgba(255,224,138,.28)');
      shape('#23264f', [[-3, 0], [-3, -66], [3, -66], [3, 0]]);
      oval(0, -74, 10, 11, '#ffe08a');
    } else if (kind === 'pine') {
      shape('#7a4a2b', [[-4, 0], [-4, -14], [4, -14], [4, 0]]);
      shape('#3f8f78', [[-26, -12], [0, -48], [26, -12]]);
      shape('#4fa58a', [[-20, -34], [0, -74], [20, -34]]);
      shape('#ffffff', [[-9, -56], [0, -74], [9, -56], [0, -60]]);
    } else if (kind === 'cactus') {
      p.lineCap = p.lineJoin = 'round';
      p.beginPath(); p.moveTo(x, y - 3 * s); p.lineTo(x, y - 58 * s);
      p.moveTo(x, y - 24 * s); p.lineTo(x - 19 * s, y - 24 * s); p.lineTo(x - 19 * s, y - 42 * s);
      p.moveTo(x, y - 32 * s); p.lineTo(x + 18 * s, y - 32 * s); p.lineTo(x + 18 * s, y - 50 * s);
      for (const [wide, colour] of [[16, INK], [11, '#4d9a6a']]) { p.lineWidth = wide * s; p.strokeStyle = colour; p.stroke(); }
    } else {
      shape('#7a4a2b', [[-4, 0], [-4, -26], [4, -26], [4, 0]]);
      oval(0, -46, 24, 26, n % 3 ? '#5fa653' : '#74b865');
      oval(-8, -54, 10, 10, 'rgba(255,255,255,.18)');
    }
  }

  function paint() {
    queued = false;
    if (!box) return;
    const w = box.clientWidth, h = box.clientHeight, dpr = Math.min(2, devicePixelRatio || 1), at = cam();
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const p = canvas.getContext('2d'), top = h * HORIZON;
    p.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sky = blend(at + BACK, 'sky'), haze = mix(sky, [255, 255, 255], .35);

    const air = p.createLinearGradient(0, 0, 0, top);
    air.addColorStop(0, css(sky)); air.addColorStop(1, css(haze));
    p.fillStyle = air;
    p.fillRect(0, 0, w, top + 1);
    p.fillStyle = 'rgba(255,255,255,.2)'; // rays from behind the hills, like on a comic cover
    for (let i = 0; i < 12; i++) {
      const a = Math.PI + (i + .2) * Math.PI / 12, far = w + h;
      p.beginPath(); p.moveTo(w / 2, top);
      p.lineTo(w / 2 + Math.cos(a) * far, top + Math.sin(a) * far);
      p.lineTo(w / 2 + Math.cos(a + .13) * far, top + Math.sin(a + .13) * far); p.fill();
    }
    for (let i = 0; i < 3; i++) { // puffy clouds
      const r = Math.min(15, top * .17) * (1 - i * .16), x = ((i * .43 + .12 - (at + BACK) * .05 + 20) % 1.3 - .15) * w, y = top * (.3 + i * .13);
      for (const [size, colour] of [[2.2, INK], [0, '#fffdf8']]) {
        p.fillStyle = colour;
        for (const [a, b, c] of [[-1.5, .25, .75], [-.5, -.25, 1.05], [.7, -.05, .9], [1.6, .3, .65]]) { p.beginPath(); p.arc(x + a * r, y + b * r, c * r + size, 0, 7); p.fill(); }
      }
    }
    for (let i = 0; i < 9; i++) { // hills slide slowly, because they are far away
      const x = ((i * .17 - bend(at + BACK) * .25 + 10) % 1.4 - .2) * w;
      p.fillStyle = css(mix(haze, blend(at + 9, 'ground'), .35 + luck(i) * .25));
      p.beginPath(); p.ellipse(x, top + 2, w * (.13 + luck(i + 4) * .1), top * (.25 + luck(i + 9) * .4), 0, Math.PI, 0); p.fill();
      p.strokeStyle = INK; p.lineWidth = 2; p.stroke();
    }

    for (let y = Math.floor(top); y < h; y += 2) { // the ground, strip by strip
      const z = at + DEPTH / Math.max(.02, (y + 1 - top) / (h - top)) - DEPTH;
      const base = blend(Math.min(z, TOTAL + 4), 'ground');
      const stripe = Math.floor(z * 2.5) % 2 ? mix(base, [51, 32, 58], .045) : base;
      p.fillStyle = css(mix(stripe, haze, Math.min(1, Math.max(0, (z - at) / 17))));
      p.fillRect(0, y, w, 2.5);
    }

    const end = Math.min(TOTAL - 1 + .4, at + 16), begin = at - DEPTH * .45;
    const ribbon = (half, colour) => {
      const left = [], right = [];
      for (let z = begin; z <= end; z += z - at < 4 ? .08 : .25) {
        const q = project(z, bend(z), w, h, at);
        left.push([q.x - half * w * q.size, q.y]); right.unshift([q.x + half * w * q.size, q.y]);
      }
      p.fillStyle = colour;
      p.beginPath(); [...left, ...right].forEach(([x, y], i) => p[i ? 'lineTo' : 'moveTo'](x, y)); p.fill();
    };
    ribbon(.145, 'rgba(51,32,58,.16)');
    ribbon(.121, INK);
    ribbon(.11, '#fff3dd');
    for (let k = Math.ceil(begin / .22); k * .22 < Math.min(end, at + 9); k++) { // dashes along the middle
      const a = project(k * .22, bend(k * .22), w, h, at), b = project(k * .22 + .1, bend(k * .22 + .1), w, h, at);
      p.fillStyle = '#e2a65f';
      p.beginPath();
      p.moveTo(a.x - .009 * w * a.size, a.y); p.lineTo(a.x + .009 * w * a.size, a.y); p.lineTo(b.x + .009 * w * b.size, b.y); p.lineTo(b.x - .009 * w * b.size, b.y);
      p.fill();
    }

    for (let k = Math.floor(Math.min(at + 13, TOTAL + 1) / .4); k * .4 > begin; k--) { // far things first
      const z = k * .4 + luck(k) * .2;
      for (const side of [-1, 1]) {
        const n = k * 2 + (side > 0 ? 1 : 0);
        if (luck(n + 50) < .22) continue;
        const q = project(z, bend(z) + side * (.36 + luck(n) * .55), w, h, at);
        if (q.x < -80 || q.x > w + 80) continue;
        const { things } = land(Math.round(z));
        p.globalAlpha = Math.min(1, Math.max(0, (14 - (z - at)) / 5));
        paintThing(p, things[Math.floor(luck(n + 9) * things.length)], q.x, q.y, q.size * Math.min(1.15, w / 360), Math.abs(n));
      }
    }
    p.globalAlpha = 1;

    pins.forEach((pin, i) => {
      const q = project(i, bend(i), w, h, at), away = i - at;
      const risen = (h - q.y) / (40 * q.size) + 1.4; // a city we have passed shows up only when half of it fits on the screen
      const seen = away > -.75 && away < 14 && risen > 0;
      pin.style.display = seen ? '' : 'none';
      if (!seen) return;
      pin.style.transform = `translate(${q.x.toFixed(1)}px,${(q.y + 4 * q.size).toFixed(1)}px) scale(${(q.size * 1.12).toFixed(3)})`;
      pin.style.opacity = Math.min(1, (14 - away) / 4, risen).toFixed(2);
      pin.style.zIndex = TOTAL - i;
      const far = q.size < .4, name = pin.lastChild, scale = q.size * 1.12;
      pin.classList.toggle('far', far); // only the number, or the names would cover each other
      let lean = 0;
      if (!far) { // the name leans to its own side of the road, but never off the screen
        const half = (pin.nameWidth ||= name.offsetWidth) / 2, room = half + 4;
        lean = Math.sign(bend(i)) * Math.max(0, half - 26);
        lean = Math.max(room - q.x / scale, Math.min((w - q.x) / scale - room, lean));
        lean = Math.max(-half - 20, Math.min(half + 20, lean));
      }
      name.style.transform = `translateX(calc(-50% + ${lean.toFixed(1)}px))`;
    });
  }
  function later() { if (!queued) { queued = true; requestAnimationFrame(paint); } }

  const scrollFor = (n) => box.scrollHeight - box.clientHeight - (n - 1) * PULL;

  return {
    show(parent, chosen, pick) {
      this.hide();
      parent.replaceChildren();
      box = document.createElement('div');
      box.className = 'road';
      view = document.createElement('div');
      view.className = 'view';
      canvas = document.createElement('canvas');
      canvas.setAttribute('aria-hidden', 'true');
      view.append(canvas);
      const length = document.createElement('div');
      length.style.height = (TOTAL - 1) * PULL + 'px';
      box.append(view, length);

      pins = Array.from({ length: TOTAL }, (_, i) => {
        const S = STAGES[i], open = isOpen(i + 1), pin = document.createElement('button');
        pin.className = 'pin' + (open ? '' : S ? ' shut soon' : ' shut') + (i + 1 === chosen ? ' picked' : '');
        pin.innerHTML = `<span>${S ? `<svg viewBox="0 0 60 80" aria-hidden="true">${ART[S.sign]}</svg>` : LOCK}</span>${open ? `<u${starsLeft(i + 1) ? '' : ' class="full"'}>${tally(i + 1)}</u>` : S ? `<em>${LOCK}</em>` : ''}<b>${i + 1}<i>${T.cities[i][0]}</i></b>`;
        pin.setAttribute('aria-label', `${i + 1}. ${T.cities[i][0]}${', ' + (open ? T.stars(starsOf(i + 1), needs(i + 1)) : S ? T.catchIn(T.cities[i - 1][0], starsLeft(i)) : T.locked)}`);
        pin.addEventListener('click', () => {
          if (open) {
            pins.forEach((x, j) => x.classList.toggle('picked', j === i));
            box.scrollTo({ top: scrollFor(i + 1), behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
          }
          pick(i + 1);
        });
        pin.addEventListener('focus', () => { if (pin.matches(':focus-visible')) box.scrollTo({ top: scrollFor(i + 1) }); });
        view.append(pin);
        return pin;
      });
      parent.append(box);
      box.scrollTop = scrollFor(chosen);
      box.addEventListener('scroll', later, { passive: true });
      watcher = new ResizeObserver(later);
      watcher.observe(box);
      paint();
    },
    hide() {
      watcher?.disconnect();
      box?.remove();
      box = watcher = null;
      pins = [];
    },
  };
})();
