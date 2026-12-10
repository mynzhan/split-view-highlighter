// Рисует иконку расширения и сохраняет PNG 16/32/48/128 в папку icons/.
// Без зависимостей: фигуры растеризуются вручную со сглаживанием,
// PNG кодируется через встроенный zlib.
// Запуск из корня проекта: node scripts/make-icons.mjs

import { writeFileSync, mkdirSync } from "node:fs";
import { deflateSync } from "node:zlib";

// ---- Рисунок в координатах 0..128 ----

const BG = [32, 33, 36]; // тёмная плитка
const PANE_ACTIVE = [232, 234, 237]; // активная половина
const PANE_IDLE = [95, 99, 104]; // неактивная половина
const BLUE = [26, 115, 232];

const tile = { x: 0, y: 0, w: 128, h: 128, r: 28 };
const left = { x: 18, y: 26, w: 43, h: 78, r: 9 };
const right = { x: 67, y: 26, w: 43, h: 78, r: 9 };
const LINE = 12; // толщина синей линии
const GLOW = 18; // высота затухания под линией

function inRoundRect(px, py, { x, y, w, h, r }) {
  if (px < x || py < y || px > x + w || py > y + h) return false;
  const cx = Math.min(Math.max(px, x + r), x + w - r);
  const cy = Math.min(Math.max(py, y + r), y + h - r);
  return (px - cx) ** 2 + (py - cy) ** 2 <= r * r;
}

function mix(a, b, t) {
  return a.map((v, i) => v + (b[i] - v) * t);
}

// Цвет (RGBA, 0..255) в точке рисунка.
function colorAt(px, py) {
  if (!inRoundRect(px, py, tile)) return [0, 0, 0, 0];
  if (inRoundRect(px, py, right)) return [...PANE_IDLE, 255];
  if (inRoundRect(px, py, left)) {
    const d = py - left.y;
    if (d < LINE) return [...BLUE, 255];
    if (d < LINE + GLOW) {
      const t = (d - LINE) / GLOW; // 0 у линии → 1 внизу свечения
      return [...mix(BLUE, PANE_ACTIVE, 0.45 + 0.55 * t), 255];
    }
    return [...PANE_ACTIVE, 255];
  }
  return [...BG, 255];
}

// ---- Растеризация с суперсэмплингом 4×4 ----

function render(size) {
  const SS = 4;
  const scale = 128 / size;
  const out = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const c = colorAt((x + (sx + 0.5) / SS) * scale, (y + (sy + 0.5) / SS) * scale);
          r += c[0] * c[3]; g += c[1] * c[3]; b += c[2] * c[3]; a += c[3];
        }
      }
      const i = (y * size + x) * 4;
      out[i] = a ? Math.round(r / a) : 0;
      out[i + 1] = a ? Math.round(g / a) : 0;
      out[i + 2] = a ? Math.round(b / a) : 0;
      out[i + 3] = Math.round(a / (SS * SS));
    }
  }
  return out;
}

// ---- Кодирование PNG ----

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePng(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // бит на канал
  ihdr[9] = 6; // RGBA
  // Каждая строка начинается с байта фильтра 0 (без фильтра).
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

mkdirSync("icons", { recursive: true });
for (const size of [16, 32, 48, 128]) {
  writeFileSync(`icons/icon-${size}.png`, encodePng(size, render(size)));
  console.log(`icons/icon-${size}.png`);
}
