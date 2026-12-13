        /**
         * ============================================================================
         * 1. PROCEDURAL WEB AUDIO ENGINE (Engine Purr, Drift Screech, Nitro & Chimes)
         * ============================================================================
         */
        class ToyboxAudio {
            constructor() {
                this.ctx = null;
                this.muted = false;
                this.engineOsc = null;
                this.engineSubOsc = null;
                this.engineGain = null;
                this.driftNoiseGain = null;
                this.initialized = false;
            }

            init() {
                if (this.initialized) {
                    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
                    return;
                }
                const AudioCtx = window.AudioContext || window.webkitAudioContext;
                this.ctx = new AudioCtx();
                this.initialized = true;

                // Continuous cute engine purr synthesizer
                this.engineOsc = this.ctx.createOscillator();
                this.engineSubOsc = this.ctx.createOscillator();
                const filter = this.ctx.createBiquadFilter();
                this.engineGain = this.ctx.createGain();

                this.engineOsc.type = 'sawtooth';
                this.engineSubOsc.type = 'triangle';
                this.engineOsc.frequency.value = 55;
                this.engineSubOsc.frequency.value = 27.5;

                filter.type = 'lowpass';
                filter.frequency.value = 240;

                this.engineGain.gain.value = 0.001;

                this.engineOsc.connect(filter);
                this.engineSubOsc.connect(filter);
                filter.connect(this.engineGain);
                this.engineGain.connect(this.ctx.destination);

                this.engineOsc.start();
                this.engineSubOsc.start();

                // Continuous filtered noise for tire drift screech
                const bufSize = this.ctx.sampleRate * 2;
                const noiseBuf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
                const data = noiseBuf.getChannelData(0);
                for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;

                const noiseSrc = this.ctx.createBufferSource();
                noiseSrc.buffer = noiseBuf;
                noiseSrc.loop = true;

                const bandpass = this.ctx.createBiquadFilter();
                bandpass.type = 'bandpass';
                bandpass.frequency.value = 1450;
                bandpass.Q.value = 4.5;

                this.driftNoiseGain = this.ctx.createGain();
                this.driftNoiseGain.gain.value = 0.0001;

                noiseSrc.connect(bandpass);
                bandpass.connect(this.driftNoiseGain);
                this.driftNoiseGain.connect(this.ctx.destination);
                noiseSrc.start();
            }

            toggleMute() {
                this.muted = !this.muted;
                if (this.muted && this.ctx) {
                    this.engineGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.05);
                    this.driftNoiseGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.05);
                }
                return this.muted;
            }

            updateEngine(speedRatio, isDrifting, isBoosting, activeRace) {
                if (!this.initialized || this.muted) return;
                const now = this.ctx.currentTime;
                if (!activeRace) {
                    this.engineGain.gain.setTargetAtTime(0.012, now, 0.1);
                    this.engineOsc.frequency.setTargetAtTime(52, now, 0.1);
                    this.engineSubOsc.frequency.setTargetAtTime(26, now, 0.1);
                    this.driftNoiseGain.gain.setTargetAtTime(0.0001, now, 0.08);
                    return;
                }

                const baseFreq = 54 + speedRatio * 95 + (isBoosting ? 35 : 0);
                this.engineOsc.frequency.setTargetAtTime(baseFreq, now, 0.06);
                this.engineSubOsc.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.06);
                this.engineGain.gain.setTargetAtTime(0.035 + speedRatio * 0.03, now, 0.08);

                const targetDriftVol = isDrifting && speedRatio > 0.35 ? 0.045 : 0.0001;
                this.driftNoiseGain.gain.setTargetAtTime(targetDriftVol, now, 0.06);
            }

            playCoinChime() {
                if (this.muted) return;
                this.init();
                const now = this.ctx.currentTime;
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(987.77, now); // B5
                osc.frequency.setValueAtTime(1318.51, now + 0.065); // E6

                gain.gain.setValueAtTime(0.11, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

                osc.connect(gain);
                gain.connect(this.ctx.destination);
                osc.start(now);
                osc.stop(now + 0.3);
            }

            playNitroWhoosh() {
                if (this.muted) return;
                this.init();
                const now = this.ctx.currentTime;
                // Sub bass punch + rising synth sweep
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(140, now);
                osc.frequency.exponentialRampToValueAtTime(42, now + 0.38);

                gain.gain.setValueAtTime(0.22, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

                osc.connect(gain);
                gain.connect(this.ctx.destination);
                osc.start(now);
                osc.stop(now + 0.44);
            }

            playCountdownBeep(finalGo = false) {
                if (this.muted) return;
                this.init();
                const now = this.ctx.currentTime;
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'square';
                osc.frequency.setValueAtTime(finalGo ? 880 : 440, now);

                gain.gain.setValueAtTime(0.08, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + (finalGo ? 0.38 : 0.18));

                osc.connect(gain);
                gain.connect(this.ctx.destination);
                osc.start(now);
                osc.stop(now + (finalGo ? 0.4 : 0.2));
            }

            playBump() {
                if (this.muted) return;
                this.init();
                const now = this.ctx.currentTime;
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(160, now);
                osc.frequency.exponentialRampToValueAtTime(65, now + 0.14);

                gain.gain.setValueAtTime(0.14, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

                osc.connect(gain);
                gain.connect(this.ctx.destination);
                osc.start(now);
                osc.stop(now + 0.16);
            }

            playVictoryFanfare() {
                if (this.muted) return;
                this.init();
                const notes = [523.25, 659.25, 783.99, 1046.50, 783.99, 1046.50];
                const times = [0, 0.11, 0.22, 0.34, 0.50, 0.64];
                notes.forEach((freq, idx) => {
                    const start = this.ctx.currentTime + times[idx];
                    const osc = this.ctx.createOscillator();
                    const gain = this.ctx.createGain();
                    osc.type = 'triangle';
                    osc.frequency.setValueAtTime(freq, start);

                    gain.gain.setValueAtTime(0.13, start);
                    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.32);

                    osc.connect(gain);
                    gain.connect(this.ctx.destination);
                    osc.start(start);
                    osc.stop(start + 0.34);
                });
            }
        }

        const audio = new ToyboxAudio();

        /**
         * ============================================================================
         * 2. RACER ARCHETYPES & GAME CONFIGURATION
         * ============================================================================
         */
        const RACERS = [
            {
                id: 'blaze',
                name: 'Blaze Cub',
                bodyColor: 0xef4444,
                accentColor: 0xfbbf24,
                earType: 'bear',
                maxSpeed: 64,
                accel: 34,
                turnSpeed: 2.35,
                driftGrip: 0.94,
                boostPower: 25
            },
            {
                id: 'bolt',
                name: 'Bolt Buggy',
                bodyColor: 0x0ea5e9,
                accentColor: 0xa3e635,
                earType: 'frog',
                maxSpeed: 61,
                accel: 36,
                turnSpeed: 2.65,
                driftGrip: 0.97,
                boostPower: 24
            },
            {
                id: 'mechabun',
                name: 'Mecha-Bun',
                bodyColor: 0xf8fafc,
                accentColor: 0xf97316,
                earType: 'bunny',
                maxSpeed: 68,
                accel: 31,
                turnSpeed: 2.15,
                driftGrip: 0.91,
                boostPower: 28
            }
        ];

        const AI_PRESETS = [
            { name: 'Pico Panda', bodyColor: 0x8b5cf6, accentColor: 0xfde047, earType: 'bear', baseSpeedFactor: 0.94 },
            { name: 'Sunny Duck', bodyColor: 0xfacc15, accentColor: 0xf97316, earType: 'frog', baseSpeedFactor: 0.90 },
            { name: 'Mochi Fox',  bodyColor: 0xec4899, accentColor: 0x38bdf8, earType: 'bunny', baseSpeedFactor: 0.87 }
        ];

        const gameState = {
            phase: 'title', // 'title' | 'countdown' | 'racing' | 'finished'
            mode: 'gp',     // 'gp' (3-Lap Grand Prix) | 'timetrial' (Free Time-Trial)
            selectedRacerIdx: 0,
            cameraMode: 'chase', // 'chase' | 'hood'
            raceTime: 0,
            totalLaps: 3,
            karts: [],
            boostPads: [],
            coins: [],
            particles: [],
            spectators: [],
            confetti: []
        };

        /**
         * ============================================================================
         * 3. THREE.JS SCENE, LIGHTING & TOYBOX ENVIRONMENT SETUP
         * ============================================================================
         */
        const canvas = document.getElementById('gameCanvas');
        const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
        renderer.setSize(window.innerWidth, window.innerHeight);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.12;

        const scene = new THREE.Scene();
        scene.background = new THREE.Color(0x60c5ff);
        scene.fog = new THREE.FogExp2(0x7dd3fc, 0.0021);

        const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.5, 900);

        // Warm sunny toy-world hemisphere + directional sunlight with crisp soft shadows
        const hemiLight = new THREE.HemisphereLight(0xffffff, 0x86efac, 0.88);
        hemiLight.position.set(0, 120, 0);
        scene.add(hemiLight);

        const dirLight = new THREE.DirectionalLight(0xfffbeb, 1.15);
        dirLight.position.set(110, 170, 95);
        dirLight.castShadow = true;
        dirLight.shadow.mapSize.width = 2048;
        dirLight.shadow.mapSize.height = 2048;
        dirLight.shadow.camera.near = 20;
        dirLight.shadow.camera.far = 480;
        const d = 190;
        dirLight.shadow.camera.left = -d;
        dirLight.shadow.camera.right = d;
        dirLight.shadow.camera.top = d;
        dirLight.shadow.camera.bottom = -d;
        dirLight.shadow.bias = -0.0005;
        scene.add(dirLight);

        // Soft stylized sky dome gradient
        const skyGeo = new THREE.SphereGeometry(520, 32, 20);
        const skyCanvas = document.createElement('canvas');
        skyCanvas.width = 32;
        skyCanvas.height = 256;
        const sCtx = skyCanvas.getContext('2d');
        const skyGrad = sCtx.createLinearGradient(0, 0, 0, 256);
        skyGrad.addColorStop(0.0, '#0284c7');
        skyGrad.addColorStop(0.45, '#38bdf8');
        skyGrad.addColorStop(0.72, '#bae6fd');
        skyGrad.addColorStop(1.0, '#fef08a');
        sCtx.fillStyle = skyGrad;
        sCtx.fillRect(0, 0, 32, 256);
        const skyTex = new THREE.CanvasTexture(skyCanvas);
        const skyDome = new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false }));
        scene.add(skyDome);

        // Toyroom Playmat Floor with colorful grid pattern
        const floorCanvas = document.createElement('canvas');
        floorCanvas.width = 512;
        floorCanvas.height = 512;
        const fCtx = floorCanvas.getContext('2d');
        fCtx.fillStyle = '#4ade80';
        fCtx.fillRect(0, 0, 512, 512);
        fCtx.fillStyle = '#22c55e';
        fCtx.fillRect(0, 0, 256, 256);
        fCtx.fillRect(256, 256, 256, 256);
        fCtx.strokeStyle = 'rgba(255,255,255,0.22)';
        fCtx.lineWidth = 6;
        fCtx.strokeRect(0, 0, 512, 512);
        const floorTex = new THREE.CanvasTexture(floorCanvas);
        floorTex.wrapS = THREE.RepeatWrapping;
        floorTex.wrapT = THREE.RepeatWrapping;
        floorTex.repeat.set(28, 28);

        const groundMesh = new THREE.Mesh(
            new THREE.PlaneGeometry(1100, 1100),
            new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.78, metalness: 0.05 })
        );
        groundMesh.rotation.x = -Math.PI / 2;
        groundMesh.position.y = -0.15;
        groundMesh.receiveShadow = true;
        scene.add(groundMesh);

        /**
         * ============================================================================
         * 4. CLOSED-LOOP 3D TOYBOX CIRCUIT GENERATOR (CatmullRomCurve3 + Curbs + Hills)
         * ============================================================================
         */
        const TRACK_WIDTH = 22;
        const TRACK_SAMPLES = 420;

        // Hand-tuned closed circuit waypoints with sweeping turns, S-bends, and playful hills
        const rawControlPoints = [
            new THREE.Vector3(0, 0.2, 0),
            new THREE.Vector3(0, 0.2, -75),
            new THREE.Vector3(35, 3.8, -145),   // Sunny Hill Climb
            new THREE.Vector3(105, 5.5, -165),  // Sky Bridge Crest
            new THREE.Vector3(165, 1.5, -125),
            new THREE.Vector3(175, 0.2, -55),
            new THREE.Vector3(125, 0.2, -10),   // Chicane Entry
            new THREE.Vector3(145, 0.2, 55),
            new THREE.Vector3(115, 2.8, 115),   // Toyblock Curve
            new THREE.Vector3(45, 1.8, 130),
            new THREE.Vector3(-15, 0.2, 95),
            new THREE.Vector3(-5, 0.2, 45)
        ];

        const trackCurve = new THREE.CatmullRomCurve3(rawControlPoints, true, 'catmullrom', 0.5);
        const trackTable = []; // Pre-sampled dense points for fast physics & minimap projection

        for (let i = 0; i < TRACK_SAMPLES; i++) {
            const t = i / TRACK_SAMPLES;
            const point = trackCurve.getPointAt(t);
            const tangent = trackCurve.getTangentAt(t).normalize();
            const right = new THREE.Vector3().crossVectors(tangent, new THREE.Vector3(0, 1, 0)).normalize();
            trackTable.push({ t, point, tangent, right });
        }

        function buildTrackGeometry() {
            const roadPositions = [];
            const roadNormals = [];
            const roadUvs = [];
            const roadIndices = [];

            const curbPositions = [];
            const curbColors = [];
            const curbIndices = [];

            const halfW = TRACK_WIDTH * 0.5;
            const curbW = 1.65;

            for (let i = 0; i <= TRACK_SAMPLES; i++) {
                const sample = trackTable[i % TRACK_SAMPLES];
                const { point, right } = sample;
                const vCoord = (i / TRACK_SAMPLES) * 48;

                // Road left & right edge
                const leftEdge = point.clone().addScaledVector(right, -halfW);
                const rightEdge = point.clone().addScaledVector(right, halfW);

                roadPositions.push(leftEdge.x, leftEdge.y + 0.04, leftEdge.z);
                roadPositions.push(rightEdge.x, rightEdge.y + 0.04, rightEdge.z);
                roadNormals.push(0, 1, 0, 0, 1, 0);
                roadUvs.push(0, vCoord, 1, vCoord);

                if (i < TRACK_SAMPLES) {
                    const base = i * 2;
                    roadIndices.push(base, base + 1, base + 2);
                    roadIndices.push(base + 1, base + 3, base + 2);
                }

                // Red & White Alternating Racing Curbs on both sides
                const isRed = Math.floor(i / 3) % 2 === 0;
                const cR = isRed ? 0.95 : 0.98;
                const cG = isRed ? 0.22 : 0.98;
                const cB = isRed ? 0.26 : 0.98;

                const lOuter = point.clone().addScaledVector(right, -(halfW + curbW));
                const rOuter = point.clone().addScaledVector(right, halfW + curbW);

                curbPositions.push(
                    lOuter.x, lOuter.y + 0.08, lOuter.z,
                    leftEdge.x, leftEdge.y + 0.08, leftEdge.z,
                    rightEdge.x, rightEdge.y + 0.08, rightEdge.z,
                    rOuter.x, rOuter.y + 0.08, rOuter.z
                );
                for (let k = 0; k < 4; k++) curbColors.push(cR, cG, cB);

                if (i < TRACK_SAMPLES) {
                    const cb = i * 4;
                    // Left curb quad
                    curbIndices.push(cb, cb + 1, cb + 4, cb + 1, cb + 5, cb + 4);
                    // Right curb quad
                    curbIndices.push(cb + 2, cb + 3, cb + 6, cb + 3, cb + 7, cb + 6);
                }

                // Toy Guardrail Posts every 10 samples
                if (i < TRACK_SAMPLES && i % 10 === 0) {
                    const postGeo = new THREE.CylinderGeometry(0.42, 0.48, 1.5, 10);
                    const postMat = new THREE.MeshStandardMaterial({
                        color: isRed ? 0xf43f5e : 0x38bdf8,
                        roughness: 0.35
                    });
                    [-1, 1].forEach(side => {
                        const postPos = point.clone().addScaledVector(right, side * (halfW + curbW + 0.75));
                        const post = new THREE.Mesh(postGeo, postMat);
                        post.position.set(postPos.x, postPos.y + 0.75, postPos.z);
                        post.castShadow = true;
                        scene.add(post);
                    });
                }
            }

            // Procedural Asphalt Texture with crisp white center dashes
            const roadCanvas = document.createElement('canvas');
            roadCanvas.width = 256;
            roadCanvas.height = 256;
            const rCtx = roadCanvas.getContext('2d');
            rCtx.fillStyle = '#334155';
            rCtx.fillRect(0, 0, 256, 256);
            // Subtle glossy sheen lines
            rCtx.fillStyle = '#3b4a61';
            rCtx.fillRect(22, 0, 212, 256);
            // Center dashed stripe
            rCtx.fillStyle = '#f8fafc';
            rCtx.fillRect(123, 20, 10, 96);
            rCtx.fillRect(123, 148, 10, 96);

            const roadTex = new THREE.CanvasTexture(roadCanvas);
            roadTex.wrapS = THREE.RepeatWrapping;
            roadTex.wrapT = THREE.RepeatWrapping;
            roadTex.anisotropy = 8;

            const roadGeo = new THREE.BufferGeometry();
            roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPositions, 3));
            roadGeo.setAttribute('normal', new THREE.Float32BufferAttribute(roadNormals, 3));
            roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUvs, 2));
            roadGeo.setIndex(roadIndices);

            const roadMesh = new THREE.Mesh(
                roadGeo,
                new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.48, metalness: 0.08 })
            );
            roadMesh.receiveShadow = true;
            scene.add(roadMesh);

            const curbGeo = new THREE.BufferGeometry();
            curbGeo.setAttribute('position', new THREE.Float32BufferAttribute(curbPositions, 3));
            curbGeo.setAttribute('color', new THREE.Float32BufferAttribute(curbColors, 3));
            curbGeo.setIndex(curbIndices);
            curbGeo.computeVertexNormals();

            const curbMesh = new THREE.Mesh(
                curbGeo,
                new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 })
            );
            curbMesh.receiveShadow = true;
            scene.add(curbMesh);

            // Checkered Start / Finish Arch Banner
            const startSample = trackTable[0];
            const archGroup = new THREE.Group();
            archGroup.position.copy(startSample.point);
            const angle = Math.atan2(startSample.tangent.x, startSample.tangent.z);
            archGroup.rotation.y = angle;

            const pillarGeo = new THREE.BoxGeometry(1.6, 12, 1.6);
            const pillarMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.3 });
            const leftPillar = new THREE.Mesh(pillarGeo, pillarMat);
            leftPillar.position.set(-halfW - 1.4, 6, 0);
            leftPillar.castShadow = true;
            const rightPillar = new THREE.Mesh(pillarGeo, pillarMat);
            rightPillar.position.set(halfW + 1.4, 6, 0);
            rightPillar.castShadow = true;

            // Checkered banner texture
            const chkCanvas = document.createElement('canvas');
            chkCanvas.width = 256;
            chkCanvas.height = 64;
            const cCtx = chkCanvas.getContext('2d');
            for (let y = 0; y < 4; y++) {
                for (let x = 0; x < 16; x++) {
                    cCtx.fillStyle = (x + y) % 2 === 0 ? '#ffffff' : '#0f172a';
                    cCtx.fillRect(x * 16, y * 16, 16, 16);
                }
            }
            const chkTex = new THREE.CanvasTexture(chkCanvas);
            const topBanner = new THREE.Mesh(
                new THREE.BoxGeometry(TRACK_WIDTH + 4.4, 3.2, 1.4),
                new THREE.MeshStandardMaterial({ map: chkTex, roughness: 0.3 })
            );
            topBanner.position.set(0, 11.2, 0);
            topBanner.castShadow = true;

            // Road checkered line
            const roadLine = new THREE.Mesh(
                new THREE.PlaneGeometry(TRACK_WIDTH, 3.2),
                new THREE.MeshStandardMaterial({ map: chkTex, roughness: 0.5 })
            );
            roadLine.rotation.x = -Math.PI / 2;
            roadLine.position.y = 0.07;

            archGroup.add(leftPillar, rightPillar, topBanner, roadLine);
            scene.add(archGroup);
        }
        buildTrackGeometry();

        /**
         * ============================================================================
         * 5. TOY-WORLD PROPS: GIANT BLOCKS, PENCILS, TREES, BOOST PADS & COINS
         * ============================================================================
         */
        function populateToyWorld() {
            const blockColors = [0xf43f5e, 0x3b82f6, 0xfacc15, 0xa855f7, 0xf97316, 0x14b8a6];

            // 1. Giant Wooden Building Blocks & Toy Trees placed safely outside the track
            for (let i = 0; i < 65; i++) {
                const angle = (i / 65) * Math.PI * 2;
                const radius = 38 + Math.random() * 185;
                const cx = 65 + Math.cos(angle) * radius;
                const cz = -15 + Math.sin(angle) * radius;

                // Ensure prop is at least 18 units away from any track centerline point
                let tooClose = false;
                for (let s = 0; s < TRACK_SAMPLES; s += 6) {
                    const p = trackTable[s].point;
                    if (Math.hypot(cx - p.x, cz - p.z) < TRACK_WIDTH * 0.85 + 6) {
                        tooClose = true;
                        break;
                    }
                }
                if (tooClose) continue;

                const roll = Math.random();
                if (roll < 0.42) {
                    // Giant Alphabet / Toy Building Block Stack
                    const size = 5 + Math.random() * 6;
                    const color = blockColors[i % blockColors.length];
                    const block = new THREE.Mesh(
                        new THREE.BoxGeometry(size, size, size),
                        new THREE.MeshStandardMaterial({ color, roughness: 0.35 })
                    );
                    block.position.set(cx, size * 0.5, cz);
                    block.rotation.y = Math.random() * Math.PI;
                    block.castShadow = true;
                    block.receiveShadow = true;
                    scene.add(block);

                    if (Math.random() > 0.45) {
                        const topBlock = new THREE.Mesh(
                            new THREE.ConeGeometry(size * 0.65, size * 0.9, 4),
                            new THREE.MeshStandardMaterial({ color: blockColors[(i + 2) % blockColors.length], roughness: 0.35 })
                        );
                        topBlock.position.set(cx, size + size * 0.45, cz);
                        topBlock.rotation.y = block.rotation.y;
                        topBlock.castShadow = true;
                        scene.add(topBlock);
                    }
                } else if (roll < 0.75) {
                    // Cute Stylized Toy Lollipop / Puff Tree
                    const treeGroup = new THREE.Group();
                    const trunk = new THREE.Mesh(
                        new THREE.CylinderGeometry(0.7, 1.0, 5.5, 8),
                        new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.7 })
                    );
                    trunk.position.y = 2.75;
                    trunk.castShadow = true;

                    const foliageColor = Math.random() > 0.3 ? 0x10b981 : 0xf472b6;
                    const crown = new THREE.Mesh(
                        new THREE.DodecahedronGeometry(3.6 + Math.random() * 1.5, 1),
                        new THREE.MeshStandardMaterial({ color: foliageColor, roughness: 0.5 })
                    );
                    crown.position.y = 6.8;
                    crown.castShadow = true;

                    treeGroup.add(trunk, crown);
                    treeGroup.position.set(cx, 0, cz);
                    scene.add(treeGroup);
                } else {
                    // Oversized Colored Toy Pencil
                    const pencilGroup = new THREE.Group();
                    const pColor = blockColors[i % blockColors.length];
                    const shaft = new THREE.Mesh(
                        new THREE.CylinderGeometry(1.1, 1.1, 14, 6),
                        new THREE.MeshStandardMaterial({ color: pColor, roughness: 0.3 })
                    );
                    shaft.position.y = 7;
                    shaft.castShadow = true;

                    const woodCone = new THREE.Mesh(
                        new THREE.ConeGeometry(1.1, 3.0, 6),
                        new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.5 })
                    );
                    woodCone.position.y = 15.5;

                    const tip = new THREE.Mesh(
                        new THREE.ConeGeometry(0.38, 1.05, 6),
                        new THREE.MeshStandardMaterial({ color: pColor })
                    );
                    tip.position.y = 16.5;

                    pencilGroup.add(shaft, woodCone, tip);
                    pencilGroup.position.set(cx, 0, cz);
                    pencilGroup.rotation.z = (Math.random() - 0.5) * 0.25;
                    pencilGroup.rotation.x = (Math.random() - 0.5) * 0.25;
                    scene.add(pencilGroup);
                }
            }

            // 2. Cheering Cute Cube Spectators along the Grandstand straights
            for (let s = 15; s < TRACK_SAMPLES; s += 28) {
                const sample = trackTable[s];
                const side = (s / 28) % 2 === 0 ? 1 : -1;
                const basePos = sample.point.clone().addScaledVector(sample.right, side * (TRACK_WIDTH * 0.5 + 4.8));

                for (let c = 0; c < 3; c++) {
                    const specPos = basePos.clone().addScaledVector(sample.tangent, (c - 1) * 2.5);
                    const specGroup = new THREE.Group();
                    const color = blockColors[(s + c) % blockColors.length];

                    const cubeBody = new THREE.Mesh(
                        new THREE.BoxGeometry(1.4, 1.4, 1.4),
                        new THREE.MeshStandardMaterial({ color, roughness: 0.3 })
                    );
                    cubeBody.position.y = 0.7;
                    cubeBody.castShadow = true;

                    // Cute big eyes
                    const eyeGeo = new THREE.SphereGeometry(0.18, 8, 8);
                    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
                    const e1 = new THREE.Mesh(eyeGeo, eyeMat);
                    e1.position.set(-0.3, 0.85, 0.7);
                    const e2 = new THREE.Mesh(eyeGeo, eyeMat);
                    e2.position.set(0.3, 0.85, 0.7);

                    specGroup.add(cubeBody, e1, e2);
                    specGroup.position.copy(specPos);
                    specGroup.lookAt(sample.point.x, specPos.y, sample.point.z);
                    scene.add(specGroup);

                    gameState.spectators.push({
                        mesh: specGroup,
                        baseY: specPos.y,
                        phase: Math.random() * Math.PI * 2
                    });
                }
            }

            // 3. Floating Rotating Star-Boost Pads on the Track
            const padIndices = [38, 108, 185, 265, 348];
            padIndices.forEach((idx, i) => {
                const sample = trackTable[idx];
                const lateral = ((i % 3) - 1) * 4.5;
                const pos = sample.point.clone().addScaledVector(sample.right, lateral);

                const padGroup = new THREE.Group();
                padGroup.position.set(pos.x, pos.y + 0.15, pos.z);
                padGroup.rotation.y = Math.atan2(sample.tangent.x, sample.tangent.z);

                const basePlate = new THREE.Mesh(
                    new THREE.CylinderGeometry(2.6, 2.8, 0.2, 16),
                    new THREE.MeshStandardMaterial({
                        color: 0x06b6d4,
                        emissive: 0x0284c7,
                        emissiveIntensity: 0.7,
                        roughness: 0.2
                    })
                );

                // Floating rotating star emblem above pad
                const starMesh = new THREE.Mesh(
                    new THREE.OctahedronGeometry(1.15, 0),
                    new THREE.MeshStandardMaterial({
                        color: 0xfef08a,
                        emissive: 0xf59e0b,
                        emissiveIntensity: 0.8
                    })
                );
                starMesh.position.y = 1.4;

                padGroup.add(basePlate, starMesh);
                scene.add(padGroup);

                gameState.boostPads.push({
                    pos: padGroup.position,
                    starMesh,
                    radius: 3.3
                });
            });

            // 4. Spinning Collectible Turbo Coins along racing lines
            for (let s = 22; s < TRACK_SAMPLES - 15; s += 18) {
                const sample = trackTable[s];
                const wave = Math.sin(s * 0.08) * 5.2;
                const pos = sample.point.clone().addScaledVector(sample.right, wave);

                const coinMesh = new THREE.Mesh(
                    new THREE.CylinderGeometry(0.95, 0.95, 0.28, 16),
                    new THREE.MeshStandardMaterial({
                        color: 0xfacc15,
                        emissive: 0xd97706,
                        emissiveIntensity: 0.35,
                        metalness: 0.6,
                        roughness: 0.2
                    })
                );
                coinMesh.rotation.z = Math.PI / 2;
                coinMesh.position.set(pos.x, pos.y + 1.15, pos.z);
                coinMesh.castShadow = true;
                scene.add(coinMesh);

                gameState.coins.push({
                    mesh: coinMesh,
                    baseY: pos.y + 1.15,
                    active: true,
                    respawnTimer: 0
                });
            }
        }
        populateToyWorld();

        /**
         * ============================================================================
         * 6. CUTE CHIBI 3D KART BUILDER (Big Expressive Eyes, Oversized Wheels, Ears)
         * ============================================================================
         */
        function createChibiKartMesh(config) {
            const root = new THREE.Group();
            const chassis = new THREE.Group(); // Tilts dynamically during steering & acceleration!
            root.add(chassis);

            const bodyMat = new THREE.MeshStandardMaterial({
                color: config.bodyColor,
                roughness: 0.25,
                metalness: 0.12
            });
            const accentMat = new THREE.MeshStandardMaterial({
                color: config.accentColor,
                roughness: 0.3
            });

            // Chunky rounded toy chassis
            const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.85, 3.6), bodyMat);
            lowerBody.position.y = 0.78;
            lowerBody.castShadow = true;
            chassis.add(lowerBody);

            // Front nose bumper
            const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.45, 0.7), accentMat);
            bumper.position.set(0, 0.62, 1.85);
            bumper.castShadow = true;
            chassis.add(bumper);

            // Cute chibi cabin dome
            const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.85, 1.85), bodyMat);
            cabin.position.set(0, 1.48, -0.2);
            cabin.castShadow = true;
            chassis.add(cabin);

            // Glossy visor windshield
            const visor = new THREE.Mesh(
                new THREE.BoxGeometry(1.62, 0.52, 0.2),
                new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.8 })
            );
            visor.position.set(0, 1.48, 0.72);
            chassis.add(visor);

            // Big Expressive Headlight Eyes!
            const eyeWhiteGeo = new THREE.SphereGeometry(0.34, 14, 14);
            const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
            const pupilGeo = new THREE.SphereGeometry(0.18, 12, 12);
            const pupilMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });

            [-0.68, 0.68].forEach(xOff => {
                const eye = new THREE.Mesh(eyeWhiteGeo, eyeWhiteMat);
                eye.position.set(xOff, 0.96, 1.76);
                const pupil = new THREE.Mesh(pupilGeo, pupilMat);
                pupil.position.set(xOff, 0.96, 1.98);
                chassis.add(eye, pupil);
            });

            // Character Roof Ears (Bear / Frog / Bunny)
            if (config.earType === 'bear') {
                [-0.6, 0.6].forEach(xOff => {
                    const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 14), accentMat);
                    ear.rotation.x = Math.PI / 2;
                    ear.position.set(xOff, 2.02, -0.2);
                    chassis.add(ear);
                });
            } else if (config.earType === 'frog') {
                [-0.52, 0.52].forEach(xOff => {
                    const bulge = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 12), accentMat);
                    bulge.position.set(xOff, 1.98, 0.2);
                    chassis.add(bulge);
                });
            } else if (config.earType === 'bunny') {
                [-0.45, 0.45].forEach((xOff, idx) => {
                    const ear = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.15, 0.22), accentMat);
                    ear.position.set(xOff, 2.38, -0.35);
                    ear.rotation.x = -0.28;
                    ear.rotation.z = idx === 0 ? 0.14 : -0.14;
                    chassis.add(ear);
                });
            }

            // Rear Spoiler Wing & Twin Turbo Exhaust Pipes
            const wing = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.18, 0.55), accentMat);
            wing.position.set(0, 1.72, -1.75);
            wing.castShadow = true;
            chassis.add(wing);

            const pipeGeo = new THREE.CylinderGeometry(0.2, 0.24, 0.65, 10);
            const pipeMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8, roughness: 0.2 });
            const flameGeo = new THREE.ConeGeometry(0.24, 1.1, 8);
            const flameMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

            const flames = [];
            [-0.48, 0.48].forEach(xOff => {
                const pipe = new THREE.Mesh(pipeGeo, pipeMat);
                pipe.rotation.x = Math.PI / 2;
                pipe.position.set(xOff, 0.78, -1.92);
                chassis.add(pipe);

                const flame = new THREE.Mesh(flameGeo, flameMat);
                flame.rotation.x = -Math.PI / 2;
                flame.position.set(xOff, 0.78, -2.55);
                flame.visible = false;
                chassis.add(flame);
                flames.push(flame);
            });

            // Oversized Chunky Toy Wheels
            const wheels = [];
            const tireGeo = new THREE.CylinderGeometry(0.62, 0.62, 0.52, 16);
            const tireMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65 });
            const hubGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.55, 12);

            const wheelOffsets = [
                { x: -1.28, y: 0.62, z: 1.18, front: true },
                { x:  1.28, y: 0.62, z: 1.18, front: true },
                { x: -1.32, y: 0.62, z: -1.18, front: false },
                { x:  1.32, y: 0.62, z: -1.18, front: false }
            ];

            wheelOffsets.forEach(w => {
                const wheelPivot = new THREE.Group();
                wheelPivot.position.set(w.x, w.y, w.z);

                const tire = new THREE.Mesh(tireGeo, tireMat);
                tire.rotation.z = Math.PI / 2;
                tire.castShadow = true;

                const hub = new THREE.Mesh(hubGeo, accentMat);
                hub.rotation.z = Math.PI / 2;

                wheelPivot.add(tire, hub);
                root.add(wheelPivot);
                wheels.push({ pivot: wheelPivot, tire, hub, front: w.front });
            });

            scene.add(root);
            return { root, chassis, wheels, flames, flameMat };
        }

        /**
         * ============================================================================
         * 7. TRACK SPATIAL QUERY & PARTICLE EFFECTS
         * ============================================================================
         */
        function getClosestTrackSample(pos) {
            let bestIdx = 0;
            let bestDistSq = Infinity;
            for (let i = 0; i < TRACK_SAMPLES; i++) {
                const p = trackTable[i].point;
                const dx = pos.x - p.x;
                const dz = pos.z - p.z;
                const dSq = dx * dx + dz * dz;
                if (dSq < bestDistSq) {
                    bestDistSq = dSq;
                    bestIdx = i;
                }
            }
            return { sample: trackTable[bestIdx], index: bestIdx, dist: Math.sqrt(bestDistSq) };
        }

        const particleGeo = new THREE.SphereGeometry(0.28, 6, 6);
        function spawnParticle(pos, vel, colorHex, scale = 1.0, life = 0.45) {
            const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9 });
            const mesh = new THREE.Mesh(particleGeo, mat);
            mesh.position.copy(pos);
            mesh.scale.setScalar(scale);
            scene.add(mesh);
            gameState.particles.push({ mesh, vel, life, maxLife: life });
        }

        function spawnConfettiBurst() {
            const colors = [0xf43f5e, 0xfacc15, 0x38bdf8, 0xa855f7, 0x4ade80];
            const player = gameState.karts[0];
            for (let i = 0; i < 65; i++) {
                const mat = new THREE.MeshBasicMaterial({ color: colors[i % colors.length], side: THREE.DoubleSide });
                const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.35), mat);
                mesh.position.set(
                    player.pos.x + (Math.random() - 0.5) * 24,
                    player.pos.y + 8 + Math.random() * 14,
                    player.pos.z + (Math.random() - 0.5) * 24
                );
                scene.add(mesh);
                gameState.confetti.push({
                    mesh,
                    vy: -(3 + Math.random() * 5),
                    vx: (Math.random() - 0.5) * 4,
                    vz: (Math.random() - 0.5) * 4,
                    spin: (Math.random() - 0.5) * 8
                });
            }
        }

        /**
         * ============================================================================
         * 8. RACE INITIALIZATION & KART PHYSICS ENGINE
         * ============================================================================
         */
        function clearExistingKarts() {
            gameState.karts.forEach(k => scene.remove(k.visual.root));
            gameState.karts = [];
            gameState.confetti.forEach(c => scene.remove(c.mesh));
            gameState.confetti = [];
        }

        function setupRaceEntities() {
            clearExistingKarts();

            const playerSpec = RACERS[gameState.selectedRacerIdx];
            const participants = [
                { isPlayer: true, ...playerSpec, lateralOffset: -3.6, startIndex: TRACK_SAMPLES - 8 }
            ];

            if (gameState.mode === 'gp') {
                AI_PRESETS.forEach((ai, idx) => {
                    participants.push({
                        isPlayer: false,
                        name: ai.name,
                        bodyColor: ai.bodyColor,
                        accentColor: ai.accentColor,
                        earType: ai.earType,
                        maxSpeed: playerSpec.maxSpeed * ai.baseSpeedFactor,
                        accel: 32,
                        turnSpeed: 2.5,
                        driftGrip: 0.95,
                        boostPower: 22,
                        lateralOffset: idx === 0 ? 3.6 : (idx === 1 ? -3.6 : 3.6),
                        startIndex: TRACK_SAMPLES - (idx === 0 ? 8 : 16),
                        aiLaneOffset: (idx - 1) * 4.2,
                        aiSkill: ai.baseSpeedFactor
                    });
                });
            }

            participants.forEach((p, idx) => {
                const sample = trackTable[p.startIndex % TRACK_SAMPLES];
                const spawnPos = sample.point.clone().addScaledVector(sample.right, p.lateralOffset);
                const heading = Math.atan2(sample.tangent.x, sample.tangent.z);
                const visual = createChibiKartMesh(p);
                visual.root.position.copy(spawnPos);
                visual.root.rotation.y = heading;

                gameState.karts.push({
                    ...p,
                    visual,
                    pos: spawnPos.clone(),
                    heading,
                    speed: 0,
                    steerAngle: 0,
                    isDrifting: false,
                    driftDir: 0,
                    driftCharge: 0,
                    nitro: 100,
                    boostTimer: 0,
                    coins: 0,
                    lap: 1,
                    lastSampleIdx: p.startIndex,
                    totalProgress: p.startIndex - TRACK_SAMPLES, // Negative before crossing start line
                    finished: false,
                    finishTime: 0,
                    wrongWay: false
                });
            });

            // Reset coins
            gameState.coins.forEach(c => {
                c.active = true;
                c.mesh.visible = true;
            });
        }

        // Input State (Keyboard + Touch)
        const keys = {
            up: false,
            down: false,
            left: false,
            right: false,
            drift: false,
            nitro: false
        };

        window.addEventListener('keydown', e => {
            const k = e.key.toLowerCase();
            if (k === 'w' || e.key === 'ArrowUp') keys.up = true;
            if (k === 's' || e.key === 'ArrowDown') keys.down = true;
            if (k === 'a' || e.key === 'ArrowLeft') keys.left = true;
            if (k === 'd' || e.key === 'ArrowRight') keys.right = true;
            if (e.code === 'Space') keys.drift = true;
            if (e.key === 'Shift' || k === 'n') keys.nitro = true;
            if (k === 'c') toggleCameraMode();
            if (k === 'r') resetPlayerOnTrack();
        });

        window.addEventListener('keyup', e => {
            const k = e.key.toLowerCase();
            if (k === 'w' || e.key === 'ArrowUp') keys.up = false;
            if (k === 's' || e.key === 'ArrowDown') keys.down = false;
            if (k === 'a' || e.key === 'ArrowLeft') keys.left = false;
            if (k === 'd' || e.key === 'ArrowRight') keys.right = false;
            if (e.code === 'Space') keys.drift = false;
            if (e.key === 'Shift' || k === 'n') keys.nitro = false;
        });

        function bindTouchButton(id, keyName) {
            const el = document.getElementById(id);
            const setTrue = e => { e.preventDefault(); audio.init(); keys[keyName] = true; };
            const setFalse = e => { e.preventDefault(); keys[keyName] = false; };
            el.addEventListener('touchstart', setTrue, { passive: false });
            el.addEventListener('touchend', setFalse, { passive: false });
            el.addEventListener('mousedown', setTrue);
            el.addEventListener('mouseup', setFalse);
            el.addEventListener('mouseleave', setFalse);
        }
        bindTouchButton('touchLeft', 'left');
        bindTouchButton('touchRight', 'right');
        bindTouchButton('touchGas', 'up');
        bindTouchButton('touchDrift', 'drift');
        bindTouchButton('touchNitro', 'nitro');

        function resetPlayerOnTrack() {
            const player = gameState.karts[0];
            if (!player) return;
            const closest = getClosestTrackSample(player.pos);
            player.pos.copy(closest.sample.point);
            player.heading = Math.atan2(closest.sample.tangent.x, closest.sample.tangent.z);
            player.speed = 0;
            player.isDrifting = false;
            player.driftCharge = 0;
            audio.playBump();
        }

        function triggerBoost(kart, duration, powerBonus = 0, playSound = false) {
            kart.boostTimer = Math.max(kart.boostTimer, duration);
            kart.speed = Math.max(kart.speed, kart.maxSpeed + kart.boostPower + powerBonus);
            if (playSound && kart.isPlayer) audio.playNitroWhoosh();
        }

        function updateKartPhysics(kart, dt, playerRank = 1) {
            const canMove = gameState.phase === 'racing' || gameState.phase === 'finished';

            // Determine control inputs (Player vs Smart Rubber-Banding AI)
            let throttle = 0;
            let steerInput = 0;
            let wantDrift = false;
            let wantNitro = false;

            if (canMove) {
                if (kart.isPlayer && !kart.finished) {
                    if (keys.up) throttle += 1;
                    if (keys.down) throttle -= 0.75;
                    if (keys.left) steerInput += 1;
                    if (keys.right) steerInput -= 1;
                    wantDrift = keys.drift;
                    wantNitro = keys.nitro;
                } else {
                    // AI Navigation along lookahead point on CatmullRomCurve3
                    throttle = 1;
                    const closest = getClosestTrackSample(kart.pos);
                    const lookAheadIdx = (closest.index + 16) % TRACK_SAMPLES;
                    const targetSample = trackTable[lookAheadIdx];
                    const targetPos = targetSample.point.clone().addScaledVector(targetSample.right, kart.aiLaneOffset || 0);

                    const toTargetX = targetPos.x - kart.pos.x;
                    const toTargetZ = targetPos.z - kart.pos.z;
                    const desiredHeading = Math.atan2(toTargetX, toTargetZ);

                    let angleDiff = desiredHeading - kart.heading;
                    while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
                    while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

                    steerInput = Math.max(-1, Math.min(1, angleDiff * 2.4));
                    if (Math.abs(angleDiff) > 0.42 && kart.speed > 38) {
                        wantDrift = true;
                    }
                    // AI occasionally fires Nitro on straightaways
                    if (Math.abs(angleDiff) < 0.12 && kart.nitro > 75 && Math.random() < 0.015) {
                        wantNitro = true;
                    }
                }
            }

            // Dynamic Rubber-banding for AI so races stay exciting
            let effectiveMaxSpeed = kart.maxSpeed;
            if (!kart.isPlayer && gameState.karts.length > 1) {
                const playerProgress = gameState.karts[0].totalProgress;
                const diff = playerProgress - kart.totalProgress;
                if (diff > 35) effectiveMaxSpeed *= 1.09;       // Catch up if far behind
                else if (diff < -45) effectiveMaxSpeed *= 0.93; // Ease up slightly if far ahead
            }

            // Coin speed bonus (up to +10% top speed at 10+ coins)
            effectiveMaxSpeed += Math.min(kart.coins, 10) * 0.55;

            // Nitro Boost activation
            if (wantNitro && kart.nitro > 8 && canMove) {
                kart.nitro = Math.max(0, kart.nitro - dt * 34);
                kart.boostTimer = Math.max(kart.boostTimer, 0.15);
                if (kart.isPlayer && kart.boostTimer <= 0.16 && Math.random() < 0.25) {
                    // Subtle feedback
                }
            } else {
                // Slowly regenerate nitro naturally
                kart.nitro = Math.min(100, kart.nitro + dt * 4.5);
            }

            if (kart.boostTimer > 0) {
                kart.boostTimer -= dt;
                effectiveMaxSpeed += kart.boostPower;
                kart.speed += (effectiveMaxSpeed - kart.speed) * Math.min(1, dt * 7);
            } else {
                // Normal acceleration / braking / friction
                if (throttle > 0) {
                    kart.speed += kart.accel * throttle * dt;
                } else if (throttle < 0) {
                    kart.speed += kart.accel * 1.3 * throttle * dt;
                } else {
                    kart.speed *= Math.pow(0.25, dt);
                }
                if (kart.speed > effectiveMaxSpeed) {
                    kart.speed += (effectiveMaxSpeed - kart.speed) * Math.min(1, dt * 4);
                }
                if (kart.speed < -22) kart.speed = -22;
            }

            // Drift & Mini-Turbo Spark Charging System
            if (wantDrift && Math.abs(kart.speed) > 26 && (Math.abs(steerInput) > 0.15 || kart.isDrifting)) {
                if (!kart.isDrifting) {
                    kart.isDrifting = true;
                    kart.driftDir = steerInput >= 0 ? 1 : -1;
                }
                kart.driftCharge += dt;
                const driftSteer = (kart.driftDir * 0.85 + steerInput * 0.55) * kart.turnSpeed * 1.18;
                kart.heading += driftSteer * dt;

                // Spawn colored drift sparks (Blue -> Orange -> Purple!)
                let sparkColor = 0x38bdf8; // Level 1: Blue
                if (kart.driftCharge > 1.6) sparkColor = 0xc084fc; // Level 3: Purple Ultra-Mini-Turbo
                else if (kart.driftCharge > 0.8) sparkColor = 0xf97316; // Level 2: Orange Super-Mini-Turbo

                if (Math.random() < 0.7) {
                    const backOffset = new THREE.Vector3(
                        Math.sin(kart.heading) * -1.5 + (Math.random() - 0.5) * 1.4,
                        0.3,
                        Math.cos(kart.heading) * -1.5 + (Math.random() - 0.5) * 1.4
                    );
                    spawnParticle(
                        kart.pos.clone().add(backOffset),
                        new THREE.Vector3((Math.random() - 0.5) * 4, 2 + Math.random() * 2, (Math.random() - 0.5) * 4),
                        sparkColor,
                        0.95,
                        0.28
                    );
                }
            } else {
                // Release Mini-Turbo boost upon ending a charged drift!
                if (kart.isDrifting && kart.driftCharge > 0.45) {
                    const bonus = kart.driftCharge > 1.6 ? 10 : (kart.driftCharge > 0.8 ? 5 : 2);
                    const dur = kart.driftCharge > 1.6 ? 1.25 : (kart.driftCharge > 0.8 ? 0.85 : 0.5);
                    kart.nitro = Math.min(100, kart.nitro + 16);
                    triggerBoost(kart, dur, bonus, true);
                }
                kart.isDrifting = false;
                kart.driftCharge = 0;

                // Standard steering
                const speedFactor = Math.min(1, Math.abs(kart.speed) / 14);
                const reverseSign = kart.speed >= -0.5 ? 1 : -1;
                kart.heading += steerInput * kart.turnSpeed * speedFactor * reverseSign * dt;
            }

            // Advance position along forward + slight drift slide vector
            const visualYaw = kart.heading + (kart.isDrifting ? kart.driftDir * 0.26 : 0);
            const moveDirX = Math.sin(kart.heading);
            const moveDirZ = Math.cos(kart.heading);

            kart.pos.x += moveDirX * kart.speed * dt;
            kart.pos.z += moveDirZ * kart.speed * dt;

            // Track elevation snap & bouncy guardrail wall collision
            const closest = getClosestTrackSample(kart.pos);
            const { sample, index } = closest;
            const relVec = new THREE.Vector3().subVectors(kart.pos, sample.point);
            const lateralDist = relVec.dot(sample.right);
            const maxAllowedLateral = TRACK_WIDTH * 0.5 + 0.6;

            if (Math.abs(lateralDist) > maxAllowedLateral) {
                const sign = Math.sign(lateralDist);
                const pushBack = (Math.abs(lateralDist) - maxAllowedLateral);
                kart.pos.addScaledVector(sample.right, -sign * pushBack);
                kart.speed *= 0.86;
                if (kart.isPlayer && pushBack > 0.35) audio.playBump();
            }

            // Smooth vertical height tracking over hills
            kart.pos.y += (sample.point.y - kart.pos.y) * Math.min(1, dt * 18);

            // Lap & Progress Calculation
            let deltaIdx = index - kart.lastSampleIdx;
            if (deltaIdx < -TRACK_SAMPLES * 0.5) deltaIdx += TRACK_SAMPLES;
            if (deltaIdx > TRACK_SAMPLES * 0.5) deltaIdx -= TRACK_SAMPLES;
            kart.totalProgress += deltaIdx;
            kart.lastSampleIdx = index;

            const computedLap = Math.floor(kart.totalProgress / TRACK_SAMPLES) + 1;
            if (computedLap > kart.lap) {
                kart.lap = computedLap;
                if (kart.isPlayer && gameState.mode === 'gp') {
                    if (kart.lap > gameState.totalLaps && !kart.finished) {
                        kart.finished = true;
                        kart.finishTime = gameState.raceTime;
                        finishGrandPrix();
                    } else {
                        audio.playCoinChime();
                    }
                }
            }

            // Wrong-way detection for player
            if (kart.isPlayer) {
                const forwardDot = moveDirX * sample.tangent.x + moveDirZ * sample.tangent.z;
                kart.wrongWay = kart.speed > 10 && forwardDot < -0.35;
            }

            // Check Boost Pads
            gameState.boostPads.forEach(pad => {
                if (kart.pos.distanceTo(pad.pos) < pad.radius) {
                    if (kart.boostTimer < 0.7) {
                        kart.nitro = Math.min(100, kart.nitro + 25);
                        triggerBoost(kart, 1.15, 8, true);
                    }
                }
            });

            // Check Collectible Coins
            gameState.coins.forEach(coin => {
                if (coin.active && kart.pos.distanceTo(coin.mesh.position) < 2.4) {
                    coin.active = false;
                    coin.mesh.visible = false;
                    coin.respawnTimer = 8.0;
                    kart.coins++;
                    kart.nitro = Math.min(100, kart.nitro + 12);
                    if (kart.isPlayer) audio.playCoinChime();
                }
            });

            // Update 3D Visual Transform, Wheel Spin, Suspension Tilt & Exhaust Flames
            kart.visual.root.position.copy(kart.pos);
            kart.visual.root.rotation.y = visualYaw;

            // Pitch slope to match track hill
            const nextSample = trackTable[(index + 4) % TRACK_SAMPLES];
            const slopeAngle = Math.atan2(nextSample.point.y - sample.point.y, 4.2);
            kart.visual.root.rotation.x = -slopeAngle;

            // Cute bouncy body roll on turns & pitch back on boost
            const targetRoll = -steerInput * 0.14 * Math.min(1, Math.abs(kart.speed) / 30);
            const targetPitch = kart.boostTimer > 0 ? -0.07 : 0;
            kart.visual.chassis.rotation.z += (targetRoll - kart.visual.chassis.rotation.z) * Math.min(1, dt * 10);
            kart.visual.chassis.rotation.x += (targetPitch - kart.visual.chassis.rotation.x) * Math.min(1, dt * 10);

            // Spin wheels & steer front wheels
            kart.visual.wheels.forEach(w => {
                w.tire.rotation.x += kart.speed * dt * 0.85;
                w.hub.rotation.x += kart.speed * dt * 0.85;
                if (w.front) {
                    w.pivot.rotation.y = steerInput * 0.42;
                }
            });

            // Twin exhaust turbo flames
            const showFlames = kart.boostTimer > 0;
            kart.visual.flames.forEach(f => {
                f.visible = showFlames;
                if (showFlames) {
                    f.scale.y = 0.8 + Math.random() * 0.7;
                }
            });
        }

        // Kart-to-Kart Bouncy Collision Physics
        function resolveKartCollisions() {
            const karts = gameState.karts;
            for (let i = 0; i < karts.length; i++) {
                for (let j = i + 1; j < karts.length; j++) {
                    const a = karts[i];
                    const b = karts[j];
                    const dx = b.pos.x - a.pos.x;
                    const dz = b.pos.z - a.pos.z;
                    const dist = Math.hypot(dx, dz);
                    const minDist = 2.75;
                    if (dist > 0.001 && dist < minDist) {
                        const overlap = (minDist - dist) * 0.5;
                        const nx = dx / dist;
                        const nz = dz / dist;
                        a.pos.x -= nx * overlap;
                        a.pos.z -= nz * overlap;
                        b.pos.x += nx * overlap;
                        b.pos.z += nz * overlap;
                        if ((a.isPlayer || b.isPlayer) && Math.random() < 0.3) {
                            audio.playBump();
                        }
                    }
                }
            }
        }

        /**
         * ============================================================================
         * 9. CAMERA RIG (Dynamic Chase Cam vs Hood Cam + Title Showcase Orbit)
         * ============================================================================
         */
        const camPosCurrent = new THREE.Vector3(0, 12, 22);
        const camLookCurrent = new THREE.Vector3(0, 2, -10);

        function updateCamera(dt, timeSec) {
            if (gameState.phase === 'title') {
                // Scenic sweeping orbit over the Toybox Circuit during racer selection
                const orbitAngle = timeSec * 0.25;
                const cx = 65 + Math.cos(orbitAngle) * 125;
                const cz = -15 + Math.sin(orbitAngle) * 125;
                camera.position.set(cx, 54, cz);
                camera.lookAt(65, 2, -15);
                camera.fov += (60 - camera.fov) * Math.min(1, dt * 6);
                camera.updateProjectionMatrix();
                return;
            }

            const player = gameState.karts[0];
            if (!player) return;

            const isBoosting = player.boostTimer > 0;
            const targetFov = isBoosting ? 78 : 62;
            camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 8);
            camera.updateProjectionMatrix();

            // Speed lines vignette opacity
            document.getElementById('speedLines').style.opacity = isBoosting ? '1' : '0';

            const forwardX = Math.sin(player.heading);
            const forwardZ = Math.cos(player.heading);

            if (gameState.cameraMode === 'hood') {
                const desiredPos = new THREE.Vector3(
                    player.pos.x + forwardX * 0.4,
                    player.pos.y + 2.35,
                    player.pos.z + forwardZ * 0.4
                );
                const desiredLook = new THREE.Vector3(
                    player.pos.x + forwardX * 26,
                    player.pos.y + 1.8,
                    player.pos.z + forwardZ * 26
                );
                camera.position.copy(desiredPos);
                camera.lookAt(desiredLook);
            } else {
                const distBack = isBoosting ? 10.6 : 9.4;
                const heightUp = isBoosting ? 4.4 : 4.8;
                const desiredPos = new THREE.Vector3(
                    player.pos.x - forwardX * distBack,
                    player.pos.y + heightUp,
                    player.pos.z - forwardZ * distBack
                );
                const desiredLook = new THREE.Vector3(
                    player.pos.x + forwardX * 12,
                    player.pos.y + 1.6,
                    player.pos.z + forwardZ * 12
                );
                camPosCurrent.lerp(desiredPos, Math.min(1, dt * 11));
                camLookCurrent.lerp(desiredLook, Math.min(1, dt * 14));
                camera.position.copy(camPosCurrent);
                camera.lookAt(camLookCurrent);
            }
        }

        /**
         * ============================================================================
         * 10. LIVE 2D MINIMAP & HUD UPDATES
         * ============================================================================
         */
        const minimapCanvas = document.getElementById('minimapCanvas');
        const mCtx = minimapCanvas.getContext('2d');

        function renderMinimap() {
            mCtx.clearRect(0, 0, 126, 126);
            mCtx.fillStyle = 'rgba(15, 23, 42, 0.65)';
            mCtx.fillRect(0, 0, 126, 126);

            // Map world bounds (-65..195 in X, -180..150 in Z) to 126x126
            const toMini = (x, z) => ({
                mx: ((x + 65) / 265) * 106 + 10,
                my: ((z + 185) / 335) * 106 + 10
            });

            // Draw circuit loop
            mCtx.strokeStyle = '#94a3b8';
            mCtx.lineWidth = 6;
            mCtx.beginPath();
            for (let i = 0; i <= TRACK_SAMPLES; i += 4) {
                const p = trackTable[i % TRACK_SAMPLES].point;
                const { mx, my } = toMini(p.x, p.z);
                if (i === 0) mCtx.moveTo(mx, my);
                else mCtx.lineTo(mx, my);
            }
            mCtx.closePath();
            mCtx.stroke();

            // Draw racer dots
            gameState.karts.forEach(k => {
                const { mx, my } = toMini(k.pos.x, k.pos.z);
                mCtx.fillStyle = k.isPlayer ? '#facc15' : '#' + k.bodyColor.toString(16).padStart(6, '0');
                mCtx.beginPath();
                mCtx.arc(mx, my, k.isPlayer ? 4.8 : 3.6, 0, Math.PI * 2);
                mCtx.fill();
                if (k.isPlayer) {
                    mCtx.strokeStyle = '#ffffff';
                    mCtx.lineWidth = 1.5;
                    mCtx.stroke();
                }
            });
        }

        function formatRaceTime(sec) {
            const mins = Math.floor(sec / 60);
            const rem = sec % 60;
            return `${String(mins).padStart(2, '0')}:${rem.toFixed(1).padStart(4, '0')}`;
        }

        function updateHUD() {
            if (gameState.phase === 'title') return;
            const player = gameState.karts[0];
            if (!player) return;

            // Sort karts by totalProgress descending
            const sorted = [...gameState.karts].sort((a, b) => b.totalProgress - a.totalProgress);
            const playerRank = sorted.findIndex(k => k.isPlayer) + 1;
            const suffixes = ['st', 'nd', 'rd', 'th'];

            document.getElementById('hudPosNum').textContent = playerRank;
            document.getElementById('hudPosSuffix').textContent = suffixes[playerRank - 1] || 'th';

            if (gameState.mode === 'gp') {
                document.getElementById('hudLapLabel').textContent = 'LAP';
                document.getElementById('hudLapValue').textContent = `${Math.min(player.lap, gameState.totalLaps)} / ${gameState.totalLaps}`;
            } else {
                document.getElementById('hudLapLabel').textContent = 'FREE LAP';
                document.getElementById('hudLapValue').textContent = `${player.lap}`;
            }

            document.getElementById('hudCoins').textContent = player.coins;
            document.getElementById('hudTimer').textContent = formatRaceTime(gameState.raceTime);

            // Speedometer & Nitro Gauge
            const kmh = Math.round(Math.abs(player.speed) * 2.4);
            document.getElementById('hudSpeed').textContent = kmh;
            const nitroPct = Math.round(player.nitro);
            document.getElementById('nitroPctText').textContent = `${nitroPct}%`;
            document.getElementById('nitroBarFill').style.width = `${nitroPct}%`;

            // Drift Spark Badge
            const driftBadge = document.getElementById('driftBadge');
            if (player.isDrifting) {
                driftBadge.classList.remove('hidden');
                if (player.driftCharge > 1.6) {
                    driftBadge.textContent = '💜 ULTRA SPARK READY!';
                    driftBadge.style.color = '#e879f9';
                } else if (player.driftCharge > 0.8) {
                    driftBadge.textContent = '🧡 SUPER SPARK!';
                    driftBadge.style.color = '#fb923c';
                } else {
                    driftBadge.textContent = '💙 DRIFTING...';
                    driftBadge.style.color = '#38bdf8';
                }
            } else {
                driftBadge.classList.add('hidden');
            }

            // Wrong Way Warning
            const wwEl = document.getElementById('wrongWayAlert');
            if (player.wrongWay) wwEl.classList.remove('hidden');
            else wwEl.classList.add('hidden');

            // Live Standings List
            const standingsEl = document.getElementById('liveStandings');
            standingsEl.innerHTML = sorted.map((k, i) => `
                <div class="flex items-center justify-between px-2 py-0.5 rounded-lg ${k.isPlayer ? 'bg-amber-400/30 text-amber-200 font-extrabold' : 'text-slate-200'}">
                    <span>${i + 1}. ${k.name}</span>
                    <span class="text-[10px] opacity-80">L${Math.min(k.lap, gameState.totalLaps)}</span>
                </div>
            `).join('');

            renderMinimap();
        }

        /**
         * ============================================================================
         * 11. GAME FLOW: COUNTDOWN, GRAND PRIX FINISH & UI EVENTS
         * ============================================================================
         */
        function startCountdownAndRace() {
            audio.init();
            document.getElementById('titleScreen').classList.add('hidden');
            document.getElementById('podiumScreen').classList.add('hidden');
            document.getElementById('raceHud').classList.remove('hidden');

            setupRaceEntities();
            gameState.raceTime = 0;
            gameState.phase = 'countdown';

            const cdOverlay = document.getElementById('countdownOverlay');
            const cdText = document.getElementById('countdownText');
            cdOverlay.classList.remove('hidden');

            const steps = ['3', '2', '1', 'GO!'];
            steps.forEach((label, idx) => {
                setTimeout(() => {
                    cdText.textContent = label;
                    cdText.classList.remove('animate-pop');
                    void cdText.offsetWidth;
                    cdText.classList.add('animate-pop');
                    audio.playCountdownBeep(label === 'GO!');

                    if (label === 'GO!') {
                        gameState.phase = 'racing';
                        // Launch boost if holding gas on GO!
                        if (keys.up) triggerBoost(gameState.karts[0], 0.85, 6, true);
                        setTimeout(() => cdOverlay.classList.add('hidden'), 750);
                    }
                }, idx * 850);
            });
        }

        function finishGrandPrix() {
            gameState.phase = 'finished';
            audio.playVictoryFanfare();
            spawnConfettiBurst();

            const sorted = [...gameState.karts].sort((a, b) => b.totalProgress - a.totalProgress);
            const playerRank = sorted.findIndex(k => k.isPlayer) + 1;
            const trophies = ['🏆', '🥈', '🥉', '🎖️'];
            const headlines = [
                '1st PLACE CHAMPION!',
                '2nd PLACE PODIUM!',
                '3rd PLACE BRONZE!',
                '4th PLACE FINISHER!'
            ];

            document.getElementById('podiumTrophy').textContent = trophies[playerRank - 1] || '🏆';
            document.getElementById('podiumHeadline').textContent = headlines[playerRank - 1];
            document.getElementById('podiumSubtext').textContent = `Finish Time: ${formatRaceTime(gameState.raceTime)} • Stars Collected: ${gameState.karts[0].coins}`;

            document.getElementById('podiumStandings').innerHTML = sorted.map((k, i) => `
                <div class="flex items-center justify-between px-3 py-2 rounded-xl ${k.isPlayer ? 'bg-amber-200 text-slate-950' : 'bg-white text-slate-700'}">
                    <span>#${i + 1} ${k.name} ${k.isPlayer ? '(YOU)' : ''}</span>
                    <span>⭐ ${k.coins}</span>
                </div>
            `).join('');

            setTimeout(() => {
                document.getElementById('podiumScreen').classList.remove('hidden');
            }, 900);
        }

        // Racer Card Selection
        document.querySelectorAll('.racer-card').forEach(card => {
            card.addEventListener('click', () => {
                audio.init();
                audio.playCoinChime();
                document.querySelectorAll('.racer-card').forEach(c => c.classList.remove('racer-selected'));
                card.classList.add('racer-selected');
                gameState.selectedRacerIdx = parseInt(card.dataset.racer, 10);
            });
        });

        // Mode Buttons
        document.getElementById('modeGpBtn').addEventListener('click', () => {
            gameState.mode = 'gp';
            document.getElementById('modeGpBtn').className = 'toy-btn px-3.5 py-2 rounded-xl bg-amber-400 text-slate-950 font-extrabold text-xs sm:text-sm';
            document.getElementById('modeTimeTrialBtn').className = 'toy-btn px-3.5 py-2 rounded-xl bg-white text-slate-600 font-extrabold text-xs sm:text-sm';
        });

        document.getElementById('modeTimeTrialBtn').addEventListener('click', () => {
            gameState.mode = 'timetrial';
            document.getElementById('modeTimeTrialBtn').className = 'toy-btn px-3.5 py-2 rounded-xl bg-amber-400 text-slate-950 font-extrabold text-xs sm:text-sm';
            document.getElementById('modeGpBtn').className = 'toy-btn px-3.5 py-2 rounded-xl bg-white text-slate-600 font-extrabold text-xs sm:text-sm';
        });

        // Start / Restart / Garage Buttons
        document.getElementById('startRaceBtn').addEventListener('click', startCountdownAndRace);
        document.getElementById('raceAgainBtn').addEventListener('click', startCountdownAndRace);
        document.getElementById('backToGarageBtn').addEventListener('click', () => {
            gameState.phase = 'title';
            document.getElementById('podiumScreen').classList.add('hidden');
            document.getElementById('raceHud').classList.add('hidden');
            document.getElementById('titleScreen').classList.remove('hidden');
        });

        // Top Bar Controls
        function toggleCameraMode() {
            gameState.cameraMode = gameState.cameraMode === 'chase' ? 'hood' : 'chase';
            document.getElementById('camModeText').textContent = gameState.cameraMode === 'chase' ? 'Chase Cam' : 'Hood Cam';
        }
        document.getElementById('camToggleBtn').addEventListener('click', toggleCameraMode);
        document.getElementById('resetKartBtn').addEventListener('click', resetPlayerOnTrack);
        document.getElementById('muteToggleBtn').addEventListener('click', () => {
            const muted = audio.toggleMute();
            document.getElementById('muteToggleBtn').textContent = muted ? '🔇' : '🔊';
        });

        // Responsive Window Resize
        window.addEventListener('resize', () => {
            camera.aspect = window.innerWidth / window.innerHeight;
            camera.updateProjectionMatrix();
            renderer.setSize(window.innerWidth, window.innerHeight);
        });

        /**
         * ============================================================================
         * 12. MAIN 60FPS ANIMATION & SIMULATION LOOP
         * ============================================================================
         */
        let lastFrameTime = performance.now();

        function animate(now) {
            const dt = Math.min(0.05, (now - lastFrameTime) / 1000);
            lastFrameTime = now;
            const timeSec = now / 1000;

            if (gameState.phase === 'racing') {
                gameState.raceTime += dt;
            }

            // Animate floating star-boost pads
            gameState.boostPads.forEach(pad => {
                pad.starMesh.rotation.y += dt * 3.2;
                pad.starMesh.position.y = 1.35 + Math.sin(timeSec * 4) * 0.25;
            });

            // Animate spinning collectible coins & respawns
            gameState.coins.forEach(c => {
                if (c.active) {
                    c.mesh.rotation.x += dt * 3.0;
                    c.mesh.position.y = c.baseY + Math.sin(timeSec * 3.5 + c.mesh.position.x) * 0.22;
                } else {
                    c.respawnTimer -= dt;
                    if (c.respawnTimer <= 0) {
                        c.active = true;
                        c.mesh.visible = true;
                    }
                }
            });

            // Animate cheering cute cube spectators
            gameState.spectators.forEach(sp => {
                sp.mesh.position.y = sp.baseY + Math.abs(Math.sin(timeSec * 5 + sp.phase)) * 0.65;
            });

            // Update karts & collisions
            if (gameState.karts.length > 0) {
                gameState.karts.forEach(kart => updateKartPhysics(kart, dt));
                resolveKartCollisions();

                const p = gameState.karts[0];
                audio.updateEngine(
                    Math.min(1, Math.abs(p.speed) / p.maxSpeed),
                    p.isDrifting,
                    p.boostTimer > 0,
                    gameState.phase === 'racing'
                );
            }

            // Update drift spark particles
            for (let i = gameState.particles.length - 1; i >= 0; i--) {
                const pt = gameState.particles[i];
                pt.life -= dt;
                if (pt.life <= 0) {
                    scene.remove(pt.mesh);
                    gameState.particles.splice(i, 1);
                    continue;
                }
                pt.mesh.position.addScaledVector(pt.vel, dt);
                pt.mesh.material.opacity = pt.life / pt.maxLife;
                pt.mesh.scale.multiplyScalar(0.96);
            }

            // Update victory confetti
            gameState.confetti.forEach(cf => {
                cf.mesh.position.y += cf.vy * dt;
                cf.mesh.position.x += cf.vx * dt;
                cf.mesh.position.z += cf.vz * dt;
                cf.mesh.rotation.x += cf.spin * dt;
                cf.mesh.rotation.y += cf.spin * dt;
            });

            updateCamera(dt, timeSec);
            updateHUD();
            renderer.render(scene, camera);

            requestAnimationFrame(animate);
        }

        window.onload = () => {
            requestAnimationFrame(animate);
        };
    