(function() {
            // --- Internacionalización básica ---
            const I18N = {
                es: {
                    freqLabel: 'Frecuencia fundamental:',
                    harmonicsLabel: 'Nº Armónicos:',
                    dbToggle: 'dB off',
                    langToggle: 'EN',
                    square: 'Cuadrada',
                    triangle: 'Triangular',
                    sawtooth: 'Sierra',
                    reset: 'Reset',
                    thdLabel: 'THD',
                    powerLabel: 'Potencia total',
                    activeHarmonicsLabel: 'Armónicos activos',
                    fundamentalFreqLabel: 'Frecuencia fundamental',
                    timeDomain: 'Señal Temporal',
                    magSpectrum: 'Espectro de Magnitud',
                    phaseSpectrum: 'Espectro de Fase',
                    timeAxis: 'Tiempo (ms)',
                    freqAxis: 'Frecuencia (Hz)',
                    magAxis: 'Magnitud',
                    phaseAxis: 'Fase (π rad)',
                },
                en: {
                    freqLabel: 'Fundamental frequency:',
                    harmonicsLabel: '# Harmonics:',
                    dbToggle: 'dB on',
                    langToggle: 'ES',
                    square: 'Square',
                    triangle: 'Triangle',
                    sawtooth: 'Sawtooth',
                    reset: 'Reset',
                    thdLabel: 'THD',
                    powerLabel: 'Total power',
                    activeHarmonicsLabel: 'Active harmonics',
                    fundamentalFreqLabel: 'Fundamental frequency',
                    timeDomain: 'Time Domain',
                    magSpectrum: 'Magnitude Spectrum',
                    phaseSpectrum: 'Phase Spectrum',
                    timeAxis: 'Time (ms)',
                    freqAxis: 'Frequency (Hz)',
                    magAxis: 'Magnitude',
                    phaseAxis: 'Phase (π rad)',
                }
            };

            // --- Constantes ---
            const PI = Math.PI;
            const TWO_PI = 2 * PI;
            const SAMPLES = 2048;

            // FIX 8: leer colores desde CSS custom properties para mantener
            // sincronía con el sistema de tokens y facilitar cambios de tema.
            function getCSSVar(name) {
                return getComputedStyle(document.documentElement)
                    .getPropertyValue(name).trim();
            }
            const COLORS = {
                get time()      { return getCSSVar('--green'); },
                get magnitude() { return getCSSVar('--yellow'); },
                get phase()     { return getCSSVar('--red'); },
                grid: 'rgba(255,255,255,0.05)',
                axis: 'rgba(255,255,255,0.25)',
                text: 'rgba(255,255,255,0.45)'
            };

            // --- Estado de la aplicación (con persistencia) ---
            class AppState {
                constructor() {
                    this._harmonics = [];
                    this._numHarmonics = 5;
                    this._fundamentalFreq = 100; // Hz
                    this._dbMode = false;
                    this._lang = 'es';
                    this._listeners = [];
                    this._signalCache = null;
                    this._saveTimer = null;
                    // FIX 6: _loadFromStorage devuelve true si cargó datos válidos.
                    // Solo inicializar con defaults si no había nada guardado.
                    if (!this._loadFromStorage()) {
                        this._initHarmonics();
                    }
                }

                _initHarmonics() {
                    this._harmonics = Array(this._numHarmonics).fill(null).map((_, i) => ({
                        amplitude: i === 0 ? 1.0 : 0.0,
                        phase: 0.0
                    }));
                }

                // FIX 1: debounce de 500ms — el localStorage.setItem es síncrono y bloqueante.
                // Llamarlo en cada píxel del slider congelaba el hilo principal.
                _saveToStorage() {
                    if (this._saveTimer) clearTimeout(this._saveTimer);
                    this._saveTimer = setTimeout(() => {
                        try {
                            const state = {
                                numHarmonics: this._numHarmonics,
                                fundamentalFreq: this._fundamentalFreq,
                                dbMode: this._dbMode,
                                lang: this._lang,
                                harmonics: this._harmonics
                            };
                            localStorage.setItem('fourierState', JSON.stringify(state));
                        } catch (e) { /* localStorage no disponible en algunos entornos */ }
                        this._saveTimer = null;
                    }, 500);
                }

                _loadFromStorage() {
                    try {
                        const saved = localStorage.getItem('fourierState');
                        if (!saved) return false;
                        const state = JSON.parse(saved);
                        this._numHarmonics = state.numHarmonics || 5;
                        this._fundamentalFreq = state.fundamentalFreq || 100;
                        this._dbMode = state.dbMode || false;
                        this._lang = state.lang || 'es';
                        this._harmonics = state.harmonics || [];
                        // FIX 7b: si la longitud guardada no coincide, rellenar con ceros
                        if (this._harmonics.length !== this._numHarmonics) {
                            const padded = Array(this._numHarmonics).fill(null).map((_, i) =>
                                i < this._harmonics.length
                                    ? { ...this._harmonics[i] }
                                    : { amplitude: 0.0, phase: 0.0 }
                            );
                            this._harmonics = padded;
                        }
                        return true; // datos cargados correctamente
                    } catch (e) {
                        return false; // nada cargado, usar defaults
                    }
                }

                get harmonics() {
                    return this._harmonics.map(h => ({ ...h }));
                }

                get numHarmonics() { return this._numHarmonics; }
                get fundamentalFreq() { return this._fundamentalFreq; }
                get dbMode() { return this._dbMode; }
                get lang() { return this._lang; }

                setNumHarmonics(n) {
                    n = Math.min(10, Math.max(1, n));
                    if (n === this._numHarmonics) return;
                    this._numHarmonics = n;
                    // Redimensionar array de armónicos
                    const newHarmonics = Array(n).fill(null).map((_, i) => {
                        if (i < this._harmonics.length) {
                            return { ...this._harmonics[i] };
                        } else {
                            return { amplitude: 0.0, phase: 0.0 };
                        }
                    });
                    this._harmonics = newHarmonics;
                    this._signalCache = null;
                    this._saveToStorage();
                    this._notify();
                }

                setFundamentalFreq(f) {
                    this._fundamentalFreq = f;
                    this._signalCache = null;
                    this._saveToStorage();
                    this._notify();
                }

                setDbMode(mode) {
                    this._dbMode = mode;
                    this._saveToStorage();
                    this._notify();
                }

                setLang(lang) {
                    this._lang = lang;
                    this._saveToStorage();
                    this._notify();
                }

                setHarmonic(index, field, value) {
                    if (index < 0 || index >= this._numHarmonics) return;
                    if (field !== 'amplitude' && field !== 'phase') return;
                    this._harmonics[index][field] = value;
                    this._signalCache = null;
                    this._saveToStorage();
                    this._notify();
                }

                setAllHarmonics(newHarmonics) {
                    // FIX 7: garantizar que siempre haya exactamente _numHarmonics entradas
                    this._harmonics = Array(this._numHarmonics).fill(null).map((_, i) =>
                        i < newHarmonics.length
                            ? { ...newHarmonics[i] }
                            : { amplitude: 0.0, phase: 0.0 }
                    );
                    this._signalCache = null;
                    this._saveToStorage();
                    this._notify();
                }

                getSignal() {
                    if (this._signalCache) return this._signalCache;
                    const signal = new Array(SAMPLES).fill(0);
                    for (let t = 0; t < SAMPLES; t++) {
                        let sum = 0;
                        for (let h = 0; h < this._numHarmonics; h++) {
                            const freq = (h + 1) * this._fundamentalFreq;
                            const amp = this._harmonics[h].amplitude;
                            const phase = this._harmonics[h].phase;
                            sum += amp * Math.sin(TWO_PI * freq * t / SAMPLES + phase);
                        }
                        signal[t] = sum;
                    }
                    this._signalCache = signal;
                    return signal;
                }

                // Cálculos para el panel de información
                getTHD() {
                    const fundamental = this._harmonics[0]?.amplitude || 0;
                    if (fundamental === 0) return 0;
                    let sumSq = 0;
                    for (let h = 1; h < this._numHarmonics; h++) {
                        sumSq += this._harmonics[h].amplitude ** 2;
                    }
                    return 100 * Math.sqrt(sumSq) / fundamental;
                }

                getTotalPower() {
                    return this._harmonics.reduce((acc, h) => acc + h.amplitude ** 2, 0);
                }

                getActiveHarmonicsCount() {
                    return this._harmonics.filter(h => h.amplitude > 0.01).length;
                }

                subscribe(listener) {
                    this._listeners.push(listener);
                }

                _notify() {
                    this._listeners.forEach(fn => fn());
                }
            }

            // --- Clase base para renderers ---
            class CanvasRenderer {
                constructor(canvasId) {
                    this.canvas = document.getElementById(canvasId);
                    this.ctx = this.canvas.getContext('2d');
                    this.offscreen = document.createElement('canvas');
                    this.parent = this.canvas.parentElement;
                }

                resize() {
                    const rect = this.parent.getBoundingClientRect();
                    this.canvas.width = rect.width;
                    this.canvas.height = rect.height;
                    this.offscreen.width = rect.width;
                    this.offscreen.height = rect.height;
                }

                draw(state) {
                    // Método a implementar por subclases
                }

                _copyToVisible() {
                    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
                    this.ctx.drawImage(this.offscreen, 0, 0, this.canvas.width, this.canvas.height);
                }

                _drawAxes(xLabel, yLabel, customYTicks = null) {
                    const ctx = this.offscreen.getContext('2d');
                    const width = this.offscreen.width;
                    const height = this.offscreen.height;
                    const padding = Math.max(28, Math.min(40, width * 0.07)); // dinámico según ancho
                    const graphWidth = width - 2 * padding;
                    const graphHeight = height - 2 * padding;

                    ctx.strokeStyle = COLORS.axis;
                    ctx.lineWidth = 1;

                    // Eje Y
                    ctx.beginPath();
                    ctx.moveTo(padding, padding);
                    ctx.lineTo(padding, height - padding);
                    ctx.stroke();

                    // Eje X
                    ctx.beginPath();
                    ctx.moveTo(padding, height - padding);
                    ctx.lineTo(width - padding, height - padding);
                    ctx.stroke();

                    ctx.fillStyle = COLORS.text;
                    ctx.font = '12px monospace';
                    ctx.textAlign = 'center';

                    // Ticks X (si no hay personalizados)
                    for (let i = 0; i <= 4; i++) {
                        const x = padding + (graphWidth * i / 4);
                        ctx.fillText((i/4).toFixed(1), x, height - padding + 20);
                    }

                    // Ticks Y
                    if (customYTicks) {
                        customYTicks.forEach(({ label, y }) => {
                            if (y >= padding && y <= height - padding) {
                                ctx.textAlign = 'right';
                                ctx.fillText(label, padding - 10, y + 4);
                            }
                        });
                    } else {
                        ctx.textAlign = 'right';
                        for (let i = -2; i <= 2; i++) {
                            const y = height/2 - (graphHeight * i / 4);
                            ctx.fillText(i.toFixed(0), padding - 10, y + 4);
                        }
                    }

                    // Etiqueta eje Y
                    ctx.save();
                    ctx.translate(15, height/2);
                    ctx.rotate(-PI/2);
                    ctx.textAlign = 'center';
                    ctx.fillText(yLabel, 0, 0);
                    ctx.restore();

                    // Etiqueta eje X
                    ctx.textAlign = 'center';
                    ctx.fillText(xLabel, width/2, height - 10);
                }
            }

            // --- Renderer para dominio del tiempo ---
            class TimeRenderer extends CanvasRenderer {
                constructor() {
                    super('timeCanvas');
                }

                draw(state) {
                    const canvas = this.offscreen;
                    const ctx = canvas.getContext('2d');
                    const width = canvas.width;
                    const height = canvas.height;
                    ctx.clearRect(0, 0, width, height);

                    const signal = state.getSignal();
                    const padding = Math.max(28, Math.min(40, width * 0.07)); // dinámico según ancho
                    const graphWidth = width - 2 * padding;
                    const graphHeight = height - 2 * padding;
                    // FIX 2: evitar spread de 2048 elementos (stack overflow en algunos engines)
                    let maxAmp = 0;
                    for (let k = 0; k < signal.length; k++) {
                        const v = Math.abs(signal[k]);
                        if (v > maxAmp) maxAmp = v;
                    }
                    if (maxAmp === 0) maxAmp = 1;
                    const scale = (graphHeight / 2) / (maxAmp * 1.1);
                    const freq = state.fundamentalFreq;
                    const periodMs = 1000 / freq;
                    const timePerSample = periodMs / SAMPLES; // ms por muestra (asumiendo 1 período)

                    // Grid vertical (en ms)
                    ctx.strokeStyle = COLORS.grid;
                    ctx.lineWidth = 1;
                    for (let i = 0; i <= 10; i++) {
                        const x = padding + (graphWidth * i / 10);
                        ctx.beginPath();
                        ctx.moveTo(x, padding);
                        ctx.lineTo(x, height - padding);
                        ctx.stroke();
                        // Etiqueta de tiempo
                        ctx.fillStyle = COLORS.text;
                        ctx.font = '10px monospace';
                        ctx.textAlign = 'center';
                        const timeMs = i * periodMs / 10;
                        ctx.fillText(timeMs.toFixed(1) + 'ms', x, height - padding + 15);
                    }

                    // Línea central
                    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
                    ctx.beginPath();
                    ctx.moveTo(padding, height/2);
                    ctx.lineTo(width - padding, height/2);
                    ctx.stroke();

                    // FIX 9: shadow solo si el usuario no prefiere movimiento reducido
                    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
                    ctx.strokeStyle = COLORS.time;
                    ctx.lineWidth = 2;
                    ctx.shadowBlur = reduceMotion ? 0 : 10;
                    ctx.shadowColor = COLORS.time;
                    ctx.beginPath();
                    for (let i = 0; i < SAMPLES; i++) {
                        const x = padding + (graphWidth * i / SAMPLES);
                        const y = height/2 - signal[i] * scale;
                        if (i === 0) ctx.moveTo(x, y);
                        else ctx.lineTo(x, y);
                    }
                    ctx.stroke();
                    ctx.shadowBlur = 0;

                    // Etiqueta eje Y
                    ctx.save();
                    ctx.translate(15, height/2);
                    ctx.rotate(-PI/2);
                    ctx.textAlign = 'center';
                    ctx.fillStyle = COLORS.text;
                    ctx.font = '12px monospace';
                    ctx.fillText('Amplitud', 0, 0);
                    ctx.restore();

                    this._copyToVisible();
                }
            }

            // --- Renderer para magnitud (con opción dB) ---
            class MagnitudeRenderer extends CanvasRenderer {
                constructor() {
                    super('magCanvas');
                }

                draw(state) {
                    const canvas = this.offscreen;
                    const ctx = canvas.getContext('2d');
                    const width = canvas.width;
                    const height = canvas.height;
                    ctx.clearRect(0, 0, width, height);

                    const harmonics = state.harmonics;
                    const num = harmonics.length;
                    const padding = Math.max(28, Math.min(40, width * 0.07)); // dinámico según ancho
                    const graphWidth = width - 2 * padding;
                    const graphHeight = height - 2 * padding;
                    const barWidth = graphWidth / (num * 2);

                    const DB_FLOOR = -60; // piso fijo en dB (amplitud ≈ 0.001)
                    let maxAmp = Math.max(...harmonics.map(h => h.amplitude)) || 1;

                    // Grid horizontal
                    ctx.strokeStyle = COLORS.grid;
                    for (let i = 0; i <= 5; i++) {
                        const y = height - padding - (graphHeight * i / 5);
                        ctx.beginPath();
                        ctx.moveTo(padding, y);
                        ctx.lineTo(width - padding, y);
                        ctx.stroke();
                    }

                    // Barras
                    harmonics.forEach((h, i) => {
                        const x = padding + (graphWidth * (i + 0.5) / num) - barWidth/2;
                        let ampValue, barHeight;
                        if (state.dbMode) {
                            // Normalizar entre DB_FLOOR (0%) y 0 dB relativo al máximo (100%)
                            const maxDb = 20 * Math.log10(maxAmp + 1e-10);
                            const valDb = 20 * Math.log10(h.amplitude + 1e-10);
                            const clampedDb = Math.max(valDb - maxDb, DB_FLOOR); // relativo al máximo
                            barHeight = ((clampedDb - DB_FLOOR) / (-DB_FLOOR)) * graphHeight;
                            ampValue = valDb; // para mostrar el valor absoluto en dB
                        } else {
                            ampValue = h.amplitude;
                            barHeight = (ampValue / maxAmp) * graphHeight;
                        }
                        const y = height - padding - Math.max(0, barHeight);

                        const grad = ctx.createLinearGradient(0, y, 0, height - padding);
                        grad.addColorStop(0, COLORS.magnitude);
                        grad.addColorStop(1, 'rgba(255, 215, 0, 0.3)');

                        ctx.fillStyle = grad;
                        ctx.fillRect(x, y, barWidth, barHeight);
                        ctx.strokeStyle = COLORS.magnitude;
                        ctx.lineWidth = 2;
                        ctx.strokeRect(x, y, barWidth, barHeight);

                        // Etiqueta de frecuencia
                        ctx.fillStyle = 'rgba(255,255,255,0.7)';
                        ctx.font = '11px monospace';
                        ctx.textAlign = 'center';
                        const freqHz = (i + 1) * state.fundamentalFreq;
                        ctx.fillText(freqHz + 'Hz', x + barWidth/2, height - padding + 15);

                        // Valor numérico
                        if (h.amplitude > 0.01) {
                            ctx.fillStyle = COLORS.magnitude;
                            let valStr = state.dbMode ? ampValue.toFixed(1) + 'dB' : h.amplitude.toFixed(2);
                            ctx.fillText(valStr, x + barWidth/2, y - 5);
                        }
                    });

                    // Ejes personalizados
                    this._drawAxes(
                        state.lang === 'es' ? 'Frecuencia (Hz)' : 'Frequency (Hz)',
                        state.dbMode ? (state.lang === 'es' ? 'Magnitud (dB)' : 'Magnitude (dB)') : (state.lang === 'es' ? 'Magnitud' : 'Magnitude')
                    );
                    this._copyToVisible();
                }
            }

            // --- Renderer para fase (con rango -π a π) ---
            class PhaseRenderer extends CanvasRenderer {
                constructor() {
                    super('phaseCanvas');
                }

                draw(state) {
                    const canvas = this.offscreen;
                    const ctx = canvas.getContext('2d');
                    const width = canvas.width;
                    const height = canvas.height;
                    ctx.clearRect(0, 0, width, height);

                    const harmonics = state.harmonics;
                    const num = harmonics.length;

                    // Zonas reservadas para etiquetas: superior e inferior
                    // Esto evita completamente la colisión entre valores de fase
                    // (arriba del punto), etiquetas de Hz (zona inferior fija)
                    // y la etiqueta del eje X (margen inferior).
                    const LABEL_BOTTOM = 36; // px reservados abajo para Hz + eje X
                    const LABEL_TOP    = 14; // px reservados arriba para valores φ
                    const padding = Math.max(28, Math.min(40, width * 0.07));
                    const graphTop    = padding + LABEL_TOP;
                    const graphBottom = height - padding - LABEL_BOTTOM;
                    const graphWidth  = width - 2 * padding;
                    const graphHeight = graphBottom - graphTop;
                    const midY        = graphTop + graphHeight / 2; // línea de fase 0

                    // ── Grid horizontal sutil ──
                    ctx.strokeStyle = COLORS.grid;
                    ctx.lineWidth = 1;
                    [-1, -0.5, 0, 0.5, 1].forEach(frac => {
                        const gy = midY - frac * graphHeight / 2;
                        ctx.beginPath();
                        ctx.moveTo(padding, gy);
                        ctx.lineTo(width - padding, gy);
                        ctx.stroke();
                    });

                    // ── Línea de fase cero destacada ──
                    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
                    ctx.setLineDash([5, 4]);
                    ctx.lineWidth = 1;
                    ctx.beginPath();
                    ctx.moveTo(padding, midY);
                    ctx.lineTo(width - padding, midY);
                    ctx.stroke();
                    ctx.setLineDash([]);

                    const rMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

                    harmonics.forEach((h, i) => {
                        const x = padding + (graphWidth * (i + 0.5) / num);
                        const phaseNorm = h.phase / PI; // rango [-1, 1]
                        // Clampear para que el punto nunca salga del área del gráfico
                        const yClamped = Math.max(graphTop, Math.min(graphBottom,
                            midY - phaseNorm * graphHeight / 2));

                        // ── Línea vertical desde el eje 0 al punto ──
                        ctx.strokeStyle = 'rgba(255,68,85,0.25)';
                        ctx.lineWidth = 1.5;
                        ctx.beginPath();
                        ctx.moveTo(x, midY);
                        ctx.lineTo(x, yClamped);
                        ctx.stroke();

                        // ── Punto ──
                        ctx.fillStyle = COLORS.phase;
                        ctx.shadowBlur = rMotion ? 0 : 8;
                        ctx.shadowColor = COLORS.phase;
                        ctx.beginPath();
                        ctx.arc(x, yClamped, 5, 0, TWO_PI);
                        ctx.fill();
                        ctx.shadowBlur = 0;

                        // ── Valor de fase en grados — ZONA SUPERIOR fija ──
                        // Siempre en la misma banda (graphTop - 2px), nunca encima del punto
                        // ni solapando las etiquetas de Hz de abajo.
                        if (h.amplitude > 0.01) {
                            const phaseDeg = (h.phase * 180 / PI).toFixed(0);
                            // Fondo semitransparente para legibilidad sobre el gráfico
                            const label = phaseDeg + '°';
                            ctx.font = 'bold 10px monospace';
                            const tw = ctx.measureText(label).width;
                            ctx.fillStyle = 'rgba(10,10,15,0.65)';
                            ctx.fillRect(x - tw/2 - 2, graphTop - 13, tw + 4, 13);
                            ctx.fillStyle = COLORS.phase;
                            ctx.textAlign = 'center';
                            ctx.fillText(label, x, graphTop - 2);
                        }

                        // ── Etiqueta de frecuencia — ZONA INFERIOR fija ──
                        // Siempre en la misma banda justo encima del margen inferior,
                        // separada claramente de la línea del eje X y los valores φ.
                        const freqHz = (i + 1) * state.fundamentalFreq;
                        const freqLabel = freqHz >= 1000
                            ? (freqHz / 1000).toFixed(1) + 'k'
                            : freqHz + 'Hz';
                        ctx.font = '10px monospace';
                        ctx.fillStyle = 'rgba(255,255,255,0.55)';
                        ctx.textAlign = 'center';
                        ctx.fillText(freqLabel, x, graphBottom + 14);
                    });

                    // ── Ejes Y con marcas -π, 0, π ──
                    ctx.strokeStyle = COLORS.axis;
                    ctx.lineWidth = 1;
                    ctx.beginPath();
                    ctx.moveTo(padding, graphTop);
                    ctx.lineTo(padding, graphBottom);
                    ctx.stroke();
                    ctx.beginPath();
                    ctx.moveTo(padding, graphBottom);
                    ctx.lineTo(width - padding, graphBottom);
                    ctx.stroke();

                    // Marcas del eje Y
                    const yTicks = [
                        { label: ' π', y: graphTop },
                        { label: ' 0', y: midY },
                        { label: '-π', y: graphBottom }
                    ];
                    ctx.fillStyle = COLORS.text;
                    ctx.font = '11px monospace';
                    yTicks.forEach(({ label, y }) => {
                        ctx.textAlign = 'right';
                        ctx.fillText(label, padding - 5, y + 4);
                        // Tick mark
                        ctx.strokeStyle = COLORS.axis;
                        ctx.beginPath();
                        ctx.moveTo(padding - 3, y);
                        ctx.lineTo(padding, y);
                        ctx.stroke();
                    });

                    // Etiqueta eje Y rotada
                    ctx.save();
                    ctx.translate(13, graphTop + graphHeight / 2);
                    ctx.rotate(-PI / 2);
                    ctx.textAlign = 'center';
                    ctx.fillStyle = COLORS.text;
                    ctx.font = '11px monospace';
                    ctx.fillText(state.lang === 'es' ? 'Fase (π rad)' : 'Phase (π rad)', 0, 0);
                    ctx.restore();

                    // Etiqueta eje X — en el margen inferior del canvas, sin solapar
                    ctx.textAlign = 'center';
                    ctx.fillStyle = COLORS.text;
                    ctx.font = '11px monospace';
                    ctx.fillText(
                        state.lang === 'es' ? 'Frecuencia (Hz)' : 'Frequency (Hz)',
                        width / 2,
                        height - 4
                    );

                    // Título del panel vía data-title (ya lo maneja CSS ::before)
                    this._copyToVisible();
                }
            }

            // --- Controlador de UI ---
            class UIController {
                constructor(state) {
                    this.state = state;
                    this.timeRenderer = new TimeRenderer();
                    this.magRenderer = new MagnitudeRenderer();
                    this.phaseRenderer = new PhaseRenderer();
                    this.renderers = [this.timeRenderer, this.magRenderer, this.phaseRenderer];
                    
                    this.container = document.getElementById('controlsContainer');
                    this.freqSlider = document.getElementById('freqSlider');
                    this.freqValue = document.getElementById('freqValue');
                    this.numHarmonicsSlider = document.getElementById('numHarmonicsSlider');
                    this.numHarmonicsValue = document.getElementById('numHarmonicsValue');
                    this.dbToggle = document.getElementById('dbToggle');
                    this.langToggle = document.getElementById('langToggle');
                    this.resetBtn = document.getElementById('resetBtn');
                    this.presetButtons = document.querySelectorAll('[data-preset]');
                    
                    this.presets = {
                        square: Array(10).fill(null).map((_, i) => ({
                            amplitude: (i % 2 === 0) ? 1 / (i + 1) : 0,
                            phase: 0
                        })),
                        triangle: Array(10).fill(null).map((_, i) => ({
                            amplitude: (i % 2 === 0) ? 1 / ((i + 1) ** 2) : 0,
                            phase: (i % 4 === 2) ? PI : 0
                        })),
                        sawtooth: Array(10).fill(null).map((_, i) => ({
                            amplitude: 1 / (i + 1),
                            phase: (i % 2 === 1) ? PI : 0
                        }))
                    };

                    this.initUI();
                    this.attachEvents();
                    this.applyLang();
                }

                initUI() {
                    this.freqSlider.value = this.state.fundamentalFreq;
                    this.freqValue.textContent = this.state.fundamentalFreq + ' Hz';
                    this.numHarmonicsSlider.value = this.state.numHarmonics;
                    this.numHarmonicsValue.textContent = this.state.numHarmonics;
                    // FIX 13c: sincronizar aria-pressed al inicializar
                    this.dbToggle.setAttribute('aria-pressed', String(this.state.dbMode));
                    if (this.state.dbMode) {
                        this.dbToggle.style.background = 'var(--blue)';
                        this.dbToggle.style.color = 'var(--bg-dark)';
                        this.dbToggle.style.borderColor = 'var(--blue)';
                    }
                    this.generateHarmonicControls();
                }

                generateHarmonicControls() {
                    this.container.innerHTML = '';
                    const num = this.state.numHarmonics;
                    for (let i = 0; i < num; i++) {
                        const h = this.state.harmonics[i];
                        const fieldset = document.createElement('fieldset');
                        fieldset.setAttribute('data-harmonic', i+1);
                        const legend = document.createElement('legend');
                        legend.textContent = i === 0 ? 'Fundamental' : `${i+1}º Armónico`;

                        const ampGroup = document.createElement('div');
                        ampGroup.className = 'slider-group';
                        // FIX 14: prefix textual A:/φ: para no depender solo del color
                        ampGroup.innerHTML = `
                            <label>
                                <span style="color:var(--green);font-weight:600">A:</span>
                                Amplitud
                                <span class="value-display" id="amp-val-${i}">${h.amplitude.toFixed(2)}</span>
                            </label>
                            <input type="range" class="amplitude"
                                data-harmonic="${i}" data-type="amplitude"
                                min="0" max="2" step="0.01" value="${h.amplitude}"
                                aria-label="Amplitud del ${i === 0 ? 'fundamental' : (i+1)+'º armónico'}"
                                data-tooltip="Amplitud del ${i === 0 ? 'fundamental' : (i+1)+'º armónico'}">
                        `;

                        const phaseGroup = document.createElement('div');
                        phaseGroup.className = 'slider-group';
                        phaseGroup.innerHTML = `
                            <label>
                                <span style="color:var(--red);font-weight:600">φ:</span>
                                Fase (rad)
                                <span class="value-display" id="phase-val-${i}">${h.phase.toFixed(2)}</span>
                            </label>
                            <input type="range" class="phase"
                                data-harmonic="${i}" data-type="phase"
                                min="-${PI}" max="${PI}" step="0.01" value="${h.phase}"
                                aria-label="Fase del ${i === 0 ? 'fundamental' : (i+1)+'º armónico'}"
                                data-tooltip="Fase del ${i === 0 ? 'fundamental' : (i+1)+'º armónico'}">
                        `;

                        fieldset.appendChild(legend);
                        fieldset.appendChild(ampGroup);
                        fieldset.appendChild(phaseGroup);
                        this.container.appendChild(fieldset);
                    }
                }

                attachEvents() {
                    // Sliders de armónicos (delegación)
                    this.container.addEventListener('input', (e) => {
                        if (e.target.tagName === 'INPUT' && e.target.type === 'range') {
                            const harmonic = parseInt(e.target.dataset.harmonic);
                            const type = e.target.dataset.type;
                            const value = parseFloat(e.target.value);
                            this.state.setHarmonic(harmonic, type, value);
                            document.getElementById(`${type}-val-${harmonic}`).textContent = value.toFixed(2);
                            this.presetButtons.forEach(btn => btn.classList.remove('active'));
                        }
                    });

                    // Frecuencia fundamental
                    this.freqSlider.addEventListener('input', (e) => {
                        const val = parseInt(e.target.value);
                        this.freqValue.textContent = val + ' Hz';
                        this.state.setFundamentalFreq(val);
                    });

                    // FIX 5: numHarmonicsSlider — setNumHarmonics ya llama _notify → RAF → renderAll.
                    // generateHarmonicControls se llama después, solo si el estado realmente cambió.
                    this.numHarmonicsSlider.addEventListener('input', (e) => {
                        const val = parseInt(e.target.value);
                        const prev = this.state.numHarmonics;
                        this.numHarmonicsValue.textContent = val;
                        this.state.setNumHarmonics(val);
                        if (val !== prev) {
                            this.generateHarmonicControls();
                        }
                    });

                    // FIX 13: Modo dB con aria-pressed
                    this.dbToggle.addEventListener('click', () => {
                        const newMode = !this.state.dbMode;
                        this.state.setDbMode(newMode);
                        this.dbToggle.setAttribute('aria-pressed', String(newMode));
                        this.dbToggle.style.background = newMode ? 'var(--blue)' : '';
                        this.dbToggle.style.color = newMode ? 'var(--bg-dark)' : '';
                        this.dbToggle.style.borderColor = newMode ? 'var(--blue)' : '';
                    });

                    // Idioma
                    this.langToggle.addEventListener('click', () => {
                        const newLang = this.state.lang === 'es' ? 'en' : 'es';
                        this.state.setLang(newLang);
                        this.applyLang();
                    });

                    // Presets
                    this.presetButtons.forEach(btn => {
                        btn.addEventListener('click', (e) => {
                            const presetName = btn.dataset.preset;
                            if (!presetName || !this.presets[presetName]) return;
                            const newHarmonics = this.presets[presetName].slice(0, this.state.numHarmonics).map(h => ({ ...h }));
                            this.state.setAllHarmonics(newHarmonics);
                            this.updateAllSliders();
                            this.presetButtons.forEach(b => b.classList.remove('active'));
                            btn.classList.add('active');
                        });
                    });

                    // Reset
                    this.resetBtn.addEventListener('click', () => {
                        const defaultHarmonics = Array(this.state.numHarmonics).fill(null).map((_, i) => ({
                            amplitude: i === 0 ? 1.0 : 0.0,
                            phase: 0.0
                        }));
                        this.state.setAllHarmonics(defaultHarmonics);
                        this.updateAllSliders();
                        this.presetButtons.forEach(b => b.classList.remove('active'));
                    });
                }

                updateAllSliders() {
                    for (let i = 0; i < this.state.numHarmonics; i++) {
                        const h = this.state.harmonics[i];
                        const ampSlider = document.querySelector(`input[data-harmonic="${i}"][data-type="amplitude"]`);
                        const phaseSlider = document.querySelector(`input[data-harmonic="${i}"][data-type="phase"]`);
                        if (ampSlider) {
                            ampSlider.value = h.amplitude;
                            document.getElementById(`amp-val-${i}`).textContent = h.amplitude.toFixed(2);
                        }
                        if (phaseSlider) {
                            phaseSlider.value = h.phase;
                            document.getElementById(`phase-val-${i}`).textContent = h.phase.toFixed(2);
                        }
                    }
                }

                applyLang() {
                    const lang = this.state.lang;
                    const t = I18N[lang];
                    document.querySelectorAll('[data-i18n]').forEach(el => {
                        const key = el.getAttribute('data-i18n');
                        if (t[key]) {
                            if (el.tagName === 'LABEL') {
                                // Para labels, reemplazar el texto pero mantener el input
                                const textNode = Array.from(el.childNodes).find(node => node.nodeType === Node.TEXT_NODE);
                                if (textNode) textNode.textContent = t[key] + ' ';
                            } else {
                                el.textContent = t[key];
                            }
                        }
                    });
                    // Actualizar títulos de secciones
                    document.querySelector('#time-domain').setAttribute('data-title', t.timeDomain);
                    document.querySelector('#magnitude-spectrum').setAttribute('data-title', t.magSpectrum);
                    document.querySelector('#phase-spectrum').setAttribute('data-title', t.phaseSpectrum);
                    // Sincronizar aria-pressed del botón dB al cambiar idioma
                    this.dbToggle.setAttribute('aria-pressed', String(this.state.dbMode));
                    // FIX 4: usar RAF para el redibujado, igual que el subscribe,
                    // evitando dos renders simultáneos en el mismo frame.
                    requestAnimationFrame(() => this.renderAll());
                }

                renderAll() {
                    this.timeRenderer.draw(this.state);
                    this.magRenderer.draw(this.state);
                    this.phaseRenderer.draw(this.state);
                    this.updateInfoPanel();
                }

                updateInfoPanel() {
                    document.getElementById('thdValue').textContent = this.state.getTHD().toFixed(2) + '%';
                    document.getElementById('powerValue').textContent = this.state.getTotalPower().toFixed(2);
                    document.getElementById('activeHarmonicsValue').textContent = this.state.getActiveHarmonicsCount();
                    document.getElementById('fundamentalFreqValue').textContent = this.state.fundamentalFreq + ' Hz';
                }

                resizeAll() {
                    this.renderers.forEach(r => r.resize());
                    this.renderAll();
                }
            }

            // --- Inicialización ---
            window.addEventListener('DOMContentLoaded', () => {
                const state = new AppState();
                const ui = new UIController(state);

                // Redimensionar al inicio
                ui.resizeAll();

                // Suscribir renderizado a cambios de estado
                let rafId = null;
                state.subscribe(() => {
                    if (rafId) cancelAnimationFrame(rafId);
                    rafId = requestAnimationFrame(() => {
                        ui.renderAll();
                        rafId = null;
                    });
                });

                // Resize y cambio de orientación en móvil
                const onResize = () => ui.resizeAll();
                window.addEventListener('resize', onResize);
                window.addEventListener('orientationchange', () => {
                    // Pequeño delay para que el navegador actualice las dimensiones
                    setTimeout(onResize, 100);
                });
            });
        })();
