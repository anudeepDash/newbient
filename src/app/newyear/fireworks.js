/*
 * The drawing: rockets that climb and burst, and paper confetti from both
 * bottom corners, on one canvas. Everything moves by elapsed time, so it runs at
 * the same speed on 60 and 120 Hz screens. Units are CSS pixels and seconds.
 */
const SPARKS = ['#39FF14', '#FF4F8B', '#00F0FF', '#FACC15', '#A855F7', '#FFFFFF'];
const PAPER = ['#22c55e', '#FF4F8B', '#38BDF8', '#FACC15', '#A855F7', '#FB923C'];

const rand = (min, max) => min + Math.random() * (max - min);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

// [seconds, across 0-1, burst height 0-1 from the top, size]
const ROCKETS = [
    [0.0, 0.24, 0.26, 0.9], [0.3, 0.78, 0.2, 1], [0.75, 0.5, 0.14, 1.25], [1.15, 0.16, 0.36, 0.8],
    [1.45, 0.86, 0.34, 0.9], [1.85, 0.36, 0.18, 1.1], [2.1, 0.66, 0.24, 1.15],
];
const CANNONS = [0.55, 2.3];
const CLIMB = 0.65;

/** Plays once on `canvas`, then calls onDone. `from` ({x, y}) adds a pop where the button was tapped. Returns stop(). */
export const playFireworks = (canvas, { from, onDone } = {}) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) { onDone?.(); return () => {}; }
    let W = 0;
    let H = 0;
    const fit = () => {
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        W = window.innerWidth;
        H = window.innerHeight;
        canvas.width = W * ratio;
        canvas.height = H * ratio;
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    fit();
    window.addEventListener('resize', fit);

    const few = W < 640;
    let sparks = [];
    let papers = [];
    const rockets = ROCKETS.map(([at, x, y, size]) => ({ at, x, y, size, color: pick(SPARKS) }));
    const cannons = [...CANNONS];

    const burst = (x, y, size, color) => {
        const count = few ? 46 : 70;
        const reach = Math.min(W, H) * 0.62 * size;
        const second = pick(SPARKS);
        for (let i = 0; i < count; i += 1) {
            const angle = (i / count) * Math.PI * 2 + rand(-0.05, 0.05);
            const speed = reach * (i % 3 === 0 ? rand(0.4, 0.6) : rand(0.88, 1.05));
            sparks.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, age: 0, life: rand(0.9, 1.45), color: i % 3 === 0 ? second : color, width: rand(1.6, 2.8) });
        }
    };

    const paper = (x, y, angle, spread, power, count) => {
        for (let i = 0; i < count; i += 1) {
            const a = angle + rand(-spread, spread);
            const speed = power * rand(0.45, 1);
            papers.push({
                x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
                w: rand(6, 10), h: rand(8, 14), round: Math.random() < 0.25,
                turn: rand(0, 6), spin: rand(-6, 6), flip: rand(0, 6), flipSpeed: rand(5, 11),
                sway: rand(0, 6), fall: rand(110, 190), color: pick(PAPER),
            });
        }
    };

    if (from) paper(from.x, from.y, Math.PI / 2, 1.1, 520, 28);

    let clock = 0;
    let last = null;
    let frame = 0;
    let over = false;
    const stop = () => {
        over = true;
        cancelAnimationFrame(frame);
        window.removeEventListener('resize', fit);
        ctx.clearRect(0, 0, W, H);
    };

    const draw = (now) => {
        if (over) return;
        // Coming back from another tab: carry on, don't jump.
        const dt = last === null ? 0 : Math.min((now - last) / 1000, 0.05);
        last = now;
        clock += dt;
        ctx.clearRect(0, 0, W, H);
        ctx.lineCap = 'round';

        while (cannons.length && clock >= cannons[0]) {
            cannons.shift();
            const power = Math.max(H * 1.9, 1100);
            paper(-10, H * 0.92, -Math.PI * 0.36, 0.3, power, few ? 42 : 80);
            paper(W + 10, H * 0.92, -Math.PI * 0.64, 0.3, power, few ? 42 : 80);
        }

        rockets.forEach((r) => {
            if (r.done || clock < r.at) return;
            const p = (clock - r.at) / CLIMB;
            if (p >= 1) { r.done = true; burst(r.x * W, r.y * H, r.size, r.color); return; }
            const height = (t) => H + (r.y * H - H) * (1 - (1 - Math.max(t, 0)) ** 2);
            ctx.globalAlpha = 1 - p * 0.5;
            ctx.strokeStyle = r.color;
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(r.x * W, height(p));
            ctx.lineTo(r.x * W, height(p - 0.09));
            ctx.stroke();
        });

        const drag = Math.exp(-2.6 * dt);
        sparks = sparks.filter((s) => {
            s.age += dt;
            if (s.age >= s.life) return false;
            s.vx *= drag;
            s.vy = s.vy * drag + 130 * dt;
            s.x += s.vx * dt;
            s.y += s.vy * dt;
            const left = 1 - s.age / s.life;
            ctx.globalAlpha = Math.min(1, left * 1.8);
            ctx.strokeStyle = s.color;
            ctx.lineWidth = s.width * (0.4 + left * 0.6);
            ctx.beginPath();
            ctx.moveTo(s.x, s.y);
            ctx.lineTo(s.x - s.vx * 0.07, s.y - s.vy * 0.07);
            ctx.stroke();
            return true;
        });

        const air = Math.exp(-2.2 * dt);
        papers = papers.filter((c) => {
            c.vx *= air;
            c.vy = c.fall + (c.vy - c.fall) * air;
            c.x += (c.vx + Math.sin(clock * 2.4 + c.sway) * 26) * dt;
            c.y += c.vy * dt;
            if (c.y > H + 20 && c.vy > 0) return false;
            c.turn += c.spin * dt;
            c.flip += c.flipSpeed * dt;
            ctx.save();
            ctx.translate(c.x, c.y);
            ctx.rotate(c.turn);
            ctx.scale(1, Math.cos(c.flip));
            // Thins out near the end, so the last pieces never hold the screen.
            ctx.globalAlpha = Math.max(0, Math.min(1, (6.6 - clock) / 1.2));
            ctx.fillStyle = c.color;
            if (c.round) { ctx.beginPath(); ctx.arc(0, 0, c.w / 2, 0, Math.PI * 2); ctx.fill(); } else ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
            ctx.restore();
            return true;
        });
        ctx.globalAlpha = 1;

        const finished = clock > 6.6 || (clock > 3.2 && !sparks.length && !papers.length);
        if (finished) { stop(); onDone?.(); return; }
        frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return stop;
};
