        /**
         * ============================================================================
         * 1. PROCEDURAL WEB AUDIO ASMR ENGINE
         *    Synthesizes warm potter's wheel hum, tactile terracotta friction,
         *    wet sponge hiss, crystal glaze chimes, kiln crack, and 24k gold harp swells.
         * ============================================================================
         */
        class KintsugiAudioEngine {
            constructor() {
                this.ctx = null;
                this.initialized = false;
                this.muted = false;
                this.ambientEnabled = true;

                // Continuous synthesis nodes
                this.wheelOsc = null;
                this.wheelGain = null;
                this.frictionNoiseGain = null;
                this.frictionFilter = null;
                this.ambientTimer = null;
            }

            init() {
                if (this.initialized) {
                    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
                    return;
                }
                const AudioCtx = window.AudioContext || window.webkitAudioContext;
                this.ctx = new AudioCtx();
                this.initialized = true;

                // 1. Warm Low Potter's Wheel Hum (Pure Sine + Sub-harmonic)
                this.wheelOsc = this.ctx.createOscillator();
                const wheelFilter = this.ctx.createBiquadFilter();
                this.wheelGain = this.ctx.createGain();

                this.wheelOsc.type = 'sine';
                this.wheelOsc.frequency.value = 68;
                wheelFilter.type = 'lowpass';
                wheelFilter.frequency.value = 140;
                this.wheelGain.gain.value = 0.0001;

                this.wheelOsc.connect(wheelFilter);
                wheelFilter.connect(this.wheelGain);
                this.wheelGain.connect(this.ctx.destination);
                this.wheelOsc.start();

                // 2. Tactile Clay / Wet Sponge Friction ASMR Pink-ish Noise
                const bufferSize = this.ctx.sampleRate * 2;
                const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
                const output = noiseBuffer.getChannelData(0);
                let b0 = 0, b1 = 0, b2 = 0;
                for (let i = 0; i < bufferSize; i++) {
                    const white = Math.random() * 2 - 1;
                    b0 = 0.99765 * b0 + white * 0.0990460;
                    b1 = 0.96300 * b1 + white * 0.2965164;
                    b2 = 0.57000 * b2 + white * 1.0526913;
                    output[i] = (b0 + b1 + b2 + white * 0.1848) * 0.18;
                }

                const noiseSource = this.ctx.createBufferSource();
                noiseSource.buffer = noiseBuffer;
                noiseSource.loop = true;

                this.frictionFilter = this.ctx.createBiquadFilter();
                this.frictionFilter.type = 'bandpass';
                this.frictionFilter.frequency.value = 340;
                this.frictionFilter.Q.value = 2.2;

                this.frictionNoiseGain = this.ctx.createGain();
                this.frictionNoiseGain.gain.value = 0.0001;

                noiseSource.connect(this.frictionFilter);
                this.frictionFilter.connect(this.frictionNoiseGain);
                this.frictionNoiseGain.connect(this.ctx.destination);
                noiseSource.start();

                this.startAmbientPentatonicLoop();
            }

            startAmbientPentatonicLoop() {
                // Japanese Yo/Hirajoshi-inspired peaceful pentatonic notes (Hz)
                const scale = [293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99];
                this.ambientTimer = setInterval(() => {
                    if (!this.initialized || this.muted || !this.ambientEnabled) return;
                    if (Math.random() > 0.65) return;
                    const freq = scale[Math.floor(Math.random() * scale.length)];
                    this.playSoftBell(freq, 0.028, 2.4);
                }, 1450);
            }

            playSoftBell(freq, peakGain = 0.05, duration = 1.6) {
                if (!this.initialized || this.muted) return;
                const now = this.ctx.currentTime;
                const osc = this.ctx.createOscillator();
                const overtone = this.ctx.createOscillator();
                const gain = this.ctx.createGain();

                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, now);
                overtone.type = 'triangle';
                overtone.frequency.setValueAtTime(freq * 2.0, now);

                const overGain = this.ctx.createGain();
                overGain.gain.value = 0.18;

                gain.gain.setValueAtTime(0.0001, now);
                gain.gain.linearRampToValueAtTime(peakGain, now + 0.04);
                gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

                osc.connect(gain);
                overtone.connect(overGain);
                overGain.connect(gain);
                gain.connect(this.ctx.destination);

                osc.start(now);
                overtone.start(now);
                osc.stop(now + duration + 0.05);
                overtone.stop(now + duration + 0.05);
            }

            updateTactileAudio(rpm, isInteracting, stage, toolMode) {
                if (!this.initialized || this.muted) return;
                const now = this.ctx.currentTime;

                // Subtle potter's wheel hum during Stages 1 & 2
                if (stage === 1 || stage === 2) {
                    this.wheelOsc.frequency.setTargetAtTime(52 + rpm * 18, now, 0.1);
                    this.wheelGain.gain.setTargetAtTime(0.022 + rpm * 0.008, now, 0.12);
                } else {
                    this.wheelGain.gain.setTargetAtTime(0.0001, now, 0.2);
                }

                // Tactile friction sound when hands/sponge touch spinning clay
                if (stage === 1 && isInteracting) {
                    const targetFreq = toolMode === 'smooth' ? 880 : 320;
                    const targetVol = toolMode === 'smooth' ? 0.055 : 0.085;
                    this.frictionFilter.frequency.setTargetAtTime(targetFreq, now, 0.06);
                    this.frictionNoiseGain.gain.setTargetAtTime(targetVol, now, 0.05);
                } else {
                    this.frictionNoiseGain.gain.setTargetAtTime(0.0001, now, 0.08);
                }
            }

            playBrushShimmer(glazeType) {
                if (!this.initialized || this.muted) return;
                const baseNotes = {
                    indigo: 523.25,
                    sakura: 659.25,
                    matcha: 587.33,
                    amber: 440.00,
                    stardust: 880.00
                };
                const base = baseNotes[glazeType] || 587.33;
                const jitter = 1 + (Math.random() - 0.5) * 0.12;
                this.playSoftBell(base * jitter, 0.032, 0.85);
            }

            playKilnCrackSequence() {
                if (!this.initialized || this.muted) return;
                // Crisp, musical crystalline glass-harp chimes (soothing, never jarring)
                const freqs = [1174.66, 1396.91, 1760.00, 2093.00];
                freqs.forEach((f, idx) => {
                    setTimeout(() => {
                        this.playSoftBell(f, 0.065, 1.4);
                    }, idx * 140);
                });
            }

            playGoldHealNote(progressRatio) {
                if (!this.initialized || this.muted) return;
                // Ascending warm singing-bowl / harp harmonic as gold fills the cracks
                const pentatonic = [293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99, 880.00];
                const idx = Math.min(pentatonic.length - 1, Math.floor(progressRatio * pentatonic.length));
                this.playSoftBell(pentatonic[idx], 0.055, 1.35);
            }

            playMasterpieceChord() {
                if (!this.initialized || this.muted) return;
                const chord = [293.66, 440.00, 523.25, 659.25, 880.00];
                chord.forEach((f, i) => {
                    setTimeout(() => this.playSoftBell(f, 0.065, 3.2), i * 95);
                });
            }

            toggleMute() {
                this.muted = !this.muted;
                if (this.muted && this.initialized) {
                    this.wheelGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.04);
                    this.frictionNoiseGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.04);
                }
                return this.muted;
            }
        }

        const audio = new KintsugiAudioEngine();

        /**
         * ============================================================================
         * 2. APPLICATION STATE & CONFIGURATION
         * ============================================================================
         */
        const state = {
            stage: 1,              // 1: Sculpt | 2: Glaze | 3: Kintsugi | 4: Admire
            wheelRpm: 1.2,
            sculptTool: 'shape',   // 'shape' | 'smooth'
            activeGlaze: 'indigo', // 'indigo' | 'sakura' | 'matcha' | 'amber' | 'stardust'
            symmetryRing: true,
            brushSize: 26,
            isPointerDown: false,
            lastPointer: new THREE.Vector2(),
            lastHitUv: null,
            lastHitY: null,
            cameraYaw: 0.35,
            cameraPitch: 0.32,
            cameraDist: 7.4,
            kintsugiProgress: 0,
            cracks: [],
            clayParticles: [],
            goldParticles: []
        };

        /**
         * ============================================================================
         * 3. THREE.JS ARTISANAL STUDIO SCENE, LIGHTING & ENVIRONMENT
         * ============================================================================
         */
        const canvas = document.getElementById('studioCanvas');
        const renderer = new THREE.WebGLRenderer({
            canvas,
            antialias: true,
            preserveDrawingBuffer: true, // Enables PNG Postcard snapshot!
            powerPreference: 'high-performance'
        });
        renderer.setSize(window.innerWidth, window.innerHeight);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.08;

        const scene = new THREE.Scene();
        const daylightBg = new THREE.Color(0xf4ede2);
        const twilightBg = new THREE.Color(0x0d1124);
        scene.background = daylightBg.clone();
        scene.fog = new THREE.FogExp2(0xf4ede2, 0.032);

        const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 100);

        // Warm Sunlit & Golden-Hour Studio Lighting Rig
        const hemiLight = new THREE.HemisphereLight(0xfffaf0, 0xd6c3a5, 0.92);
        scene.add(hemiLight);

        const keyLight = new THREE.DirectionalLight(0xfff4e0, 1.25);
        keyLight.position.set(5.5, 9.0, 6.5);
        keyLight.castShadow = true;
        keyLight.shadow.mapSize.width = 2048;
        keyLight.shadow.mapSize.height = 2048;
        keyLight.shadow.camera.near = 1;
        keyLight.shadow.camera.far = 25;
        keyLight.shadow.camera.left = -5;
        keyLight.shadow.camera.right = 5;
        keyLight.shadow.camera.top = 5;
        keyLight.shadow.camera.bottom = -5;
        keyLight.shadow.bias = -0.0005;
        scene.add(keyLight);

        // Soft Rim Light to highlight porcelain curves & 24k gold seams
        const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.55);
        rimLight.position.set(-6.0, 4.5, -5.5);
        scene.add(rimLight);

        // Warm Point Light for Celestial/Gallery intimacy
        const warmGlowLight = new THREE.PointLight(0xffb703, 0.0, 14);
        warmGlowLight.position.set(2.2, 3.2, 2.8);
        scene.add(warmGlowLight);

        // Procedural Wood-Grain Texture Generator
        function createWoodTexture() {
            const c = document.createElement('canvas');
            c.width = 512;
            c.height = 512;
            const ctx = c.getContext('2d');
            ctx.fillStyle = '#a47551';
            ctx.fillRect(0, 0, 512, 512);
            for (let i = 0; i < 420; i++) {
                const y = Math.random() * 512;
                ctx.fillStyle = i % 2 === 0 ? 'rgba(78, 52, 34, 0.14)' : 'rgba(218, 184, 148, 0.12)';
                ctx.fillRect(0, y, 512, 1 + Math.random() * 3);
            }
            const tex = new THREE.CanvasTexture(c);
            tex.wrapS = THREE.RepeatWrapping;
            tex.wrapT = THREE.RepeatWrapping;
            return tex;
        }
        const woodTex = createWoodTexture();

        // Studio Workbench Table & Spinning Potter's Wheel Bat
        const studioTable = new THREE.Mesh(
            new THREE.CylinderGeometry(16, 16, 0.6, 64),
            new THREE.MeshStandardMaterial({ color: 0xe8dccb, roughness: 0.85 })
        );
        studioTable.position.y = -0.75;
        studioTable.receiveShadow = true;
        scene.add(studioTable);

        const turntableGroup = new THREE.Group();
        scene.add(turntableGroup);

        const wheelBase = new THREE.Mesh(
            new THREE.CylinderGeometry(2.35, 2.55, 0.36, 64),
            new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.45, roughness: 0.4 })
        );
        wheelBase.position.y = -0.26;
        wheelBase.receiveShadow = true;
        turntableGroup.add(wheelBase);

        const woodenBat = new THREE.Mesh(
            new THREE.CylinderGeometry(2.05, 2.05, 0.14, 64),
            new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.55, metalness: 0.05 })
        );
        woodenBat.position.y = -0.02;
        woodenBat.receiveShadow = true;
        woodenBat.castShadow = true;
        turntableGroup.add(woodenBat);

        // Concentric guide rings on the wooden potter's bat
        [0.85, 1.35, 1.78].forEach(r => {
            const ring = new THREE.Mesh(
                new THREE.RingGeometry(r - 0.015, r + 0.015, 64),
                new THREE.MeshBasicMaterial({ color: 0x5c3d28, side: THREE.DoubleSide, transparent: true, opacity: 0.35 })
            );
            ring.rotation.x = -Math.PI / 2;
            ring.position.y = 0.052;
            turntableGroup.add(ring);
        });

        // Floating Ambient Golden Dust Motes / Starlight Spores
        const moteCount = 130;
        const moteGeo = new THREE.BufferGeometry();
        const motePositions = new Float32Array(moteCount * 3);
        for (let i = 0; i < moteCount; i++) {
            motePositions[i * 3]     = (Math.random() - 0.5) * 14;
            motePositions[i * 3 + 1] = 0.2 + Math.random() * 6.5;
            motePositions[i * 3 + 2] = (Math.random() - 0.5) * 14;
        }
        moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
        const moteMat = new THREE.PointsMaterial({
            color: 0xfde68a,
            size: 0.075,
            transparent: true,
            opacity: 0.55
        });
        const ambientMotes = new THREE.Points(moteGeo, moteMat);
        scene.add(ambientMotes);

        /**
         * ============================================================================
         * 4. HIGH-RESOLUTION PROCEDURAL 3D POTTERY VESSEL & DYNAMIC GLAZE CANVAS
         * ============================================================================
         */
        const RADIAL_SEGMENTS = 96;
        const HEIGHT_SEGMENTS = 72;
        const VESSEL_HEIGHT = 2.85;
        const MIN_RADIUS = 0.36;
        const MAX_RADIUS = 1.72;

        // Stores the radial profile from bottom (i = 0) to rim (i = HEIGHT_SEGMENTS)
        const profileRadii = new Float32Array(HEIGHT_SEGMENTS + 1);
        const targetProfileRadii = new Float32Array(HEIGHT_SEGMENTS + 1);

        function setVesselPreset(presetName) {
            for (let i = 0; i <= HEIGHT_SEGMENTS; i++) {
                const t = i / HEIGHT_SEGMENTS; // 0 = base, 1 = top rim
                let r = 0.95;
                if (presetName === 'bowl') {
                    // Graceful wide Japanese Chawan tea bowl
                    r = 0.58 + Math.pow(t, 0.65) * 0.88 - Math.pow(t, 4) * 0.06;
                } else if (presetName === 'amphora') {
                    // Classic slender-necked amphora vase
                    r = 0.62 + Math.sin(t * Math.PI * 0.88) * 0.72 - Math.sin(t * Math.PI * 2.1) * 0.16;
                } else if (presetName === 'cloud') {
                    // Plump cozy cloud jar with soft lip
                    r = 0.72 + Math.sin(t * Math.PI) * 0.78 + Math.pow(t, 5) * 0.18;
                } else {
                    // Fresh centered cylinder of raw clay
                    r = 0.92 + Math.sin(t * Math.PI) * 0.06;
                }
                targetProfileRadii[i] = Math.max(MIN_RADIUS, Math.min(MAX_RADIUS, r));
            }
        }
        setVesselPreset('reset');
        profileRadii.set(targetProfileRadii);

        // Dynamic 1024x512 Glaze CanvasTexture mapped around the 3D pottery
        const glazeCanvas = document.createElement('canvas');
        glazeCanvas.width = 1024;
        glazeCanvas.height = 512;
        const gCtx = glazeCanvas.getContext('2d');

        // Dynamic Bump / Normal Relief Canvas for Kintsugi 24k Gold Seams
        const bumpCanvas = document.createElement('canvas');
        bumpCanvas.width = 1024;
        bumpCanvas.height = 512;
        const bCtx = bumpCanvas.getContext('2d');

        // Dynamic Roughness/Metalness Canvas so 24k Gold gleams brightly while clay/glaze stays silky
        const metalCanvas = document.createElement('canvas');
        metalCanvas.width = 1024;
        metalCanvas.height = 512;
        const mCtx = metalCanvas.getContext('2d');

        const glazeTexture = new THREE.CanvasTexture(glazeCanvas);
        glazeTexture.wrapS = THREE.RepeatWrapping;
        glazeTexture.wrapT = THREE.ClampToEdgeWrapping;
        glazeTexture.anisotropy = 8;

        const bumpTexture = new THREE.CanvasTexture(bumpCanvas);
        bumpTexture.wrapS = THREE.RepeatWrapping;
        bumpTexture.wrapT = THREE.ClampToEdgeWrapping;

        const metalTexture = new THREE.CanvasTexture(metalCanvas);
        metalTexture.wrapS = THREE.RepeatWrapping;
        metalTexture.wrapT = THREE.ClampToEdgeWrapping;

        function resetCanvasToRawClay() {
            // Warm speckled terracotta-porcelain base texture
            const grad = gCtx.createLinearGradient(0, 0, 0, 512);
            grad.addColorStop(0.0, '#d89b74');
            grad.addColorStop(0.5, '#cf8c63');
            grad.addColorStop(1.0, '#c27d54');
            gCtx.fillStyle = grad;
            gCtx.fillRect(0, 0, 1024, 512);

            // Subtle organic throwing rings & mineral speckles
            for (let y = 0; y < 512; y += 3) {
                gCtx.fillStyle = y % 6 === 0 ? 'rgba(255, 235, 215, 0.08)' : 'rgba(92, 50, 28, 0.06)';
                gCtx.fillRect(0, y, 1024, 1.5);
            }
            for (let i = 0; i < 1600; i++) {
                gCtx.fillStyle = Math.random() > 0.5 ? 'rgba(82, 42, 20, 0.16)' : 'rgba(255, 245, 230, 0.16)';
                gCtx.fillRect(Math.random() * 1024, Math.random() * 512, 1.5, 1.5);
            }

            bCtx.fillStyle = '#808080';
            bCtx.fillRect(0, 0, 1024, 512);

            mCtx.fillStyle = '#080808';
            mCtx.fillRect(0, 0, 1024, 512);

            glazeTexture.needsUpdate = true;
            bumpTexture.needsUpdate = true;
            metalTexture.needsUpdate = true;
        }

        function applyPorcelainBaseCoat() {
            // Silky warm cream-celadon porcelain glaze base before painting
            const grad = gCtx.createLinearGradient(0, 0, 0, 512);
            grad.addColorStop(0.0, '#f5efe6');
            grad.addColorStop(0.55, '#ede2d2');
            grad.addColorStop(1.0, '#dfd0bc');
            gCtx.fillStyle = grad;
            gCtx.fillRect(0, 0, 1024, 512);

            for (let i = 0; i < 900; i++) {
                gCtx.fillStyle = 'rgba(130, 100, 75, 0.09)';
                gCtx.fillRect(Math.random() * 1024, Math.random() * 512, 1.5, 1.5);
            }
            glazeTexture.needsUpdate = true;
        }
        resetCanvasToRawClay();

        // Build Thick-Walled Hollow Pottery BufferGeometry (Outer Wall + Top Lip + Inner Cavity)
        function createPotteryGeometry() {
            const rings = (HEIGHT_SEGMENTS + 1) * 2; // Outer wall + Inner wall
            const cols = RADIAL_SEGMENTS + 1;
            const vertexCount = rings * cols;

            const positions = new Float32Array(vertexCount * 3);
            const uvs = new Float32Array(vertexCount * 2);
            const indices = [];

            for (let r = 0; r < rings; r++) {
                for (let c = 0; c < cols; c++) {
                    const idx = r * cols + c;
                    const u = c / RADIAL_SEGMENTS;
                    // Map outer wall V from 0 (bottom) to 1 (rim), inner wall V from 1 back down to 0.25
                    let v = 0;
                    if (r <= HEIGHT_SEGMENTS) {
                        v = r / HEIGHT_SEGMENTS;
                    } else {
                        const innerIdx = r - (HEIGHT_SEGMENTS + 1);
                        v = 1.0 - (innerIdx / HEIGHT_SEGMENTS) * 0.75;
                    }
                    uvs[idx * 2] = u;
                    uvs[idx * 2 + 1] = v;
                }
            }

            for (let r = 0; r < rings - 1; r++) {
                for (let c = 0; c < RADIAL_SEGMENTS; c++) {
                    const a = r * cols + c;
                    const b = a + 1;
                    const d = (r + 1) * cols + c;
                    const e = d + 1;
                    indices.push(a, b, d);
                    indices.push(b, e, d);
                }
            }

            const geo = new THREE.BufferGeometry();
            geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
            geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
            geo.setIndex(indices);
            return geo;
        }

        const potteryGeo = createPotteryGeometry();
        const potteryMat = new THREE.MeshStandardMaterial({
            map: glazeTexture,
            bumpMap: bumpTexture,
            bumpScale: 0.032,
            metalnessMap: metalTexture,
            metalness: 0.92,
            roughness: 0.34,
            side: THREE.DoubleSide
        });

        const potteryMesh = new THREE.Mesh(potteryGeo, potteryMat);
        potteryMesh.position.y = 0.05;
        potteryMesh.castShadow = true;
        potteryMesh.receiveShadow = true;
        turntableGroup.add(potteryMesh);

        // Updates 3D mesh vertices cleanly from `profileRadii`
        function rebuildPotteryVertices() {
            const posAttr = potteryGeo.attributes.position;
            const arr = posAttr.array;
            const cols = RADIAL_SEGMENTS + 1;
            const wallThickness = 0.085;

            // 1. Outer Wall (r = 0 .. HEIGHT_SEGMENTS)
            for (let i = 0; i <= HEIGHT_SEGMENTS; i++) {
                const t = i / HEIGHT_SEGMENTS;
                const y = t * VESSEL_HEIGHT;
                const radius = profileRadii[i];

                for (let c = 0; c < cols; c++) {
                    const theta = (c / RADIAL_SEGMENTS) * Math.PI * 2;
                    const idx = (i * cols + c) * 3;
                    arr[idx]     = Math.cos(theta) * radius;
                    arr[idx + 1] = y;
                    arr[idx + 2] = Math.sin(theta) * radius;
                }
            }

            // 2. Inner Cavity Wall (r = HEIGHT_SEGMENTS + 1 .. 2 * HEIGHT_SEGMENTS + 1)
            for (let i = 0; i <= HEIGHT_SEGMENTS; i++) {
                const revIdx = HEIGHT_SEGMENTS - i;
                const t = revIdx / HEIGHT_SEGMENTS;
                // Inner floor stops at 0.14 above the bat so the pot has a solid base
                const y = Math.max(0.14, t * VESSEL_HEIGHT - (i === 0 ? 0 : 0.02));
                const innerR = Math.max(0.15, profileRadii[revIdx] - wallThickness);

                const ringRow = HEIGHT_SEGMENTS + 1 + i;
                for (let c = 0; c < cols; c++) {
                    const theta = (c / RADIAL_SEGMENTS) * Math.PI * 2;
                    const idx = (ringRow * cols + c) * 3;
                    arr[idx]     = Math.cos(theta) * innerR;
                    arr[idx + 1] = y;
                    arr[idx + 2] = Math.sin(theta) * innerR;
                }
            }

            posAttr.needsUpdate = true;
            potteryGeo.computeVertexNormals();
        }
        rebuildPotteryVertices();

        /**
         * ============================================================================
         * 5. STAGE 1: TACTILE CLAY SCULPTING & WET SPONGE SMOOTHING
         * ============================================================================
         */
        function sculptClayAtHeight(normalizedY, radialDelta, isSmoothing) {
            const centerIdx = Math.round(normalizedY * HEIGHT_SEGMENTS);
            const sigma = isSmoothing ? 5.5 : 4.6;

            if (isSmoothing) {
                // Gaussian spatial filter that silky-smooths uneven ridges
                const copy = Float32Array.from(targetProfileRadii);
                for (let i = 1; i < HEIGHT_SEGMENTS; i++) {
                    const dist = Math.abs(i - centerIdx);
                    if (dist > 14) continue;
                    const weight = Math.exp(-(dist * dist) / (2 * sigma * sigma)) * 0.35;
                    const avg = (copy[i - 1] + copy[i] + copy[i + 1]) / 3;
                    targetProfileRadii[i] = copy[i] * (1 - weight) + avg * weight;
                }
            } else {
                // Soft Gaussian push/pull deformation
                for (let i = 1; i <= HEIGHT_SEGMENTS; i++) {
                    const dist = Math.abs(i - centerIdx);
                    if (dist > 16) continue;
                    const falloff = Math.exp(-(dist * dist) / (2 * sigma * sigma));
                    targetProfileRadii[i] = Math.max(
                        MIN_RADIUS,
                        Math.min(MAX_RADIUS, targetProfileRadii[i] + radialDelta * falloff)
                    );
                }
            }
        }

        const slipParticleGeo = new THREE.SphereGeometry(0.032, 6, 6);
        function spawnClaySlipParticle(worldPoint) {
            if (state.clayParticles.length > 45) return;
            const mat = new THREE.MeshBasicMaterial({
                color: state.sculptTool === 'smooth' ? 0xe0f2fe : 0xd99b72,
                transparent: true,
                opacity: 0.85
            });
            const mesh = new THREE.Mesh(slipParticleGeo, mat);
            mesh.position.copy(worldPoint);
            scene.add(mesh);

            const outward = new THREE.Vector3(worldPoint.x, 0, worldPoint.z).normalize();
            const vel = new THREE.Vector3(
                outward.x * (1.2 + Math.random() * 1.4) + (Math.random() - 0.5) * 0.8,
                0.8 + Math.random() * 1.4,
                outward.z * (1.2 + Math.random() * 1.4) + (Math.random() - 0.5) * 0.8
            );
            state.clayParticles.push({ mesh, vel, life: 0.42 });
        }

        /**
         * ============================================================================
         * 6. STAGE 2: CELESTIAL GLAZE & STAR-DUST PAINTING ENGINE
         * ============================================================================
         */
        const GLAZE_PALETTES = {
            indigo:   { core: 'rgba(30, 27, 75, 0.24)',   edge: 'rgba(99, 102, 241, 0.0)',  speck: '#a5b4fc' },
            sakura:   { core: 'rgba(244, 114, 182, 0.22)', edge: 'rgba(251, 207, 232, 0.0)', speck: '#fff1f2' },
            matcha:   { core: 'rgba(5, 150, 105, 0.22)',   edge: 'rgba(167, 243, 208, 0.0)', speck: '#d1fae5' },
            amber:    { core: 'rgba(217, 119, 6, 0.24)',   edge: 'rgba(253, 230, 138, 0.0)', speck: '#fef3c7' },
            stardust: { core: 'rgba(253, 224, 71, 0.26)',  edge: 'rgba(245, 158, 11, 0.0)',  speck: '#fef9c3' }
        };

        function paintGlazeDab(u, v) {
            const palette = GLAZE_PALETTES[state.activeGlaze];
            const radius = state.brushSize;
            const cy = (1 - v) * 512;

            const drawAtX = (cx) => {
                // Soft watercolor radial brush dab
                const grad = gCtx.createRadialGradient(cx, cy, radius * 0.1, cx, cy, radius);
                grad.addColorStop(0, palette.core);
                grad.addColorStop(1, palette.edge);
                gCtx.fillStyle = grad;
                gCtx.beginPath();
                gCtx.arc(cx, cy, radius, 0, Math.PI * 2);
                gCtx.fill();

                // Twinkling celestial star-specks
                const speckCount = state.activeGlaze === 'stardust' ? 6 : 2;
                for (let s = 0; s < speckCount; s++) {
                    const ang = Math.random() * Math.PI * 2;
                    const dist = Math.random() * radius * 0.85;
                    const sx = (cx + Math.cos(ang) * dist + 1024) % 1024;
                    const sy = cy + Math.sin(ang) * dist;
                    gCtx.fillStyle = palette.speck;
                    gCtx.beginPath();
                    gCtx.arc(sx, sy, state.activeGlaze === 'stardust' ? 1.8 : 1.1, 0, Math.PI * 2);
                    gCtx.fill();
                }
            };

            if (state.symmetryRing) {
                // Deposits a luminous horizontal celestial band around the spinning vessel
                for (let step = 0; step < 32; step++) {
                    drawAtX((step / 32) * 1024);
                }
            } else {
                const cx = u * 1024;
                drawAtX(cx);
                // Seamless horizontal UV wrap near edges
                if (cx < radius) drawAtX(cx + 1024);
                if (cx > 1024 - radius) drawAtX(cx - 1024);
            }

            glazeTexture.needsUpdate = true;
            if (Math.random() < 0.28) audio.playBrushShimmer(state.activeGlaze);
        }

        /**
         * ============================================================================
         * 7. STAGE 3: ORGANIC KINTSUGI FRACTURES & 24K GOLD LACQUER HEALING
         * ============================================================================
         */
        function generateKintsugiCracks() {
            state.cracks = [];
            state.kintsugiProgress = 0;

            // Create 5 graceful organic lightning-like fracture paths across the vessel
            const branchCount = 5;
            for (let b = 0; b < branchCount; b++) {
                let u = (b / branchCount) + (Math.random() - 0.5) * 0.08;
                let v = 0.14 + Math.random() * 0.15;
                const steps = 26;

                for (let s = 0; s < steps; s++) {
                    const nextU = (u + (Math.random() - 0.42) * 0.032 + 1) % 1;
                    const nextV = Math.min(0.95, v + 0.026 + Math.random() * 0.012);

                    const seg = {
                        u1: u, v1: v,
                        u2: nextU, v2: nextV,
                        healed: false
                    };
                    state.cracks.push(seg);
                    drawCrackSegment(seg, false);

                    // Occasional organic tributary fork
                    if (s === 10 || s === 18) {
                        let fu = nextU;
                        let fv = nextV;
                        const forkDir = Math.random() > 0.5 ? 1 : -1;
                        for (let f = 0; f < 8; f++) {
                            const fNextU = (fu + forkDir * (0.015 + Math.random() * 0.015) + 1) % 1;
                            const fNextV = Math.min(0.96, fv + 0.02);
                            const fSeg = { u1: fu, v1: fv, u2: fNextU, v2: fNextV, healed: false };
                            state.cracks.push(fSeg);
                            drawCrackSegment(fSeg, false);
                            fu = fNextU;
                            fv = fNextV;
                        }
                    }

                    u = nextU;
                    v = nextV;
                }
            }

            glazeTexture.needsUpdate = true;
            bumpTexture.needsUpdate = true;
            metalTexture.needsUpdate = true;
            updateKintsugiProgressUI();
        }

        function drawCrackSegment(seg, isGold) {
            const x1 = seg.u1 * 1024;
            const y1 = (1 - seg.v1) * 512;
            const x2 = seg.u2 * 1024;
            const y2 = (1 - seg.v2) * 512;

            // Avoid drawing line across UV seam jump
            if (Math.abs(x2 - x1) > 400) return;

            gCtx.save();
            gCtx.lineCap = 'round';

            if (!isGold) {
                // Dark hairline fissure with soft luminous amber inner glow
                gCtx.strokeStyle = '#1e1b18';
                gCtx.lineWidth = 4.5;
                gCtx.beginPath();
                gCtx.moveTo(x1, y1);
                gCtx.lineTo(x2, y2);
                gCtx.stroke();

                gCtx.strokeStyle = '#fde047';
                gCtx.lineWidth = 1.6;
                gCtx.beginPath();
                gCtx.moveTo(x1, y1);
                gCtx.lineTo(x2, y2);
                gCtx.stroke();

                // Recessed crack in bump map
                bCtx.strokeStyle = '#202020';
                bCtx.lineWidth = 5;
                bCtx.beginPath();
                bCtx.moveTo(x1, y1);
                bCtx.lineTo(x2, y2);
                bCtx.stroke();
            } else {
                // Rich 24k Urushi Gold Lacquer Seam!
                gCtx.strokeStyle = '#b45309';
                gCtx.lineWidth = 7.5;
                gCtx.beginPath();
                gCtx.moveTo(x1, y1);
                gCtx.lineTo(x2, y2);
                gCtx.stroke();

                gCtx.strokeStyle = '#fde047';
                gCtx.lineWidth = 4.5;
                gCtx.beginPath();
                gCtx.moveTo(x1, y1);
                gCtx.lineTo(x2, y2);
                gCtx.stroke();

                // Raised metallic gold ridge in bump map & 100% metallic reflection in metalnessMap
                bCtx.strokeStyle = '#ffffff';
                bCtx.lineWidth = 6.5;
                bCtx.beginPath();
                bCtx.moveTo(x1, y1);
                bCtx.lineTo(x2, y2);
                bCtx.stroke();

                mCtx.strokeStyle = '#ffffff';
                mCtx.lineWidth = 8.0;
                mCtx.beginPath();
                mCtx.moveTo(x1, y1);
                mCtx.lineTo(x2, y2);
                mCtx.stroke();
            }
            gCtx.restore();
        }

        function spawnGoldSparkle(worldPoint) {
            if (state.goldParticles.length > 55) return;
            const mat = new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 1 });
            const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.038, 0), mat);
            mesh.position.copy(worldPoint);
            scene.add(mesh);

            state.goldParticles.push({
                mesh,
                vel: new THREE.Vector3(
                    (Math.random() - 0.5) * 1.1,
                    0.5 + Math.random() * 1.1,
                    (Math.random() - 0.5) * 1.1
                ),
                life: 0.65
            });
        }

        function healCracksNearUV(u, v, worldPoint) {
            let newlyHealed = 0;
            const healRadiusU = 0.065;
            const healRadiusV = 0.085;

            for (let i = 0; i < state.cracks.length; i++) {
                const seg = state.cracks[i];
                if (seg.healed) continue;

                const midU = (seg.u1 + seg.u2) * 0.5;
                const midV = (seg.v1 + seg.v2) * 0.5;
                let du = Math.abs(midU - u);
                if (du > 0.5) du = 1 - du;
                const dv = Math.abs(midV - v);

                if (du < healRadiusU && dv < healRadiusV) {
                    seg.healed = true;
                    drawCrackSegment(seg, true);
                    newlyHealed++;
                }
            }

            if (newlyHealed > 0) {
                glazeTexture.needsUpdate = true;
                bumpTexture.needsUpdate = true;
                metalTexture.needsUpdate = true;
                if (worldPoint) spawnGoldSparkle(worldPoint);
                updateKintsugiProgressUI(true);
            }
        }

        function updateKintsugiProgressUI(playSound = false) {
            const total = state.cracks.length;
            const healed = state.cracks.filter(c => c.healed).length;
            const pct = total === 0 ? 100 : Math.round((healed / total) * 100);
            state.kintsugiProgress = pct;

            document.getElementById('kintsugiPctLabel').textContent = `${pct}% Healed`;
            document.getElementById('kintsugiProgressFill').style.width = `${pct}%`;

            if (playSound) {
                audio.playGoldHealNote(pct / 100);
            }

            if (pct >= 100 && state.stage === 3) {
                setTimeout(() => transitionToStage(4), 650);
            }
        }

        /**
         * ============================================================================
         * 8. STAGE TRANSITIONS & ATMOSPHERE DIRECTOR
         * ============================================================================
         */
        function setWhisper(text) {
            const pill = document.getElementById('whisperPill');
            pill.style.opacity = '0.25';
            setTimeout(() => {
                pill.textContent = text;
                pill.style.opacity = '1';
            }, 160);
        }

        function transitionToStage(nextStage) {
            state.stage = nextStage;

            // Update 4-step badge styling
            for (let s = 1; s <= 4; s++) {
                const badge = document.getElementById(`stepBadge${s}`);
                if (s === nextStage) {
                    badge.className = 'px-2.5 py-1 rounded-full bg-amber-500 text-slate-950 font-bold shadow-sm transition-all';
                } else if (s < nextStage) {
                    badge.className = 'px-2.5 py-1 rounded-full bg-amber-500/25 text-amber-500 font-semibold transition-all';
                } else {
                    badge.className = 'px-2.5 py-1 rounded-full opacity-50 transition-all';
                }
            }

            // Toggle bottom control panels
            ['controlsStage1', 'controlsStage2', 'controlsStage3', 'controlsStage4'].forEach((id, idx) => {
                document.getElementById(id).classList.toggle('hidden', idx + 1 !== nextStage);
            });

            if (nextStage === 1) {
                document.body.classList.remove('celestial-mode');
                canvas.classList.add('sculpt-cursor');
                potteryMat.roughness = 0.58;
                resetCanvasToRawClay();
                setWhisper('Touch & drag along the spinning clay to shape your vessel ✨');
            } else if (nextStage === 2) {
                document.body.classList.add('celestial-mode');
                canvas.classList.add('sculpt-cursor');
                potteryMat.roughness = 0.22; // Glossy wet ceramic glaze
                applyPorcelainBaseCoat();
                setWhisper('Paint luminous celestial glazes onto your spinning vessel 🎨✨');
            } else if (nextStage === 3) {
                document.body.classList.add('celestial-mode');
                canvas.classList.add('sculpt-cursor');
                potteryMat.roughness = 0.18;
                audio.playKilnCrackSequence();
                generateKintsugiCracks();
                setWhisper('The kiln gave your vessel character! Trace the cracks with 24k gold ✨');
            } else if (nextStage === 4) {
                document.body.classList.add('celestial-mode');
                canvas.classList.remove('sculpt-cursor');
                potteryMat.roughness = 0.15;
                audio.playMasterpieceChord();
                setWhisper('Wabi-Sabi perfection — your scars shine in 24k starlight gold 🏆');
            }
        }

        /**
         * ============================================================================
         * 9. UNIFIED POINTER & RAYCASTING INTERACTION (Sculpt / Paint / Gold / Orbit)
         * ============================================================================
         */
        const raycaster = new THREE.Raycaster();
        const pointerNDC = new THREE.Vector2();

        function getPotteryHit(clientX, clientY) {
            const rect = canvas.getBoundingClientRect();
            pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
            pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
            raycaster.setFromCamera(pointerNDC, camera);
            const hits = raycaster.intersectObject(potteryMesh, false);
            return hits.length > 0 ? hits[0] : null;
        }

        function handlePointerDown(clientX, clientY) {
            audio.init();
            state.isPointerDown = true;
            state.lastPointer.set(clientX, clientY);

            const hit = getPotteryHit(clientX, clientY);
            if (hit) {
                state.lastHitY = hit.point.y;
                state.lastHitUv = hit.uv ? hit.uv.clone() : null;

                if (state.stage === 2 && hit.uv) {
                    paintGlazeDab(hit.uv.x, hit.uv.y);
                } else if (state.stage === 3 && hit.uv) {
                    healCracksNearUV(hit.uv.x, hit.uv.y, hit.point);
                }
            } else {
                state.lastHitY = null;
                state.lastHitUv = null;
            }
        }

        function handlePointerMove(clientX, clientY) {
            if (!state.isPointerDown) return;
            const dx = clientX - state.lastPointer.x;
            const dy = clientY - state.lastPointer.y;
            state.lastPointer.set(clientX, clientY);

            const hit = getPotteryHit(clientX, clientY);

            if (state.stage === 1 && hit) {
                // Determine whether user is pulling outward or pushing inward relative to vessel center
                const normY = Math.max(0.02, Math.min(0.98, hit.point.y / VESSEL_HEIGHT));
                const sideSign = hit.point.x >= 0 ? 1 : -1;
                const radialDelta = (dx * sideSign * 0.0048) - (dy * 0.0014);

                sculptClayAtHeight(normY, radialDelta, state.sculptTool === 'smooth');
                if (Math.random() < 0.45) spawnClaySlipParticle(hit.point);
            } else if (state.stage === 2 && hit && hit.uv) {
                paintGlazeDab(hit.uv.x, hit.uv.y);
            } else if (state.stage === 3 && hit && hit.uv) {
                healCracksNearUV(hit.uv.x, hit.uv.y, hit.point);
            } else {
                // Smooth camera orbit inspection when dragging outside the vessel
                state.cameraYaw -= dx * 0.0065;
                state.cameraPitch = Math.max(0.08, Math.min(0.92, state.cameraPitch + dy * 0.0055));
            }
        }

        function handlePointerUp() {
            state.isPointerDown = false;
            state.lastHitY = null;
            state.lastHitUv = null;
        }

        canvas.addEventListener('mousedown', e => handlePointerDown(e.clientX, e.clientY));
        window.addEventListener('mousemove', e => handlePointerMove(e.clientX, e.clientY));
        window.addEventListener('mouseup', handlePointerUp);

        canvas.addEventListener('touchstart', e => {
            if (e.touches.length > 0) {
                const t = e.touches[0];
                handlePointerDown(t.clientX, t.clientY);
            }
        }, { passive: true });

        canvas.addEventListener('touchmove', e => {
            if (e.touches.length > 0) {
                e.preventDefault();
                const t = e.touches[0];
                handlePointerMove(t.clientX, t.clientY);
            }
        }, { passive: false });

        window.addEventListener('touchend', handlePointerUp);

        // Mouse wheel zoom
        canvas.addEventListener('wheel', e => {
            state.cameraDist = Math.max(4.6, Math.min(10.5, state.cameraDist + e.deltaY * 0.004));
        }, { passive: true });

        /**
         * ============================================================================
         * 10. UI CONTROLS & BUTTON BINDINGS
         * ============================================================================
         */
        document.getElementById('toolShapeBtn').addEventListener('click', () => {
            state.sculptTool = 'shape';
            document.getElementById('toolShapeBtn').classList.add('active-tool');
            document.getElementById('toolSmoothBtn').classList.remove('active-tool');
        });

        document.getElementById('toolSmoothBtn').addEventListener('click', () => {
            state.sculptTool = 'smooth';
            document.getElementById('toolSmoothBtn').classList.add('active-tool');
            document.getElementById('toolShapeBtn').classList.remove('active-tool');
        });

        document.getElementById('wheelSpeedSlider').addEventListener('input', e => {
            state.wheelRpm = parseFloat(e.target.value);
        });

        document.querySelectorAll('.preset-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                audio.init();
                setVesselPreset(btn.dataset.preset);
                audio.playSoftBell(523.25, 0.04, 0.9);
            });
        });

        document.getElementById('toStage2Btn').addEventListener('click', () => {
            audio.init();
            transitionToStage(2);
        });

        // Stage 2 Controls
        document.querySelectorAll('.swatch-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.swatch-btn').forEach(b => b.classList.remove('active-swatch'));
                btn.classList.add('active-swatch');
                state.activeGlaze = btn.dataset.glaze;
                audio.playBrushShimmer(state.activeGlaze);
            });
        });

        document.getElementById('symmetryToggleBtn').addEventListener('click', e => {
            state.symmetryRing = !state.symmetryRing;
            e.currentTarget.classList.toggle('active-tool', state.symmetryRing);
            e.currentTarget.textContent = state.symmetryRing ? '🌀 Ring Band: ON' : '🖌️ Free Brush';
        });

        document.getElementById('brushSizeSlider').addEventListener('input', e => {
            state.brushSize = parseInt(e.target.value, 10);
        });

        document.getElementById('backToStage1Btn').addEventListener('click', () => transitionToStage(1));
        document.getElementById('clearGlazeBtn').addEventListener('click', () => {
            applyPorcelainBaseCoat();
            audio.playSoftBell(440, 0.04, 0.8);
        });
        document.getElementById('toStage3Btn').addEventListener('click', () => transitionToStage(3));

        // Stage 3 Gentle Gold Pour Helper (for effortless completion if desired)
        document.getElementById('autoHealHelperBtn').addEventListener('click', () => {
            const unhealed = state.cracks.filter(c => !c.healed);
            const batch = unhealed.slice(0, 18);
            batch.forEach(seg => {
                seg.healed = true;
                drawCrackSegment(seg, true);
            });
            glazeTexture.needsUpdate = true;
            bumpTexture.needsUpdate = true;
            metalTexture.needsUpdate = true;
            updateKintsugiProgressUI(true);
        });

        // Stage 4 Postcard PNG Snapshot & Replay
        document.getElementById('savePostcardBtn').addEventListener('click', () => {
            renderer.render(scene, camera);
            const link = document.createElement('a');
            link.download = 'kintsugi-galaxy-masterpiece.png';
            link.href = canvas.toDataURL('image/png');
            link.click();

            const toast = document.getElementById('toastMsg');
            toast.style.opacity = '1';
            setTimeout(() => { toast.style.opacity = '0'; }, 2400);
        });

        document.getElementById('sculptNewBtn').addEventListener('click', () => {
            setVesselPreset('reset');
            transitionToStage(1);
        });

        // Top Bar Audio Toggles
        document.getElementById('muteBtn').addEventListener('click', e => {
            const muted = audio.toggleMute();
            e.currentTarget.textContent = muted ? '🔇' : '🔊';
        });

        document.getElementById('ambientMusicBtn').addEventListener('click', () => {
            audio.init();
            audio.ambientEnabled = !audio.ambientEnabled;
            document.getElementById('ambientMusicLabel').textContent =
                audio.ambientEnabled ? 'Zen Chimes: On' : 'Zen Chimes: Off';
        });

        window.addEventListener('resize', () => {
            camera.aspect = window.innerWidth / window.innerHeight;
            camera.updateProjectionMatrix();
            renderer.setSize(window.innerWidth, window.innerHeight);
        });

        /**
         * ============================================================================
         * 11. MAIN 60FPS ANIMATION & SIMULATION LOOP
         * ============================================================================
         */
        let lastTime = performance.now();

        function animate(now) {
            const dt = Math.min(0.05, (now - lastTime) / 1000);
            lastTime = now;
            const timeSec = now * 0.001;

            // Smoothly interpolate pottery vertex radii toward target shape
            let needsMeshRebuild = false;
            for (let i = 0; i <= HEIGHT_SEGMENTS; i++) {
                const diff = targetProfileRadii[i] - profileRadii[i];
                if (Math.abs(diff) > 0.0002) {
                    profileRadii[i] += diff * Math.min(1, dt * 14);
                    needsMeshRebuild = true;
                }
            }
            if (needsMeshRebuild) {
                rebuildPotteryVertices();
            }

            // Spin potter's wheel according to active stage
            const activeSpinSpeed =
                state.stage === 1 ? state.wheelRpm * 2.2 :
                state.stage === 2 ? state.wheelRpm * 1.45 :
                state.stage === 3 ? 0.28 : 0.42;
            turntableGroup.rotation.y += activeSpinSpeed * dt;

            // Gentle levitation glow in Stage 4 Gallery Showcase
            if (state.stage === 4) {
                potteryMesh.position.y = 0.22 + Math.sin(timeSec * 1.8) * 0.08;
            } else {
                potteryMesh.position.y += (0.05 - potteryMesh.position.y) * Math.min(1, dt * 8);
            }

            // Smoothly transition studio atmosphere between Sunlit Clay & Celestial Twilight
            const targetBg = state.stage === 1 ? daylightBg : twilightBg;
            scene.background.lerp(targetBg, Math.min(1, dt * 3.5));
            scene.fog.color.copy(scene.background);

            const targetWarmGlow = state.stage >= 3 ? 1.35 : (state.stage === 2 ? 0.65 : 0.0);
            warmGlowLight.intensity += (targetWarmGlow - warmGlowLight.intensity) * Math.min(1, dt * 3);

            // Animate ambient studio dust motes
            const moteArr = ambientMotes.geometry.attributes.position.array;
            for (let i = 0; i < moteCount; i++) {
                moteArr[i * 3 + 1] += dt * 0.14;
                if (moteArr[i * 3 + 1] > 6.5) moteArr[i * 3 + 1] = 0.2;
            }
            ambientMotes.geometry.attributes.position.needsUpdate = true;
            ambientMotes.rotation.y += dt * 0.04;

            // Update clay slip & 24k gold sparkle particles
            for (let i = state.clayParticles.length - 1; i >= 0; i--) {
                const p = state.clayParticles[i];
                p.life -= dt;
                if (p.life <= 0) {
                    scene.remove(p.mesh);
                    state.clayParticles.splice(i, 1);
                    continue;
                }
                p.vel.y -= 4.5 * dt;
                p.mesh.position.addScaledVector(p.vel, dt);
                p.mesh.material.opacity = p.life / 0.42;
            }

            for (let i = state.goldParticles.length - 1; i >= 0; i--) {
                const p = state.goldParticles[i];
                p.life -= dt;
                if (p.life <= 0) {
                    scene.remove(p.mesh);
                    state.goldParticles.splice(i, 1);
                    continue;
                }
                p.mesh.position.addScaledVector(p.vel, dt);
                p.mesh.rotation.y += dt * 5;
                p.mesh.material.opacity = p.life / 0.65;
            }

            // Update tactile Web Audio synthesizer
            audio.updateTactileAudio(state.wheelRpm, state.isPointerDown, state.stage, state.sculptTool);

            // Smooth spherical orbit camera around the pottery centerpiece
            const lookTarget = new THREE.Vector3(0, 1.32, 0);
            const camX = Math.sin(state.cameraYaw) * Math.cos(state.cameraPitch) * state.cameraDist;
            const camY = lookTarget.y + Math.sin(state.cameraPitch) * state.cameraDist;
            const camZ = Math.cos(state.cameraYaw) * Math.cos(state.cameraPitch) * state.cameraDist;
            camera.position.lerp(new THREE.Vector3(camX, camY, camZ), Math.min(1, dt * 10));
            camera.lookAt(lookTarget);

            renderer.render(scene, camera);
            requestAnimationFrame(animate);
        }

        window.onload = () => {
            requestAnimationFrame(animate);
        };
    