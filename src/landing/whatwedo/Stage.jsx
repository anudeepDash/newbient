/*
 * The stage on newbi.live/what-we-do. It starts as an empty floor and each service
 * adds its part (step 1 to 8), in the sticker style of the logo. Drawing only:
 * the same information is in the text beside it, so it is hidden from screen
 * readers. Motion lives in landing.css (nb-build-*), off for reduced motion.
 */
const G = '#39FF14';
const INK = '#17171a';
const line = { stroke: '#fff', strokeWidth: 4, strokeLinejoin: 'round', strokeLinecap: 'round' };

// Heads in the crowd: [x, y, size, the step they arrive on]. Back row first.
const CROWD = [
    ...[118, 170, 222, 274, 326, 378, 430, 482].map((x, i) => [x, 404 + (i % 2) * 6, 15, 1 + ((i * 3) % 7)]),
    ...[52, 112, 172, 232, 292, 352, 412, 472, 532, 590].map((x, i) => [x, 442 + (i % 3) * 5, 20, 1 + ((i * 5) % 8)]),
];

const Part = ({ on, children, late = 0 }) => <g className="nb-build-part" data-on={on || undefined} style={{ transitionDelay: on ? `${late}ms` : '0ms' }}>{children}</g>;

const Speaker = ({ x }) => (
    <g {...line} fill={INK}>
        <rect x={x} y="196" width="52" height="104" rx="8" />
        <circle className="nb-build-cone" cx={x + 26} cy="226" r="13" fill={G} />
        <circle className="nb-build-cone" cx={x + 26} cy="268" r="18" fill={G} />
    </g>
);

