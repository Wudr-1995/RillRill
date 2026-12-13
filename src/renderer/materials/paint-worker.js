import { smoothstep } from './texture-math.js';
import { createPaperSurface, paintPaper } from './paper-relief.js';
import { createBrushedMetal, paintMetal } from './brushed-metal.js';

function paintMatte(surface, { light, intensity, position }, { offset, ratio, referenceHeight }) {
    const { image } = surface;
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
}

// Keep one texture per canvas. Lighting changes reuse the grain and normals.
const surfaces = new Map();

self.onmessage = ({ data: jobs }) => {
    const results = jobs.map(({ key, frame, width, height, material, lighting, shape }) => {
        const { drawer, offset, ratio } = shape;
        let surface = surfaces.get(drawer);
        if (surface?.key !== key) {
            surface = { key };
            if (material === 'paper') surface.paper = createPaperSurface(width, height, ratio, offset);
            if (material === 'metal') surface.metal = createBrushedMetal(width, height, ratio, offset);
            surfaces.set(drawer, surface);
        }

        const image = new ImageData(width, height);
        const paint = material === 'paper' ? paintPaper : material === 'metal' ? paintMetal : paintMatte;
        paint({ ...surface, image }, lighting, shape);
        return { drawer, frame, image };
    });
    self.postMessage(results, results.map(result => result.image.data.buffer));
};
