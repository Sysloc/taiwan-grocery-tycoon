// Relaxing 72 BPM Cozy Taiwanese Study Lo-Fi Rhodes Piano (64-step 8-bar progression, ~27s loop with natural rests)
const N = {
    C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.0, A3: 220.0, B3: 246.94,
    C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88,
    C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.0,
};

// Warm Lo-Fi Jazz chords (Rhodes electric piano pads) — 1 chord per 8 steps (~3.3s each)
const LOFI_CHORDS = [
    { bass: N.F3, notes: [N.A3, N.C4, N.E4] }, // Fmaj7
    { bass: N.E3, notes: [N.G3, N.B3, N.D4] }, // Em7
    { bass: N.D3, notes: [N.F3, N.A3, N.C4] }, // Dm7
    { bass: N.C3, notes: [N.E3, N.G3, N.B3] }, // Cmaj7
    { bass: N.A3 / 2, notes: [N.C4, N.E4, N.G4] }, // Am7
    { bass: N.D3, notes: [N.F3, N.A3, N.E4] }, // Dm9
    { bass: N.G3 / 2, notes: [N.F3, N.A3, N.C4] }, // G9sus4
    { bass: N.C3, notes: [N.E3, N.G3, N.D4] }, // Cadd9
];

// Gentle breathing study melody with generous rests (null = peaceful space to hear Chinese words)
const LOFI_MELODY_64 = [
    // Bar 1 (Fmaj7)
    N.E5, null, null, N.G5, null, N.E5, N.D5, null,
    // Bar 2 (Em7)
    N.C5, null, null, N.B4, null, null, N.G4, null,
    // Bar 3 (Dm7)
    N.A4, null, N.C5, null, N.E5, null, N.D5, null,
    // Bar 4 (Cmaj7)
    N.C5, null, null, null, N.G4, null, null, null,
    // Bar 5 (Am7)
    N.E5, null, N.D5, null, N.C5, null, N.A4, null,
    // Bar 6 (Dm9)
    N.C5, null, null, N.E5, null, N.D5, N.C5, null,
    // Bar 7 (G9sus4)
    N.D5, null, N.C5, null, N.A4, null, N.G4, null,
    // Bar 8 (Cadd9)
    N.C5, null, null, N.E5, null, null, null, null,
];