export default function Stage({ step }) {
    return (
        <svg viewBox="0 0 640 480" preserveAspectRatio="xMidYMax meet" className="block h-full w-full" aria-hidden="true" focusable="false">
            <path d="M0 340H640" stroke="#fff" strokeOpacity=".22" strokeWidth="3" />
            {/* Where the stage will go */}
            <path className="nb-build-plan" data-off={step >= 1 || undefined} d="M150 340V84H490V340M100 300H540" fill="none" stroke="#fff" strokeOpacity=".35" strokeWidth="3" strokeDasharray="4 12" strokeLinecap="round" />

            {/* 3: the lights are behind everyone */}
            <Part on={step >= 3} late={150}>
                <path className="nb-build-beam" d="M210 96 250 300H390L230 96Z" fill={G} fillOpacity=".3" />
                <path className="nb-build-beam" d="M430 96 390 300H250L410 96Z" fill="#fff" fillOpacity=".2" />
            </Part>

            {/* 1: stage, truss, speakers */}
            <Part on={step >= 1}>
                <g {...line} fill={INK}>
                    <path d="M158 300V84M482 300V84" strokeWidth="9" />
                    <rect x="146" y="72" width="348" height="26" rx="6" />
                    <path d="M160 96 184 74 208 96 232 74 256 96 280 74 304 96 328 74 352 96 376 74 400 96 424 74 448 96 472 74" fill="none" strokeWidth="3" />
                    <rect x="138" y="300" width="364" height="40" rx="6" />
                    <path d="M160 320H480" stroke={G} strokeWidth="6" />
                </g>
                <Speaker x={96} />
                <Speaker x={492} />
            </Part>

            {/* 4: bunting and a college pennant */}
            <Part on={step >= 4}>
                <path d="M4 92Q70 142 150 90M490 90Q566 142 636 92" fill="none" {...line} strokeWidth="3" />
                {[[22, 104], [52, 117], [84, 119], [114, 109], [504, 100], [534, 114], [566, 119], [598, 110]].map(([x, y], i) => (
                    <path key={x} d={`M${x} ${y}h20l-10 22z`} fill={i % 2 ? '#fff' : G} stroke="#000" strokeWidth="2" strokeLinejoin="round" />
                ))}
            </Part>

            {/* 3: the artist */}
            <Part on={step >= 3}>
                <g className="nb-build-artist" {...line} fill={G} stroke="#000" strokeWidth="5">
                    <path d="M300 300 308 246 332 246 342 300H326L320 272 314 300Z" fill="#fff" />
                    <path d="M300 200Q320 190 340 200L338 250H302Z" />
                    <path d="M338 204 366 178 374 188 342 222ZM302 204 288 186 304 172 312 182 304 188 312 202Z" />
                    <circle cx="320" cy="176" r="18" fill="#fff" />
                    <rect x="292" y="166" width="14" height="22" rx="7" fill="#000" stroke="#fff" strokeWidth="3" transform="rotate(-35 299 177)" />
                </g>
            </Part>

            {/* 2: the gate */}
            <Part on={step >= 2}>
                <g {...line} fill={INK}>
                    <path d="M14 392V242Q14 226 30 226H78Q94 226 94 242V392H76V262H32V392Z" />
                    <rect x="10" y="232" width="88" height="30" rx="8" fill={G} stroke="#000" />
                </g>
                <text x="54" y="253" textAnchor="middle" fontFamily="Manrope, sans-serif" fontWeight="800" fontSize="18">ENTRY</text>
            </Part>

            {/* 5: a brand's stall */}
            <Part on={step >= 5}>
                <g {...line} fill={INK}>
                    <path d="M556 292V392M628 292V392" />
                    <rect x="550" y="346" width="84" height="46" rx="5" />
                    <path d="M546 292 556 258H628L638 292Z" fill="#fff" stroke="#000" />
                    <path d="M564 292 570 258H584L582 292ZM602 292 600 258H614L620 292Z" fill={G} stroke="none" />
                    <path d="M572 346V328H588V346M598 346V322H612V346" fill={G} stroke="#000" strokeWidth="3" />
                </g>
            </Part>

            {/* The crowd fills in as the noise goes up */}
            {CROWD.map(([x, y, r, at], i) => (
                <g key={i} className="nb-build-fan" data-on={step >= at || undefined} style={{ '--d': `${(i % 5) * 60}ms` }}>
                    <path d={`M${x - r * 1.5} 490V${y + r * 1.9}Q${x} ${y + r * 0.7} ${x + r * 1.5} ${y + r * 1.9}V490Z`} fill={i % 4 === 3 ? G : i % 4 === 1 ? '#fff' : '#2c2c31'} stroke="#0b0b0d" strokeWidth="4" />
                    <circle cx={x} cy={y} r={r} fill={i % 4 === 1 ? G : i % 4 === 3 ? '#fff' : '#2c2c31'} stroke="#0b0b0d" strokeWidth="4" />
                    <g className="nb-build-torch">
                        <path d={`M${x + r} ${y + r * 1.6}L${x + r * 1.5} ${y - r * 1.5}`} stroke="#fff" strokeWidth="4" strokeLinecap="round" />
                        <circle cx={x + r * 1.5} cy={y - r * 2} r="16" fill={G} fillOpacity=".25" />
                        <circle cx={x + r * 1.5} cy={y - r * 2} r="6" fill="#fff" />
                    </g>
                </g>
            ))}

            {/* 6: a creator filming it */}
            <Part on={step >= 6}>
                <g transform="rotate(7 424 372)" {...line}>
                    <rect x="384" y="300" width="80" height="140" rx="14" fill="#000" stroke="#fff" />
                    <rect x="392" y="310" width="64" height="120" rx="7" fill="#242428" stroke="none" />
                    <path d="M406 330 418 412H434L444 330Z" fill={G} fillOpacity=".4" stroke="none" />
                    <circle cx="425" cy="362" r="8" fill="#fff" stroke="none" />
                    <path d="M413 402 417 376Q425 370 433 376L437 402Z" fill={G} stroke="none" />
                    <circle className="nb-build-rec" cx="404" cy="322" r="5" fill="#ff3b30" stroke="none" />
                    <path d="M380 484Q374 436 386 408M468 484Q478 430 464 398" fill="none" stroke="#fff" strokeWidth="14" />
                </g>
            </Part>

            {/* 7: the press */}
            <Part on={step >= 7}>
                {[[186, 40, 1], [548, 190, 0.8]].map(([x, y, s]) => (
                    <path key={x} transform={`translate(${x} ${y}) scale(${s})`} d="M0-34 8-12 30-20 16 0 34 14 11 12 4 34-5 13-28 20-14 2-34-12-10-11Z" fill="#fff" stroke="#000" strokeWidth="4" strokeLinejoin="round" />
                ))}
                <g transform="rotate(-6 320 34)">
                    <rect x="254" y="12" width="132" height="44" rx="8" fill={G} stroke="#000" strokeWidth="4" />
                    <text x="320" y="43" textAnchor="middle" fontFamily="Manrope, sans-serif" fontWeight="800" fontSize="25">TONIGHT</text>
                </g>
            </Part>

            {/* 8: everyone talking about it */}
            <Part on={step >= 8}>
                {[[60, 178, G, 1], [576, 60, '#fff', 0.9], [448, 24, G, 0.7], [104, 44, '#fff', 0.8]].map(([x, y, fill, s], i) => (
                    <g key={x} transform={`translate(${x} ${y}) scale(${s})`}>
                        <path className="nb-build-heart" style={{ '--d': `${i * 220}ms` }} d="M0 22C-34 0-24-24-8-20-3-19 0-14 0-11 0-14 3-19 8-20 24-24 34 0 0 22Z" fill={fill} stroke="#000" strokeWidth="4" strokeLinejoin="round" />
                    </g>
                ))}
            </Part>
        </svg>
    );
}
