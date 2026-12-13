        /**
         * ============================================================================
         * MOCHI'S COZY MEADOW — PROCEDURAL WEB AUDIO ENGINE
         * Zero external assets. Synthesizes soft kalimba plucks, squishy boops,
         * water drops, lantern chimes, warm breathing chords, and cozy rain ambience.
         * ============================================================================
         */
        class CozyAudioEngine {
            constructor() {
                this.ctx = null;
                this.muted = false;
                this.ambientOn = false;
                this.ambientNodes = null;
                // Pentatonic C Major frequencies for always-harmonious melodies
                this.pentatonic = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99];
            }

            init() {
                if (!this.ctx) {
                    const AudioContext = window.AudioContext || window.webkitAudioContext;
                    this.ctx = new AudioContext();
                }
                if (this.ctx.state === 'suspended') {
                    this.ctx.resume();
                }
            }

            toggleMute() {
                this.muted = !this.muted;
                if (this.muted && this.ambientOn) {
                    this.stopAmbient();
                } else if (!this.muted && this.ambientOn) {
                    this.startAmbient();
                }
                return this.muted;
            }

            toggleAmbient() {
                this.init();
                this.ambientOn = !this.ambientOn;
                if (this.ambientOn && !this.muted) {
                    this.startAmbient();
                } else {
                    this.stopAmbient();
                }
                return this.ambientOn;
            }

            startAmbient() {
                if (!this.ctx || this.ambientNodes) return;
                try {
                    // Create gentle pink-ish rain noise buffer
                    const bufferSize = this.ctx.sampleRate * 3;
                    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
                    const data = buffer.getChannelData(0);
                    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
                    for (let i = 0; i < bufferSize; i++) {
                        const white = Math.random() * 2 - 1;
                        b0 = 0.99886 * b0 + white * 0.0555179;
                        b1 = 0.99332 * b1 + white * 0.0750759;
                        b2 = 0.96900 * b2 + white * 0.1538520;
                        b3 = 0.86650 * b3 + white * 0.3104856;
                        b4 = 0.55000 * b4 + white * 0.5329522;
                        b5 = -0.7616 * b5 - white * 0.0168980;
                        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.025;
                        b6 = white * 0.115926;
                    }

                    const noise = this.ctx.createBufferSource();
                    noise.buffer = buffer;
                    noise.loop = true;

                    const filter = this.ctx.createBiquadFilter();
                    filter.type = 'lowpass';
                    filter.frequency.value = 650;

                    const gain = this.ctx.createGain();
                    gain.gain.setValueAtTime(0.001, this.ctx.currentTime);
                    gain.gain.exponentialRampToValueAtTime(0.18, this.ctx.currentTime + 1.5);

                    noise.connect(filter);
                    filter.connect(gain);
                    gain.connect(this.ctx.destination);
                    noise.start();

                    // Gentle random windchime timer
                    const chimeTimer = setInterval(() => {
                        if (!this.muted && this.ambientOn && Math.random() > 0.45) {
                            this.playKalimbaNote(this.pentatonic[Math.floor(Math.random() * this.pentatonic.length)] * 2, 0.03);
                        }
                    }, 3200);

                    this.ambientNodes = { noise, gain, chimeTimer };
                } catch (e) {
                    console.warn('Ambient audio error:', e);
                }
            }

            stopAmbient() {
                if (!this.ambientNodes) return;
                try {
                    clearInterval(this.ambientNodes.chimeTimer);
                    this.ambientNodes.noise.stop();
                    this.ambientNodes.noise.disconnect();
                } catch (e) {}
                this.ambientNodes = null;
            }

            // Cute squishy chirp when petting/squishing Mochi
            playSquish() {
                if (this.muted) return;
                this.init();
                const now = this.ctx.currentTime;
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();

                osc.type = 'sine';
                const baseFreq = 320 + Math.random() * 140;
                osc.frequency.setValueAtTime(baseFreq, now);
                osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.45, now + 0.09);
                osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.15, now + 0.18);

                gain.gain.setValueAtTime(0.001, now);
                gain.gain.linearRampToValueAtTime(0.14, now + 0.03);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

                osc.connect(gain);
                gain.connect(this.ctx.destination);
                osc.start(now);
                osc.stop(now + 0.23);
            }

            // Soft kalimba/marimba pluck for bubbles & stars
            playKalimbaNote(freq = null, volume = 0.14) {
                if (this.muted) return;
                this.init();
                const now = this.ctx.currentTime;
                const noteFreq = freq || this.pentatonic[Math.floor(Math.random() * this.pentatonic.length)];

                const osc = this.ctx.createOscillator();
                const overtone = this.ctx.createOscillator();
                const gain = this.ctx.createGain();

                osc.type = 'sine';
                osc.frequency.setValueAtTime(noteFreq, now);

                overtone.type = 'triangle';
                overtone.frequency.setValueAtTime(noteFreq * 2, now);

                const overGain = this.ctx.createGain();
                overGain.gain.setValueAtTime(0.15, now);
                overGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

                gain.gain.setValueAtTime(0.001, now);
                gain.gain.linearRampToValueAtTime(volume, now + 0.015);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);

                osc.connect(gain);
                overtone.connect(overGain);
                overGain.connect(gain);
                gain.connect(this.ctx.destination);

                osc.start(now);
                overtone.start(now);
                osc.stop(now + 0.68);
                overtone.stop(now + 0.68);
            }

            // Gentle water droplet for Koi Pond
            playWaterDrop() {
                if (this.muted) return;
                this.init();
                const now = this.ctx.currentTime;
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();

                osc.type = 'sine';
                const startFreq = 420 + Math.random() * 220;
                osc.frequency.setValueAtTime(startFreq, now);
                osc.frequency.exponentialRampToValueAtTime(startFreq * 1.75, now + 0.12);

                gain.gain.setValueAtTime(0.001, now);
                gain.gain.linearRampToValueAtTime(0.11, now + 0.015);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

                osc.connect(gain);
                gain.connect(this.ctx.destination);
                osc.start(now);
                osc.stop(now + 0.26);
            }

            // Ascending magical harp arpeggio for releasing a Worry Lantern or unlocking a gift
            playReleaseChime() {
                if (this.muted) return;
                this.init();
                const notes = [261.63, 329.63, 392.00, 523.25, 659.25];
                notes.forEach((n, idx) => {
                    setTimeout(() => this.playKalimbaNote(n, 0.11), idx * 95);
                });
            }

            // Warm soothing pad swell for Guided Breathing
            playBreathChord(phase) {
                if (this.muted) return;
                this.init();
                const now = this.ctx.currentTime;
                const freqs = phase === 'inhale' ? [261.63, 329.63, 392.00] : [220.00, 261.63, 329.63];
                const duration = phase === 'inhale' ? 3.8 : 5.5;

                freqs.forEach(f => {
                    const osc = this.ctx.createOscillator();
                    const gain = this.ctx.createGain();
                    osc.type = 'sine';
                    osc.frequency.setValueAtTime(f, now);

                    gain.gain.setValueAtTime(0.001, now);
                    gain.gain.linearRampToValueAtTime(0.035, now + duration * 0.4);
                    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

                    osc.connect(gain);
                    gain.connect(this.ctx.destination);
                    osc.start(now);
                    osc.stop(now + duration + 0.1);
                });
            }
        }

        /**
         * ============================================================================
         * MAIN GAME STATE & COZY ENTITIES
         * ============================================================================
         */
        const canvas = document.getElementById('meadowCanvas');
        const ctx = canvas.getContext('2d');
        const audio = new CozyAudioEngine();

        let width = window.innerWidth;
        let height = window.innerHeight;
        let dpr = Math.min(window.devicePixelRatio || 1, 2);

        function resizeCanvas() {
            width = window.innerWidth;
            height = window.innerHeight;
            dpr = Math.min(window.devicePixelRatio || 1, 2);
            canvas.width = width * dpr;
            canvas.height = height * dpr;
            ctx.scale(dpr, dpr);
        }
        window.addEventListener('resize', resizeCanvas);
        resizeCanvas();

        // Game Progress & Mood State
        const state = {
            station: 'squish', // 'squish' | 'lanterns' | 'pond' | 'breathe'
            vibes: 0,
            equippedHat: 'none',
            unlockedHats: ['none'],
            pointer: { x: width / 2, y: height / 2, down: false, dragging: false },
            time: 0,
            lastAffirmationTime: 0,
            breathPhase: 'inhale', // 'inhale' | 'hold' | 'exhale'
            breathProgress: 0, // 0 to 1
            breathCycleStart: performance.now(),
            lastBreathPhase: ''
        };

        const UNLOCKS = [
            { id: 'sprout', vibes: 15, emoji: '🌱', name: 'Tiny Sprout' },
            { id: 'flower', vibes: 40, emoji: '🌸', name: 'Sakura Crown' },
            { id: 'star', vibes: 75, emoji: '⭐', name: 'Starlight Clip' },
            { id: 'scarf', vibes: 120, emoji: '🧣', name: 'Cozy Scarf' }
        ];

        const AFFIRMATIONS = [
            "You're safe here. Take all the time you need 🌿",
            "Every small breath brings a little more peace ✨",
            "Mochi is so happy you're taking care of yourself 💕",
            "Let your shoulders drop and your jaw unclench 🌸",
            "You don't have to carry everything all at once 🏮",
            "You are enough, just as you are right now ☁️",
            "Softness is a strength. Be gentle with yourself 🌷"
        ];

        // Particle Pools
        let particles = [];
        let bubbles = [];
        let lanterns = [];
        let stars = [];
        let ripples = [];
        let lotuses = [];
        let kois = [];

        // Initialize background stars for Worry Lanterns
        for (let i = 0; i < 65; i++) {
            stars.push({
                x: Math.random(),
                y: Math.random() * 0.85,
                r: 0.8 + Math.random() * 1.8,
                twinkleOffset: Math.random() * Math.PI * 2,
                isConstellation: false
            });
        }

        // Initialize cute chubby Koi fish for Pond station
        const koiPalettes = [
            { body: '#FFFDF9', spots: ['#FF8FA3', '#FFB703'] },
            { body: '#FFD6BA', spots: ['#FF758F', '#FFFDF9'] },
            { body: '#FFFDF9', spots: ['#FF9E00', '#FF5D8F'] }
        ];
        for (let i = 0; i < 4; i++) {
            const pal = koiPalettes[i % koiPalettes.length];
            kois.push({
                x: width * (0.2 + Math.random() * 0.6),
                y: height * (0.25 + Math.random() * 0.5),
                vx: (Math.random() - 0.5) * 1.2,
                vy: (Math.random() - 0.5) * 1.2,
                angle: Math.random() * Math.PI * 2,
                targetX: null,
                targetY: null,
                size: 16 + Math.random() * 5,
                tailPhase: Math.random() * Math.PI * 2,
                palette: pal
            });
        }

        /**
         * ============================================================================
         * MOCHI COMPANION CHARACTER (Soft-body spring physics & expressions)
         * ============================================================================
         */
        const mochi = {
            x: width / 2,
            y: height * 0.48,
            targetX: width / 2,
            targetY: height * 0.48,
            baseRadius: Math.min(width, height) * 0.13,
            scaleX: 1,
            scaleY: 1,
            velScaleX: 0,
            velScaleY: 0,
            blinkTimer: 0,
            isBlinking: false,
            happyTimer: 0,
            blushIntensity: 0.45,
            floatPhase: 0,

            update(dt) {
                this.baseRadius = Math.max(54, Math.min(86, Math.min(width, height) * 0.13));
                this.floatPhase += dt * 2.4;

                // Position adjustments per station
                if (state.station === 'squish') {
                    this.targetX = width / 2;
                    this.targetY = height * 0.48 + Math.sin(this.floatPhase) * 8;
                } else if (state.station === 'lanterns') {
                    this.targetX = Math.min(width * 0.82, width / 2 + 160);
                    this.targetY = height * 0.66 + Math.sin(this.floatPhase) * 6;
                } else if (state.station === 'pond') {
                    this.targetX = Math.max(85, width * 0.15);
                    this.targetY = height * 0.72 + Math.sin(this.floatPhase) * 5;
                } else if (state.station === 'breathe') {
                    this.targetX = width / 2;
                    this.targetY = height * 0.46;
                }

                // Smooth follow
                this.x += (this.targetX - this.x) * 0.08;
                this.y += (this.targetY - this.y) * 0.08;

                // Spring physics for squishy bounce
                let targetSX = 1;
                let targetSY = 1;

                if (state.station === 'breathe') {
                    // Sync gentle expansion with breathing guide
                    const breathScale = 0.88 + state.breathProgress * 0.34;
                    targetSX = breathScale;
                    targetSY = breathScale;
                }

                const k = 0.14; // spring stiffness
                const damp = 0.78; // damping
                this.velScaleX = (this.velScaleX + (targetSX - this.scaleX) * k) * damp;
                this.velScaleY = (this.velScaleY + (targetSY - this.scaleY) * k) * damp;
                this.scaleX += this.velScaleX;
                this.scaleY += this.velScaleY;

                // Blinking logic
                this.blinkTimer += dt;
                if (!this.isBlinking && this.blinkTimer > 3.2 + Math.random() * 2) {
                    this.isBlinking = true;
                    this.blinkTimer = 0;
                } else if (this.isBlinking && this.blinkTimer > 0.16) {
                    this.isBlinking = false;
                    this.blinkTimer = 0;
                }

                if (this.happyTimer > 0) {
                    this.happyTimer -= dt;
                    this.blushIntensity = Math.min(0.85, this.blushIntensity + dt * 1.5);
                } else {
                    this.blushIntensity = Math.max(0.42, this.blushIntensity - dt * 0.5);
                }
            },

            squish(forceX = 0.28, forceY = -0.24) {
                this.velScaleX += forceX;
                this.velScaleY += forceY;
                this.happyTimer = 1.6;
                audio.playSquish();
                addVibes(1);

                // Spawn floating hearts & sparkles
                for (let i = 0; i < 5; i++) {
                    spawnParticle(
                        this.x + (Math.random() - 0.5) * this.baseRadius * 1.4,
                        this.y - this.baseRadius * 0.4,
                        Math.random() > 0.4 ? 'heart' : 'sparkle'
                    );
                }
            },

            draw(ctx) {
                ctx.save();
                ctx.translate(this.x, this.y);

                // Soft ambient aura glow behind Mochi
                const auraGrad = ctx.createRadialGradient(0, 0, this.baseRadius * 0.3, 0, 0, this.baseRadius * 1.75);
                auraGrad.addColorStop(0, state.station === 'lanterns' ? 'rgba(255, 228, 181, 0.35)' : 'rgba(255, 214, 224, 0.55)');
                auraGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
                ctx.fillStyle = auraGrad;
                ctx.beginPath();
                ctx.arc(0, 0, this.baseRadius * 1.75, 0, Math.PI * 2);
                ctx.fill();

                // Soft ground shadow
                ctx.fillStyle = state.station === 'lanterns' ? 'rgba(10, 8, 22, 0.35)' : 'rgba(165, 142, 148, 0.18)';
                ctx.beginPath();
                ctx.ellipse(0, this.baseRadius * 0.92, this.baseRadius * 0.75 * this.scaleX, this.baseRadius * 0.18, 0, 0, Math.PI * 2);
                ctx.fill();

                // Apply squishy transformation anchored near bottom
                ctx.translate(0, this.baseRadius * 0.75);
                ctx.scale(this.scaleX, this.scaleY);
                ctx.translate(0, -this.baseRadius * 0.75);

                const r = this.baseRadius;

                // Mochi Body (plump rounded bun / spirit silhouette)
                const bodyGrad = ctx.createRadialGradient(-r * 0.25, -r * 0.3, r * 0.1, 0, 0, r * 1.15);
                bodyGrad.addColorStop(0, '#FFFFFF');
                bodyGrad.addColorStop(0.65, '#FFF7F9');
                bodyGrad.addColorStop(1, '#F8E1E7');

                ctx.fillStyle = bodyGrad;
                ctx.beginPath();
                ctx.moveTo(-r, r * 0.25);
                ctx.bezierCurveTo(-r * 1.05, -r * 0.78, -r * 0.55, -r * 0.95, 0, -r * 0.95);
                ctx.bezierCurveTo(r * 0.55, -r * 0.95, r * 1.05, -r * 0.78, r, r * 0.25);
                ctx.bezierCurveTo(r * 0.98, r * 0.82, r * 0.45, r * 0.88, 0, r * 0.88);
                ctx.bezierCurveTo(-r * 0.45, r * 0.88, -r * 0.98, r * 0.82, -r, r * 0.25);
                ctx.closePath();
                ctx.fill();

                // Subtle soft outline
                ctx.strokeStyle = 'rgba(235, 195, 206, 0.65)';
                ctx.lineWidth = 2.5;
                ctx.stroke();

                // Little stubby arms
                ctx.fillStyle = '#FFF9FA';
                const armWave = this.happyTimer > 0 ? Math.sin(state.time * 18) * 0.25 : Math.sin(this.floatPhase) * 0.08;
                // Left arm
                ctx.save();
                ctx.translate(-r * 0.88, r * 0.15);
                ctx.rotate(-0.4 + armWave);
                ctx.beginPath();
                ctx.ellipse(0, 0, r * 0.2, r * 0.13, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
                ctx.restore();

                // Right arm
                ctx.save();
                ctx.translate(r * 0.88, r * 0.15);
                ctx.rotate(0.4 - armWave);
                ctx.beginPath();
                ctx.ellipse(0, 0, r * 0.2, r * 0.13, 0, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
                ctx.restore();

                // Rosy Cheeks
                ctx.fillStyle = `rgba(255, 154, 178, ${this.blushIntensity})`;
                ctx.beginPath();
                ctx.ellipse(-r * 0.44, r * 0.12, r * 0.15, r * 0.09, 0, 0, Math.PI * 2);
                ctx.ellipse(r * 0.44, r * 0.12, r * 0.15, r * 0.09, 0, 0, Math.PI * 2);
                ctx.fill();

                // Eyes (Happy arcs when petted/breathing, cute glossy dots normally)
                ctx.strokeStyle = '#5C4D4D';
                ctx.fillStyle = '#5C4D4D';
                ctx.lineWidth = 3.2;
                ctx.lineCap = 'round';

                const lookOffsetX = Math.max(-4, Math.min(4, (state.pointer.x - this.x) * 0.015));
                const lookOffsetY = Math.max(-3, Math.min(3, (state.pointer.y - this.y) * 0.015));

                if (this.happyTimer > 0 || (state.station === 'breathe' && state.breathPhase === 'exhale')) {
                    // Happy curved ^ ^ eyes
                    ctx.beginPath();
                    ctx.arc(-r * 0.3, -r * 0.04, r * 0.1, Math.PI * 1.15, Math.PI * 1.85);
                    ctx.stroke();

                    ctx.beginPath();
                    ctx.arc(r * 0.3, -r * 0.04, r * 0.1, Math.PI * 1.15, Math.PI * 1.85);
                    ctx.stroke();
                } else if (this.isBlinking) {
                    // Gentle closed blink
                    ctx.beginPath();
                    ctx.moveTo(-r * 0.39, -r * 0.04);
                    ctx.lineTo(-r * 0.21, -r * 0.04);
                    ctx.moveTo(r * 0.21, -r * 0.04);
                    ctx.lineTo(r * 0.39, -r * 0.04);
                    ctx.stroke();
                } else {
                    // Cute round eyes with sparkles
                    [-r * 0.3, r * 0.3].forEach(ex => {
                        ctx.beginPath();
                        ctx.arc(ex + lookOffsetX, -r * 0.05 + lookOffsetY, r * 0.085, 0, Math.PI * 2);
                        ctx.fill();

                        // Eye catchlight sparkle
                        ctx.fillStyle = '#FFFFFF';
                        ctx.beginPath();
                        ctx.arc(ex + lookOffsetX - r * 0.025, -r * 0.08 + lookOffsetY, r * 0.03, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.fillStyle = '#5C4D4D';
                    });
                }

                // Cute Cat-like 'w' Mouth or peaceful 'o' when breathing
                ctx.beginPath();
                if (state.station === 'breathe' && state.breathPhase === 'exhale') {
                    ctx.arc(0, r * 0.1, r * 0.06, 0, Math.PI * 2);
                    ctx.stroke();
                } else {
                    ctx.arc(-r * 0.065, r * 0.07, r * 0.065, 0.1 * Math.PI, 0.9 * Math.PI);
                    ctx.arc(r * 0.065, r * 0.07, r * 0.065, 0.1 * Math.PI, 0.9 * Math.PI);
                    ctx.stroke();
                }

                // Draw Equipped Cozy Accessory
                this.drawAccessory(ctx, r);

                ctx.restore();
            },

            drawAccessory(ctx, r) {
                if (state.equippedHat === 'sprout') {
                    // Cute green seedling sprout on head
                    ctx.save();
                    ctx.translate(0, -r * 0.93);
                    ctx.strokeStyle = '#74B49B';
                    ctx.lineWidth = 3.5;
                    ctx.beginPath();
                    ctx.moveTo(0, 0);
                    ctx.quadraticCurveTo(2, -16, 0, -22);
                    ctx.stroke();

                    ctx.fillStyle = '#95D5B2';
                    ctx.beginPath();
                    ctx.ellipse(-10, -20, 10, 5.5, -0.35, 0, Math.PI * 2);
                    ctx.ellipse(10, -22, 10, 5.5, 0.35, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.restore();
                } else if (state.equippedHat === 'flower') {
                    // Pastel Sakura Flower Crown
                    const colors = ['#FFB5C5', '#FDE4CF', '#E5D4EF', '#FFB5C5'];
                    const positions = [-r * 0.42, -r * 0.15, r * 0.15, r * 0.42];
                    positions.forEach((px, idx) => {
                        const py = -r * 0.86 + Math.abs(px) * 0.18;
                        drawMiniFlower(ctx, px, py, 10, colors[idx]);
                    });
                } else if (state.equippedHat === 'star') {
                    // Golden Star Hair Clip
                    ctx.save();
                    ctx.translate(r * 0.48, -r * 0.68);
                    ctx.rotate(0.25);
                    drawStarShape(ctx, 0, 0, 5, 13, 6, '#FFD166');
                    ctx.restore();
                } else if (state.equippedHat === 'scarf') {
                    // Cozy Pastel Knit Scarf around neck
                    ctx.save();
                    ctx.fillStyle = '#FF9ebb';
                    ctx.beginPath();
                    ctx.roundRect(-r * 0.78, r * 0.42, r * 1.56, r * 0.24, 12);
                    ctx.fill();
                    // Hanging scarf tail
                    ctx.beginPath();
                    ctx.roundRect(r * 0.28, r * 0.55, r * 0.26, r * 0.45, 8);
                    ctx.fill();
                    // Stripes
                    ctx.fillStyle = '#FFFDF7';
                    ctx.fillRect(r * 0.28, r * 0.82, r * 0.26, 4);
                    ctx.fillRect(r * 0.28, r * 0.91, r * 0.26, 4);
                    ctx.restore();
                }
            }
        };

        /**
         * ============================================================================
         * HELPER DRAWING FUNCTIONS (Flowers, Stars, Hearts, Particles)
         * ============================================================================
         */
        function drawMiniFlower(ctx, x, y, radius, color) {
            ctx.save();
            ctx.translate(x, y);
            ctx.fillStyle = color;
            for (let i = 0; i < 5; i++) {
                ctx.rotate((Math.PI * 2) / 5);
                ctx.beginPath();
                ctx.ellipse(0, -radius * 0.55, radius * 0.42, radius * 0.55, 0, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.fillStyle = '#FFE66D';
            ctx.beginPath();
            ctx.arc(0, 0, radius * 0.32, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }

        function drawStarShape(ctx, cx, cy, spikes, outerRadius, innerRadius, color) {
            let rot = (Math.PI / 2) * 3;
            let x = cx;
            let y = cy;
            const step = Math.PI / spikes;
            ctx.beginPath();
            ctx.moveTo(cx, cy - outerRadius);
            for (let i = 0; i < spikes; i++) {
                x = cx + Math.cos(rot) * outerRadius;
                y = cy + Math.sin(rot) * outerRadius;
                ctx.lineTo(x, y);
                rot += step;

                x = cx + Math.cos(rot) * innerRadius;
                y = cy + Math.sin(rot) * innerRadius;
                ctx.lineTo(x, y);
                rot += step;
            }
            ctx.lineTo(cx, cy - outerRadius);
            ctx.closePath();
            ctx.fillStyle = color;
            ctx.fill();
        }

        function spawnParticle(x, y, type = 'sparkle', color = null) {
            const colors = ['#FFB5C5', '#FDE4CF', '#B8E0D2', '#E5D4EF', '#FFD166'];
            particles.push({
                x,
                y,
                vx: (Math.random() - 0.5) * 2.2,
                vy: -1.0 - Math.random() * 1.8,
                size: type === 'heart' ? 8 + Math.random() * 5 : 4 + Math.random() * 5,
                alpha: 1,
                decay: 0.012 + Math.random() * 0.01,
                type,
                color: color || colors[Math.floor(Math.random() * colors.length)],
                rotation: Math.random() * Math.PI * 2,
                rotSpeed: (Math.random() - 0.5) * 0.08
            });
        }

        /**
         * ============================================================================
         * MINI-ACTIVITY 1: SQUISH & BOOP (Pastel Stress-Bubbles)
         * ============================================================================
         */
        const STRESS_WORDS = ['rush', 'worry', 'noise', 'tense', 'sigh', 'heavy', 'overthink', 'hurry'];
        const BUBBLE_COLORS = [
            'rgba(255, 181, 197, 0.45)',
            'rgba(216, 226, 220, 0.55)',
            'rgba(229, 212, 239, 0.5)',
            'rgba(253, 228, 207, 0.55)'
        ];

        function spawnBubble() {
            if (bubbles.length >= 9) return;
            const r = 24 + Math.random() * 16;
            bubbles.push({
                x: r + Math.random() * (width - r * 2),
                y: height + r,
                r,
                vy: -(0.55 + Math.random() * 0.7),
                wobblePhase: Math.random() * Math.PI * 2,
                color: BUBBLE_COLORS[Math.floor(Math.random() * BUBBLE_COLORS.length)],
                label: Math.random() > 0.35 ? STRESS_WORDS[Math.floor(Math.random() * STRESS_WORDS.length)] : ''
            });
        }

        function updateAndDrawBubbles(ctx, dt) {
            if (state.station !== 'squish') return;
            if (Math.random() < 0.03) spawnBubble();

            for (let i = bubbles.length - 1; i >= 0; i--) {
                const b = bubbles[i];
                b.y += b.vy;
                b.wobblePhase += dt * 2;
                const drawX = b.x + Math.sin(b.wobblePhase) * 14;
                b.currentX = drawX;

                if (b.y < -b.r * 2) {
                    bubbles.splice(i, 1);
                    continue;
                }

                ctx.save();
                ctx.translate(drawX, b.y);

                // Bubble body
                ctx.fillStyle = b.color;
                ctx.beginPath();
                ctx.arc(0, 0, b.r, 0, Math.PI * 2);
                ctx.fill();

                ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
                ctx.lineWidth = 2;
                ctx.stroke();

                // Glossy highlight arc
                ctx.beginPath();
                ctx.arc(-b.r * 0.3, -b.r * 0.3, b.r * 0.25, Math.PI * 1.1, Math.PI * 1.6);
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
                ctx.lineWidth = 2.5;
                ctx.stroke();

                // Tiny soft stress word inside bubble
                if (b.label) {
                    ctx.fillStyle = 'rgba(92, 77, 77, 0.65)';
                    ctx.font = '600 11px Nunito';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText(b.label, 0, 1);
                }

                ctx.restore();
            }
        }

        /**
         * ============================================================================
         * MINI-ACTIVITY 2: WORRY LANTERNS (Letting Go into Twilight Sky)
         * ============================================================================
         */
        function releaseWorryLantern(text) {
            const cleanText = text.trim() || 'Heavy thoughts';
            lanterns.push({
                x: width * (0.25 + Math.random() * 0.5),
                y: height * 0.72,
                vy: -0.95 - Math.random() * 0.35,
                swayPhase: Math.random() * Math.PI * 2,
                scale: 1,
                alpha: 1,
                text: cleanText
            });
            audio.playReleaseChime();
            mochi.happyTimer = 2.2;
            addVibes(5);
            showAffirmation("Your worry has drifted into the stars ✨");
        }

        function updateAndDrawLanterns(ctx, dt) {
            if (state.station !== 'lanterns') return;

            // Draw twinkling stars
            stars.forEach(s => {
                const twinkle = 0.4 + 0.6 * Math.sin(state.time * 2.5 + s.twinkleOffset);
                ctx.fillStyle = s.isConstellation
                    ? `rgba(255, 225, 130, ${0.6 + twinkle * 0.4})`
                    : `rgba(255, 253, 247, ${twinkle * 0.75})`;
                ctx.beginPath();
                ctx.arc(s.x * width, s.y * height, s.isConstellation ? s.r * 1.6 : s.r, 0, Math.PI * 2);
                ctx.fill();
            });

            // Update & draw rising paper lanterns
            for (let i = lanterns.length - 1; i >= 0; i--) {
                const l = lanterns[i];
                l.y += l.vy;
                l.swayPhase += dt * 1.6;
                const drawX = l.x + Math.sin(l.swayPhase) * 22;

                // Shrink gently as it rises into the heavens
                const heightRatio = Math.max(0, l.y / (height * 0.75));
                l.scale = 0.35 + heightRatio * 0.65;

                if (l.y < height * 0.14) {
                    l.alpha -= dt * 0.8;
                }

                if (l.alpha <= 0) {
                    // Transform into a permanent bright star in the sky!
                    stars.push({
                        x: drawX / width,
                        y: Math.max(0.08, l.y / height),
                        r: 2.2,
                        twinkleOffset: Math.random() * 6,
                        isConstellation: true
                    });
                    for (let k = 0; k < 8; k++) {
                        spawnParticle(drawX, l.y, 'sparkle', '#FFE66D');
                    }
                    lanterns.splice(i, 1);
                    continue;
                }

                ctx.save();
                ctx.translate(drawX, l.y);
                ctx.scale(l.scale, l.scale);
                ctx.globalAlpha = Math.max(0, l.alpha);

                // Warm lantern outer halo
                const glow = ctx.createRadialGradient(0, 0, 8, 0, 0, 68);
                glow.addColorStop(0, 'rgba(255, 214, 102, 0.55)');
                glow.addColorStop(1, 'rgba(255, 160, 122, 0)');
                ctx.fillStyle = glow;
                ctx.beginPath();
                ctx.arc(0, 0, 68, 0, Math.PI * 2);
                ctx.fill();

                // Paper lantern body
                const bodyGrad = ctx.createLinearGradient(0, -32, 0, 32);
                bodyGrad.addColorStop(0, '#FF9E7D');
                bodyGrad.addColorStop(0.5, '#FFD166');
                bodyGrad.addColorStop(1, '#FFF3B0');

                ctx.fillStyle = bodyGrad;
                ctx.beginPath();
                ctx.moveTo(-22, -28);
                ctx.quadraticCurveTo(-30, 0, -18, 28);
                ctx.lineTo(18, 28);
                ctx.quadraticCurveTo(30, 0, 22, -28);
                ctx.closePath();
                ctx.fill();

                // Lantern rim
                ctx.fillStyle = '#8D5B4C';
                ctx.fillRect(-16, 28, 32, 4);

                // Worry text softly written on the lantern
                ctx.fillStyle = 'rgba(92, 58, 46, 0.85)';
                ctx.font = '700 11px Nunito';
                ctx.textAlign = 'center';
                ctx.fillText(l.text.slice(0, 18), 0, 4);

                ctx.restore();
            }
        }

        /**
         * ============================================================================
         * MINI-ACTIVITY 3: ZEN KOI & LOTUS POND
         * ============================================================================
         */
        function triggerPondInteraction(x, y, spawnLotus = true) {
            ripples.push({ x, y, r: 6, maxR: 95 + Math.random() * 40, alpha: 0.75 });
            audio.playWaterDrop();

            // Attract nearby Koi fish playfully toward ripple
            kois.forEach(k => {
                const dist = Math.hypot(k.x - x, k.y - y);
                if (dist < 340) {
                    k.targetX = x + (Math.random() - 0.5) * 45;
                    k.targetY = y + (Math.random() - 0.5) * 45;
                }
            });

            if (spawnLotus && lotuses.length < 14) {
                // Avoid stacking lotuses right on top of each other
                const tooClose = lotuses.some(lt => Math.hypot(lt.x - x, lt.y - y) < 55);
                if (!tooClose) {
                    const petalColors = ['#FFD6E0', '#FFFDF7', '#FBC4AB', '#E5D4EF'];
                    lotuses.push({
                        x,
                        y,
                        scale: 0.1,
                        targetScale: 0.85 + Math.random() * 0.35,
                        color: petalColors[Math.floor(Math.random() * petalColors.length)],
                        bobPhase: Math.random() * Math.PI * 2
                    });
                    addVibes(2);
                }
            }
        }

        function updateAndDrawPond(ctx, dt) {
            if (state.station !== 'pond') return;

            // Draw expanding water ripples
            for (let i = ripples.length - 1; i >= 0; i--) {
                const rp = ripples[i];
                rp.r += dt * 65;
                rp.alpha -= dt * 0.42;
                if (rp.alpha <= 0) {
                    ripples.splice(i, 1);
                    continue;
                }
                ctx.strokeStyle = `rgba(255, 255, 255, ${rp.alpha})`;
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
                ctx.stroke();
            }

            // Update & draw chubby Koi fish
            kois.forEach(k => {
                k.tailPhase += dt * 7;

                if (k.targetX !== null) {
                    const dx = k.targetX - k.x;
                    const dy = k.targetY - k.y;
                    const dist = Math.hypot(dx, dy);
                    if (dist < 25) {
                        k.targetX = null;
                    } else {
                        const desiredAngle = Math.atan2(dy, dx);
                        let diff = desiredAngle - k.angle;
                        while (diff > Math.PI) diff -= Math.PI * 2;
                        while (diff < -Math.PI) diff += Math.PI * 2;
                        k.angle += diff * 0.05;
                    }
                } else {
                    // Gentle wandering
                    k.angle += Math.sin(state.time + k.tailPhase * 0.2) * 0.018;
                    // Soft screen boundary steering
                    const margin = 70;
                    if (k.x < margin || k.x > width - margin || k.y < margin || k.y > height - margin) {
                        const centerAngle = Math.atan2(height / 2 - k.y, width / 2 - k.x);
                        let diff = centerAngle - k.angle;
                        while (diff > Math.PI) diff -= Math.PI * 2;
                        while (diff < -Math.PI) diff += Math.PI * 2;
                        k.angle += diff * 0.05;
                    }
                }

                const speed = k.targetX !== null ? 2.1 : 1.1;
                k.x += Math.cos(k.angle) * speed;
                k.y += Math.sin(k.angle) * speed;

                // Draw cute chubby Koi
                ctx.save();
                ctx.translate(k.x, k.y);
                ctx.rotate(k.angle);

                const wag = Math.sin(k.tailPhase) * 0.35;

                // Flowing tail fin
                ctx.fillStyle = k.palette.body;
                ctx.beginPath();
                ctx.moveTo(-k.size * 0.8, 0);
                ctx.quadraticCurveTo(-k.size * 1.5, -k.size * 0.6 + wag * 12, -k.size * 1.7, wag * 14);
                ctx.quadraticCurveTo(-k.size * 1.5, k.size * 0.6 + wag * 12, -k.size * 0.8, 0);
                ctx.fill();

                // Side pectoral fins
                ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
                ctx.beginPath();
                ctx.ellipse(k.size * 0.1, -k.size * 0.55, k.size * 0.35, k.size * 0.16, -0.5 + wag * 0.3, 0, Math.PI * 2);
                ctx.ellipse(k.size * 0.1, k.size * 0.55, k.size * 0.35, k.size * 0.16, 0.5 - wag * 0.3, 0, Math.PI * 2);
                ctx.fill();

                // Chubby teardrop body
                ctx.fillStyle = k.palette.body;
                ctx.beginPath();
                ctx.ellipse(0, 0, k.size, k.size * 0.52, 0, 0, Math.PI * 2);
                ctx.fill();

                // Calico koi spots
                ctx.fillStyle = k.palette.spots[0];
                ctx.beginPath();
                ctx.arc(k.size * 0.25, -k.size * 0.12, k.size * 0.26, 0, Math.PI * 2);
                ctx.fill();

                ctx.fillStyle = k.palette.spots[1];
                ctx.beginPath();
                ctx.arc(-k.size * 0.25, k.size * 0.1, k.size * 0.22, 0, Math.PI * 2);
                ctx.fill();

                // Cute tiny eyes
                ctx.fillStyle = '#4A3F3F';
                ctx.beginPath();
                ctx.arc(k.size * 0.65, -k.size * 0.24, 2, 0, Math.PI * 2);
                ctx.arc(k.size * 0.65, k.size * 0.24, 2, 0, Math.PI * 2);
                ctx.fill();

                ctx.restore();
            });

            // Draw blooming Lotus Flowers & Lily Pads
            lotuses.forEach(lt => {
                lt.scale += (lt.targetScale - lt.scale) * 0.08;
                lt.bobPhase += dt * 1.8;
                const bobY = Math.sin(lt.bobPhase) * 2.5;

                ctx.save();
                ctx.translate(lt.x, lt.y + bobY);
                ctx.scale(lt.scale, lt.scale);

                // Lily pad leaf
                ctx.fillStyle = '#A3C9A8';
                ctx.beginPath();
                ctx.arc(0, 4, 24, 0.2, Math.PI * 1.85);
                ctx.lineTo(0, 4);
                ctx.closePath();
                ctx.fill();

                // Outer lotus petals
                ctx.fillStyle = lt.color;
                for (let i = 0; i < 8; i++) {
                    ctx.rotate(Math.PI / 4);
                    ctx.beginPath();
                    ctx.ellipse(0, -11, 6, 12, 0, 0, Math.PI * 2);
                    ctx.fill();
                }

                // Golden center
                ctx.fillStyle = '#FFD166';
                ctx.beginPath();
                ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
                ctx.fill();

                ctx.restore();
            });
        }

        /**
         * ============================================================================
         * MINI-ACTIVITY 4: BREATHE WITH ME (4s Inhale • 4s Hold • 6s Exhale)
         * ============================================================================
         */
        function updateAndDrawBreathing(ctx, now) {
            if (state.station !== 'breathe') return;

            const elapsed = (now - state.breathCycleStart) / 1000;
            const cycleDuration = 14; // 4 + 4 + 6
            const t = elapsed % cycleDuration;

            const instructionEl = document.getElementById('breathInstruction');

            if (t < 4) {
                state.breathPhase = 'inhale';
                // Ease in-out curve
                const p = t / 4;
                state.breathProgress = p * p * (3 - 2 * p);
                instructionEl.textContent = 'Inhale slowly... 🌸';
            } else if (t < 8) {
                state.breathPhase = 'hold';
                state.breathProgress = 1;
                instructionEl.textContent = 'Hold gently... ✨';
            } else {
                state.breathPhase = 'exhale';
                const p = (t - 8) / 6;
                state.breathProgress = 1 - (p * p * (3 - 2 * p));
                instructionEl.textContent = 'Exhale & let go... 🍃';
            }

            // Trigger soothing chord & vibe point on phase transition
            if (state.breathPhase !== state.lastBreathPhase) {
                if (state.breathPhase === 'inhale') {
                    audio.playBreathChord('inhale');
                    addVibes(3);
                } else if (state.breathPhase === 'exhale') {
                    audio.playBreathChord('exhale');
                }
                state.lastBreathPhase = state.breathPhase;
            }

            // Draw expanding harmonic lotus mandala behind Mochi
            const cx = mochi.x;
            const cy = mochi.y;
            const baseR = mochi.baseRadius * (1.25 + state.breathProgress * 1.15);

            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(state.time * 0.15);

            for (let layer = 0; layer < 3; layer++) {
                const layerR = baseR * (1 - layer * 0.18);
                const petals = 12;
                ctx.fillStyle = layer === 0
                    ? 'rgba(184, 224, 210, 0.28)'
                    : layer === 1
                        ? 'rgba(255, 214, 224, 0.32)'
                        : 'rgba(253, 228, 207, 0.38)';

                for (let i = 0; i < petals; i++) {
                    ctx.rotate((Math.PI * 2) / petals);
                    ctx.beginPath();
                    ctx.ellipse(0, -layerR * 0.65, layerR * 0.25, layerR * 0.45, 0, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
            ctx.restore();
        }

        /**
         * ============================================================================
         * BACKGROUND ENVIRONMENTS & AMBIENT FIREFLIES
         * ============================================================================
         */
        const fireflies = Array.from({ length: 24 }, () => ({
            x: Math.random() * width,
            y: Math.random() * height,
            r: 2 + Math.random() * 2.5,
            phase: Math.random() * Math.PI * 2,
            speedX: (Math.random() - 0.5) * 0.4,
            speedY: (Math.random() - 0.5) * 0.4
        }));

        function drawBackground(ctx) {
            const grad = ctx.createLinearGradient(0, 0, 0, height);

            if (state.station === 'squish') {
                // Warm Cream, Blush Pink & Golden Sunlight
                grad.addColorStop(0, '#FFFDF7');
                grad.addColorStop(0.55, '#FDE4CF');
                grad.addColorStop(1, '#FFD6E0');
            } else if (state.station === 'lanterns') {
                // Cozy Twilight Indigo & Soft Lavender-Plum
                grad.addColorStop(0, '#1D1B31');
                grad.addColorStop(0.6, '#332C54');
                grad.addColorStop(1, '#5C476B');
            } else if (state.station === 'pond') {
                // Serene Watercolor Sage & Aqua Mist
                grad.addColorStop(0, '#E8F3EE');
                grad.addColorStop(0.5, '#CFE5DC');
                grad.addColorStop(1, '#B8D8D8');
            } else if (state.station === 'breathe') {
                // Soft Lavender & Morning Sky
                grad.addColorStop(0, '#F3EBF9');
                grad.addColorStop(0.55, '#E2ECE9');
                grad.addColorStop(1, '#FFFDF7');
            }

            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, width, height);

            // Floating ambient sparkles/fireflies
            fireflies.forEach(f => {
                f.x += f.speedX;
                f.y += f.speedY;
                f.phase += 0.03;

                if (f.x < 0) f.x = width;
                if (f.x > width) f.x = 0;
                if (f.y < 0) f.y = height;
                if (f.y > height) f.y = 0;

                const glow = 0.25 + 0.55 * Math.sin(f.phase);
                ctx.fillStyle = state.station === 'lanterns'
                    ? `rgba(255, 230, 128, ${glow})`
                    : `rgba(255, 255, 255, ${glow + 0.2})`;
                ctx.beginPath();
                ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
                ctx.fill();
            });
        }

        function updateAndDrawParticles(ctx) {
            for (let i = particles.length - 1; i >= 0; i--) {
                const p = particles[i];
                p.x += p.vx;
                p.y += p.vy;
                p.rotation += p.rotSpeed;
                p.alpha -= p.decay;

                if (p.alpha <= 0) {
                    particles.splice(i, 1);
                    continue;
                }

                ctx.save();
                ctx.translate(p.x, p.y);
                ctx.rotate(p.rotation);
                ctx.globalAlpha = Math.max(0, p.alpha);

                if (p.type === 'heart') {
                    ctx.fillStyle = '#FF8FA3';
                    const s = p.size * 0.6;
                    ctx.beginPath();
                    ctx.moveTo(0, s * 0.4);
                    ctx.bezierCurveTo(-s, -s * 0.5, -s * 1.8, s * 0.5, 0, s * 1.6);
                    ctx.bezierCurveTo(s * 1.8, s * 0.5, s, -s * 0.5, 0, s * 0.4);
                    ctx.fill();
                } else {
                    drawStarShape(ctx, 0, 0, 4, p.size, p.size * 0.4, p.color);
                }

                ctx.restore();
            }
        }

        /**
         * ============================================================================
         * MOOD TRACKER, UNLOCKS & UI INTERACTIONS
         * ============================================================================
         */
        function addVibes(amount) {
            const prevVibes = state.vibes;
            state.vibes += amount;

            document.getElementById('vibeScoreText').textContent = `${state.vibes} ✨`;

            // Find next unlock threshold
            const nextItem = UNLOCKS.find(u => state.vibes < u.vibes);
            const progressBar = document.getElementById('vibeProgressBar');
            const hintEl = document.getElementById('nextUnlockHint');

            if (nextItem) {
                const prevThreshold = UNLOCKS[UNLOCKS.indexOf(nextItem) - 1]?.vibes || 0;
                const pct = Math.min(100, Math.max(8, ((state.vibes - prevThreshold) / (nextItem.vibes - prevThreshold)) * 100));
                progressBar.style.width = `${pct}%`;
                hintEl.textContent = `Next gift at ${nextItem.vibes} vibes: ${nextItem.name} ${nextItem.emoji}`;
            } else {
                progressBar.style.width = '100%';
                hintEl.textContent = 'All cozy accessories unlocked! Pure bliss 🌸';
            }

            // Check if a new hat just unlocked
            UNLOCKS.forEach(u => {
                if (prevVibes < u.vibes && state.vibes >= u.vibes && !state.unlockedHats.includes(u.id)) {
                    state.unlockedHats.push(u.id);
                    state.equippedHat = u.id;
                    updateWardrobeUI();
                    audio.playReleaseChime();
                    showAffirmation(`🎁 Unlocked ${u.name} ${u.emoji} for Mochi!`);
                }
            });

            // Occasional gentle affirmation
            if (state.vibes > 0 && state.vibes % 18 === 0) {
                const msg = AFFIRMATIONS[Math.floor(Math.random() * AFFIRMATIONS.length)];
                showAffirmation(msg);
            }
        }

        function updateWardrobeUI() {
            document.querySelectorAll('.hat-btn').forEach(btn => {
                const hatId = btn.dataset.hat;
                const isUnlocked = state.unlockedHats.includes(hatId);
                const info = UNLOCKS.find(u => u.id === hatId);

                if (isUnlocked) {
                    btn.classList.remove('opacity-50', 'cursor-not-allowed');
                    btn.textContent = hatId === 'none' ? '☁️' : info.emoji;
                    btn.title = hatId === 'none' ? 'Natural Mochi' : `Equip ${info.name}`;
                }

                if (state.equippedHat === hatId) {
                    btn.classList.add('ring-2', 'ring-pink-400', 'bg-white');
                } else {
                    btn.classList.remove('ring-2', 'ring-pink-400', 'bg-white');
                }
            });
        }

        let toastTimeout = null;
        function showAffirmation(text) {
            const toast = document.getElementById('affirmationToast');
            toast.firstElementChild.textContent = text;
            toast.classList.remove('opacity-0', '-translate-y-2');
            toast.classList.add('opacity-100', 'translate-y-0');

            clearTimeout(toastTimeout);
            toastTimeout = setTimeout(() => {
                toast.classList.remove('opacity-100', 'translate-y-0');
                toast.classList.add('opacity-0', '-translate-y-2');
            }, 3800);
        }

        // Switch between the 4 Cozy Stations
        function switchStation(stationId) {
            state.station = stationId;

            // Update bottom nav active state
            document.querySelectorAll('.nav-btn').forEach(btn => {
                if (btn.dataset.station === stationId) {
                    btn.classList.add('bg-gradient-to-b', 'from-[#FFD6E0]/90', 'to-[#FDE4CF]/90', 'font-extrabold', 'shadow-sm');
                    btn.classList.remove('opacity-80', 'font-bold');
                } else {
                    btn.classList.remove('bg-gradient-to-b', 'from-[#FFD6E0]/90', 'to-[#FDE4CF]/90', 'font-extrabold', 'shadow-sm');
                    btn.classList.add('opacity-80', 'font-bold');
                }
            });

            // Show contextual overlay panel
            document.querySelectorAll('.station-panel').forEach(p => p.classList.add('hidden'));
            document.getElementById(`panel-${stationId}`).classList.remove('hidden');

            // Adapt HUD glass theme for twilight Worry Lanterns mode
            const hudCards = [
                document.getElementById('moodCard'),
                document.getElementById('wardrobeCard'),
                document.getElementById('ambientBtn'),
                document.getElementById('muteBtn')
            ];
            hudCards.forEach(el => {
                if (stationId === 'lanterns') {
                    el.classList.remove('cozy-glass');
                    el.classList.add('cozy-glass-dark');
                } else {
                    el.classList.remove('cozy-glass-dark');
                    el.classList.add('cozy-glass');
                }
            });

            if (stationId === 'breathe') {
                state.breathCycleStart = performance.now();
                state.lastBreathPhase = '';
            } else if (stationId === 'pond' && lotuses.length === 0) {
                // Seed two initial gentle lotuses
                triggerPondInteraction(width * 0.35, height * 0.42, true);
                triggerPondInteraction(width * 0.68, height * 0.55, true);
            }

            audio.playKalimbaNote();
        }

        /**
         * ============================================================================
         * POINTER & TOUCH INTERACTION HANDLERS
         * ============================================================================
         */
        let lastPondRippleTime = 0;

        function handlePointerDown(x, y) {
            audio.init();
            state.pointer.x = x;
            state.pointer.y = y;
            state.pointer.down = true;

            // Check if user tapped Mochi in any mode
            const distToMochi = Math.hypot(x - mochi.x, y - mochi.y);
            if (distToMochi < mochi.baseRadius * 1.15) {
                mochi.squish(0.32, -0.26);
                return;
            }

            // Station-specific canvas taps
            if (state.station === 'squish') {
                // Check if user popped a stress-bubble
                for (let i = bubbles.length - 1; i >= 0; i--) {
                    const b = bubbles[i];
                    const bx = b.currentX || b.x;
                    if (Math.hypot(x - bx, y - b.y) < b.r + 12) {
                        bubbles.splice(i, 1);
                        audio.playKalimbaNote();
                        addVibes(2);
                        mochi.happyTimer = 0.8;
                        for (let k = 0; k < 7; k++) {
                            spawnParticle(bx, b.y, 'sparkle');
                        }
                        return;
                    }
                }
                // Gentle sparkle tap anywhere
                spawnParticle(x, y, 'sparkle');
            } else if (state.station === 'pond') {
                triggerPondInteraction(x, y, true);
            }
        }

        function handlePointerMove(x, y) {
            state.pointer.x = x;
            state.pointer.y = y;

            if (!state.pointer.down) return;

            // Petting Mochi by rubbing cursor/finger over it
            const distToMochi = Math.hypot(x - mochi.x, y - mochi.y);
            if (distToMochi < mochi.baseRadius * 1.1 && Math.random() < 0.14) {
                mochi.squish(0.14, -0.12);
            }

            // Gliding finger across Koi Pond creates gentle ripples
            if (state.station === 'pond') {
                const now = performance.now();
                if (now - lastPondRippleTime > 160) {
                    triggerPondInteraction(x, y, Math.random() < 0.25);
                    lastPondRippleTime = now;
                }
            }
        }

        canvas.addEventListener('mousedown', e => handlePointerDown(e.clientX, e.clientY));
        window.addEventListener('mousemove', e => handlePointerMove(e.clientX, e.clientY));
        window.addEventListener('mouseup', () => { state.pointer.down = false; });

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

        window.addEventListener('touchend', () => { state.pointer.down = false; });

        // DOM Event Listeners
        document.querySelectorAll('.nav-btn').forEach(btn => {
            btn.addEventListener('click', () => switchStation(btn.dataset.station));
        });

        document.querySelectorAll('.hat-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const hatId = btn.dataset.hat;
                if (state.unlockedHats.includes(hatId)) {
                    state.equippedHat = hatId;
                    updateWardrobeUI();
                    mochi.squish(0.22, -0.18);
                }
            });
        });

        document.getElementById('lanternForm').addEventListener('submit', e => {
            e.preventDefault();
            const input = document.getElementById('worryInput');
            releaseWorryLantern(input.value);
            input.value = '';
        });

        document.getElementById('muteBtn').addEventListener('click', () => {
            const muted = audio.toggleMute();
            document.getElementById('muteBtn').textContent = muted ? '🔇' : '🔊';
        });

        document.getElementById('ambientBtn').addEventListener('click', () => {
            const on = audio.toggleAmbient();
            const btn = document.getElementById('ambientBtn');
            if (on) {
                btn.classList.add('ring-2', 'ring-teal-300', 'glow-active');
            } else {
                btn.classList.remove('ring-2', 'ring-teal-300', 'glow-active');
            }
        });

        /**
         * ============================================================================
         * MAIN 60FPS ANIMATION LOOP
         * ============================================================================
         */
        let lastFrameTime = performance.now();

        function animate(now) {
            const dt = Math.min(0.05, (now - lastFrameTime) / 1000);
            lastFrameTime = now;
            state.time += dt;

            ctx.clearRect(0, 0, width, height);

            // 1. Background & Ambient Fireflies
            drawBackground(ctx);

            // 2. Active Station Background Elements
            updateAndDrawLanterns(ctx, dt);
            updateAndDrawPond(ctx, dt);
            updateAndDrawBreathing(ctx, now);

            // 3. Mochi Companion
            mochi.update(dt);
            mochi.draw(ctx);

            // 4. Foreground Interactive Bubbles & Particles
            updateAndDrawBubbles(ctx, dt);
            updateAndDrawParticles(ctx);

            requestAnimationFrame(animate);
        }

        window.onload = () => {
            // Seed initial pastel bubbles & gentle welcome toast
            for (let i = 0; i < 4; i++) spawnBubble();
            setTimeout(() => showAffirmation("Welcome to Mochi's Cozy Meadow 🌸 Take a deep breath"), 600);
            requestAnimationFrame(animate);
        };
    