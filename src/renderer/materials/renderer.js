const { smoothstep } = require('./texture-math');
const { createPaperSurface, paintPaper } = require('./paper-relief');
const { createBrushedMetal, paintMetal } = require('./brushed-metal');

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

function paintMatte(surface, { light, intensity, position }, { offset, ratio, referenceHeight }) {
    const { image, context } = surface;
    const { width, height, data } = image;
    const tint = light === 'warm' ? [255, 186, 119] : light === 'cool' ? [134, 190, 247] : [238, 229, 222];
    const strength = intensity / 100;
    const source = 0.11 + 0.78 * position / 100;
    for (let y = 0; y < height; y += 1) {
        const v = (offset + y / ratio) / referenceHeight;
        const rise = Math.max(0, 1.58 - v);
        const warmFalloff = Math.exp(-0.31 * rise);
        for (let x = 0; x < width; x += 1) {
            const u = x / width;
            let beam = 0.38 * (1 - Math.abs(2 * u - 1) * 0.28);
            if (light === 'warm') {
                const distance = Math.abs(u - source - rise * 0.19) / (0.035 + rise * 0.31);
                beam = (1 - smoothstep(0.60, 1.19, distance)) * warmFalloff;
            } else if (light === 'cool') {
                beam = (1 - smoothstep(0.055, 0.49, Math.abs(u - source + v * 0.36))) * Math.max(0.35, 1 - v * 0.30);
            }
            const pixel = (y * width + x) * 4;
            data[pixel] = tint[0];
            data[pixel + 1] = tint[1];
            data[pixel + 2] = tint[2];
            data[pixel + 3] = 49 * strength * beam;
        }
    }
    context.putImageData(image, 0, 0);
}

class SurfaceAppearance {
    constructor(owner, clockCanvas, drawerCanvas = null) {
        this.owner = owner;
        this.clockCanvas = clockCanvas;
        this.drawerCanvas = drawerCanvas;
        this.surfaces = new WeakMap();
        this.pendingFrame = null;
        this.options = normalizeSurface(null);

        const observer = new ResizeObserver(() => this.schedulePaint());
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

    schedulePaint() {
        if (this.clockCanvas.hidden || this.pendingFrame !== null) return;
        this.pendingFrame = requestAnimationFrame(() => {
            this.pendingFrame = null;
            this.paint();
        });
    }

    paint() {
        if (this.clockCanvas.hidden) return;
        const referenceHeight = this.clockCanvas.clientHeight;
        if (referenceHeight === 0) return;

        const { material, light, intensity, positions } = this.options;
        const lighting = { light, intensity, position: positions[light] ?? 50 };
        this.paintCanvas(this.clockCanvas, material, lighting, { referenceHeight, offset: 0, drawer: false });
        if (this.drawerCanvas) {
            this.paintCanvas(this.drawerCanvas, material, lighting, { referenceHeight, offset: referenceHeight, drawer: true });
        }
    }

    paintCanvas(canvas, material, lighting, shape) {
        const { clientWidth, clientHeight } = canvas;
        if (!clientWidth || !clientHeight) return;

        const { offset } = shape;
        // Retain fine grain at normal timer sizes while bounding the work
        // during an interactive resize of larger windows.
        const pixelBudget = 320000;
        const ratio = material === 'matte' ? 1 : Math.min(2, Math.sqrt(pixelBudget / (clientWidth * clientHeight)));
        const width = Math.round(clientWidth * ratio);
        const height = Math.round(clientHeight * ratio);
        const key = [material, width, height, offset].join(':');
        const frame = [key, lighting.light, lighting.intensity, lighting.position].join(':');
        let surface = this.surfaces.get(canvas);
        if (surface?.frame === frame) return;

        if (surface?.key !== key) {
            if (canvas.width !== width) canvas.width = width;
            if (canvas.height !== height) canvas.height = height;
            const context = canvas.getContext('2d');
            if (!context) return;
            surface = { key, context, image: context.createImageData(width, height) };
            if (material === 'paper') surface.paper = createPaperSurface(width, height, ratio, offset);
            if (material === 'metal') surface.metal = createBrushedMetal(width, height, ratio, offset);
            this.surfaces.set(canvas, surface);
        }

        const paint = material === 'paper' ? paintPaper : material === 'metal' ? paintMetal : paintMatte;
        paint(surface, lighting, { ...shape, ratio });
        surface.frame = frame;
    }
}

module.exports = { SurfaceAppearance, applySurfaceColor, normalizeSurface };
