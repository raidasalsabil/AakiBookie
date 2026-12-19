// Pure painting helpers (no DOM) so they can be unit-tested in Node.

// Small seeded random generator: the same seed always gives the same numbers.
// The crayon and spray brushes use it so a saved drawing replays EXACTLY as it was drawn.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hexToRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// Scanline flood fill over RGBA pixel data. Returns a mask (1 = this pixel gets painted).
// Pixels match when every channel is within `tol` of the pixel you tapped.
export function floodMask(data, W, H, sx, sy, tol = 40) {
  sx = Math.max(0, Math.min(W - 1, sx | 0));
  sy = Math.max(0, Math.min(H - 1, sy | 0));
  const mask = new Uint8Array(W * H);
  const i0 = (sy * W + sx) * 4;
  const tr = data[i0], tg = data[i0 + 1], tb = data[i0 + 2], ta = data[i0 + 3];
  const match = (p) => {
    const i = p * 4;
    return Math.abs(data[i] - tr) <= tol && Math.abs(data[i + 1] - tg) <= tol &&
           Math.abs(data[i + 2] - tb) <= tol && Math.abs(data[i + 3] - ta) <= tol;
  };
  const stack = [sx, sy];
  while (stack.length) {
    const y = stack.pop(), x0 = stack.pop();
    let x = x0;
    while (x >= 0 && !mask[y * W + x] && match(y * W + x)) x--;
    x++;
    let up = false, down = false;
    while (x < W && !mask[y * W + x] && match(y * W + x)) {
      mask[y * W + x] = 1;
      if (y > 0) {
        const m = !mask[(y - 1) * W + x] && match((y - 1) * W + x);
        if (!up && m) { stack.push(x, y - 1); up = true; } else if (up && !m) up = false;
      }
      if (y < H - 1) {
        const m = !mask[(y + 1) * W + x] && match((y + 1) * W + x);
        if (!down && m) { stack.push(x, y + 1); down = true; } else if (down && !m) down = false;
      }
      x++;
    }
  }
  return mask;
}

// Grows the mask by one pixel, but only into soft anti-aliased edge pixels (not into the solid line itself),
// so the fill meets the outline without a pale gap and without eating thin lines.
export function dilate(mask, W, H, data, seed, softTol) {
  const out = mask.slice();
  const [tr, tg, tb] = seed;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const p = y * W + x;
      if (mask[p]) continue;
      if (!((x > 0 && mask[p - 1]) || (x < W - 1 && mask[p + 1]) || (y > 0 && mask[p - W]) || (y < H - 1 && mask[p + W]))) continue;
      const i = p * 4;
      if (Math.abs(data[i] - tr) <= softTol && Math.abs(data[i + 1] - tg) <= softTol && Math.abs(data[i + 2] - tb) <= softTol) out[p] = 1;
    }
  }
  return out;
}

export function applyMask(data, mask, rgb) {
  for (let p = 0; p < mask.length; p++) {
    if (!mask[p]) continue;
    const i = p * 4;
    data[i] = rgb[0]; data[i + 1] = rgb[1]; data[i + 2] = rgb[2]; data[i + 3] = 255;
  }
}
