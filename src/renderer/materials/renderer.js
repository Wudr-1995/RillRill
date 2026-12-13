const MATERIALS = ['matte', 'paper', 'metal'];
const LIGHTS = ['ambient', 'warm', 'cool'];

function percent(value, fallback) {
    return Number.isFinite(value) ? Math.round(Math.min(100, Math.max(0, value))) : fallback;
}

function normalizeSurface(surface) {
    return {
        material: MATERIALS.includes(surface?.material) ? surface.material : 'matte',
        light: LIGHTS.includes(surface?.light) ? surface.light : 'ambient',
        intensity: percent(surface?.intensity, 0),
        positions: {
            warm: percent(surface?.positions?.warm, 26),
            cool: percent(surface?.positions?.cool, 75)
        }
    };
}

function applySurfaceColor(element, color) {
    element.dataset.timerColor = color;
    element.style.setProperty('--custom-bg-color', color);
}

class SurfaceAppearance {
    constructor(owner, clockCanvas, drawerCanvas = null) {
        this.owner = owner;
        this.clockCanvas = clockCanvas;
        this.drawerCanvas = drawerCanvas;
        this.frames = new WeakMap();
        this.drawerVisible = false;
        this.busy = false;
        this.dirty = false;
        this.resizeTimeout = null;
        this.pendingFrame = null;
        this.options = normalizeSurface(null);

        const observer = new ResizeObserver(() => {
            if (this.clockCanvas.hidden) return;
            clearTimeout(this.resizeTimeout);
            this.resizeTimeout = setTimeout(() => {
                this.resizeTimeout = null;
                this.schedulePaint();
            }, 160);
            this.schedulePaint();
        });
        observer.observe(this.clockCanvas.parentElement);
        if (this.drawerCanvas) observer.observe(this.drawerCanvas.parentElement);
    }

    apply(options) {
        this.options = normalizeSurface(options);
        const { material, intensity } = this.options;
        const visible = material !== 'matte' || intensity > 0;

        this.owner.dataset.surfaceMaterial = material;
        this.owner.toggleAttribute('data-surface-active', visible);
        this.clockCanvas.hidden = !visible;
        if (this.drawerCanvas) this.drawerCanvas.hidden = !visible;
        if (visible) this.schedulePaint();
    }

    setDrawerVisible(visible) {
        this.drawerVisible = visible;
        if (visible) this.schedulePaint();
    }

    schedulePaint() {
        if (this.clockCanvas.hidden || this.pendingFrame !== null) return;
        // Keep at most one batch in flight and only measure the latest layout.
        if (this.busy) {
            this.dirty = true;
            return;
        }
        this.pendingFrame = requestAnimationFrame(() => {
            this.pendingFrame = null;
            this.paint();
        });
    }

    paint() {
        const referenceHeight = this.clockCanvas.clientHeight;
        if (this.clockCanvas.hidden || !referenceHeight) return;

        const { material, light, intensity, positions } = this.options;
        const lighting = { light, intensity, position: positions[light] ?? 50 };
        const jobs = [];
        const canvases = [this.clockCanvas];
        if (this.drawerVisible) canvases.push(this.drawerCanvas);
        for (const canvas of canvases) {
            const { clientWidth, clientHeight } = canvas;
            if (!clientWidth || !clientHeight) continue;
            const drawer = canvas === this.drawerCanvas;
            const offset = drawer ? referenceHeight : 0;
            const budget = this.resizeTimeout === null ? 320000 : 48000;
            const ratio = Math.min(material === 'matte' ? 1 : 2, Math.sqrt(budget / (clientWidth * clientHeight)));
            const width = Math.round(clientWidth * ratio);
            const height = Math.round(clientHeight * ratio);
            const key = [material, width, height, ratio, offset].join(':');
            const frame = [key, light, intensity, lighting.position].join(':');
            if (this.frames.get(canvas) === frame) continue;
            const shape = { referenceHeight, offset, drawer, ratio };
            jobs.push({ key, frame, width, height, material, lighting, shape });
        }
        if (!jobs.length) return;
        if (!this.worker) {
            this.worker = new Worker('./materials/paint-worker.js', { type: 'module' });
            this.worker.onmessage = event => this.drawFrames(event.data);
            this.worker.onerror = () => {
                this.worker.terminate();
                this.worker = null;
                this.busy = false;
                this.dirty = false;
            };
        }
        this.busy = true;
        this.worker.postMessage(jobs);
    }

    drawFrames(results) {
        this.busy = false;
        for (const { drawer, frame, image } of results) {
            if (this.clockCanvas.hidden || (drawer && !this.drawerVisible)) continue;
            const canvas = drawer ? this.drawerCanvas : this.clockCanvas;
            if (canvas.width !== image.width) canvas.width = image.width;
            if (canvas.height !== image.height) canvas.height = image.height;
            canvas.getContext('2d').putImageData(image, 0, 0);
            this.frames.set(canvas, frame);
        }
        if (this.dirty) {
            this.dirty = false;
            this.schedulePaint();
        }
    }
}

module.exports = { SurfaceAppearance, applySurfaceColor, normalizeSurface };
