function hash(x, y) {
    let code = Math.imul(x, 374761393) + Math.imul(y, 668265263);
    code = Math.imul(code ^ (code >>> 13), 1274126177);
    return ((code ^ (code >>> 16)) >>> 0) / 4294967295 - 0.5;
}

function noise(x, y) {
    const cellX = Math.floor(x);
    const cellY = Math.floor(y);
    const dx = x - cellX;
    const dy = y - cellY;
    const u = dx * dx * (3 - 2 * dx);
    const v = dy * dy * (3 - 2 * dy);
    const aa = hash(cellX, cellY);
    const ab = hash(cellX + 1, cellY);
    const ba = hash(cellX, cellY + 1);
    const bb = hash(cellX + 1, cellY + 1);
    return (aa + (ab - aa) * u) * (1 - v) + (ba + (bb - ba) * u) * v;
}

function surfaceNormals(heights, width, height, pixelsForSlope, slopeX, slopeY = slopeX) {
    const normals = new Float32Array(heights.length * 3);
    for (let y = 0; y < height; y += 1) {
        const above = Math.max(0, y - pixelsForSlope) * width;
        const below = Math.min(height - 1, y + pixelsForSlope) * width;
        const row = y * width;
        for (let x = 0; x < width; x += 1) {
            const dx = (heights[row + Math.max(0, x - pixelsForSlope)] - heights[row + Math.min(width - 1, x + pixelsForSlope)]) * slopeX;
            const dy = (heights[above + x] - heights[below + x]) * slopeY;
            const length = Math.sqrt(dx * dx + dy * dy + 1);
            const n = (row + x) * 3;
            normals[n] = dx / length;
            normals[n + 1] = dy / length;
            normals[n + 2] = 1 / length;
        }
    }
    return normals;
}

function smoothstep(from, to, value) {
    const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
    return t * t * (3 - 2 * t);
}

module.exports = { hash, noise, smoothstep, surfaceNormals };
