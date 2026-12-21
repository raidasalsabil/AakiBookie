// The drawing engine: layers, brushes, bucket fill. Used by the live Freestyle screen AND the time-lapse
// player, so a saved drawing replays exactly as it was drawn.
import { mulberry32, hexToRgb, floodMask, dilate, applyMask } from './paint.js';
import { drawElement, hitElement } from './course/elements.js';
import { drawBackdrop } from './course/backdrop.js';

export const SIZE = 800;                 // internal resolution (the screen scales it)
export const BRUSH_SIZES = [6, 14, 30];  // small, medium, big
export const MAX_LAYERS = 6;

export const TOOLS = {
  pencil: { label: 'Pencil', icon: '✏️', width: (s) => Math.max(2, s * 0.35), alpha: 1 },
  brush:  { label: 'Brush',  icon: '🖌️', width: (s) => s, alpha: 1 },
  marker: { label: 'Marker', icon: '🖊️', width: (s) => s * 1.6, alpha: 0.45 },
  crayon: { label: 'Crayon', icon: '🖍️', width: (s) => s * 1.2, alpha: 0.92, texture: 'crayon' },
  spray:  { label: 'Spray',  icon: '💨', width: (s) => s * 2.2, alpha: 0.85, texture: 'spray' },
  eraser: { label: 'Eraser', icon: '🧽', width: (s) => s * 1.6, alpha: 1, erase: true },
};

const makeCanvas = (n) => { const c = document.createElement('canvas'); c.width = c.height = n; return c; };
const r4 = (n) => Math.round(n * 10000) / 10000;

export class DrawingEngine {
  constructor(size = SIZE) {
    this.size = size;
    this.tmp = makeCanvas(size);                 // the stroke being drawn right now (before it joins its layer)
    this.tctx = this.tmp.getContext('2d');
    this.scratch = makeCanvas(size);             // flattened picture, used by the bucket
    this.sctx = this.scratch.getContext('2d', { willReadFrequently: true });
    this.reset();
  }

  reset() { this.layers = []; this.live = null; this.backdrop = null; this.elements = []; this._add('L1', 'Layer 1'); }
  // `above` layers are drawn on top of the movable scenery objects (used for the child's own lines in the course).
  _add(id, name, above = false) {
    const c = makeCanvas(this.size);
    this.layers.push({ id, name, above, visible: true, canvas: c, ctx: c.getContext('2d') });
  }
  layer(id) { return this.layers.find((l) => l.id === id); }

  // ---- layers ------------------------------------------------------------------
  addLayer(id, name, above = false) { if (this.layers.length < MAX_LAYERS && !this.layer(id)) this._add(id, name, above); }
  deleteLayer(id) { if (this.layers.length > 1) this.layers = this.layers.filter((l) => l.id !== id); }
  setVisible(id, v) { const L = this.layer(id); if (L) L.visible = !!v; }
  moveLayer(id, dir) {                           // dir +1 = up (in front), -1 = down (behind)
    const i = this.layers.findIndex((l) => l.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= this.layers.length) return;
    [this.layers[i], this.layers[j]] = [this.layers[j], this.layers[i]];
  }

