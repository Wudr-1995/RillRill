const { noise, smoothstep, surfaceNormals } = require('./texture-math');

// The grooves stay fixed on the surface. Different roughness along and across
// the grain stretches the reflected light and gives individual grooves a sheen.
function createBrushedMetal(width, height, ratio, offset) {
    const grooves = new Float32Array(width * height);
    const grain = new Float32Array(grooves.length);
    const roughness = new Float32Array(grooves.length);
    for (let index = 0; index < grooves.length; index += 1) {
        const x = (index % width) / ratio;
        const y = Math.floor(index / width) / ratio + offset;
        const track = y + 0.31 * noise(x * 0.020 + 31, y * 0.14);
        const long = noise(x * 0.014 + 15, track * 1.44);
        const fine = noise(x * 0.028 + 43, track * 2.85 + 7);
        const abrasion = noise(x * 0.063 + 5, track * 0.68 + 8);
        const grainBreak = noise(x * 0.82 + 41, y * 1.56);
        grooves[index] = long * 0.28 + fine * 0.22 + abrasion * 0.16 + grainBreak * 0.055;
        grain[index] = long * 4 + fine * 2.8 + abrasion * 3 + grainBreak * 1.9;
        roughness[index] = 1 + long * 0.06 + abrasion * 0.08;
    }

    return { grain, roughness, normals: surfaceNormals(grooves, width, height, 1, 0.35, 0.43) };
}

function brushedReflection(halfX, halfY, nx, ny, roughness) {
    const along = (halfX - nx * 0.76) / (0.36 * roughness);
    const across = (halfY - ny * 0.85) / (0.145 * roughness);
    const stretched = 1 / (1 + along * along + across * across);
    return stretched * stretched;
}

function paintMetal(surface, { light, intensity, position }, { drawer, offset, ratio, referenceHeight }) {
    const { image, context, metal } = surface;
    const { width, height, data } = image;
    const { grain, roughness, normals } = metal;
    const step = 1 / (ratio * referenceHeight);
    const proportion = width * step;
    const gain = intensity / 100;
    const cool = light === 'cool';
    const sourceX = ((light === 'ambient' ? 0.33 : 0.09 + 0.82 * position / 100)) * proportion;
    const sourceY = light === 'warm' ? 1.46 : cool ? 0.39 : 0.23;
    const sourceZ = light === 'warm' ? 1.18 : cool ? 1.03 : 1.42;
    const tint = light === 'warm' ? [175, 127, 84] : cool ? [105, 149, 196] : [62, 66, 72];
    const base = drawer ? [38, 43, 49] : [43, 49, 56];
    const rolloffStart = drawer ? 69 : 99;
    const rolloffWidth = drawer ? 25 : 29;
    const cssWidth = width / ratio;
    const cssHeight = height / ratio;
    const radius = 14;
    const halfWidth = cssWidth / 2;
    const halfHeight = cssHeight / 2;

    for (let y = 0; y < height; y += 1) {
        const py = offset / referenceHeight + y * step;
        const ly = sourceY - py;
        const innerY = (y + 0.5) / ratio - halfHeight;
        const qy = Math.abs(innerY) - halfHeight + radius;
        for (let x = 0; x < width; x += 1) {
            const px = x * step;
            const lx = sourceX - px;
            const inverseDistance = 1 / Math.sqrt(lx * lx + ly * ly + sourceZ * sourceZ);
            // The viewing direction is straight on. Half-vector slopes capture
            // which microscopic facets face both the light and the viewer.
            const halfwayDenominator = 1 + sourceZ * inverseDistance;
            const halfX = lx * inverseDistance / halfwayDenominator;
            const halfY = ly * inverseDistance / halfwayDenominator;
            const index = y * width + x;
            const nx = normals[index * 3];
            const ny = normals[index * 3 + 1];

            const direct = brushedReflection(halfX, halfY, nx, ny, roughness[index]);
            const reflected = direct * gain * (0.86 + 0.14 * sourceZ * inverseDistance);
            const broad = 9 / (1 + 2.2 * lx * lx + 1.2 * ly * ly);
            const sheen = 4 * ny - 2 * nx + grain[index] * (0.77 + 0.52 * reflected);
            const falloff = 7 * Math.abs(2 * x / width - 1) + 3 * Math.abs(2 * y / height - 1);

            // A small polished chamfer catches the light around the rounded face.
            const innerX = (x + 0.5) / ratio - halfWidth;
            const qx = Math.abs(innerX) - halfWidth + radius;
            let rim = 0;
            if (qx > radius - 3.5 || qy > radius - 3.5 || (qx > 0 && qy > 0)) {
                const outerX = Math.max(0, qx);
                const outerY = Math.max(0, qy);
                const corner = Math.sqrt(outerX * outerX + outerY * outerY);
                const inset = radius - corner - Math.min(Math.max(qx, qy), 0);
                const rimShape = smoothstep(-0.5, 0.8, inset) * (1 - smoothstep(0.8, 3.3, inset));
                const edgeX = corner > 0 ? Math.sign(innerX) * outerX / corner : 0;
                const edgeY = corner > 0 ? Math.sign(innerY) * outerY / corner : 0;
                const face = (edgeX * lx + edgeY * ly) * inverseDistance;
                rim = rimShape * (8 + 32 * Math.max(0, -edgeY) + 28 * Math.max(0, face) * gain);
            }

            const shade = broad + sheen + rim - falloff;
            const red = base[0] + shade + tint[0] * reflected;
            const green = base[1] + shade + tint[1] * reflected;
            const blue = base[2] + shade + tint[2] * reflected;
            const brightness = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
            const excess = Math.max(0, brightness - rolloffStart);
            const rolloff = excess > 0 ? excess - rolloffWidth * (1 - Math.exp(-excess / rolloffWidth)) : 0;
            const pixel = index * 4;
            data[pixel] = red - rolloff;
            data[pixel + 1] = green - rolloff;
            data[pixel + 2] = blue - rolloff;
            data[pixel + 3] = 255;
        }
    }
    context.putImageData(image, 0, 0);
}

module.exports = { createBrushedMetal, paintMetal };