class SoundEngine {
    bgmVolume = 0.6;
    sfxVolume = 0.8;
    voiceVolume = 1.0;
    muted = false;
    vibrationEnabled = true;
    ctx = null;
    masterGain = null;
    masterCompressor = null;
    bgmDuckGain = null;
    bgmGain = null;
    sfxGain = null;
    bgmTimer = null;
    bgmPaused = false;
    bgmStarted = false;
    bgmDucked = false;
    speechDuckTimer = null;
    activeUtterance = null;
    stepIdx = 0;
    cachedVoices = [];
    speechQueue = [];
    isProcessingSpeechQueue = false;
    speechQueueGen = 0;
    mobileAudioUnlocked = false;
    iosSilentBufferPlayed = false;
    userGestureUnlocked = false;
    unlockListenersBound = false;
    constructor() {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
            this.loadVoices();
            window.speechSynthesis.onvoiceschanged = () => {
                this.loadVoices();
            };
        }
    }
    triggerSilentUnlockPulse(ctx) {
        if (!ctx || typeof ctx.createBuffer !== 'function' || typeof ctx.createBufferSource !== 'function')
            return;
        try {
            const silentBuf = ctx.createBuffer(1, 1, 22050);
            const src = ctx.createBufferSource();
            src.buffer = silentBuf;
            src.connect(ctx.destination);
            src.start(0);
            this.iosSilentBufferPlayed = true;
        }
        catch {
            // Ignore silent buffer unlock errors on restricted devices
        }
    }
    unlockMobileAudio(event = null) {
        if (typeof window === 'undefined')
            return;
        if (event && event.isTrusted === false)
            return;
        this.userGestureUnlocked = true;
        try {
            const ctx = this.ensureContext(true);
            if (ctx) {
                if (!this.iosSilentBufferPlayed || ctx.state !== 'running') {
                    this.triggerSilentUnlockPulse(ctx);
                }
                if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
                    ctx.resume().then(() => {
                        if (this.ctx?.state === 'running') {
                            this.mobileAudioUnlocked = true;
                            if (this.bgmStarted && !this.bgmPaused && !this.muted && this.bgmVolume > 0.01 && this.bgmTimer === null) {
                                this.startBGM();
                            }
                        }
                    }).catch(() => { });
                }
                else if (ctx.state === 'running') {
                    this.mobileAudioUnlocked = true;
                }
            }
        }
        catch {
            // Ignore Web Audio unlock errors on restricted devices
        }
        try {
            if ('speechSynthesis' in window) {
                this.loadVoices();
                if (typeof window.speechSynthesis.resume === 'function') {
                    window.speechSynthesis.resume();
                }
            }
        }
        catch {
            // Ignore TTS prime errors on mobile browsers
        }
    }
    initMobileAudioUnlock() {
        if (typeof window === 'undefined' || this.unlockListenersBound)
            return;
        this.unlockListenersBound = true;
        const onGesture = (e) => {
            if (e && e.isTrusted === false)
                return;
            this.unlockMobileAudio(e);
            this.unlockAndStartBGM(e);
            if (this.ctx && this.ctx.state === 'running' && this.iosSilentBufferPlayed) {
                window.removeEventListener('pointerdown', onGesture, true);
                window.removeEventListener('touchstart', onGesture, true);
                window.removeEventListener('click', onGesture, true);
                window.removeEventListener('keydown', onGesture, true);
                this.unlockListenersBound = false;
            }
        };
        window.addEventListener('touchstart', onGesture, { capture: true, passive: true });
        window.addEventListener('pointerdown', onGesture, { capture: true, passive: true });
        window.addEventListener('click', onGesture, { capture: true, passive: true });
        window.addEventListener('keydown', onGesture, { capture: true, passive: true });
    }
    loadVoices() {
        if (typeof window === 'undefined' || !('speechSynthesis' in window))
            return [];
        this.cachedVoices = window.speechSynthesis.getVoices();
        return this.cachedVoices;
    }
    ensureContext(allowCreate = false) {
        if (typeof window === 'undefined')
            return null;
        if (!this.userGestureUnlocked)
            return null;
        if (!this.ctx) {
            if (!allowCreate)
                return null;
            const Ctor = window.AudioContext ||
                window.webkitAudioContext;
            if (Ctor) {
                this.ctx = new Ctor();
                this.masterGain = this.ctx.createGain();
                this.masterGain.gain.value = 1.25;
                if (typeof this.ctx.createDynamicsCompressor === 'function') {
                    this.masterCompressor = this.ctx.createDynamicsCompressor();
                    try {
                        this.masterCompressor.threshold.value = -14;
                        this.masterCompressor.knee.value = 18;
                        this.masterCompressor.ratio.value = 6;
                        this.masterCompressor.attack.value = 0.005;
                        this.masterCompressor.release.value = 0.15;
                    }
                    catch {
                        // Ignore read-only param mocks
                    }
                    this.masterGain.connect(this.masterCompressor);
                    this.masterCompressor.connect(this.ctx.destination);
                }
                else {
                    this.masterGain.connect(this.ctx.destination);
                }

                this.bgmDuckGain = this.ctx.createGain();
                this.bgmDuckGain.gain.value = this.bgmDucked ? 0.08 : 1.0;
                this.bgmDuckGain.connect(this.masterGain);

                this.bgmGain = this.ctx.createGain();
                this.bgmGain.gain.value = this.muted ? 0 : this.bgmVolume;
                this.bgmGain.connect(this.bgmDuckGain);

                this.sfxGain = this.ctx.createGain();
                this.sfxGain.gain.value = this.muted ? 0 : this.sfxVolume;
                this.sfxGain.connect(this.masterGain);
            }
        }
        if (this.ctx && (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') && allowCreate) {
            this.ctx.resume().catch(() => { });
        }
        return this.ctx;
    }
    duckBgmForSpeech(maxWaitMs = 4500) {
        this.bgmDucked = true;
        if (typeof window !== 'undefined') {
            if (this.speechDuckTimer !== null) {
                window.clearTimeout(this.speechDuckTimer);
            }
            const safeTimeout = Math.max(2500, Math.min(12000, Number(maxWaitMs) + 600));
            this.speechDuckTimer = window.setTimeout(() => {
                this.restoreBgmAfterSpeech();
            }, safeTimeout);
        }
        if (this.ctx && this.bgmDuckGain) {
            const now = this.ctx.currentTime;
            try {
                this.bgmDuckGain.gain.setTargetAtTime(0.08, now, 0.025);
            }
            catch {
                this.bgmDuckGain.gain.value = 0.08;
            }
        }
    }
    restoreBgmAfterSpeech() {
        if (typeof window !== 'undefined' && this.speechDuckTimer !== null) {
            window.clearTimeout(this.speechDuckTimer);
            this.speechDuckTimer = null;
        }
        this.bgmDucked = false;
        if (this.ctx && this.bgmDuckGain) {
            const now = this.ctx.currentTime;
            try {
                this.bgmDuckGain.gain.setTargetAtTime(1.0, now, 0.08);
            }
            catch {
                this.bgmDuckGain.gain.value = 1.0;
            }
        }
    }
    syncGainNodes() {
        if (!this.ctx)
            return;
        const now = this.ctx.currentTime;
        if (this.bgmGain) {
            const targetBgm = this.muted ? 0 : this.bgmVolume;
            try {
                this.bgmGain.gain.setTargetAtTime(targetBgm, now, 0.015);
            }
            catch {
                this.bgmGain.gain.value = targetBgm;
            }
        }
        if (this.sfxGain) {
            const targetSfx = this.muted ? 0 : this.sfxVolume;
            try {
                this.sfxGain.gain.setTargetAtTime(targetSfx, now, 0.01);
            }
            catch {
                this.sfxGain.gain.value = targetSfx;
            }
        }
    }
    setLiveBgmVolume(val) {
        this.bgmVolume = Math.max(0, Math.min(1, Number(val) || 0));
        this.syncGainNodes();
        if (this.muted || this.bgmVolume <= 0.01) {
            this.stopBGM();
        }
        else if (this.bgmStarted && !this.bgmPaused && this.bgmTimer === null) {
            this.startBGM();
        }
    }
    setLiveSfxVolume(val) {
        this.sfxVolume = Math.max(0, Math.min(1, Number(val) || 0));
        this.syncGainNodes();
    }
    setLiveVoiceVolume(val) {
        this.voiceVolume = Math.max(0, Math.min(1, Number(val) || 0));
    }
    configure(cfg) {
        if (cfg.bgmVolume !== undefined)
            this.bgmVolume = Math.max(0, Math.min(1, cfg.bgmVolume));
        if (cfg.sfxVolume !== undefined)
            this.sfxVolume = Math.max(0, Math.min(1, cfg.sfxVolume));
        if (cfg.voiceVolume !== undefined)
            this.voiceVolume = Math.max(0, Math.min(1, cfg.voiceVolume));
        if (cfg.muted !== undefined)
            this.muted = cfg.muted;
        if (cfg.vibrationEnabled !== undefined)
            this.vibrationEnabled = cfg.vibrationEnabled;
        this.syncGainNodes();
        if (this.muted || this.bgmVolume <= 0.01) {
            this.stopBGM();
        }
        else if (this.bgmStarted && !this.bgmPaused && this.bgmTimer === null) {
            this.startBGM();
        }
    }
    unlockAndStartBGM(event = null) {
        if (event && event.isTrusted === false)
            return;
        this.userGestureUnlocked = true;
        const ctx = this.ensureContext(true);
        if (ctx && (!this.iosSilentBufferPlayed || ctx.state !== 'running')) {
            this.triggerSilentUnlockPulse(ctx);
        }
        this.bgmStarted = true;
        if (!ctx || this.muted || this.bgmVolume <= 0.01 || this.bgmPaused)
            return;
        if (ctx.state === 'running') {
            this.startBGM();
        }
        else if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
            ctx.resume().then(() => {
                if (this.ctx?.state === 'running' && this.bgmStarted && !this.bgmPaused && !this.muted && this.bgmVolume > 0.01 && this.bgmTimer === null) {
                    this.startBGM();
                }
            }).catch(() => { });
        }
    }
    startBGM() {
        if (this.bgmTimer !== null || this.muted || this.bgmVolume <= 0.01 || this.bgmPaused || !this.userGestureUnlocked)
            return;
        const ctx = this.ensureContext(false);
        if (!ctx || ctx.state !== 'running')
            return;
        this.bgmStarted = true;
        const tick = () => {
            if (this.muted || this.bgmPaused || this.bgmVolume <= 0.01)
                return;
            if (!this.ctx || this.ctx.state !== 'running')
                return;
            const pos = this.stepIdx % LOFI_MELODY_64.length;
            this.stepIdx += 1;

            // Play a lush, warm Lo-Fi Rhodes chord pad at the start of each bar (every 8 steps)
            if (pos % 8 === 0) {
                const chord = LOFI_CHORDS[Math.floor(pos / 8) % LOFI_CHORDS.length];
                this.playWarmPad(chord.bass, 3.1, 0.14);
                chord.notes.forEach((f, idx) => {
                    this.playWarmPad(f, 2.8, 0.085, idx * 0.045);
                });
            }

            // Soft gentle Rhodes bell note on melodic steps (with peaceful rests in between)
            const melFreq = LOFI_MELODY_64[pos];
            if (melFreq) {
                this.playRhodesNote(melFreq, 1.45, 0.17);
            }
        };
        tick();
        // Calm 72 BPM eighth-note study pulse (~416ms per subdivision, ~26.6s full progression)
        this.bgmTimer = window.setInterval(tick, 416);
    }
    stopBGM() {
        if (this.bgmTimer !== null) {
            window.clearInterval(this.bgmTimer);
            this.bgmTimer = null;
        }
    }
    pauseBGM() {
        this.bgmPaused = true;
        this.stopBGM();
    }
    resumeBGM() {
        this.bgmPaused = false;
        if (this.bgmStarted && !this.muted && this.bgmVolume > 0.01) {
            this.startBGM();
        }
    }
    playWarmPad(freq, duration, peakGain, delaySec = 0) {
        const ctx = this.ensureContext(false);
        if (!ctx || ctx.state !== 'running' || peakGain <= 0.0005)
            return;
        try {
            const now = ctx.currentTime + delaySec;
            const osc = ctx.createOscillator();
            const filter = ctx.createBiquadFilter();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, now);
            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(780, now);
            gain.gain.setValueAtTime(0.0001, now);
            gain.gain.linearRampToValueAtTime(peakGain, now + 0.14);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
            osc.connect(filter);
            filter.connect(gain);
            gain.connect(this.bgmGain || ctx.destination);
            osc.start(now);
            osc.stop(now + duration + 0.05);
        }
        catch {
            // Ignore audio errors
        }
    }
    playRhodesNote(freq, duration, peakGain) {
        const ctx = this.ensureContext(false);
        if (!ctx || ctx.state !== 'running' || peakGain <= 0.0005)
            return;
        try {
            const now = ctx.currentTime;
            const osc1 = ctx.createOscillator();
            const osc2 = ctx.createOscillator();
            const filter = ctx.createBiquadFilter();
            const gain = ctx.createGain();
            const osc2Gain = ctx.createGain();
            osc1.type = 'sine';
            osc1.frequency.setValueAtTime(freq, now);
            osc2.type = 'triangle';
            osc2.frequency.setValueAtTime(freq * 2, now);
            osc2Gain.gain.setValueAtTime(0.11, now);
            osc2Gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(1150, now);
            filter.frequency.exponentialRampToValueAtTime(520, now + duration);
            gain.gain.setValueAtTime(0.0001, now);
            gain.gain.linearRampToValueAtTime(peakGain, now + 0.025);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
            osc1.connect(filter);
            osc2.connect(osc2Gain);
            osc2Gain.connect(filter);
            filter.connect(gain);
            gain.connect(this.bgmGain || ctx.destination);
            osc1.start(now);
            osc2.start(now);
            osc1.stop(now + duration + 0.04);
            osc2.stop(now + duration + 0.04);
        }
        catch {
            // Ignore audio errors
        }
    }
    playTone(freq, startOffset, duration, wave, gainLevel, endFreq) {
        const ctx = this.ensureContext(false);
        if (!ctx || ctx.state !== 'running' || gainLevel <= 0.0005)
            return;
        try {
            const now = ctx.currentTime + startOffset;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = wave;
            osc.frequency.setValueAtTime(freq, now);
            if (endFreq !== undefined) {
                osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
            }
            gain.gain.setValueAtTime(0.0001, now);
            gain.gain.linearRampToValueAtTime(gainLevel, now + 0.008);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
            osc.connect(gain);
            gain.connect(this.sfxGain || ctx.destination);
            osc.start(now);
            osc.stop(now + duration + 0.02);
        }
        catch {
            // Ignore audio errors
        }
    }
    playDoorChime() {
        if (this.muted || this.sfxVolume <= 0.01)
            return;
        const ctx = this.ensureContext(false);
        if (!ctx || ctx.state !== 'running')
            return;
        try {
            // Warm two-tone convenience store door chime (E5 -> C5) with bell/marimba harmonic decay (~0.45s)
            const notes = [
                { freq: 659.25, offset: 0, dur: 0.22, peak: 0.11 }, // E5
                { freq: 523.25, offset: 0.15, dur: 0.30, peak: 0.12 }, // C5
            ];
            for (const n of notes) {
                const start = ctx.currentTime + n.offset;
                const fundamental = ctx.createOscillator();
                const overtone = ctx.createOscillator();
                const fundGain = ctx.createGain();
                const overGain = ctx.createGain();

                fundamental.type = 'sine';
                fundamental.frequency.setValueAtTime(n.freq, start);
                overtone.type = 'triangle';
                overtone.frequency.setValueAtTime(n.freq * 2, start);

                fundGain.gain.setValueAtTime(0.0001, start);
                fundGain.gain.linearRampToValueAtTime(n.peak, start + 0.01);
                fundGain.gain.exponentialRampToValueAtTime(0.0001, start + n.dur);

                overGain.gain.setValueAtTime(0.0001, start);
                overGain.gain.linearRampToValueAtTime(n.peak * 0.26, start + 0.008);
                overGain.gain.exponentialRampToValueAtTime(0.0001, start + n.dur * 0.55);

                fundamental.connect(fundGain);
                overtone.connect(overGain);
                fundGain.connect(this.sfxGain || ctx.destination);
                overGain.connect(this.sfxGain || ctx.destination);

                fundamental.start(start);
                overtone.start(start);
                fundamental.stop(start + n.dur + 0.03);
                overtone.stop(start + n.dur + 0.03);
            }
        }
        catch {
            // Ignore audio errors
        }
    }
    playSfx(type) {
        if (this.muted || this.sfxVolume <= 0.01)
            return;
        const v = 1;
        try {
            if (this.vibrationEnabled && (type === 'alert' || type === 'error' || type === 'stamp')) {
                navigator.vibrate?.(type === 'alert' ? [35, 25, 35] : 16);
            }
        }
        catch {
            // Ignore vibrate restrictions
        }
        switch (type) {
            case 'click':
            case 'pick':
                // Crisp warm marimba/woodblock pop (65ms decay)
                this.playTone(780, 0, 0.065, 'triangle', v * 0.085, 520);
                break;
            case 'doorbell':
                // Welcoming two-tone convenience store doorbell (E5 -> C5)
                this.playDoorChime();
                break;
            case 'open':
                this.playTone(523.25, 0, 0.09, 'sine', v * 0.09);
                this.playTone(659.25, 0.06, 0.14, 'sine', v * 0.09);
                break;
            case 'close':
                this.playTone(659.25, 0, 0.08, 'sine', v * 0.08);
                this.playTone(523.25, 0.055, 0.12, 'sine', v * 0.08);
                break;
            case 'cashier':
            case 'success':
            case 'coin':
                // Cheerful major triad bell arpeggio (C5 - E5 - G5 - C6)
                this.playTone(523.25, 0, 0.1, 'triangle', v * 0.09);
                this.playTone(659.25, 0.055, 0.1, 'triangle', v * 0.09);
                this.playTone(783.99, 0.11, 0.12, 'triangle', v * 0.09);
                this.playTone(1046.5, 0.16, 0.22, 'sine', v * 0.1);
                break;
            case 'alert':
                // Urgent double-tone wooden tap for thief warning
                this.playTone(880, 0, 0.08, 'square', v * 0.075, 620);
                this.playTone(988, 0.11, 0.12, 'square', v * 0.085, 700);
                break;
            case 'error':
                this.playTone(240, 0, 0.13, 'triangle', v * 0.08, 170);
                this.playTone(185, 0.1, 0.16, 'sawtooth', v * 0.04, 140);
                break;
            case 'stamp':
                this.playTone(170, 0, 0.11, 'square', v * 0.075);
                this.playTone(460, 0.045, 0.14, 'triangle', v * 0.07);
                break;
            case 'scratch':
                this.playTone(920, 0, 0.045, 'sine', v * 0.035);
                break;
        }
    }
    pickTaiwaneseVoice() {
        const voices = this.cachedVoices.length > 0 ? this.cachedVoices : this.loadVoices();
        if (voices.length === 0)
            return null;
        const priorityMatchers = [
            (v) => v.name.includes('Google 國語（臺灣）') || v.name.includes('Google 國語(臺灣)'),
            (v) => v.lang.toLowerCase().replace('_', '-') === 'zh-tw' && v.name.toLowerCase().includes('meijia'),
            (v) => v.lang.toLowerCase().replace('_', '-') === 'zh-tw' && v.name.toLowerCase().includes('yating'),
            (v) => v.lang.toLowerCase().replace('_', '-') === 'zh-tw',
            (v) => v.name.toLowerCase().includes('meijia'),
            (v) => v.lang.toLowerCase().replace('_', '-') === 'zh-hk',
            (v) => v.lang.toLowerCase().includes('hant'),
            (v) => v.name.toLowerCase().includes('ting-ting') || v.name.toLowerCase().includes('tingting'),
            (v) => v.lang.toLowerCase().startsWith('zh'),
        ];
        for (const match of priorityMatchers) {
            const found = voices.find(match);
            if (found)
                return found;
        }
        return null;
    }
    clearSpeechQueue() {
        this.speechQueueGen += 1;
        const pending = this.speechQueue.splice(0, this.speechQueue.length);
        this.isProcessingSpeechQueue = false;
        this.activeUtterance = null;
        this.restoreBgmAfterSpeech();
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
            try {
                window.speechSynthesis.cancel();
            }
            catch {
                // Ignore speech cancel errors
            }
        }
        for (const item of pending) {
            try {
                item.resolve?.(false);
            }
            catch {
                // Ignore resolver errors
            }
        }
    }
    enqueueSpeech(text, { rate = 0.78, fallbackDurationMs = 1650 } = {}) {
        const cleanText = String(text || '').trim();
        if (!cleanText)
            return Promise.resolve(false);
        return new Promise((resolve) => {
            this.speechQueue.push({
                text: cleanText,
                rate,
                fallbackDurationMs,
                resolve,
            });
            if (!this.isProcessingSpeechQueue) {
                void this.processSpeechQueue();
            }
        });
    }
    async processSpeechQueue() {
        if (this.isProcessingSpeechQueue)
            return;
        this.isProcessingSpeechQueue = true;
        const gen = this.speechQueueGen;
        while (this.speechQueue.length > 0 && gen === this.speechQueueGen) {
            const entry = this.speechQueue.shift();
            if (!entry)
                break;
            await this.speakSingleQueuedEntry(entry, gen);
        }
        if (gen === this.speechQueueGen) {
            this.isProcessingSpeechQueue = false;
        }
    }
    speakSingleQueuedEntry(entry, gen) {
        const { text, rate, fallbackDurationMs, resolve } = entry;
        const canSpeak = !this.muted &&
            this.voiceVolume > 0.01 &&
            typeof window !== 'undefined' &&
            'speechSynthesis' in window &&
            typeof window.SpeechSynthesisUtterance === 'function';

        if (!canSpeak) {
            return new Promise((done) => {
                const delay = typeof window !== 'undefined' ? fallbackDurationMs : 0;
                if (delay <= 0) {
                    resolve(true);
                    done();
                    return;
                }
                window.setTimeout(() => {
                    resolve(gen === this.speechQueueGen);
                    done();
                }, delay);
            });
        }

        return new Promise((done) => {
            let settled = false;
            const finish = (completed = true) => {
                if (settled)
                    return;
                settled = true;
                if (watchdogId !== null)
                    window.clearTimeout(watchdogId);
                this.activeUtterance = null;
                this.restoreBgmAfterSpeech();
                resolve(completed && gen === this.speechQueueGen);
                done();
            };
            const maxWaitMs = Math.max(fallbackDurationMs, Math.min(6000, text.length * 360 + 1200));
            const watchdogId = window.setTimeout(() => finish(true), maxWaitMs);
            try {
                const utterance = new window.SpeechSynthesisUtterance(text);
                utterance.lang = 'zh-TW';
                utterance.rate = rate;
                utterance.pitch = 1.02;
                utterance.volume = this.voiceVolume >= 0.99 ? 1.0 : Math.max(0.15, Math.min(1.0, this.voiceVolume));
                const voice = this.pickTaiwaneseVoice();
                if (voice) {
                    utterance.voice = voice;
                }
                this.activeUtterance = utterance;
                utterance.onstart = () => this.duckBgmForSpeech(maxWaitMs);
                utterance.onend = () => finish(true);
                utterance.onerror = () => finish(false);
                this.duckBgmForSpeech(maxWaitMs);
                window.speechSynthesis.speak(utterance);
            }
            catch {
                finish(false);
            }
        });
    }
    speakChinese(text, rateOrOpts = 0.78) {
        const opts = typeof rateOrOpts === 'object' && rateOrOpts !== null
            ? rateOrOpts
            : { rate: rateOrOpts, interrupt: true };
        const rate = opts.rate ?? 0.78;
        const interrupt = opts.interrupt !== false;
        if (!interrupt) {
            return this.enqueueSpeech(text, {
                rate,
                fallbackDurationMs: opts.fallbackDurationMs ?? 1650,
            });
        }
        if (this.muted ||
            this.voiceVolume <= 0.01 ||
            typeof window === 'undefined' ||
            !('speechSynthesis' in window)) {
            return Promise.resolve(false);
        }
        try {
            // Explicit user replay interrupts queued automated dialogue cleanly
            this.clearSpeechQueue();
            const cleanText = String(text || '').trim();
            const maxWaitMs = Math.max(2400, Math.min(8000, cleanText.length * 360 + 1200));
            const utterance = new SpeechSynthesisUtterance(cleanText);
            utterance.lang = 'zh-TW';
            utterance.rate = rate;
            utterance.pitch = 1.02;
            utterance.volume = this.voiceVolume >= 0.99 ? 1.0 : Math.max(0.15, Math.min(1.0, this.voiceVolume));
            const voice = this.pickTaiwaneseVoice();
            if (voice) {
                utterance.voice = voice;
            }
            this.activeUtterance = utterance;
            utterance.onstart = () => this.duckBgmForSpeech(maxWaitMs);
            utterance.onend = () => {
                if (this.activeUtterance === utterance) this.activeUtterance = null;
                this.restoreBgmAfterSpeech();
            };
            utterance.onerror = () => {
                if (this.activeUtterance === utterance) this.activeUtterance = null;
                this.restoreBgmAfterSpeech();
            };
            this.duckBgmForSpeech(maxWaitMs);
            window.speechSynthesis.speak(utterance);
            return Promise.resolve(true);
        }
        catch {
            this.restoreBgmAfterSpeech();
            return Promise.resolve(false);
        }
    }
}
export const soundEngine = new SoundEngine();
