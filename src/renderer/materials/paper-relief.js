const { hash, noise, smoothstep, surfaceNormals } = require('./texture-math');

// The separate surface and illumination passes are inspired by Typewriter Nocturne
// (MIT), lib/nocturne/lighting/paper-light.ts at 82e40d3. This renderer uses its
// own paper model and point light, sized for the countdown and task drawer.
const roomLight = [-0.63, -0.69, 0.36];

function createPaperSurface(width, height, ratio, offset) {
    const heights = new Float32Array(width * height);
    const albedo = new Float32Array(heights.length);
    for (let index = 0; index < heights.length; index += 1) {
        const x = (index % width) / ratio;
        const y = Math.floor(index / width) / ratio + offset;
        const cross = x * 0.83 + y * 0.56;
        const along = y * 0.83 - x * 0.56;
        const bentCross = cross + 7.0 * noise(x * 0.071 + 61, y * 0.080)
            + 1.6 * noise(x * 0.29 + 18, y * 0.20);
        const bentAlong = along + 6.5 * noise(x * 0.063 + 20, y * 0.070 + 31);

        const tooth = noise(bentCross * 1.23, bentAlong * 0.92);
        const felt = noise(x * 0.33 - y * 0.08 + 9, y * 0.42 + x * 0.11);
        const strands = noise(bentCross * 0.97 + 12, bentAlong * 0.22 + 15);
        const ridges = (1 - Math.abs(strands * 2)) ** 5;
        const pulp = noise(bentCross * 0.16 + 35, bentAlong * 0.14);
        heights[index] = tooth * 0.56 + felt * 0.40 + ridges * 0.13 + pulp * 0.21;
        albedo[index] = pulp * 10 + felt * 12 + tooth * 8;
    }

    const normals = surfaceNormals(heights, width, height, Math.max(1, Math.round(ratio * 0.55)), 2.45);
    return { albedo, normals };
}

function clampRelief(value, spread) {
    return Math.min(spread, Math.max(-spread, value));
}

function paintPaper(surface, { light, intensity, position }, { drawer, offset, ratio, referenceHeight }) {
    const { image, context, paper } = surface;
    const { width, height, data } = image;
    const { albedo, normals } = paper;
    const gain = intensity / 100;
    const cssWidth = width / ratio;
    const proportion = cssWidth / referenceHeight;
    const positionX = (0.12 + 0.76 * position / 100) * proportion;
    const lampZ = 0.14;
    const lampY = 1.71;
    const axisLength = Math.hypot(0.25, 1.18, lampZ);
    const axisX = 0.25 / axisLength;
    const axisY = -1.18 / axisLength;
    const axisZ = -lampZ / axisLength;
    const tinted = light === 'warm' ? [99, 79, 45] : light === 'cool' ? [34, 51, 70] : [10, 10, 9];
    const base = drawer ? [143, 135, 119] : [146, 138, 122];
    const step = 1 / (ratio * referenceHeight);

    for (let y = 0; y < height; y += 1) {
        const py = y * step + offset / referenceHeight;
        const lampDy = lampY - py;
        const coolAxis = positionX - 0.39 * py;
        for (let x = 0; x < width; x += 1) {
            const px = x * step;
            const index = y * width + x;
            const n = index * 3;
            const nx = normals[n];
            const ny = normals[n + 1];
            const nz = normals[n + 2];

            // The room reveals the paper tooth outside the beam.
            const roomDiffuse = nx * roomLight[0] + ny * roomLight[1] + nz * roomLight[2];
            const shade = clampRelief((roomDiffuse - roomLight[2]) * 53, 28);
            let pool = 0;
            let edgeLight = 0;
            if (light === 'warm') {
                const lampDx = positionX - px;
                const distance2 = lampDx * lampDx + lampDy * lampDy + lampZ * lampZ;
                const inverseDistance = 1 / Math.sqrt(distance2);
                const lx = lampDx * inverseDistance;
                const ly = lampDy * inverseDistance;
                const lz = lampZ * inverseDistance;
                const aim = -(lx * axisX + ly * axisY + lz * axisZ);
                const cone = smoothstep(0.925, 0.985, aim);
                const exposure = 15 * cone * lz / distance2;
                pool = (1 - Math.exp(-exposure)) * gain;
                const facing = nx * lx + ny * ly + nz * lz;
                const fiberLight = facing - lz;
                const glint = 26 * Math.max(0, fiberLight) ** 1.45;
                edgeLight = (clampRelief(fiberLight * 51, 31) + glint) * pool;
            } else if (light === 'cool') {
                pool = (1 - smoothstep(0.08, 0.52, Math.abs(px - coolAxis))) * gain;
                edgeLight = clampRelief((nx * 0.69 - ny * 0.56 + (nz - 1) * 0.4) * 51, 30) * pool;
            } else {
                pool = gain * 0.56;
            }

            const vignette = 5 * Math.abs(x * 2 / width - 1);
            const needleGrain = 5 * hash(x + 37, y + Math.round(offset * ratio));
            const detail = shade * (1 - pool * 0.14) + edgeLight + albedo[index] + needleGrain - vignette;
            const pixel = index * 4;
            data[pixel] = base[0] + detail + tinted[0] * pool;
            data[pixel + 1] = base[1] + detail + tinted[1] * pool;
            data[pixel + 2] = base[2] + detail + tinted[2] * pool;
            data[pixel + 3] = 255;
        }
    }
    context.putImageData(image, 0, 0);
}

module.exports = { createPaperSurface, paintPaper };
