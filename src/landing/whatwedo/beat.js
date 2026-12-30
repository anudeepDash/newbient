/*
 * The beat on newbi.live/what-we-do: eight layers, one per service, played with the Web Audio API
 * (no sound files). Nothing plays until someone taps for sound, because browsers
 * only allow audio after a tap and nobody likes a page that starts by itself.
 *
 *   const beat = createBeat({ onPulse });
 *   beat.start(3);    // loop with the first three layers
 *   beat.setLevel(5); // two more join in, on the next step
 *   beat.hit(0);      // one kick, for the pads
 *   beat.destroy();
 */
const BPM = 112;
const STEP = 60 / BPM / 4;
const AHEAD = 0.12;

const midi = (n) => 440 * 2 ** ((n - 69) / 12);
const BASS = { 0: 33, 3: 33, 6: 36, 10: 31, 12: 33, 14: 28 };
const PLUCK = { 0: 69, 3: 72, 6: 76, 9: 72, 12: 79, 14: 76 };
const LEAD = [{ 0: 81, 6: 84, 12: 83 }, { 0: 79, 8: 76 }];

export function createBeat({ onPulse } = {}) {
    let ctx = null;
    let out = null;
    let noise = null;
    let timer = null;
    let level = 1;
    let step = 0;
    let next = 0;

    const ensure = () => {
        if (!ctx) {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return false;
            ctx = new AC();
            const squash = ctx.createDynamicsCompressor();
            out = ctx.createGain();
            out.gain.value = 0.5;
            out.connect(squash).connect(ctx.destination);
            noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
            const data = noise.getChannelData(0);
            for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
        }
        if (ctx.state !== 'running') ctx.resume();
        return true;
    };

    const tone = (t, freq, { type = 'sine', dur = 0.2, vol = 0.4, to, cut } = {}) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, t);
        if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur * 0.6);
        gain.gain.setValueAtTime(vol, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
        if (cut) {
            const filter = ctx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.value = cut;
            osc.connect(filter).connect(gain);
        } else osc.connect(gain);
        gain.connect(out);
        osc.start(t);
        osc.stop(t + dur + 0.02);
    };
    const hiss = (t, { dur = 0.05, vol = 0.2, type = 'highpass', freq = 7000 } = {}) => {
        const src = ctx.createBufferSource();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        src.buffer = noise;
        filter.type = type;
        filter.frequency.value = freq;
        gain.gain.setValueAtTime(vol, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
        src.connect(filter).connect(gain).connect(out);
        src.start(t, Math.random() * 0.4);
        src.stop(t + dur + 0.02);
    };
    const chord = (t) => [57, 60, 64].forEach((n) => tone(t, midi(n), { type: 'sawtooth', dur: 0.16, vol: 0.13, cut: 1800 }));

    // One sound per service, in the page's order.
    const SOUNDS = [
        (t) => tone(t, 150, { to: 42, dur: 0.32, vol: 1 }),
        (t) => hiss(t),
        (t, n = 33) => tone(t, midi(n), { type: 'sawtooth', dur: 0.22, vol: 0.42, cut: 520 }),
        (t) => hiss(t, { dur: 0.16, vol: 0.5, type: 'bandpass', freq: 1600 }),
        (t) => chord(t),
        (t, n = 76) => tone(t, midi(n), { type: 'triangle', dur: 0.24, vol: 0.24 }),
        (t) => hiss(t, { dur: 0.9, vol: 0.2, freq: 5000 }),
        (t, n = 81) => tone(t, midi(n), { type: 'square', dur: 0.36, vol: 0.09, cut: 2600 }),
    ];

    const play = (s, t) => {
        const at = s % 16;
        const bar = Math.floor(s / 16) % 4;
        const on = (n) => level >= n;
        if (at % 4 === 0) SOUNDS[0](t);
        if (on(2) && at % 4 === 2) SOUNDS[1](t);
        if (on(3) && BASS[at]) SOUNDS[2](t, BASS[at]);
        if (on(4) && at % 8 === 4) SOUNDS[3](t);
        if (on(5) && (at === 2 || at === 7 || at === 10)) SOUNDS[4](t);
        if (on(6) && PLUCK[at]) SOUNDS[5](t, PLUCK[at]);
        if (on(7) && bar === 0 && at === 0) SOUNDS[6](t);
        if (on(8) && LEAD[bar % 2][at]) SOUNDS[7](t, LEAD[bar % 2][at]);
        if (at % 4 === 0 && onPulse) setTimeout(onPulse, Math.max(0, (t - ctx.currentTime) * 1000));
    };

    const stop = () => { clearInterval(timer); timer = null; };
    return {
        start(n) {
            if (!ensure()) return false;
            level = Math.max(1, n);
            if (timer) return true;
            step = 0;
            next = ctx.currentTime + 0.06;
            timer = setInterval(() => {
                while (next < ctx.currentTime + AHEAD) { play(step, next); step += 1; next += STEP; }
            }, 25);
            return true;
        },
        setLevel(n) { level = Math.max(1, n); },
        hit(i) { if (ensure()) SOUNDS[i](ctx.currentTime + 0.01); },
        stop,
        destroy() { stop(); ctx?.close(); ctx = null; },
    };
}