  // ---- strokes -------------------------------------------------------------------
  beginStroke({ layer, tool, color, size, seed }) {
    const spec = TOOLS[tool];
    const L = layer === '*' && spec && spec.erase ? this.layers[0] : this.layer(layer);   // '*' = erase on every layer
    if (!L || !spec) return false;
    this.live = { layer, tool, color, size, seed, spec, L, pts: [], rng: mulberry32(seed) };
    if (!spec.erase) this.tctx.clearRect(0, 0, this.size, this.size);
    return true;
  }
  addPoint(x, y, t) {                            // x, y are 0..1
    const s = this.live; if (!s) return;
    const X = r4(x), Y = r4(y), prev = s.pts[s.pts.length - 1];
    if (prev && Math.hypot(X - prev[0], Y - prev[1]) < 0.0015) return;     // ignore tiny wiggles
    s.pts.push([X, Y, Math.round(t)]);
    this._seg(prev, [X, Y]);
  }
  _seg(prev, cur) {
    const s = this.live, N = this.size, w = s.spec.width(s.size);
    const ctxs = s.spec.erase ? (s.layer === '*' ? this.layers.map((l) => l.ctx) : [s.L.ctx]) : [this.tctx];
    const x1 = cur[0] * N, y1 = cur[1] * N;
    const x0 = prev ? prev[0] * N : x1, y0 = prev ? prev[1] * N : y1;
    for (const ctx of ctxs) {
    ctx.save();
    if (s.spec.erase) ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = s.color; ctx.strokeStyle = s.color;
    if (s.spec.texture) {
      const spray = s.spec.texture === 'spray';
      const dist = Math.hypot(x1 - x0, y1 - y0);
      const step = spray ? Math.max(2, w / 6) : Math.max(1.5, w / 5);
      const n = Math.max(1, Math.ceil(dist / step));
      const dots = Math.ceil(w * (spray ? 0.9 : 0.4));
      for (let k = 1; k <= n; k++) {
        const px = x0 + ((x1 - x0) * k) / n, py = y0 + ((y1 - y0) * k) / n;
        for (let d = 0; d < dots; d++) {
          const a = s.rng() * Math.PI * 2, r = Math.sqrt(s.rng()) * (w / 2);
          const rad = spray ? 0.7 + s.rng() * 0.9 : w * (0.05 + s.rng() * 0.08);
          ctx.beginPath(); ctx.arc(px + Math.cos(a) * r, py + Math.sin(a) * r, rad, 0, Math.PI * 2); ctx.fill();
        }
      }
    } else {
      ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      if (!prev) { ctx.beginPath(); ctx.arc(x1, y1, w / 2, 0, Math.PI * 2); ctx.fill(); }
      else { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); }
    }
    ctx.restore();
    }
  }
  endStroke() {
    const s = this.live; if (!s) return null;
    this.live = null;
    if (!s.spec.erase) {
      s.L.ctx.save(); s.L.ctx.globalAlpha = s.spec.alpha; s.L.ctx.drawImage(this.tmp, 0, 0); s.L.ctx.restore();
      this.tctx.clearRect(0, 0, this.size, this.size);
    }
    return { type: 'stroke', layer: s.layer, tool: s.tool, color: s.color, size: s.size, seed: s.seed, pts: s.pts };
  }

  // ---- bucket --------------------------------------------------------------------
  // Fills the area you tapped, judged on the whole visible picture (so it respects outlines on other layers),
  // and paints the colour into the chosen layer.
  fill({ layer, x, y, color }) {
    const L = this.layer(layer); if (!L) return;
    const N = this.size;
    this._compose(this.sctx, false);
    const img = this.sctx.getImageData(0, 0, N, N);
    const sx = Math.max(0, Math.min(N - 1, Math.round(x * N))), sy = Math.max(0, Math.min(N - 1, Math.round(y * N)));
    const tol = 40, i0 = (sy * N + sx) * 4;
    const mask = floodMask(img.data, N, N, sx, sy, tol);
    const grown = dilate(mask, N, N, img.data, [img.data[i0], img.data[i0 + 1], img.data[i0 + 2]], tol * 3);
    const ld = L.ctx.getImageData(0, 0, N, N);
    applyMask(ld.data, grown, hexToRgb(color));
    L.ctx.putImageData(ld, 0, 0);
  }

  // ---- scenery objects (course) ---------------------------------------------------------------
  placeElement({ eid, kind, x, y, s = 1, colors, flip }) {
    if (this.getElement(eid)) return;
    this.elements.push({ id: eid, kind, x, y, s, colors: { ...(colors || {}) }, flip: !!flip });
  }
  getElement(eid) { return this.elements.find((e) => e.id === eid) || null; }
  // Topmost object (and which colour-part) at a point, or null.
  elementAt(x, y) {
    for (let i = this.elements.length - 1; i >= 0; i--) {
      const key = hitElement(this.sctx, this.elements[i], this.size, x, y);
      if (key) return { el: this.elements[i], key };
    }
    return null;
  }

  // ---- replaying actions -------------------------------------------------------------
  applyOp(op) {
    switch (op.type) {
      case 'stroke':
        if (!this.beginStroke(op)) return;
        for (const p of op.pts) this.addPoint(p[0], p[1], p[2]);
        this.endStroke(); break;
      case 'fill': this.fill(op); break;
      case 'addLayer': this.addLayer(op.id, op.name, op.above); break;
      case 'backdrop': this.backdrop = { ...(this.backdrop || {}), ...op.spec }; break;     // partial updates merge
      case 'place': this.placeElement(op); break;
      case 'elMove': { const el = this.getElement(op.eid); if (el) { el.x = op.x; el.y = op.y; } break; }
      case 'elScale': { const el = this.getElement(op.eid); if (el) el.s = op.s; break; }
      case 'elColor': { const el = this.getElement(op.eid); if (el) el.colors[op.part] = op.color; break; }
      case 'elDel': this.elements = this.elements.filter((e) => e.id !== op.eid); break;
      case 'delLayer': this.deleteLayer(op.id); break;
      case 'vis': this.setVisible(op.id, op.visible); break;
      case 'move': this.moveLayer(op.id, op.dir); break;
      default: break;
    }
  }
  rebuild(ops) { this.reset(); for (const op of ops) this.applyOp(op); }

  // ---- drawing the picture ------------------------------------------------------------
  _compose(ctx, withLive) {
    const N = this.size;
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, N, N);
    if (this.backdrop) drawBackdrop(ctx, N, this.backdrop);
    const paint = (L) => {
      if (!L.visible) return;
      ctx.drawImage(L.canvas, 0, 0);
      if (withLive && this.live && this.live.L === L && !this.live.spec.erase) {
        ctx.save(); ctx.globalAlpha = this.live.spec.alpha; ctx.drawImage(this.tmp, 0, 0); ctx.restore();
      }
    };
    for (const L of this.layers) if (!L.above) paint(L);          // paint layers (fills) sit under the scenery objects
    for (const el of this.elements) drawElement(ctx, el, N);
    for (const L of this.layers) if (L.above) paint(L);           // the child's own lines sit on top
  }
  render(ctx, dw, dh) { ctx.save(); ctx.scale(dw / this.size, dh / this.size); this._compose(ctx, true); ctx.restore(); }
  thumbnail(px = 200) {
    const c = document.createElement('canvas'); c.width = c.height = px;
    this.render(c.getContext('2d'), px, px);
    return c.toDataURL('image/jpeg', 0.72);
  }
  toBlob() {
    const c = makeCanvas(this.size); this._compose(c.getContext('2d'), false);
    return new Promise((res) => c.toBlob(res, 'image/png'));
  }
}
