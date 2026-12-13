        /**
         * ============================================================================
         * 1. PROCEDURAL WEB AUDIO ENGINE (Paper Rustles, Bell Droplets & Harmonic Pads)
         * ============================================================================
         */
        class ChronoAudioEngine {
            constructor() {
                this.ctx = null;
                this.muted = false;
                this.droneGain = null;
                this.scales = {
                    pentatonic: [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99, 880.00],
                    lydian:     [261.63, 293.66, 329.63, 369.99, 392.00, 440.00, 493.88, 523.25, 587.33, 659.25],
                    koto:       [261.63, 277.18, 349.23, 392.00, 415.30, 523.25, 554.37, 698.46, 783.99, 830.61]
                };
                this.currentScale = 'pentatonic';
            }

            init() {
                if (!this.ctx) {
                    const AudioCtx = window.AudioContext || window.webkitAudioContext;
                    this.ctx = new AudioCtx();
                    this.startAmbientDrone();
                }
                if (this.ctx.state === 'suspended') {
                    this.ctx.resume();
                }
            }

            toggleMute() {
                this.muted = !this.muted;
                if (this.droneGain && this.ctx) {
                    this.droneGain.gain.setTargetAtTime(this.muted ? 0.0001 : 0.035, this.ctx.currentTime, 0.3);
                }
                return this.muted;
            }

            startAmbientDrone() {
                if (!this.ctx) return;
                const now = this.ctx.currentTime;
                this.droneGain = this.ctx.createGain();
                this.droneGain.gain.setValueAtTime(this.muted ? 0.0001 : 0.035, now);
                this.droneGain.connect(this.ctx.destination);

                // Warm fifth harmonic pad (C2 + G2 + D3)
                [65.41, 98.00, 146.83].forEach((freq, i) => {
                    const osc = this.ctx.createOscillator();
                    const filter = this.ctx.createBiquadFilter();
                    osc.type = i === 0 ? 'sine' : 'triangle';
                    osc.frequency.setValueAtTime(freq, now);

                    filter.type = 'lowpass';
                    filter.frequency.setValueAtTime(280, now);

                    const voiceGain = this.ctx.createGain();
                    voiceGain.gain.setValueAtTime(i === 0 ? 0.5 : 0.25, now);

                    osc.connect(filter);
                    filter.connect(voiceGain);
                    voiceGain.connect(this.droneGain);
                    osc.start(now);
                });
            }

            // Tactile Washi paper-fold rustle synthesis
            playPaperFold(isUnfold = false) {
                if (this.muted) return;
                this.init();
                const now = this.ctx.currentTime;
                const duration = 0.24;
                const bufferSize = Math.floor(this.ctx.sampleRate * duration);
                const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
                const data = buffer.getChannelData(0);

                for (let i = 0; i < bufferSize; i++) {
                    const env = Math.sin((i / bufferSize) * Math.PI);
                    const crinkle = (Math.random() * 2 - 1) * (Math.random() > 0.35 ? 1 : 0.2);
                    data[i] = crinkle * env;
                }

                const noise = this.ctx.createBufferSource();
                noise.buffer = buffer;

                const filter = this.ctx.createBiquadFilter();
                filter.type = 'bandpass';
                filter.Q.value = 2.4;
                if (isUnfold) {
                    filter.frequency.setValueAtTime(2400, now);
                    filter.frequency.exponentialRampToValueAtTime(900, now + duration);
                } else {
                    filter.frequency.setValueAtTime(1100, now);
                    filter.frequency.exponentialRampToValueAtTime(2900, now + duration);
                }

                const gain = this.ctx.createGain();
                gain.gain.setValueAtTime(0.18, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

                noise.connect(filter);
                filter.connect(gain);
                gain.connect(this.ctx.destination);
                noise.start(now);
            }

            // Crystalline bell/marimba note when an Echo Orb bounces off a crease
            playOrbBounce(creaseAngle = 0, isTemporal = false) {
                if (this.muted) return;
                this.init();
                const now = this.ctx.currentTime;
                const notes = this.scales[this.currentScale];
                const idx = Math.abs(Math.floor(((creaseAngle + Math.PI) / (Math.PI * 2)) * notes.length)) % notes.length;
                const freq = notes[idx] * (isTemporal ? 1.5 : 1);

                const osc = this.ctx.createOscillator();
                const shimmer = this.ctx.createOscillator();
                const gain = this.ctx.createGain();

                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, now);

                shimmer.type = 'triangle';
                shimmer.frequency.setValueAtTime(freq * 2, now);

                const shimGain = this.ctx.createGain();
                shimGain.gain.setValueAtTime(0.08, now);
                shimGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.14);

                gain.gain.setValueAtTime(0.001, now);
                gain.gain.linearRampToValueAtTime(0.11, now + 0.012);
                gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.75);

                osc.connect(gain);
                shimmer.connect(shimGain);
                shimGain.connect(gain);
                gain.connect(this.ctx.destination);

                osc.start(now);
                shimmer.start(now);
                osc.stop(now + 0.78);
                shimmer.stop(now + 0.78);
            }

            // Blooming fractal origami chord
            playBlossomChord() {
                if (this.muted) return;
                this.init();
                const notes = this.scales[this.currentScale];
                const chord = [notes[0], notes[2], notes[4], notes[6], notes[7]];
                chord.forEach((freq, idx) => {
                    setTimeout(() => {
                        if (this.muted) return;
                        const now = this.ctx.currentTime;
                        const osc = this.ctx.createOscillator();
                        const gain = this.ctx.createGain();
                        osc.type = 'sine';
                        osc.frequency.setValueAtTime(freq, now);

                        gain.gain.setValueAtTime(0.001, now);
                        gain.gain.linearRampToValueAtTime(0.09, now + 0.08);
                        gain.gain.exponentialRampToValueAtTime(0.0008, now + 1.8);

                        osc.connect(gain);
                        gain.connect(this.ctx.destination);
                        osc.start(now);
                        osc.stop(now + 1.85);
                    }, idx * 85);
                });
            }
        }

        /**
         * ============================================================================
         * 2. VECTOR & GEOMETRIC RAY-FOLD MATH HELPERS
         * ============================================================================
         */
        function lineSegmentIntersection(p1, p2, p3, p4) {
            const denom = (p4.y - p3.y) * (p2.x - p1.x) - (p4.x - p3.x) * (p2.y - p1.y);
            if (Math.abs(denom) < 1e-6) return null;
            const ua = ((p4.x - p3.x) * (p1.y - p3.y) - (p4.y - p3.y) * (p1.x - p3.x)) / denom;
            const ub = ((p2.x - p1.x) * (p1.y - p3.y) - (p2.y - p1.y) * (p1.x - p3.x)) / denom;
            if (ua >= 0.001 && ua <= 1 && ub >= 0 && ub <= 1) {
                return {
                    x: p1.x + ua * (p2.x - p1.x),
                    y: p1.y + ua * (p2.y - p1.y),
                    t: ua
                };
            }
            return null;
        }

        function distToSegment(p, v, w) {
            const l2 = (v.x - w.x) ** 2 + (v.y - w.y) ** 2;
            if (l2 === 0) return Math.hypot(p.x - v.x, p.y - v.y);
            let t = ((p.x - v.x) * (w.x - v.x) + (p.y - v.y) * (w.y - v.y)) / l2;
            t = Math.max(0, Math.min(1, t));
            return Math.hypot(p.x - (v.x + t * (w.x - v.x)), p.y - (v.y + t * (w.y - v.y)));
        }

        function reflectVector(dx, dy, x1, y1, x2, y2) {
            const segDx = x2 - x1;
            const segDy = y2 - y1;
            const len = Math.hypot(segDx, segDy) || 1;
            const nx = -segDy / len;
            const ny = segDx / len;
            const dot = dx * nx + dy * ny;
            return {
                dx: dx - 2 * dot * nx,
                dy: dy - 2 * dot * ny,
                nx,
                ny
            };
        }

        /**
         * ============================================================================
         * 3. CONSTELLATION PUZZLES (6 Handcrafted Spatial-Temporal Levels)
         * Coordinates normalized (0..1) inside the Washi paper sheet bounds
         * ============================================================================
         */
        const CONSTELLATIONS = [
            {
                name: "I. The Paper Crane",
                subtitle: "Fold a single diagonal crease to bounce light & orbs into the Star-Seed",
                maxFolds: 2,
                presetEchoes: [],
                emitters: [
                    { nx: 0.22, ny: 0.25, angle: 0.35 }
                ],
                seeds: [
                    { nx: 0.25, ny: 0.76, requireLight: true, requireOrb: true }
                ]
            },
            {
                name: "II. The Hourglass Lotus",
                subtitle: "Weave two opposing creases to channel the beam across the fold",
                maxFolds: 3,
                presetEchoes: [],
                emitters: [
                    { nx: 0.50, ny: 0.16, angle: Math.PI * 0.62 }
                ],
                seeds: [
                    { nx: 0.50, ny: 0.84, requireLight: true, requireOrb: true }
                ]
            },
            {
                name: "III. The Twin Moons",
                subtitle: "Use the golden Temporal Echo fold already hovering on the sheet!",
                maxFolds: 2,
                presetEchoes: [
                    { x1: 0.52, y1: 0.22, x2: 0.82, y2: 0.52 }
                ],
                emitters: [
                    { nx: 0.20, ny: 0.36, angle: 0.0 }
                ],
                seeds: [
                    { nx: 0.34, ny: 0.78, requireLight: true, requireOrb: true }
                ]
            },
            {
                name: "IV. The Möbius Koi",
                subtitle: "Layer your crease across time to awaken both sleeping Star-Seeds",
                maxFolds: 3,
                presetEchoes: [
                    { x1: 0.18, y1: 0.58, x2: 0.48, y2: 0.84 }
                ],
                emitters: [
                    { nx: 0.22, ny: 0.22, angle: Math.PI * 0.42 },
                    { nx: 0.78, ny: 0.22, angle: Math.PI * 0.65 }
                ],
                seeds: [
                    { nx: 0.74, ny: 0.72, requireLight: true, requireOrb: false },
                    { nx: 0.28, ny: 0.45, requireLight: false, requireOrb: true }
                ]
            },
            {
                name: "V. The Prism Moth",
                subtitle: "Fold a 4D acoustic mirror hall—toggle Temporal Shadow if beams cross",
                maxFolds: 4,
                presetEchoes: [
                    { x1: 0.48, y1: 0.15, x2: 0.20, y2: 0.48 }
                ],
                emitters: [
                    { nx: 0.80, ny: 0.28, angle: Math.PI * 0.92 }
                ],
                seeds: [
                    { nx: 0.50, ny: 0.52, requireLight: true, requireOrb: true },
                    { nx: 0.76, ny: 0.78, requireLight: true, requireOrb: false }
                ]
            },
            {
                name: "VI. The Infinite Fold",
                subtitle: "Master Echo-Weaver: awaken the Grand Tri-Star Mandala",
                maxFolds: 5,
                presetEchoes: [
                    { x1: 0.25, y1: 0.20, x2: 0.75, y2: 0.20 }
                ],
                emitters: [
                    { nx: 0.18, ny: 0.75, angle: -0.45 },
                    { nx: 0.82, ny: 0.75, angle: -Math.PI + 0.45 }
                ],
                seeds: [
                    { nx: 0.50, ny: 0.36, requireLight: true, requireOrb: true },
                    { nx: 0.26, ny: 0.48, requireLight: true, requireOrb: false },
                    { nx: 0.74, ny: 0.48, requireLight: false, requireOrb: true }
                ]
            }
        ];

        /**
         * ============================================================================
         * 4. CORE GAME STATE & PAPER GEOMETRY
         * ============================================================================
         */
        const canvas = document.getElementById('origamiCanvas');
        const ctx = canvas.getContext('2d');
        const audio = new ChronoAudioEngine();

        let width = window.innerWidth;
        let height = window.innerHeight;
        let dpr = Math.min(window.devicePixelRatio || 1, 2);

        // Washi Paper Sheet Rectangle
        const sheet = { x: 0, y: 0, w: 0, h: 0, pad: 24 };

        // Offscreen procedural Washi grain canvas for tactile realism
        const grainCanvas = document.createElement('canvas');
        grainCanvas.width = 256;
        grainCanvas.height = 256;
        const gCtx = grainCanvas.getContext('2d');
        function generatePaperGrain() {
            gCtx.clearRect(0, 0, 256, 256);
            for (let i = 0; i < 1600; i++) {
                const x = Math.random() * 256;
                const y = Math.random() * 256;
                const len = 3 + Math.random() * 14;
                const ang = Math.random() * Math.PI * 2;
                gCtx.strokeStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(120,140,180,0.03)';
                gCtx.lineWidth = 0.8;
                gCtx.beginPath();
                gCtx.moveTo(x, y);
                gCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
                gCtx.stroke();
            }
        }
        generatePaperGrain();

        const state = {
            mode: 'puzzle', // 'puzzle' | 'zen'
            levelIndex: 0,
            paperTheme: 'washi', // 'washi' | 'vellum' | 'sakura'
            temporalActive: true,
            activeFolds: [],   // Current physical creases [{x1, y1, x2, y2, foldProgress, glow}]
            temporalFolds: [], // Past-self ghost creases [{x1, y1, x2, y2, age}]
            emitters: [],
            seeds: [],
            orbs: [],
            particles: [],
            dragStart: null,
            dragCurrent: null,
            hoveredFold: null,
            beatTimer: 0,
            beatIndex: 0,
            levelSolved: false,
            ambientStars: Array.from({ length: 85 }, () => ({
                x: Math.random(),
                y: Math.random(),
                r: 0.6 + Math.random() * 1.6,
                phase: Math.random() * Math.PI * 2
            }))
        };

        function updateSheetBounds() {
            const topSafe = 86;
            const bottomSafe = 112;
            const availW = width - 32;
            const availH = height - topSafe - bottomSafe;
            const targetW = Math.min(availW, Math.max(320, availH * 1.28));
            const targetH = Math.min(availH, Math.max(280, availW * 0.82));

            const oldSheet = { ...sheet };
            sheet.w = targetW;
            sheet.h = targetH;
            sheet.x = (width - sheet.w) / 2;
            sheet.y = topSafe + (availH - sheet.h) / 2;

            // Rescale existing coordinates smoothly if window resized
            if (oldSheet.w > 0 && oldSheet.h > 0) {
                const mapPt = (x, y) => ({
                    x: sheet.x + ((x - oldSheet.x) / oldSheet.w) * sheet.w,
                    y: sheet.y + ((y - oldSheet.y) / oldSheet.h) * sheet.h
                });
                state.activeFolds.forEach(f => {
                    const p1 = mapPt(f.x1, f.y1);
                    const p2 = mapPt(f.x2, f.y2);
                    f.x1 = p1.x; f.y1 = p1.y; f.x2 = p2.x; f.y2 = p2.y;
                });
                state.temporalFolds.forEach(f => {
                    const p1 = mapPt(f.x1, f.y1);
                    const p2 = mapPt(f.x2, f.y2);
                    f.x1 = p1.x; f.y1 = p1.y; f.x2 = p2.x; f.y2 = p2.y;
                });
                state.emitters.forEach(e => {
                    const p = mapPt(e.x, e.y);
                    e.x = p.x; e.y = p.y;
                });
                state.seeds.forEach(s => {
                    const p = mapPt(s.x, s.y);
                    s.x = p.x; s.y = p.y;
                });
            }
        }

        function resizeCanvas() {
            width = window.innerWidth;
            height = window.innerHeight;
            dpr = Math.min(window.devicePixelRatio || 1, 2);
            canvas.width = width * dpr;
            canvas.height = height * dpr;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            updateSheetBounds();
        }
        window.addEventListener('resize', resizeCanvas);
        resizeCanvas();

        /**
         * ============================================================================
         * 5. LEVEL & SANDBOX INITIALIZATION
         * ============================================================================
         */
        function normToSheet(nx, ny) {
            return {
                x: sheet.x + nx * sheet.w,
                y: sheet.y + ny * sheet.h
            };
        }

        function loadConstellation(idx) {
            state.levelIndex = (idx + CONSTELLATIONS.length) % CONSTELLATIONS.length;
            const lvl = CONSTELLATIONS[state.levelIndex];

            state.activeFolds = [];
            state.temporalFolds = [];
            state.orbs = [];
            state.particles = [];
            state.levelSolved = false;
            state.temporalActive = true;
            updateTemporalUI();

            lvl.presetEchoes.forEach(pe => {
                const p1 = normToSheet(pe.x1, pe.y1);
                const p2 = normToSheet(pe.x2, pe.y2);
                state.temporalFolds.push({
                    x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y,
                    isPreset: true
                });
            });

            state.emitters = lvl.emitters.map(em => {
                const p = normToSheet(em.nx, em.ny);
                return { x: p.x, y: p.y, angle: em.angle, spawnTimer: 0 };
            });

            state.seeds = lvl.seeds.map(sd => {
                const p = normToSheet(sd.nx, sd.ny);
                return {
                    x: p.x,
                    y: p.y,
                    requireLight: sd.requireLight,
                    requireOrb: sd.requireOrb,
                    lightCharge: 0,
                    orbCharge: 0,
                    bloomed: false,
                    bloomProgress: 0,
                    petalAngle: Math.random() * Math.PI
                };
            });

            document.getElementById('levelTitle').textContent = lvl.name;
            document.getElementById('levelSubtitle').textContent = lvl.subtitle;
            hideBanner();
            updateFoldCounter();
        }

        function initZenSandbox() {
            state.activeFolds = [];
            state.temporalFolds = [];
            state.orbs = [];
            state.particles = [];
            state.levelSolved = false;
            state.temporalActive = true;
            updateTemporalUI();

            const e1 = normToSheet(0.24, 0.30);
            const e2 = normToSheet(0.76, 0.70);
            state.emitters = [
                { x: e1.x, y: e1.y, angle: 0.42, spawnTimer: 0 },
                { x: e2.x, y: e2.y, angle: -Math.PI + 0.42, spawnTimer: 1.0 }
            ];

            const s1 = normToSheet(0.50, 0.50);
            state.seeds = [
                {
                    x: s1.x, y: s1.y,
                    requireLight: true, requireOrb: true,
                    lightCharge: 0, orbCharge: 0,
                    bloomed: false, bloomProgress: 0, petalAngle: 0
                }
            ];
            hideBanner();
        }

        function updateFoldCounter() {
            if (state.mode !== 'puzzle') return;
            const lvl = CONSTELLATIONS[state.levelIndex];
            const el = document.getElementById('foldCounter');
            el.textContent = `Folds: ${state.activeFolds.length} / ${lvl.maxFolds}`;
            if (state.activeFolds.length >= lvl.maxFolds) {
                el.classList.add('text-amber-300');
            } else {
                el.classList.remove('text-amber-300');
            }
        }

        function showBanner(text, showNext = false) {
            const banner = document.getElementById('statusBanner');
            document.getElementById('statusBannerText').textContent = text;
            const nextBtn = document.getElementById('bannerNextBtn');
            if (showNext && state.mode === 'puzzle') {
                nextBtn.classList.remove('hidden');
            } else {
                nextBtn.classList.add('hidden');
            }
            banner.classList.remove('opacity-0', '-translate-y-2');
            banner.classList.add('opacity-100', 'translate-y-0');
        }

        function hideBanner() {
            const banner = document.getElementById('statusBanner');
            banner.classList.remove('opacity-100', 'translate-y-0');
            banner.classList.add('opacity-0', '-translate-y-2');
        }

        /**
         * ============================================================================
         * 6. ACOUSTIC-QUANTUM LIGHT BEAM & MELODIC ORB SIMULATION
         * ============================================================================
         */
        function getAllReflectiveCreases() {
            const list = state.activeFolds.map(f => ({ ...f, isTemporal: false }));
            if (state.temporalActive) {
                state.temporalFolds.forEach(tf => list.push({ ...tf, isTemporal: true }));
            }
            return list;
        }

        function tracePrismLightBeams() {
            const creases = getAllReflectiveCreases();
            const beamPaths = [];

            // Reset instantaneous light illumination on seeds
            state.seeds.forEach(s => { s.litThisFrame = false; });

            state.emitters.forEach(emitter => {
                let currX = emitter.x;
                let currY = emitter.y;
                let dx = Math.cos(emitter.angle);
                let dy = Math.sin(emitter.angle);
                const maxBounces = 9;

                for (let b = 0; b < maxBounces; b++) {
                    const farX = currX + dx * 2200;
                    const farY = currY + dy * 2200;

                    let closestHit = null;
                    let hitCrease = null;

                    // 1. Check intersections with active & temporal origami creases
                    for (const crease of creases) {
                        const hit = lineSegmentIntersection(
                            { x: currX, y: currY },
                            { x: farX, y: farY },
                            { x: crease.x1, y: crease.y1 },
                            { x: crease.x2, y: crease.y2 }
                        );
                        if (hit && (!closestHit || hit.t < closestHit.t)) {
                            closestHit = hit;
                            hitCrease = crease;
                        }
                    }

                    // 2. Check intersection with Washi sheet boundaries
                    const borders = [
                        { x1: sheet.x, y1: sheet.y, x2: sheet.x + sheet.w, y2: sheet.y },
                        { x1: sheet.x + sheet.w, y1: sheet.y, x2: sheet.x + sheet.w, y2: sheet.y + sheet.h },
                        { x1: sheet.x + sheet.w, y1: sheet.y + sheet.h, x2: sheet.x, y2: sheet.y + sheet.h },
                        { x1: sheet.x, y1: sheet.y + sheet.h, x2: sheet.x, y2: sheet.y }
                    ];
                    let hitBorder = null;
                    for (const border of borders) {
                        const hit = lineSegmentIntersection(
                            { x: currX, y: currY },
                            { x: farX, y: farY },
                            { x: border.x1, y: border.y1 },
                            { x: border.x2, y: border.y2 }
                        );
                        if (hit && (!closestHit || hit.t < closestHit.t)) {
                            closestHit = hit;
                            hitCrease = null;
                            hitBorder = border;
                        }
                    }

                    const endX = closestHit ? closestHit.x : farX;
                    const endY = closestHit ? closestHit.y : farY;

                    beamPaths.push({
                        x1: currX,
                        y1: currY,
                        x2: endX,
                        y2: endY,
                        bounce: b,
                        isTemporalBounce: hitCrease ? hitCrease.isTemporal : false
                    });

                    // Check if this light segment passes through any Star-Seed
                    state.seeds.forEach(seed => {
                        if (distToSegment({ x: seed.x, y: seed.y }, { x: currX, y: currY }, { x: endX, y: endY }) < 22) {
                            seed.litThisFrame = true;
                        }
                    });

                    if (hitCrease) {
                        const refl = reflectVector(dx, dy, hitCrease.x1, hitCrease.y1, hitCrease.x2, hitCrease.y2);
                        currX = endX + refl.dx * 0.8;
                        currY = endY + refl.dy * 0.8;
                        dx = refl.dx;
                        dy = refl.dy;
                    } else {
                        break;
                    }
                }
            });

            return beamPaths;
        }

        function updateOrbsAndSeeds(dt) {
            const creases = getAllReflectiveCreases();

            // Emit rhythmic Melodic Echo Orbs from emitters
            state.emitters.forEach(em => {
                em.spawnTimer += dt;
                if (em.spawnTimer >= 1.95) {
                    em.spawnTimer = 0;
                    const speed = 165;
                    state.orbs.push({
                        x: em.x,
                        y: em.y,
                        vx: Math.cos(em.angle) * speed,
                        vy: Math.sin(em.angle) * speed,
                        life: 9.5,
                        trail: [],
                        bounces: 0,
                        hue: 45
                    });
                }
            });

            // Move & bounce Echo Orbs
            for (let i = state.orbs.length - 1; i >= 0; i--) {
                const orb = state.orbs[i];
                orb.life -= dt;
                if (orb.life <= 0) {
                    state.orbs.splice(i, 1);
                    continue;
                }

                orb.trail.push({ x: orb.x, y: orb.y });
                if (orb.trail.length > 14) orb.trail.shift();

                const nextX = orb.x + orb.vx * dt;
                const nextY = orb.y + orb.vy * dt;

                // Check crease collision
                let bounced = false;
                for (const crease of creases) {
                    const hit = lineSegmentIntersection(
                        { x: orb.x, y: orb.y },
                        { x: nextX, y: nextY },
                        { x: crease.x1, y: crease.y1 },
                        { x: crease.x2, y: crease.y2 }
                    );
                    if (hit) {
                        const refl = reflectVector(orb.vx, orb.vy, crease.x1, crease.y1, crease.x2, crease.y2);
                        orb.vx = refl.dx;
                        orb.vy = refl.dy;
                        orb.x = hit.x + refl.dx * 0.015;
                        orb.y = hit.y + refl.dy * 0.015;
                        orb.bounces++;
                        orb.hue = crease.isTemporal ? 44 : 182;
                        bounced = true;

                        const angle = Math.atan2(crease.y2 - crease.y1, crease.x2 - crease.x1);
                        audio.playOrbBounce(angle, crease.isTemporal);
                        spawnSparkles(hit.x, hit.y, crease.isTemporal ? '#f6d365' : '#64dfdf', 6);
                        break;
                    }
                }

                if (!bounced) {
                    orb.x = nextX;
                    orb.y = nextY;

                    // Soft bounce off sheet borders
                    if (orb.x <= sheet.x + 6 || orb.x >= sheet.x + sheet.w - 6) {
                        orb.vx *= -1;
                        orb.x = Math.max(sheet.x + 7, Math.min(sheet.x + sheet.w - 7, orb.x));
                    }
                    if (orb.y <= sheet.y + 6 || orb.y >= sheet.y + sheet.h - 6) {
                        orb.vy *= -1;
                        orb.y = Math.max(sheet.y + 7, Math.min(sheet.y + sheet.h - 7, orb.y));
                    }
                }

                // Check if orb passes through a Star-Seed
                state.seeds.forEach(seed => {
                    if (Math.hypot(orb.x - seed.x, orb.y - seed.y) < 24) {
                        seed.orbCharge = Math.min(1, seed.orbCharge + 0.55);
                        orb.life = 0;
                        spawnSparkles(seed.x, seed.y, '#ff8fa3', 10);
                        audio.playOrbBounce(0.8, true);
                    }
                });
            }

            // Update Star-Seed charging & Fractal Origami Flower blooming
            let allBloomed = state.seeds.length > 0;
            state.seeds.forEach(seed => {
                if (seed.litThisFrame) {
                    seed.lightCharge = Math.min(1, seed.lightCharge + dt * 1.15);
                } else if (!seed.bloomed) {
                    seed.lightCharge = Math.max(0, seed.lightCharge - dt * 0.35);
                }

                if (!seed.bloomed) {
                    seed.orbCharge = Math.max(0, seed.orbCharge - dt * 0.14);
                }

                const lightReady = !seed.requireLight || seed.lightCharge >= 0.85;
                const orbReady = !seed.requireOrb || seed.orbCharge >= 0.5;

                if (lightReady && orbReady && !seed.bloomed) {
                    seed.bloomed = true;
                    audio.playBlossomChord();
                    spawnSparkles(seed.x, seed.y, '#f6d365', 22);
                }

                if (seed.bloomed) {
                    seed.bloomProgress = Math.min(1, seed.bloomProgress + dt * 1.4);
                    seed.petalAngle += dt * 0.25;
                } else {
                    allBloomed = false;
                }
            });

            if (allBloomed && !state.levelSolved && state.mode === 'puzzle') {
                state.levelSolved = true;
                const lvl = CONSTELLATIONS[state.levelIndex];
                showBanner(`🌸 ${lvl.name} Awakened!`, true);
            }
        }

        function spawnSparkles(x, y, color, count = 8) {
            for (let i = 0; i < count; i++) {
                const ang = Math.random() * Math.PI * 2;
                const spd = 25 + Math.random() * 85;
                state.particles.push({
                    x,
                    y,
                    vx: Math.cos(ang) * spd,
                    vy: Math.sin(ang) * spd,
                    size: 2 + Math.random() * 2.5,
                    alpha: 1,
                    color
                });
            }
        }

        /**
         * ============================================================================
         * 7. 2.5D WASHI PAPER SHADER & FRACTAL ORIGAMI RENDERING
         * ============================================================================
         */
        function getPaperPalette() {
            if (state.paperTheme === 'vellum') {
                return {
                    base1: '#12182b',
                    base2: '#0d1220',
                    border: 'rgba(100, 223, 223, 0.35)',
                    shadow: 'rgba(0, 0, 0, 0.55)',
                    highlight: 'rgba(100, 223, 223, 0.45)'
                };
            } else if (state.paperTheme === 'sakura') {
                return {
                    base1: '#261724',
                    base2: '#1a101b',
                    border: 'rgba(255, 143, 163, 0.38)',
                    shadow: 'rgba(10, 4, 12, 0.55)',
                    highlight: 'rgba(255, 182, 193, 0.48)'
                };
            }
            // Default Washi Silk (Warm Cosmic Ivory-Slate)
            return {
                base1: '#1b2030',
                base2: '#131724',
                border: 'rgba(246, 211, 101, 0.32)',
                shadow: 'rgba(5, 7, 14, 0.6)',
                highlight: 'rgba(255, 248, 225, 0.45)'
            };
        }

        function drawCosmicVoid(ctx, time) {
            const bgGrad = ctx.createRadialGradient(width / 2, height / 2, 40, width / 2, height / 2, Math.max(width, height) * 0.75);
            bgGrad.addColorStop(0, '#101526');
            bgGrad.addColorStop(1, '#06080f');
            ctx.fillStyle = bgGrad;
            ctx.fillRect(0, 0, width, height);

            // Twinkling bioluminescent void dust
            state.ambientStars.forEach(s => {
                const alpha = 0.2 + 0.55 * Math.sin(time * 1.8 + s.phase);
                ctx.fillStyle = `rgba(210, 235, 255, ${alpha})`;
                ctx.beginPath();
                ctx.arc(s.x * width, s.y * height, s.r, 0, Math.PI * 2);
                ctx.fill();
            });
        }

        function drawWashiSheet(ctx) {
            const pal = getPaperPalette();
            ctx.save();

            // Deep drop shadow under floating origami sheet
            ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
            ctx.shadowBlur = 38;
            ctx.shadowOffsetY = 14;

            const sheetGrad = ctx.createLinearGradient(sheet.x, sheet.y, sheet.x + sheet.w, sheet.y + sheet.h);
            sheetGrad.addColorStop(0, pal.base1);
            sheetGrad.addColorStop(1, pal.base2);

            ctx.fillStyle = sheetGrad;
            ctx.beginPath();
            ctx.roundRect(sheet.x, sheet.y, sheet.w, sheet.h, 18);
            ctx.fill();

            ctx.shadowColor = 'transparent';
            ctx.shadowBlur = 0;
            ctx.shadowOffsetY = 0;

            // Clip to sheet interior for 2.5D fold shading & fiber grain
            ctx.clip();

            // Subtle Washi fiber texture
            const pat = ctx.createPattern(grainCanvas, 'repeat');
            if (pat) {
                ctx.fillStyle = pat;
                ctx.fillRect(sheet.x, sheet.y, sheet.w, sheet.h);
            }

            // Subtle geometric sacred origami watermark grid
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(sheet.x, sheet.y);
            ctx.lineTo(sheet.x + sheet.w, sheet.y + sheet.h);
            ctx.moveTo(sheet.x + sheet.w, sheet.y);
            ctx.lineTo(sheet.x, sheet.y + sheet.h);
            ctx.moveTo(sheet.x + sheet.w / 2, sheet.y);
            ctx.lineTo(sheet.x + sheet.w / 2, sheet.y + sheet.h);
            ctx.moveTo(sheet.x, sheet.y + sheet.h / 2);
            ctx.lineTo(sheet.x + sheet.w, sheet.y + sheet.h / 2);
            ctx.stroke();

            // Render 2.5D simulated facet shadows & specular highlights along each active fold
            state.activeFolds.forEach(fold => {
                const dx = fold.x2 - fold.x1;
                const dy = fold.y2 - fold.y1;
                const len = Math.hypot(dx, dy) || 1;
                const nx = -dy / len;
                const ny = dx / len;

                // Soft directional shadow cast onto one side of the folded paper plane
                const shadowGrad = ctx.createLinearGradient(
                    fold.x1, fold.y1,
                    fold.x1 + nx * 65, fold.y1 + ny * 65
                );
                shadowGrad.addColorStop(0, pal.shadow);
                shadowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');

                ctx.fillStyle = shadowGrad;
                ctx.beginPath();
                ctx.moveTo(fold.x1, fold.y1);
                ctx.lineTo(fold.x2, fold.y2);
                ctx.lineTo(fold.x2 + nx * 65, fold.y2 + ny * 65);
                ctx.lineTo(fold.x1 + nx * 65, fold.y1 + ny * 65);
                ctx.closePath();
                ctx.fill();

                // Specular highlight on the raised ridge side
                const lightGrad = ctx.createLinearGradient(
                    fold.x1, fold.y1,
                    fold.x1 - nx * 42, fold.y1 - ny * 42
                );
                lightGrad.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
                lightGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');

                ctx.fillStyle = lightGrad;
                ctx.beginPath();
                ctx.moveTo(fold.x1, fold.y1);
                ctx.lineTo(fold.x2, fold.y2);
                ctx.lineTo(fold.x2 - nx * 42, fold.y2 - ny * 42);
                ctx.lineTo(fold.x1 - nx * 42, fold.y1 - ny * 42);
                ctx.closePath();
                ctx.fill();
            });

            ctx.restore();

            // Outer gold/cyan Washi border
            ctx.strokeStyle = pal.border;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.roundRect(sheet.x, sheet.y, sheet.w, sheet.h, 18);
            ctx.stroke();
        }

        function drawCreases(ctx, time) {
            // 1. Draw Temporal Shadow Echo Folds (Past-Self Ghost Layer)
            if (state.temporalActive) {
                state.temporalFolds.forEach(tf => {
                    const pulse = 0.45 + 0.25 * Math.sin(time * 3);
                    ctx.save();
                    ctx.setLineDash([8, 6]);
                    ctx.lineDashOffset = -time * 18;
                    ctx.strokeStyle = `rgba(246, 211, 101, ${pulse})`;
                    ctx.lineWidth = 2.5;
                    ctx.shadowColor = '#f6d365';
                    ctx.shadowBlur = 12;
                    ctx.beginPath();
                    ctx.moveTo(tf.x1, tf.y1);
                    ctx.lineTo(tf.x2, tf.y2);
                    ctx.stroke();

                    // Endpoint anchor diamonds
                    ctx.setLineDash([]);
                    ctx.fillStyle = '#f6d365';
                    [ { x: tf.x1, y: tf.y1 }, { x: tf.x2, y: tf.y2 } ].forEach(pt => {
                        ctx.beginPath();
                        ctx.arc(pt.x, pt.y, 3.5, 0, Math.PI * 2);
                        ctx.fill();
                    });
                    ctx.restore();
                });
            }

            // 2. Draw Active Physical Origami Creases
            state.activeFolds.forEach(f => {
                const isHovered = state.hoveredFold === f;
                ctx.save();
                ctx.strokeStyle = isHovered ? '#ff8fa3' : '#64dfdf';
                ctx.lineWidth = isHovered ? 4 : 3;
                ctx.shadowColor = isHovered ? '#ff8fa3' : '#64dfdf';
                ctx.shadowBlur = isHovered ? 16 : 10;

                ctx.beginPath();
                ctx.moveTo(f.x1, f.y1);
                ctx.lineTo(f.x2, f.y2);
                ctx.stroke();

                // Crisp white inner mountain-fold ridge line
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(f.x1, f.y1);
                ctx.lineTo(f.x2, f.y2);
                ctx.stroke();

                // Crease nodes
                ctx.fillStyle = isHovered ? '#ff8fa3' : '#e0fbfc';
                [ { x: f.x1, y: f.y1 }, { x: f.x2, y: f.y2 } ].forEach(pt => {
                    ctx.beginPath();
                    ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
                    ctx.fill();
                });
                ctx.restore();
            });

            // 3. Draw Active Drag Preview Line
            if (state.dragStart && state.dragCurrent) {
                ctx.save();
                ctx.setLineDash([6, 6]);
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(state.dragStart.x, state.dragStart.y);
                ctx.lineTo(state.dragCurrent.x, state.dragCurrent.y);
                ctx.stroke();
                ctx.restore();
            }
        }

        function drawLightBeams(ctx, beamPaths) {
            beamPaths.forEach(seg => {
                ctx.save();
                const grad = ctx.createLinearGradient(seg.x1, seg.y1, seg.x2, seg.y2);
                if (seg.isTemporalBounce) {
                    grad.addColorStop(0, 'rgba(246, 211, 101, 0.85)');
                    grad.addColorStop(1, 'rgba(255, 143, 163, 0.75)');
                } else {
                    grad.addColorStop(0, 'rgba(100, 223, 223, 0.85)');
                    grad.addColorStop(1, 'rgba(246, 211, 101, 0.75)');
                }

                // Outer bioluminescent bloom
                ctx.strokeStyle = grad;
                ctx.lineWidth = 8;
                ctx.lineCap = 'round';
                ctx.globalAlpha = 0.28;
                ctx.beginPath();
                ctx.moveTo(seg.x1, seg.y1);
                ctx.lineTo(seg.x2, seg.y2);
                ctx.stroke();

                // Core laser thread
                ctx.globalAlpha = 0.92;
                ctx.lineWidth = 2.2;
                ctx.strokeStyle = '#ffffff';
                ctx.beginPath();
                ctx.moveTo(seg.x1, seg.y1);
                ctx.lineTo(seg.x2, seg.y2);
                ctx.stroke();

                ctx.restore();
            });
        }

        function drawEmittersAndSeeds(ctx, time) {
            // Draw Light & Acoustic Emitters
            state.emitters.forEach(em => {
                ctx.save();
                ctx.translate(em.x, em.y);
                ctx.rotate(em.angle);

                // Glowing diamond prism emitter
                ctx.fillStyle = '#64dfdf';
                ctx.shadowColor = '#64dfdf';
                ctx.shadowBlur = 16;
                ctx.beginPath();
                ctx.moveTo(14, 0);
                ctx.lineTo(0, 9);
                ctx.lineTo(-10, 0);
                ctx.lineTo(0, -9);
                ctx.closePath();
                ctx.fill();

                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            });

            // Draw Star-Seeds & Procedural Fractal Origami Flowers
            state.seeds.forEach(seed => {
                ctx.save();
                ctx.translate(seed.x, seed.y);

                if (!seed.bloomed) {
                    // Sleeping Star-Seed rings showing required inputs
                    const pulse = 1 + 0.08 * Math.sin(time * 4);
                    ctx.scale(pulse, pulse);

                    // Outer ring: Light requirement (Cyan)
                    if (seed.requireLight) {
                        ctx.strokeStyle = 'rgba(100, 223, 223, 0.25)';
                        ctx.lineWidth = 3;
                        ctx.beginPath();
                        ctx.arc(0, 0, 18, 0, Math.PI * 2);
                        ctx.stroke();

                        if (seed.lightCharge > 0) {
                            ctx.strokeStyle = '#64dfdf';
                            ctx.beginPath();
                            ctx.arc(0, 0, 18, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * seed.lightCharge);
                            ctx.stroke();
                        }
                    }

                    // Inner ring: Melodic Orb requirement (Pink/Gold)
                    if (seed.requireOrb) {
                        ctx.strokeStyle = 'rgba(255, 143, 163, 0.28)';
                        ctx.lineWidth = 3;
                        ctx.beginPath();
                        ctx.arc(0, 0, 12, 0, Math.PI * 2);
                        ctx.stroke();

                        if (seed.orbCharge > 0) {
                            ctx.strokeStyle = '#ff8fa3';
                            ctx.beginPath();
                            ctx.arc(0, 0, 12, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * seed.orbCharge);
                            ctx.stroke();
                        }
                    }

                    // Core seed star
                    ctx.fillStyle = '#f6d365';
                    ctx.beginPath();
                    ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
                    ctx.fill();
                } else {
                    // Blooming Procedural Fractal Origami Flower!
                    const p = seed.bloomProgress;
                    ctx.rotate(seed.petalAngle);

                    const layers = [
                        { petals: 8, radius: 38 * p, color1: 'rgba(100, 223, 223, 0.55)', color2: 'rgba(246, 211, 101, 0.2)' },
                        { petals: 8, radius: 26 * p, color1: 'rgba(255, 143, 163, 0.78)', color2: 'rgba(255, 240, 245, 0.35)' },
                        { petals: 4, radius: 15 * p, color1: 'rgba(246, 211, 101, 0.92)', color2: '#ffffff' }
                    ];

                    layers.forEach((layer, lIdx) => {
                        ctx.save();
                        ctx.rotate(lIdx * (Math.PI / 8));
                        for (let i = 0; i < layer.petals; i++) {
                            ctx.rotate((Math.PI * 2) / layer.petals);
                            // Crisp folded geometric origami diamond petal
                            ctx.fillStyle = layer.color1;
                            ctx.beginPath();
                            ctx.moveTo(0, 0);
                            ctx.lineTo(layer.radius * 0.32, -layer.radius * 0.55);
                            ctx.lineTo(0, -layer.radius);
                            ctx.closePath();
                            ctx.fill();

                            ctx.fillStyle = layer.color2;
                            ctx.beginPath();
                            ctx.moveTo(0, 0);
                            ctx.lineTo(-layer.radius * 0.32, -layer.radius * 0.55);
                            ctx.lineTo(0, -layer.radius);
                            ctx.closePath();
                            ctx.fill();
                        }
                        ctx.restore();
                    });

                    // Luminous heart of the origami flower
                    ctx.fillStyle = '#ffffff';
                    ctx.shadowColor = '#f6d365';
                    ctx.shadowBlur = 18;
                    ctx.beginPath();
                    ctx.arc(0, 0, 5 * p, 0, Math.PI * 2);
                    ctx.fill();
                }

                ctx.restore();
            });
        }

        function drawOrbsAndParticles(ctx, dt) {
            // Melodic Echo Orbs
            state.orbs.forEach(orb => {
                // Trail
                for (let i = 0; i < orb.trail.length; i++) {
                    const pt = orb.trail[i];
                    const ratio = i / orb.trail.length;
                    ctx.fillStyle = `hsla(${orb.hue}, 90%, 72%, ${ratio * 0.45})`;
                    ctx.beginPath();
                    ctx.arc(pt.x, pt.y, 4 * ratio, 0, Math.PI * 2);
                    ctx.fill();
                }

                // Glowing orb droplet
                ctx.save();
                ctx.fillStyle = '#ffffff';
                ctx.shadowColor = `hsl(${orb.hue}, 95%, 68%)`;
                ctx.shadowBlur = 14;
                ctx.beginPath();
                ctx.arc(orb.x, orb.y, 4.5, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            });

            // Sparkle particles
            for (let i = state.particles.length - 1; i >= 0; i--) {
                const pt = state.particles[i];
                pt.x += pt.vx * dt;
                pt.y += pt.vy * dt;
                pt.alpha -= dt * 1.4;
                if (pt.alpha <= 0) {
                    state.particles.splice(i, 1);
                    continue;
                }
                ctx.save();
                ctx.globalAlpha = pt.alpha;
                ctx.fillStyle = pt.color;
                ctx.beginPath();
                ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }
        }

        /**
         * ============================================================================
         * 8. INTERACTION & TEMPORAL FOLDING CONTROLS
         * ============================================================================
         */
        function clampToSheet(x, y) {
            return {
                x: Math.max(sheet.x + 8, Math.min(sheet.x + sheet.w - 8, x)),
                y: Math.max(sheet.y + 8, Math.min(sheet.y + sheet.h - 8, y))
            };
        }

        function isInsideSheet(x, y) {
            return x >= sheet.x && x <= sheet.x + sheet.w && y >= sheet.y && y <= sheet.y + sheet.h;
        }

        function handlePointerDown(x, y) {
            audio.init();
            if (!isInsideSheet(x, y)) return;

            // Check if user clicked an existing active crease to UNFOLD it
            for (let i = state.activeFolds.length - 1; i >= 0; i--) {
                const f = state.activeFolds[i];
                if (distToSegment({ x, y }, { x: f.x1, y: f.y1 }, { x: f.x2, y: f.y2 }) < 14) {
                    state.activeFolds.splice(i, 1);
                    audio.playPaperFold(true);
                    spawnSparkles((f.x1 + f.x2) / 2, (f.y1 + f.y2) / 2, '#ff8fa3', 10);
                    updateFoldCounter();
                    return;
                }
            }

            state.dragStart = clampToSheet(x, y);
            state.dragCurrent = { ...state.dragStart };
        }

        function handlePointerMove(x, y) {
            if (state.dragStart) {
                state.dragCurrent = clampToSheet(x, y);
                return;
            }

            // Highlight crease on hover for intuitive unfolding
            state.hoveredFold = null;
            for (const f of state.activeFolds) {
                if (distToSegment({ x, y }, { x: f.x1, y: f.y1 }, { x: f.x2, y: f.y2 }) < 14) {
                    state.hoveredFold = f;
                    break;
                }
            }
            canvas.style.cursor = state.hoveredFold ? 'pointer' : 'crosshair';
        }

        function handlePointerUp() {
            if (!state.dragStart || !state.dragCurrent) return;

            const dist = Math.hypot(state.dragCurrent.x - state.dragStart.x, state.dragCurrent.y - state.dragStart.y);
            if (dist > 26) {
                if (state.mode === 'puzzle') {
                    const lvl = CONSTELLATIONS[state.levelIndex];
                    if (state.activeFolds.length >= lvl.maxFolds) {
                        // Archive oldest active fold into Temporal Shadow memory!
                        const archived = state.activeFolds.shift();
                        state.temporalFolds.push({
                            x1: archived.x1, y1: archived.y1, x2: archived.x2, y2: archived.y2
                        });
                        if (state.temporalFolds.length > 4) state.temporalFolds.shift();
                    }
                }

                const newFold = {
                    x1: state.dragStart.x,
                    y1: state.dragStart.y,
                    x2: state.dragCurrent.x,
                    y2: state.dragCurrent.y
                };
                state.activeFolds.push(newFold);
                audio.playPaperFold(false);
                spawnSparkles((newFold.x1 + newFold.x2) / 2, (newFold.y1 + newFold.y2) / 2, '#64dfdf', 12);
                updateFoldCounter();
            }

            state.dragStart = null;
            state.dragCurrent = null;
        }

        canvas.addEventListener('mousedown', e => handlePointerDown(e.clientX, e.clientY));
        window.addEventListener('mousemove', e => handlePointerMove(e.clientX, e.clientY));
        window.addEventListener('mouseup', handlePointerUp);

        canvas.addEventListener('touchstart', e => {
            if (e.touches.length > 0) {
                handlePointerDown(e.touches[0].clientX, e.touches[0].clientY);
            }
        }, { passive: true });

        canvas.addEventListener('touchmove', e => {
            if (e.touches.length > 0) {
                handlePointerMove(e.touches[0].clientX, e.touches[0].clientY);
            }
        }, { passive: true });

        window.addEventListener('touchend', handlePointerUp);

        // UI Button Bindings
        function updateTemporalUI() {
            const btn = document.getElementById('temporalBtn');
            const txt = document.getElementById('temporalStateText');
            const lbl = document.getElementById('temporalLabel');
            if (state.temporalActive) {
                btn.classList.add('temporal-active');
                txt.textContent = 'ON';
                lbl.textContent = 'Echoes Active';
            } else {
                btn.classList.remove('temporal-active');
                txt.textContent = 'OFF';
                lbl.textContent = 'Echoes Muted';
            }
        }

        document.getElementById('temporalBtn').addEventListener('click', () => {
            state.temporalActive = !state.temporalActive;
            audio.playPaperFold(!state.temporalActive);
            updateTemporalUI();
        });

        document.getElementById('unfoldBtn').addEventListener('click', () => {
            if (state.activeFolds.length > 0) {
                const popped = state.activeFolds.pop();
                audio.playPaperFold(true);
                spawnSparkles((popped.x1 + popped.x2) / 2, (popped.y1 + popped.y2) / 2, '#ff8fa3', 10);
                updateFoldCounter();
            }
        });

        document.getElementById('smoothBtn').addEventListener('click', () => {
            if (state.activeFolds.length > 0) {
                state.activeFolds.forEach(f => {
                    state.temporalFolds.push({ x1: f.x1, y1: f.y1, x2: f.x2, y2: f.y2 });
                });
                while (state.temporalFolds.length > 5) state.temporalFolds.shift();
                state.activeFolds = [];
                state.temporalActive = true;
                updateTemporalUI();
                updateFoldCounter();
                audio.playPaperFold(true);
                showBanner('⏳ Folds woven into Temporal Shadow memory');
                setTimeout(hideBanner, 2400);
            }
        });

        document.getElementById('resetBtn').addEventListener('click', () => {
            audio.playPaperFold(true);
            if (state.mode === 'puzzle') {
                loadConstellation(state.levelIndex);
            } else {
                initZenSandbox();
            }
        });

        // Mode Switching
        document.getElementById('modePuzzleBtn').addEventListener('click', () => {
            state.mode = 'puzzle';
            document.getElementById('modePuzzleBtn').classList.add('active-tab');
            document.getElementById('modeZenBtn').classList.remove('active-tab');
            document.getElementById('puzzleHudBar').classList.remove('hidden');
            document.getElementById('zenHudBar').classList.add('hidden');
            loadConstellation(state.levelIndex);
        });

        document.getElementById('modeZenBtn').addEventListener('click', () => {
            state.mode = 'zen';
            document.getElementById('modeZenBtn').classList.add('active-tab');
            document.getElementById('modePuzzleBtn').classList.remove('active-tab');
            document.getElementById('zenHudBar').classList.remove('hidden');
            document.getElementById('puzzleHudBar').classList.add('hidden');
            initZenSandbox();
        });

        // Constellation Navigation
        document.getElementById('prevLevelBtn').addEventListener('click', () => loadConstellation(state.levelIndex - 1));
        document.getElementById('nextLevelBtn').addEventListener('click', () => loadConstellation(state.levelIndex + 1));
        document.getElementById('bannerNextBtn').addEventListener('click', () => loadConstellation(state.levelIndex + 1));

        // Zen Sandbox Controls
        document.getElementById('scaleSelect').addEventListener('change', e => {
            audio.currentScale = e.target.value;
            audio.playBlossomChord();
        });

        document.getElementById('paperSelect').addEventListener('change', e => {
            state.paperTheme = e.target.value;
            audio.playPaperFold(false);
        });

        document.getElementById('addSeedBtn').addEventListener('click', () => {
            if (state.seeds.length >= 6) state.seeds.shift();
            const pos = normToSheet(0.25 + Math.random() * 0.5, 0.25 + Math.random() * 0.5);
            state.seeds.push({
                x: pos.x,
                y: pos.y,
                requireLight: true,
                requireOrb: false,
                lightCharge: 0,
                orbCharge: 0,
                bloomed: false,
                bloomProgress: 0,
                petalAngle: Math.random() * Math.PI
            });
            audio.playOrbBounce(0.5, false);
        });

        document.getElementById('keepsakeBtn').addEventListener('click', () => {
            const dataUrl = canvas.toDataURL('image/png');
            document.getElementById('keepsakeImg').src = dataUrl;
            document.getElementById('downloadKeepsakeLink').href = dataUrl;
            document.getElementById('keepsakeModal').classList.remove('hidden');
        });

        document.getElementById('closeKeepsakeBtn').addEventListener('click', () => {
            document.getElementById('keepsakeModal').classList.add('hidden');
        });

        // Audio & Guide Modals
        document.getElementById('muteBtn').addEventListener('click', () => {
            const muted = audio.toggleMute();
            document.getElementById('muteBtn').textContent = muted ? '🔇' : '🔊';
        });

        document.getElementById('helpBtn').addEventListener('click', () => {
            document.getElementById('guideModal').classList.remove('hidden');
        });

        document.getElementById('startWeavingBtn').addEventListener('click', () => {
            audio.init();
            document.getElementById('guideModal').classList.add('hidden');
        });

        // Keyboard Shortcuts
        window.addEventListener('keydown', e => {
            if (e.code === 'Space') {
                e.preventDefault();
                document.getElementById('temporalBtn').click();
            } else if (e.key.toLowerCase() === 'z') {
                document.getElementById('unfoldBtn').click();
            }
        });

        /**
         * ============================================================================
         * 9. MAIN 60FPS RENDER & TEMPORAL RHYTHM LOOP
         * ============================================================================
         */
        let lastTime = performance.now();
        const beatDotEls = document.querySelectorAll('.beat-dot');

        function updateBeatClock(dt) {
            state.beatTimer += dt;
            const beatDuration = 0.72;
            if (state.beatTimer >= beatDuration) {
                state.beatTimer -= beatDuration;
                state.beatIndex = (state.beatIndex + 1) % 8;

                beatDotEls.forEach((dot, idx) => {
                    if (idx === state.beatIndex) {
                        dot.classList.remove('bg-white/25');
                        dot.classList.add('bg-amber-300', 'scale-125');
                    } else {
                        dot.classList.add('bg-white/25');
                        dot.classList.remove('bg-amber-300', 'scale-125');
                    }
                });
            }
        }

        function animate(now) {
            const dt = Math.min(0.05, (now - lastTime) / 1000);
            lastTime = now;
            const timeSec = now / 1000;

            updateBeatClock(dt);

            // 1. Background Bioluminescent Void
            drawCosmicVoid(ctx, timeSec);

            // 2. Washi Paper Sheet with 2.5D Fold Shading
            drawWashiSheet(ctx);

            // 3. Ray-trace Prism Light Beams across Active & Temporal Folds
            const beamPaths = tracePrismLightBeams();
            drawLightBeams(ctx, beamPaths);

            // 4. Update & Draw Orbs and Star-Seeds
            updateOrbsAndSeeds(dt);
            drawCreases(ctx, timeSec);
            drawEmittersAndSeeds(ctx, timeSec);
            drawOrbsAndParticles(ctx, dt);

            requestAnimationFrame(animate);
        }

        window.onload = () => {
            loadConstellation(0);
            requestAnimationFrame(animate);
        };
    