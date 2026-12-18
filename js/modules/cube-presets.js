/**
 * Danh sách các khối lập phương mẫu chuẩn Toán tư duy Tiểu học (Lớp 1–5),
 * kèm bộ sinh ảnh minh họa Isometric SVG và lưu trữ hình mẫu người dùng dán vào.
 */

export const CUBE_COLORS = [
  { id: 'indigo', name: 'Xanh dương', hex: '#4F46E5' },
  { id: 'sky', name: 'Xanh ngọc', hex: '#0EA5E9' },
  { id: 'emerald', name: 'Xanh lá', hex: '#10B981' },
  { id: 'amber', name: 'Vàng cam', hex: '#F59E0B' },
  { id: 'rose', name: 'Đỏ san hô', hex: '#F43F5E' },
  { id: 'violet', name: 'Tím', hex: '#8B5CF6' },
];

export const LAYER_COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#F43F5E', '#8B5CF6'];

// Helper to build cube list from [x, y, z] coordinates (y = 0 is floor layer)
function vox(coords, color = '#4F46E5') {
  return coords.map(([x, y, z]) => ({ x, y, z, color }));
}

export const BUILTIN_CUBE_PRESETS = [
  {
    id: 'stairs-3',
    name: 'Cầu thang 3 bậc',
    level: 'Lớp 1',
    desc: '3 + 2 + 1 = 6 khối',
    cubes: vox([
      [-1, 0, 0], [0, 0, 0], [1, 0, 0],
      [0, 1, 0], [1, 1, 0],
      [1, 2, 0],
    ]),
  },
  {
    id: 'l-shape-2',
    name: 'Khối chữ L 2 tầng',
    level: 'Lớp 1–2',
    desc: 'Khối góc cơ bản (5 khối)',
    cubes: vox([
      [0, 0, 0], [1, 0, 0], [0, 0, 1],
      [0, 1, 0], [0, 2, 0],
    ]),
  },
  {
    id: 'cube-2x2x2',
    name: 'Khối lập phương 2×2×2',
    level: 'Lớp 2–3',
    desc: '4 khối tầng dưới + 4 khối tầng trên',
    cubes: vox([
      [0, 0, 0], [1, 0, 0], [0, 0, 1], [1, 0, 1],
      [0, 1, 0], [1, 1, 0], [0, 1, 1], [1, 1, 1],
    ]),
  },
  {
    id: 'cube-2x2-missing',
    name: 'Khối 2×2×2 khuyết 1 góc',
    level: 'Lớp 2–3',
    desc: 'Có khối khuất ở góc sau (7 khối)',
    cubes: vox([
      [0, 0, 0], [1, 0, 0], [0, 0, 1], [1, 0, 1],
      [0, 1, 0], [1, 1, 0], [0, 1, 1],
    ]),
  },
  {
    id: 'u-arch',
    name: 'Cổng vòm chữ U ngược',
    level: 'Lớp 2–3',
    desc: '2 cột cao 3 tầng + thanh ngang (7 khối)',
    cubes: vox([
      [-1, 0, 0], [-1, 1, 0], [-1, 2, 0],
      [0, 2, 0],
      [1, 0, 0], [1, 1, 0], [1, 2, 0],
    ]),
  },
  {
    id: 't-block-3d',
    name: 'Khối chữ T không gian',
    level: 'Lớp 3',
    desc: 'Thân đứng & cánh ngang (6 khối)',
    cubes: vox([
      [0, 0, 0], [0, 1, 0], [0, 2, 0],
      [-1, 2, 0], [1, 2, 0], [0, 0, 1],
    ]),
  },
  {
    id: 'corner-pyramid-3',
    name: 'Tháp góc 3 tầng (Kangaroo)',
    level: 'Lớp 3–4',
    desc: '6 + 3 + 1 = 10 khối (có 3 khối khuất)',
    cubes: vox([
      // Layer 0 (6 cubes)
      [0, 0, 0], [1, 0, 0], [2, 0, 0],
      [0, 0, 1], [1, 0, 1],
      [0, 0, 2],
      // Layer 1 (3 cubes)
      [0, 1, 0], [1, 1, 0], [0, 1, 1],
      // Layer 2 (1 cube)
      [0, 2, 0],
    ]),
  },
  {
    id: 'double-stairs',
    name: 'Bậc thang đôi 3×2',
    level: 'Lớp 3–4',
    desc: '6 + 4 + 2 = 12 khối',
    cubes: vox([
      [-1, 0, 0], [0, 0, 0], [1, 0, 0],
      [-1, 0, 1], [0, 0, 1], [1, 0, 1],
      [0, 1, 0], [1, 1, 0], [0, 1, 1], [1, 1, 1],
      [1, 2, 0], [1, 2, 1],
    ]),
  },
  {
    id: 'plus-tower',
    name: 'Tháp dấu cộng 2 tầng',
    level: 'Lớp 4',
    desc: '5 khối tầng đáy + 4 khối tầng trên (9 khối)',
    cubes: vox([
      [0, 0, 0], [-1, 0, 0], [1, 0, 0], [0, 0, -1], [0, 0, 1],
      [0, 1, 0], [-1, 1, 0], [1, 1, 0], [0, 2, 0],
    ]),
  },
  {
    id: 'carved-3x3',
    name: 'Khối 3×3×3 khoét bậc',
    level: 'Lớp 5',
    desc: 'Thử thách đếm khối khuất (18 khối)',
    cubes: (() => {
      const arr = [];
      for (let x = -1; x <= 1; x++) {
        for (let z = -1; z <= 1; z++) {
          arr.push([x, 0, z]); // full 9 bottom
        }
      }
      // layer 1: 6 cubes
      for (let x = -1; x <= 0; x++) {
        for (let z = -1; z <= 1; z++) {
          arr.push([x, 1, z]);
        }
      }
      // layer 2: 3 cubes
      arr.push([-1, 2, -1], [-1, 2, 0], [-1, 2, 1]);
      return vox(arr);
    })(),
  },
];

