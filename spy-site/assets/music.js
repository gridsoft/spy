'use strict';

/*
 * Background music, made by the phone itself: no file, no licence needed.
 * 16 bars at 88 beats a minute in A minor: electric piano, bass, soft drums,
 * and a small vibraphone tune in the second half. The loop is mixed once and
 * then simply repeated, so it costs almost no battery. The tempo is the same
 * everywhere, so the beat never drags while you move along the map. Only the
 * colour changes: bright in Rome, waves in Venice, softer in Paris,
 * rain in London, water in Amsterdam, wind in Berlin, the river in Prague,
 * a quiet winter in Vienna, the sea in Athens, the strait in Istanbul, the
 * warm wind over Cairo and the canyon of Petra.
 */
const Music = (() => {
  const BPM = 88, BARS = 16, RATE = 32000, TAIL = 3, VOLUME = .34;
  const BEAT = 60 / BPM, BAR = 4 * BEAT;
  const SWING = .57; // where the off-beat falls between two beats, .5 is straight

  // One chord per bar, 8 bars, played twice. Numbers are piano keys, 60 = middle C.
  const CHORDS = [
    [45, [55, 60, 64, 71]], [45, [55, 60, 64, 71]], // Am9
    [50, [53, 60, 64, 69]], [50, [53, 60, 64, 69]], // Dm9
    [41, [57, 60, 64, 67]], [41, [57, 60, 64, 67]], // Fmaj9
    [47, [57, 62, 65, 71]], [40, [56, 62, 65, 71]], // Bm7b5, E7b9
  ];
  // [beat, key, length in beats] for each of the last 8 bars
  const TUNE = [
    [[0, 76, 1], [1.5, 77, .5], [2, 76, 2]],
    [[1.5, 72, .5], [2, 71, 1], [3, 69, 1]],
    [[0, 72, 1.5], [1.5, 74, .5], [2, 77, 2]],
    [[2, 76, .5], [2.5, 74, .5], [3, 72, 1]],
    [[0, 76, 1], [1.5, 79, .5], [2, 76, 2]],
    [[1.5, 72, .5], [2, 74, 1], [3, 76, 1]],
    [[0, 77, 1.5], [1.5, 76, .5], [2, 74, 2]],
    [[0, 71, 1], [1.5, 68, .5], [2, 71, 2]],
  ];
  const hz = (key) => 440 * 2 ** ((key - 69) / 12);

  let seed = 7; // the same small human unevenness every time
  const loose = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - .5; };

  /** Mixes one bar and its echo. Short pieces are far quicker for a phone than one long one. */
  function mixBar(bar) {
    const ctx = new OfflineAudioContext(2, Math.ceil((BAR + TAIL) * RATE), RATE), out = ctx.destination;

    const noise = ctx.createBuffer(1, RATE, RATE), raw = noise.getChannelData(0);
    for (let i = 0; i < raw.length; i++) raw[i] = loose() * 2;

    // A small warm room
    const room = ctx.createConvolver(), air = ctx.createBuffer(2, Math.floor(RATE * 1.5), RATE);
    for (let ch = 0; ch < 2; ch++) {
      const d = air.getChannelData(ch);
      let soft = 0;
      for (let i = 0; i < d.length; i++) { soft += (loose() * 2 - soft) * .35; d[i] = soft * (1 - i / d.length) ** 3; }
    }
    room.buffer = air;
    const wet = ctx.createGain();
    wet.gain.value = .5;
    room.connect(wet).connect(out);

    const bus = (gain, send, pan = 0) => {
      const g = ctx.createGain(), s = ctx.createGain(), p = ctx.createStereoPanner();
      g.gain.value = gain; s.gain.value = send; p.pan.value = pan;
      g.connect(p); p.connect(out); p.connect(s); s.connect(room);
      return g;
    };
    const piano = bus(.2, .35, -.15), bass = bus(.36, .02), drums = bus(.5, .05), brushes = bus(1.5, .1, .08), bells = bus(.3, .7, .25);

    const fade = (t, attack, level, length) => {
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(level, t + attack);
      g.gain.setTargetAtTime(0, t + attack, length / 3);
      return g;
    };
    const osc = (type, freq, t, end, to) => {
      const o = ctx.createOscillator();
      o.type = type; o.frequency.value = freq;
      o.connect(to); o.start(t); o.stop(end);
      return o;
    };
    /** A bell-like tone: one sine wave shaking another. */
    const tone = (to, key, t, length, level, ratio, bright) => {
      const f = hz(key), end = t + length * 2 + .3;
      const env = fade(t, .006, level, length), shake = fade(t, .002, f * bright, length * .35);
      env.connect(to);
      const main = osc('sine', f * (1 + loose() * .002), t, end, env);
      shake.connect(main.frequency);
      osc('sine', f * ratio, t, end, shake);
    };
    const hit = (t, type, freq, q, level, length) => {
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = fade(t, .002, level, length);
      s.buffer = noise; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q;
      s.connect(f).connect(g).connect(brushes);
      s.start(t, Math.abs(loose())); s.stop(t + length * 2 + .1);
    };
    const kick = (t, level) => {
      const g = fade(t, .003, level, .22);
      g.connect(drums);
      const o = osc('sine', 120, t, t + .6, g);
      o.frequency.setValueAtTime(130, t);
      o.frequency.exponentialRampToValueAtTime(52, t + .09);
    };
    const bassNote = (key, t, length, level) => {
      const g = fade(t, .012, level, length), f = ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.setTargetAtTime(380, t, .12);
      f.connect(g).connect(bass);
      osc('triangle', hz(key), t, t + length * 2 + .2, f);
      const body = ctx.createGain(); body.gain.value = .22; body.connect(f); // lets small phone speakers hear it
      osc('sawtooth', hz(key), t, t + length * 2 + .2, body);
    };

    const at = (beat) => {
      const whole = Math.floor(beat), part = beat - whole;
      const swung = part < .5 ? part * 2 * SWING : SWING + (part - .5) * 2 * (1 - SWING);
      return Math.max(0, (whole + swung) * BEAT + loose() * .008);
    };
    const [root, keys] = CHORDS[bar % 8], next = CHORDS[(bar + 1) % 8][0], late = bar >= 8;

    for (const [beat, length, level] of bar % 2 ? [[.5, .8, .6], [2.5, 1.3, .75]] : [[0, 1.6, 1], [2.5, .7, .6]]) {
      keys.forEach((k, i) => tone(piano, k, at(beat) + i * .007, length * BEAT, level * (.9 + loose() * .2), 1, 1.1));
    }
    bassNote(root, at(0), .75, 1);
    bassNote(root, at(1.5), .25, .65);
    bassNote(root + 7, at(2), .5, .8);
    bassNote(bar % 2 ? next + (next > root ? -1 : 1) : root + 12, at(3.5), .25, .7); // steps into the next chord

    kick(at(0), 1); kick(at(2.5), .7);
    if (bar % 4 === 3) kick(at(3.5), .5);
    for (const beat of [1, 3]) { hit(at(beat), 'bandpass', 1900, .8, .55, .16); hit(at(beat), 'highpass', 5000, .5, .16, .1); }
    for (let i = 0; i < 8; i++) hit(at(i / 2), 'highpass', 8200, .7, i % 2 ? .2 : .12, i === 7 && bar % 2 ? .22 : .05);
    if (bar % 4 === 3) { hit(at(3.5), 'bandpass', 1900, .8, .22, .08); hit(at(3.75), 'bandpass', 1900, .8, .3, .08); }

    if (late) for (const [beat, key, length] of TUNE[bar - 8]) tone(bells, key, at(beat), length * BEAT * 1.4, 1, 4, .5);

    return ctx.startRendering();
  }

  async function compose() {
    const n = Math.round(BAR * RATE), all = n * BARS, left = new Float32Array(all), right = new Float32Array(all);
    for (let bar = 0; bar < BARS; bar++) {
      const piece = await mixBar(bar);
      [left, right].forEach((to, ch) => { // echoes run on into the next bar, and from the last bar into the first
        const from = piece.getChannelData(ch), start = bar * n;
        for (let i = 0; i < from.length; i++) to[(start + i) % all] += from[i];
      });
    }
    let peak = 0;
    for (let i = 0; i < all; i++) peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
    const loop = new AudioBuffer({ length: all, numberOfChannels: 2, sampleRate: RATE });
    [left, right].forEach((from, ch) => {
      const to = loop.getChannelData(ch);
      for (let i = 0; i < all; i++) to[i] = Math.tanh(from[i] / peak * 1.6) / .95; // gently rounds off the loudest hits
    });
    return loop;
  }

  // ------------------------------------------------------------- on and off
  // highest tone let through (under 6000 the drums get lost), and the sound of the place: [tone, loudness, seconds per swell]
  const MOODS = [null, [12000, [0, 0, 8]], [9000, [520, .1, 7]], [6500, [240, .13, 11]], [8500, [1400, .05, 5]], [11000, [480, .08, 6]], [10000, [300, .08, 9]], [8500, [600, .06, 7]], [11500, [220, .07, 12]], [12000, [460, .1, 8]],
    [11000, [420, .1, 6]], [10500, [280, .09, 12]], [9000, [350, .11, 10]]];
  let on = keep.get('music', true), ctx = null, volume = null, starting = false;
  let stageMood = MOODS[1], parts = null, extra = null; // extra = the sound of a surprise

  /** Sea or wind: soft noise that swells and fades. */
  function surroundings() {
    const hiss = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate), d = hiss.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource(), tone = ctx.createBiquadFilter(), loud = ctx.createGain(), swell = ctx.createGain();
    const slow = ctx.createOscillator(), depth = ctx.createGain();
    source.buffer = hiss; source.loop = true; tone.type = 'lowpass'; loud.gain.value = 0; swell.gain.value = .55; depth.gain.value = .45;
    slow.connect(depth).connect(swell.gain);
    source.connect(tone).connect(swell).connect(loud).connect(volume);
    source.start(); slow.start();
    return { tone, loud, slow };
  }
  function tune() {
    if (!parts) return;
    const [highest, [tone, loud, seconds]] = stageMood, t = ctx.currentTime, glide = (param, value) => param.setTargetAtTime(value, t, .8);
    glide(parts.filter.frequency, highest);
    glide(parts.air.loud.gain, loud);
    if (tone) glide(parts.air.tone.frequency, tone);
    glide(parts.air.slow.frequency, 1 / seconds);
  }

  /** Plays single notes from the moment t on. */
  function notes(c, out, t) {
    return (type, key, from, length, level, highest) => {
      const o = c.createOscillator(), f = c.createBiquadFilter(), v = c.createGain(), at = t + from;
      o.type = type; o.frequency.value = hz(key);
      f.type = 'lowpass'; f.frequency.setValueAtTime(highest * .4, at); f.frequency.linearRampToValueAtTime(highest, at + .05);
      v.gain.setValueAtTime(0, at); v.gain.linearRampToValueAtTime(level, at + .015); v.gain.setTargetAtTime(0, at + length * .7, length * .25);
      o.connect(f).connect(v).connect(out);
      o.start(at); o.stop(at + length * 2 + .2);
    };
  }

  /** The Blue Danube by Johann Strauss (1867), as long as the dance on the stage. */
  function danube(c, out, t, seconds) {
    const short = seconds < 7.5, note = notes(c, out, t), beat = seconds / (short ? 16 : 27); // a short dance gets only the first line
    const end = short ? 13 : 25;
    for (const [from, key, length = 1] of [[0, 72], [1, 72], [2, 76], [3, 79], [4, 79, 2], [6, 91], [7, 91], [9, 88], [10, 88], ...(short ? [[12, 83], [13, 84, 2]] : [[12, 72], [13, 72], [14, 76], [15, 79], [16, 79, 2], [18, 91], [19, 91], [21, 89], [22, 89], [24, 83], [25, 84, 2]])]) {
      note('triangle', key, from * beat, length * beat * .9, .34, 5000);
      note('sawtooth', key, from * beat, length * beat * .9, .07, 2600);
    }
    for (const [from, bass, chord] of [[1, 48, [64, 67]], [4, 43, [64, 67]], [7, 48, [64, 67]], [10, 43, [64, 67]], [13, 48, [64, 67]], [16, 43, [65, 71]], [19, 47, [65, 67]], [22, 43, [65, 71]], [25, 48, [64, 67]]]) {
      if (from > end) break;
      note('triangle', bass, from * beat, beat, .4, 900);
      if (from < end) for (const later of [1, 2]) for (const key of chord) note('triangle', key, (from + later) * beat, beat * .45, .14, 2400);
    }
  }

  /** A ship somewhere in the fog. */
  function foghorn(c, out, t) {
    const note = notes(c, out, t);
    for (const [from, length] of [[.2, 1], [1.9, 1.5]]) for (const [key, level] of [[41, .3], [41.12, .3], [48, .12]]) note('sawtooth', key, from, length, level, 420);
  }

  const SMALL = {
    fog: foghorn,
    /** The electricity goes off. */
    lights: (c, out, t) => [67, 62, 57, 51, 44, 36].forEach((key, i) => notes(c, out, t)('sawtooth', key, i * .13, .16, .22, 1500)),
    /** Bicycle bells, some near and some far. */
    bikes(c, out, t, seconds) {
      for (let from = 0, i = 0; from < seconds - .5; from += .95, i++) for (const at of [0, .13]) for (const key of [100, 107]) notes(c, out, t)('sine', key + (i % 3) * 2, from + at, .22, i % 2 ? .1 : .2, 12000);
    },
    /** A clock that ticks faster and faster, downwards. */
    backwards(c, out, t, seconds) {
      for (let from = 0, i = 0; from < seconds - .2; from += .25, i++) {
        notes(c, out, t)('square', i % 2 ? 91 : 96, from, .03, .1, 5000);
        notes(c, out, t)('triangle', 84 - (i * 2) % 24, from, .18, .16, 3000);
      }
    },
    /** Heavy steps. */
    golem(c, out, t, seconds) {
      for (let from = .1, i = 0; from < seconds - .4; from += .8, i++) {
        notes(c, out, t)('sine', i % 2 ? 31 : 33, from, .3, .42, 400);
        notes(c, out, t)('sawtooth', 28, from, .12, .12, 300);
      }
    },
    /** Crickets in the heat. */
    hats(c, out, t, seconds) {
      for (let from = 0; from < seconds - .4; from += .62) for (let k = 0; k < 5; k++) notes(c, out, t)('triangle', 110 + (k % 2), from + k * .065, .04, .22, 14000);
    },
    /** The bell of the shop, and a quick tune of the bazaar. */
    sale(c, out, t, seconds) {
      const tune = [74, 75, 78, 79, 78, 75, 74, 69];
      for (let from = 0, i = 0; from < seconds - .3; from += .21, i++) {
        notes(c, out, t)('triangle', tune[i % 8], from, .16, .2, 3200);
        if (i % 4 === 0) notes(c, out, t)('sine', 50, from, .14, .3, 500);
        if (i % 8 === 0) for (const key of [98, 105]) notes(c, out, t)('sine', key, from, .5, .12, 12000);
      }
    },
    /** Slow steps and a long moan. */
    mummies(c, out, t, seconds) {
      for (let from = 0, i = 0; from < seconds - .8; from += 1.1, i++) {
        notes(c, out, t)('sawtooth', 41 - i % 2, from, .8, .2, 520);
        notes(c, out, t)('sine', 53 - i % 2, from + .1, .7, .16, 800);
        notes(c, out, t)('sine', 33, from + .55, .2, .36, 400);
      }
    },
    /** Camel bells, and soft steps in the sand. */
    caravan(c, out, t, seconds) {
      for (let from = 0, i = 0; from < seconds - .4; from += .42, i++) {
        notes(c, out, t)('sine', [86, 81, 88][i % 3], from, .35, .15, 9000);
        notes(c, out, t)('sine', [98, 93, 100][i % 3], from, .16, .05, 12000);
        notes(c, out, t)('triangle', i % 2 ? 38 : 40, from, .12, .28, 420);
      }
    },
  };

  /** A short fanfare in the key of the music, and one bell for every star. */
  function fanfare(c, out, t, stars) {
    const note = notes(c, out, t);
    for (const [from, key, length] of [[0, 67, .13], [.14, 72, .13], [.28, 76, .13], [.42, 79, .26], [.7, 76, .13], [.84, 84, 1.1]]) {
      note('sawtooth', key, from, length, .13, 3200);
      note('square', key - 12, from, length, .06, 1800);
    }
    for (const key of [72, 76, 79]) note('sawtooth', key, .84, 1.1, .06, 2400);
    note('triangle', 48, .84, 1.1, .25, 900);
    [88, 91, 96].slice(0, stars).forEach((key, i) => { note('sine', key, 1.1 + i * .17, .7, .16, 9000); note('sine', key + 12, 1.1 + i * .17, .3, .05, 12000); });
  }

  /** A voice without words: a buzz and some breath, through the shape of a mouth. mouth = [tone, loudness] of its hollows. */
  function voice(c, out, t, { from, length, keys: [high, low], mouth, loud, breath = 0, shake = 0 }) {
    const start = t + from, end = start + length, buzz = c.createOscillator(), open = c.createGain(), air = c.createBufferSource(), puff = c.createGain();
    buzz.type = 'sawtooth';
    buzz.frequency.setValueAtTime(hz(high), start);
    buzz.frequency.exponentialRampToValueAtTime(hz(low), end);
    open.gain.setValueAtTime(0, start);
    open.gain.linearRampToValueAtTime(loud, start + .025);
    open.gain.setValueAtTime(loud, Math.max(start + .03, end - .07));
    open.gain.linearRampToValueAtTime(0, end);
    const hiss = c.createBuffer(1, Math.ceil(c.sampleRate * .12), c.sampleRate), d = hiss.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    air.buffer = hiss;
    puff.gain.value = breath;
    for (const [tone, strength] of mouth) {
      const hollow = c.createBiquadFilter(), g = c.createGain();
      hollow.type = 'bandpass';
      hollow.frequency.value = tone;
      hollow.Q.value = 5;
      g.gain.value = strength;
      open.connect(hollow);
      puff.connect(hollow);
      hollow.connect(g).connect(out);
    }
    if (shake) { // an angry rattle
      const rattle = c.createOscillator(), depth = c.createGain();
      rattle.frequency.value = shake;
      depth.gain.value = loud * .6;
      rattle.connect(depth).connect(open.gain);
      rattle.start(start + .03);
      rattle.stop(end - .07);
    }
    buzz.connect(open);
    air.connect(puff);
    buzz.start(start); buzz.stop(end + .02);
    air.start(Math.max(t, start - .05));
  }
  const AH = [[700, 1.6], [1120, 1], [2500, .4]], MM = [[260, 1.8], [900, .3], [2200, .08]], OO = [[420, 1.5], [820, .6], [2300, .12]];
  /** Don Mustachio. The numbers are seconds and piano keys. */
  const DON = {
    /** Ha-ha-ha-ha-haaa! */
    laugh(c, out, t) {
      [[.05, .13, 55, 52], [.25, .13, 54, 51], [.44, .13, 52, 49], [.62, .13, 51, 48], [.82, .55, 52, 41]].forEach(([from, length, ...keys]) =>
        voice(c, out, t, { from, length, keys, mouth: AH, loud: 1.05, breath: .8 }));
    },
    /** Hmmm-grrr! */
    grumble(c, out, t) {
      voice(c, out, t, { from: .04, length: .26, keys: [45, 47], mouth: MM, loud: .7, breath: .25 });
      voice(c, out, t, { from: .31, length: .4, keys: [42, 36], mouth: OO, loud: .6, breath: .2, shake: 21 });
    },
    /** On tiptoe: another secret job is done. */
    sneak(c, out, t) {
      for (const [from, key] of [[0, 57], [.15, 60], [.3, 63], [.5, 62]]) {
        notes(c, out, t)('triangle', key, from, .12, .17, 2600);
        notes(c, out, t)('sine', key - 12, from, .14, .11, 900);
      }
    },
  };

  const ICON = (playing) => `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M3 9v6h4l5 4V5L7 9z" fill="currentColor"/><path d="${playing ? 'M15 8.5q3 3.5 0 7M17.5 6q5 6 0 12' : 'M15.5 9.5l5 5M20.5 9.5l-5 5'}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
  function label(b) {
    b.innerHTML = ICON(on);
    b.setAttribute('aria-label', T.music);
    b.setAttribute('aria-pressed', String(on));
  }

  /** Browsers allow sound only after a tap, so this runs on taps. */
  async function wake() {
    if (!on || document.hidden) return;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio || !window.OfflineAudioContext) return;
    if (!ctx) {
      ctx = new Audio({ latencyHint: 'playback' }); // a bigger reserve of sound, so a busy phone does not make it stutter
      volume = ctx.createGain();
      volume.gain.value = 0;
      volume.connect(ctx.destination);
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    if (!starting) {
      starting = true;
      try {
        const source = ctx.createBufferSource();
        source.buffer = await compose();
        source.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        source.connect(filter).connect(volume);
        source.start();
        parts = { filter, air: surroundings() };
        tune();
      } catch { starting = false; return; }
    }
    volume.gain.cancelScheduledValues(ctx.currentTime);
    volume.gain.setTargetAtTime(on ? VOLUME : 0, ctx.currentTime, .4);
  }
  function rest() { if (ctx) ctx.suspend().catch(() => {}); }

  addEventListener('click', () => { if (on && (!ctx || ctx.state !== 'running')) wake(); }, true);
  document.addEventListener('visibilitychange', () => (document.hidden ? rest() : ctx && wake()));

  return {
    compose,
    mood(n) { stageMood = MOODS[n]; tune(); },
    fanfare, danube, small: SMALL, voices: DON,
    /** The sound of a surprise in the city. */
    surprise(kind, seconds) {
      if (!on || !ctx || ctx.state !== 'running') return;
      const t = ctx.currentTime + .03;
      if (kind === 'umbrellas') { // the rain gets louder
        if (!parts) return;
        parts.air.tone.frequency.setTargetAtTime(3600, t, .4);
        parts.air.loud.gain.setTargetAtTime(.32, t, .4);
        return;
      }
      extra = ctx.createGain();
      extra.gain.value = .6;
      extra.connect(ctx.destination);
      volume.gain.cancelScheduledValues(t);
      volume.gain.setTargetAtTime(kind === 'waltz' ? 0 : VOLUME * .6, t, .1); // two tunes at once would be noise
      if (kind === 'waltz') danube(ctx, extra, t + .2, seconds - .4); else SMALL[kind](ctx, extra, t, seconds);
    },
    /** The surprise is over, or the player left. */
    calm() {
      if (!ctx) return;
      if (extra) {
        const old = extra;
        old.gain.setTargetAtTime(0, ctx.currentTime, .12);
        setTimeout(() => old.disconnect(), 900);
        extra = null;
        volume.gain.cancelScheduledValues(ctx.currentTime);
        volume.gain.setTargetAtTime(VOLUME, ctx.currentTime, .4);
      }
      tune();
    },
    /** 'laugh', 'grumble' or 'sneak'. Silent when the music is switched off. */
    don(what) {
      if (!on || !ctx || ctx.state !== 'running') return;
      const loud = ctx.createGain();
      loud.gain.value = .8;
      loud.connect(ctx.destination);
      DON[what](ctx, loud, ctx.currentTime + .03);
      if (what !== 'laugh') return;
      volume.gain.cancelScheduledValues(ctx.currentTime);
      volume.gain.setTargetAtTime(VOLUME * .35, ctx.currentTime, .05); // the music listens
      volume.gain.setTargetAtTime(VOLUME, ctx.currentTime + 1.5, .5);
    },
    /** For a won round, a moment later. Silent when the music is switched off. */
    win(stars, later = 0) {
      if (!on || !ctx || ctx.state !== 'running') return;
      const t = ctx.currentTime + .03 + later;
      volume.gain.cancelScheduledValues(t);
      volume.gain.setTargetAtTime(VOLUME * .25, t, .06); // the music steps back for a moment
      volume.gain.setTargetAtTime(VOLUME, t + 2.1, .5);
      const loud = ctx.createGain();
      loud.gain.value = .7;
      loud.connect(ctx.destination);
      fanfare(ctx, loud, t, stars);
    },
    playing: () => !!ctx && ctx.state === 'running' && starting && on,
    button() {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'music';
      label(b);
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        on = !on;
        keep.set('music', on);
        if (on) wake(); else rest();
        document.querySelectorAll('.music').forEach(label);
      });
      return b;
    },
  };
})();