/**
 * Render an accurate isometric SVG thumbnail directly from voxel coordinates.
 */
export function renderCubePresetSVG(cubes) {
  if (!cubes || cubes.length === 0) {
    return `<svg viewBox="0 0 64 56"></svg>`;
  }

  // Sort back-to-front for painter's algorithm: x + z ascending, then y ascending
  const sorted = [...cubes].sort((a, b) => (a.x + a.z - (b.x + b.z)) || (a.y - b.y));

  const dx = 9;
  const dy = 5.2;
  const h = 10.4;

  // Project all corners to compute bounding box
  const projected = sorted.map((c) => {
    const px = (c.x - c.z) * dx;
    const py = (c.x + c.z) * dy - c.y * h;
    return { ...c, px, py };
  });

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of projected) {
    minX = Math.min(minX, p.px - dx);
    maxX = Math.max(maxX, p.px + dx);
    minY = Math.min(minY, p.py - dy);
    maxY = Math.max(maxY, p.py + dy + h);
  }

  const w = maxX - minX + 10;
  const totH = maxY - minY + 10;
  const vb = `${(minX - 5).toFixed(1)} ${(minY - 5).toFixed(1)} ${w.toFixed(1)} ${totH.toFixed(1)}`;

  const polys = projected
    .map((p) => {
      const { px, py, y } = p;
      const baseColor = LAYER_COLORS[Math.abs(Math.round(y)) % LAYER_COLORS.length];
      // Top diamond
      const top = `${px},${py - dy} ${px + dx},${py} ${px},${py + dy} ${px - dx},${py}`;
      // Left face
      const left = `${px - dx},${py} ${px},${py + dy} ${px},${py + dy + h} ${px - dx},${py + h}`;
      // Right face
      const right = `${px + dx},${py} ${px},${py + dy} ${px},${py + dy + h} ${px + dx},${py + h}`;
      return `
        <polygon points="${top}" fill="${baseColor}" fill-opacity="0.92" stroke="#1E293B" stroke-width="0.65" stroke-linejoin="round"/>
        <polygon points="${left}" fill="${baseColor}" fill-opacity="0.72" stroke="#1E293B" stroke-width="0.65" stroke-linejoin="round"/>
        <polygon points="${right}" fill="${baseColor}" fill-opacity="0.52" stroke="#1E293B" stroke-width="0.65" stroke-linejoin="round"/>
      `;
    })
    .join('');

  return `<svg viewBox="${vb}" preserveAspectRatio="xMidYMid meet">${polys}</svg>`;
}

const STORAGE_CUSTOM_PRESETS = 'ttd_custom_cube_presets_v1';
const STORAGE_PASTED_SAMPLES = 'ttd_pasted_cube_images_v1';

export function loadCustomPresets() {
  try {
    const raw = localStorage.getItem(STORAGE_CUSTOM_PRESETS);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveCustomPresets(list) {
  try {
    localStorage.setItem(STORAGE_CUSTOM_PRESETS, JSON.stringify(list));
  } catch {}
}

export function loadPastedSamples() {
  try {
    const raw = localStorage.getItem(STORAGE_PASTED_SAMPLES);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function savePastedSamples(list) {
  try {
    localStorage.setItem(STORAGE_PASTED_SAMPLES, JSON.stringify(list));
  } catch {}
}
