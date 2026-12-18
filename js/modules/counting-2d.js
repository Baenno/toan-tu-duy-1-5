import { svgEl } from '../utils/svg-helpers.js';
import { soundEngine } from '../utils/audio.js';

const HIGHLIGHT_PALETTE = [
  '#4F46E5', '#0EA5E9', '#10B981', '#F59E0B', '#F43F5E', '#8B5CF6', '#EC4899', '#14B8A6'
];

// ============================================================================
// 1. PRESET & SOLVER: ĐẾM ĐOẠN THẲNG
// ============================================================================
function buildLineChainPreset(id, name, level, countPoints) {
  const labels = 'ABCDEFGH'.slice(0, countPoints).split('');
  const padX = 70;
  const span = 520 - padX * 2;
  const points = labels.map((lbl, idx) => ({
    id: lbl,
    label: lbl,
    x: countPoints === 1 ? 260 : padX + (span * idx) / (countPoints - 1),
    y: 185,
  }));
  return {
    id,
    name,
    level,
    desc: `${countPoints} điểm thẳng hàng`,
    points,
    chains: [labels],
    formulaHint: (total) => {
      const n = countPoints;
      const parts = [];
      for (let i = n - 1; i >= 1; i--) parts.push(i);
      return {
        title: `Quy luật đếm với ${n} điểm thẳng hàng`,
        detail: `Mỗi điểm nối với các điểm bên phải tạo thành các đoạn không trùng lặp:`,
        math: `${parts.join(' + ')} = ${total} đoạn thẳng`,
      };
    },
  };
}

function getSegmentPresets() {
  return [
    buildLineChainPreset('line-3', '3 điểm thẳng hàng', 'Lớp 1', 3),
    buildLineChainPreset('line-4', '4 điểm thẳng hàng', 'Lớp 1–2', 4),
    buildLineChainPreset('line-5', '5 điểm thẳng hàng', 'Lớp 2–3', 5),
    {
      id: 'branch-t',
      name: 'Hình chữ T (2 đường cắt nhau)',
      level: 'Lớp 3',
      desc: 'Đếm trên từng nhánh thẳng',
      points: [
        { id: 'A', label: 'A', x: 110, y: 110 },
        { id: 'B', label: 'B', x: 260, y: 110 },
        { id: 'C', label: 'C', x: 410, y: 110 },
        { id: 'D', label: 'D', x: 260, y: 205 },
        { id: 'E', label: 'E', x: 260, y: 300 },
      ],
      chains: [
        ['A', 'B', 'C'],
        ['B', 'D', 'E'],
      ],
      formulaHint: () => ({
        title: 'Chia theo từng đường thẳng',
        detail: 'Đoạn ngang (A–B–C) có 3 đoạn; đoạn dọc (B–D–E) có 3 đoạn.',
        math: '3 + 3 = 6 đoạn thẳng',
      }),
    },
    {
      id: 'house-frame',
      name: 'Khung hình tam giác có đường cao',
      level: 'Lớp 4–5',
      desc: 'Nhiều đường giao nhau',
      points: [
        { id: 'A', label: 'A', x: 260, y: 65 },
        { id: 'B', label: 'B', x: 100, y: 285 },
        { id: 'C', label: 'C', x: 260, y: 285 },
        { id: 'D', label: 'D', x: 420, y: 285 },
        { id: 'M', label: 'M', x: 180, y: 175 },
        { id: 'N', label: 'N', x: 340, y: 175 },
      ],
      chains: [
        ['A', 'M', 'B'],
        ['A', 'N', 'D'],
        ['B', 'C', 'D'],
        ['A', 'C'],
        ['M', 'N'],
      ],
      formulaHint: (total) => ({
        title: 'Đếm theo từng đường thẳng rồi cộng lại',
        detail: 'Mỗi cạnh 3 điểm góp 3 đoạn; cạnh 2 điểm góp 1 đoạn.',
        math: `3 + 3 + 3 + 1 + 1 = ${total} đoạn thẳng`,
      }),
    },
  ];
}

function solveSegments(preset) {
  const mapPt = Object.fromEntries(preset.points.map((p) => [p.id, p]));
  const seen = new Set();
  const items = [];

  for (const chain of preset.chains) {
    for (let i = 0; i < chain.length; i++) {
      for (let j = i + 1; j < chain.length; j++) {
        const a = chain[i];
        const b = chain[j];
        const key = [a, b].sort().join('-');
        if (seen.has(key)) continue;
        seen.add(key);
        const span = j - i;
        items.push({
          id: key,
          label: `${a}${b}`,
          a,
          b,
          p1: mapPt[a],
          p2: mapPt[b],
          span,
          groupKey: span === 1 ? 'Đoạn đơn (1 phần)' : `Đoạn ghép ${span} phần`,
        });
      }
    }
  }
  items.sort((x, y) => x.span - y.span || x.label.localeCompare(y.label));
  return items;
}

// ============================================================================
// 2. PRESET & SOLVER: ĐẾM TAM GIÁC
// ============================================================================
function buildFanTrianglePreset(id, name, level, parts, tiers = 1) {
  const apex = { id: 'A', label: 'A', x: 260, y: 55 };
  const baseLeftX = 85;
  const baseRightX = 435;
  const baseY = 305;

  const points = [apex];
  const chains = [];
  const labelPool = 'BCDEFGHIJKLMNOPQRSTUVWXYZ';
  let labelIdx = 0;

  // For each tier (from top down to base)
  const tierNodes = [];
  for (let t = 1; t <= tiers; t++) {
    const ratio = t / tiers;
    const y = apex.y + (baseY - apex.y) * ratio;
    const lx = apex.x + (baseLeftX - apex.x) * ratio;
    const rx = apex.x + (baseRightX - apex.x) * ratio;
    const row = [];
    for (let p = 0; p <= parts; p++) {
      const f = p / parts;
      const x = lx + (rx - lx) * f;
      const lbl = labelPool[labelIdx++] || `P${labelIdx}`;
      const pt = { id: lbl, label: lbl, x, y };
      points.push(pt);
      row.push(lbl);
    }
    chains.push(row); // horizontal chain
    tierNodes.push(row);
  }

  // Rays from apex through each column
  for (let p = 0; p <= parts; p++) {
    const ray = ['A'];
    for (let t = 0; t < tiers; t++) {
      ray.push(tierNodes[t][p]);
    }
    chains.push(ray);
  }

  return {
    id,
    name,
    level,
    desc: tiers === 1 ? `Chia ${parts} phần từ đỉnh` : `${tiers} tầng × ${parts} phần`,
    points,
    chains,
    parts,
    tiers,
    formulaHint: (total) => {
      const baseSum = (parts * (parts + 1)) / 2;
      const arr = Array.from({ length: parts }, (_, i) => parts - i).join(' + ');
      return {
        title: tiers === 1 ? 'Đếm tam giác chung đỉnh' : 'Đếm theo từng tầng từ đỉnh xuống',
        detail:
          tiers === 1
            ? `Đáy chia ${parts} phần nhỏ → tổng số tam giác bằng tổng số đoạn thẳng trên đáy:`
            : `Mỗi tầng có (${arr}) = ${baseSum} tam giác; có ${tiers} tầng nên nhân ${tiers}:`,
        math:
          tiers === 1
            ? `${arr} = ${total} tam giác`
            : `${baseSum} × ${tiers} = ${total} tam giác`,
      };
    },
  };
}

function getTrianglePresets() {
  return [
    buildFanTrianglePreset('fan-2', 'Tam giác chia đôi từ đỉnh', 'Lớp 1', 2, 1),
    buildFanTrianglePreset('fan-3', 'Tam giác chia 3 phần từ đỉnh', 'Lớp 2', 3, 1),
    buildFanTrianglePreset('fan-4', 'Tam giác chia 4 phần từ đỉnh', 'Lớp 3', 4, 1),
    buildFanTrianglePreset('layered-2x3', 'Tam giác 2 tầng × 3 phần', 'Lớp 3–5', 3, 2),
    {
      id: 'square-diagonals',
      name: 'Hình vuông có 2 đường chéo',
      level: 'Lớp 2–4',
      desc: '4 tam giác đơn + 4 tam giác ghép đôi',
      points: [
        { id: 'A', label: 'A', x: 140, y: 75 },
        { id: 'B', label: 'B', x: 380, y: 75 },
        { id: 'C', label: 'C', x: 380, y: 315 },
        { id: 'D', label: 'D', x: 140, y: 315 },
        { id: 'O', label: 'O', x: 260, y: 195 },
      ],
      chains: [
        ['A', 'B'],
        ['B', 'C'],
        ['C', 'D'],
        ['D', 'A'],
        ['A', 'O', 'C'],
        ['B', 'O', 'D'],
      ],
      formulaHint: () => ({
        title: 'Chia thành tam giác đơn và tam giác ghép đôi',
        detail: 'Có 4 tam giác đơn quanh tâm O (OAB, OBC, OCD, ODA) và 4 tam giác ghép 2 mảnh (ABC, BCD, CDA, DAB).',
        math: '4 + 4 = 8 tam giác',
      }),
    },
    {
      id: 'nested-triangle',
      name: 'Tam giác lồng (nối trung điểm)',
      level: 'Lớp 3–4',
      desc: '4 tam giác nhỏ + 1 tam giác lớn',
      points: [
        { id: 'A', label: 'A', x: 260, y: 60 },
        { id: 'B', label: 'B', x: 105, y: 310 },
        { id: 'C', label: 'C', x: 415, y: 310 },
        { id: 'M', label: 'M', x: 182.5, y: 185 },
        { id: 'N', label: 'N', x: 337.5, y: 185 },
        { id: 'P', label: 'P', x: 260, y: 310 },
      ],
      chains: [
        ['A', 'M', 'B'],
        ['A', 'N', 'C'],
        ['B', 'P', 'C'],
        ['M', 'N'],
        ['M', 'P'],
        ['N', 'P'],
      ],
      formulaHint: () => ({
        title: 'Đếm từ nhỏ đến lớn',
        detail: 'Có 4 tam giác nhỏ ở 3 góc và chính giữa, cộng 1 tam giác lớn ABC bao ngoài.',
        math: '4 + 1 = 5 tam giác',
      }),
    },
  ];
}

function solveTriangles(preset) {
  const pts = preset.points;
  const ptMap = Object.fromEntries(pts.map((p) => [p.id, p]));

  // Build adjacency of pairs that lie on at least one common collinear chain
  const connected = new Set();
  for (const chain of preset.chains) {
    for (let i = 0; i < chain.length; i++) {
      for (let j = i + 1; j < chain.length; j++) {
        connected.add([chain[i], chain[j]].sort().join('-'));
      }
    }
  }
  const hasEdge = (u, v) => connected.has([u, v].sort().join('-'));

  const triangles = [];
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      if (!hasEdge(pts[i].id, pts[j].id)) continue;
      for (let k = j + 1; k < pts.length; k++) {
        const a = pts[i];
        const b = pts[j];
        const c = pts[k];
        if (!hasEdge(a.id, c.id) || !hasEdge(b.id, c.id)) continue;
        const area2 = Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
        if (area2 < 20) continue; // collinear
        const ids = [a.id, b.id, c.id].sort();
        triangles.push({
          id: ids.join(''),
          label: ids.join(''),
          pts: [a, b, c],
          area: area2 / 2,
        });
      }
    }
  }

  // Group triangles by rounded relative area tiers
  const minArea = triangles.length ? Math.min(...triangles.map((t) => t.area)) : 1;
  triangles.sort((x, y) => x.area - y.area || x.label.localeCompare(y.label));
  for (const t of triangles) {
    const ratio = Math.round(t.area / minArea);
    if (ratio <= 1) t.groupKey = 'Tam giác đơn (nhỏ nhất)';
    else t.groupKey = `Tam giác ghép (≈ ${ratio}× diện tích đơn)`;
  }
  return triangles;
}

// ============================================================================
// 3. PRESET & SOLVER: ĐẾM HÌNH VUÔNG & HÌNH CHỮ NHẬT (Lưới ô vuông tương tác)
// ============================================================================
function makeFullGridCells(rows, cols) {
  const cells = new Set();
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      cells.add(`${r},${c}`);
    }
  }
  return cells;
}

function getSquarePresets() {
  return [
    { id: 'grid-2x2', name: 'Lưới vuông 2 × 2', level: 'Lớp 1–2', rows: 2, cols: 2, missing: [] },
    { id: 'grid-3x3', name: 'Lưới vuông 3 × 3', level: 'Lớp 2–3', rows: 3, cols: 3, missing: [] },
    { id: 'grid-3x2', name: 'Lưới chữ nhật 2 × 3', level: 'Lớp 3', rows: 2, cols: 3, missing: [] },
    { id: 'grid-4x4', name: 'Lưới vuông 4 × 4', level: 'Lớp 4–5', rows: 4, cols: 4, missing: [] },
    { id: 'grid-missing', name: 'Lưới 3 × 3 khuyết 1 ô góc', level: 'Lớp 4–5', rows: 3, cols: 3, missing: ['0,2'] },
  ];
}

function getRectanglePresets() {
  return [
    { id: 'strip-3', name: 'Băng ngang 1 × 3', level: 'Lớp 1–2', rows: 1, cols: 3, missing: [] },
    { id: 'strip-4', name: 'Băng ngang 1 × 4', level: 'Lớp 2–3', rows: 1, cols: 4, missing: [] },
    { id: 'grid-2x2', name: 'Lưới 2 × 2 (so sánh với hình vuông)', level: 'Lớp 2–3', rows: 2, cols: 2, missing: [] },
    { id: 'grid-2x3', name: 'Lưới 2 × 3', level: 'Lớp 3–4', rows: 2, cols: 3, missing: [] },
    { id: 'grid-3x3', name: 'Lưới 3 × 3', level: 'Lớp 4–5', rows: 3, cols: 3, missing: [] },
    { id: 'l-grid', name: 'Hình chữ L (3 × 3 khuyết góc)', level: 'Lớp 4–5', rows: 3, cols: 3, missing: ['0,2', '1,2'] },
  ];
}

function solveGridShapes({ rows, cols, activeCells, mode, includeSquares = true }) {
  const items = [];
  if (mode === 'squares') {
    const maxK = Math.min(rows, cols);
    for (let k = 1; k <= maxK; k++) {
      let idx = 1;
      for (let r = 0; r <= rows - k; r++) {
        for (let c = 0; c <= cols - k; c++) {
          let ok = true;
          for (let dr = 0; dr < k && ok; dr++) {
            for (let dc = 0; dc < k && ok; dc++) {
              if (!activeCells.has(`${r + dr},${c + dc}`)) ok = false;
            }
          }
          if (ok) {
            items.push({
              id: `sq-${k}-${r}-${c}`,
              label: `${k}×${k} (#${idx++})`,
              r,
              c,
              h: k,
              w: k,
              groupKey: `Hình vuông cỡ ${k}×${k}`,
            });
          }
        }
      }
    }
  } else {
    // rectangles
    for (let h = 1; h <= rows; h++) {
      for (let w = 1; w <= cols; w++) {
        if (!includeSquares && h === w) continue;
        let idx = 1;
        for (let r = 0; r <= rows - h; r++) {
          for (let c = 0; c <= cols - w; c++) {
            let ok = true;
            for (let dr = 0; dr < h && ok; dr++) {
              for (let dc = 0; dc < w && ok; dc++) {
                if (!activeCells.has(`${r + dr},${c + dc}`)) ok = false;
              }
            }
            if (ok) {
              const isSq = h === w;
              items.push({
                id: `rect-${h}x${w}-${r}-${c}`,
                label: `${h}×${w} (#${idx++})`,
                r,
                c,
                h,
                w,
                groupKey: isSq ? `Cỡ ${h}×${w} (hình vuông)` : `Hình chữ nhật ${h}×${w}`,
              });
            }
          }
        }
      }
    }
  }
  return items;
}

// ============================================================================
// MAIN RENDERER FOR 2D COUNTING MODULES
// ============================================================================
export function mountCounting2D(container, { moduleType, gradeConfig, showToast }) {
  // Module state
  const state = {
    moduleType, // 'segments' | 'triangles' | 'squares' | 'rectangles'
    hideAnswer: false,
    studentMode: false,
    foundIds: new Set(),
    selectedVertices: [],
    activeIndex: -1, // -1 means none highlighted
    autoPlayTimer: null,
    // Segments/Triangles custom
    customSegPoints: 4,
    customTriParts: 3,
    customTriTiers: 1,
    // Grid state
    rows: 3,
    cols: 3,
    activeCells: makeFullGridCells(3, 3),
    includeSquaresInRect: true,
    editCellsMode: false,
    presetId: null,
  };

  let presets = [];
  if (moduleType === 'segments') presets = getSegmentPresets();
  else if (moduleType === 'triangles') presets = getTrianglePresets();
  else if (moduleType === 'squares') presets = getSquarePresets();
  else if (moduleType === 'rectangles') presets = getRectanglePresets();

  const recId = gradeConfig?.recommendedPresets?.[moduleType];
  const initialPreset = presets.find((p) => p.id === recId) || presets[0];

  function applyPreset(preset) {
    stopAutoPlay();
    state.presetId = preset.id;
    state.activeIndex = -1;
    state.foundIds.clear();
    state.selectedVertices = [];
    if (moduleType === 'squares' || moduleType === 'rectangles') {
      state.rows = preset.rows;
      state.cols = preset.cols;
      state.activeCells = makeFullGridCells(preset.rows, preset.cols);
      for (const m of preset.missing || []) state.activeCells.delete(m);
    }
  }

  applyPreset(initialPreset);

  function stopAutoPlay() {
    if (state.autoPlayTimer) {
      clearInterval(state.autoPlayTimer);
      state.autoPlayTimer = null;
    }
  }

  function getActiveData() {
    if (moduleType === 'segments') {
      let preset = presets.find((p) => p.id === state.presetId);
      if (state.presetId === 'custom-line') {
        preset = buildLineChainPreset('custom-line', `Đường thẳng ${state.customSegPoints} điểm`, 'Tùy chỉnh', state.customSegPoints);
      }
      const items = solveSegments(preset);
      return { preset, items, formula: preset.formulaHint(items.length) };
    }
    if (moduleType === 'triangles') {
      let preset = presets.find((p) => p.id === state.presetId);
      if (state.presetId === 'custom-fan') {
        preset = buildFanTrianglePreset('custom-fan', 'Tam giác tùy chỉnh', 'Tùy chỉnh', state.customTriParts, state.customTriTiers);
      }
      const items = solveTriangles(preset);
      return { preset, items, formula: preset.formulaHint(items.length) };
    }
    // Grid (squares or rectangles)
    const items = solveGridShapes({
      rows: state.rows,
      cols: state.cols,
      activeCells: state.activeCells,
      mode: moduleType,
      includeSquares: state.includeSquaresInRect,
    });

    const isFull = state.activeCells.size === state.rows * state.cols;
    let formula = null;
    if (moduleType === 'squares') {
      if (isFull) {
        const terms = [];
        const vals = [];
        const m = Math.min(state.rows, state.cols);
        for (let k = 0; k < m; k++) {
          const a = state.rows - k;
          const b = state.cols - k;
          terms.push(`${a}×${b}`);
          vals.push(a * b);
        }
        formula = {
          title: `Công thức đếm hình vuông lưới ${state.rows} × ${state.cols}`,
          detail: 'Cộng số lượng theo từng kích thước từ 1×1 đến lớn nhất:',
          math: `${terms.join(' + ')} = ${vals.join(' + ')} = ${items.length} hình vuông`,
        };
      } else {
        formula = {
          title: 'Lưới có ô khuyết',
          detail: 'Không áp dụng trực tiếp công thức lưới đầy đủ — cần kiểm tra từng cỡ không chứa ô khuyết.',
          math: `Tổng cộng: ${items.length} hình vuông hợp lệ`,
        };
      }
    } else {
      if (isFull && state.includeSquaresInRect) {
        const sumR = (state.rows * (state.rows + 1)) / 2;
        const sumC = (state.cols * (state.cols + 1)) / 2;
        const rTerms = Array.from({ length: state.rows }, (_, i) => i + 1).join('+');
        const cTerms = Array.from({ length: state.cols }, (_, i) => i + 1).join('+');
        formula = {
          title: `Công thức đếm hình chữ nhật lưới ${state.rows} × ${state.cols}`,
          detail: 'Nhân tổng số đoạn theo chiều dọc với tổng số đoạn theo chiều ngang:',
          math: `(${rTerms}) × (${cTerms}) = ${sumR} × ${sumC} = ${items.length} hình chữ nhật`,
        };
      } else {
        formula = {
          title: !state.includeSquaresInRect ? 'Đã loại trừ hình vuông' : 'Hình ghép khuyết ô',
          detail: !state.includeSquaresInRect
            ? 'Chỉ đếm các hình chữ nhật có chiều dài ≠ chiều rộng.'
            : 'Đếm cẩn thận theo từng kích thước (h × w) chứa toàn ô hợp lệ.',
          math: `Tổng cộng: ${items.length} hình chữ nhật`,
        };
      }
    }
    return { preset: null, items, formula };
  }

  const TITLES = {
    segments: { title: 'Đếm Đoạn Thẳng', unit: 'đoạn thẳng', icon: '📏' },
    triangles: { title: 'Đếm Tam Giác', unit: 'tam giác', icon: '📐' },
    squares: { title: 'Đếm Hình Vuông', unit: 'hình vuông', icon: '🟦' },
    rectangles: { title: 'Đếm Hình Chữ Nhật', unit: 'hình chữ nhật', icon: '▭' },
  };
  const meta = TITLES[moduleType];

  function render() {
    const data = getActiveData();
    const { items, formula } = data;
    const activeItem = state.activeIndex >= 0 && state.activeIndex < items.length ? items[state.activeIndex] : null;

    container.innerHTML = `
      <div class="teaching-grid">
        <!-- LEFT PANEL: Presets & Customization -->
        <aside class="panel-card">
          <div class="panel-header">
            <h2 class="panel-title"><span>${meta.icon}</span><span>Mẫu bài ${meta.title}</span></h2>
          </div>
          <div class="panel-body">
            <div class="preset-list" id="preset-list"></div>
            <div class="control-section" id="custom-controls"></div>
          </div>
        </aside>

        <!-- CENTER STAGE: Interactive Visual Canvas -->
        <section class="stage-card">
          <div class="stage-toolbar">
            <div class="stage-toolbar-group">
              <button class="btn btn-sm ${state.hideAnswer ? 'btn-amber-soft' : 'btn-outline'}" id="btn-toggle-hide">
                ${state.hideAnswer ? '👁️ Hiện đáp án' : '🙈 Ẩn đáp án (Đố học sinh)'}
              </button>
              ${
                moduleType === 'segments' || moduleType === 'triangles'
                  ? `<button class="btn btn-sm ${state.studentMode ? 'btn-emerald' : 'btn-outline'}" id="btn-student-mode">
                      ${state.studentMode ? '✋ Đang bật: Học sinh tự tìm' : '✋ Học sinh tự chấm điểm'}
                    </button>`
                  : `<button class="btn btn-sm ${state.editCellsMode ? 'btn-emerald' : 'btn-outline'}" id="btn-edit-cells">
                      ${state.editCellsMode ? '🧱 Đang bấm ô: Khuyết/Thêm' : '🧱 Bấm ô tạo hình khuyết'}
                    </button>`
              }
            </div>
            <div class="stage-toolbar-group">
              <button class="btn btn-xs btn-outline" id="btn-prev-step" ${items.length === 0 ? 'disabled' : ''}>◀ Trước</button>
              <button class="btn btn-xs btn-primary" id="btn-next-step" ${items.length === 0 ? 'disabled' : ''}>Tiếp ▶</button>
              <button class="btn btn-xs ${state.autoPlayTimer ? 'btn-rose-soft' : 'btn-primary-soft'}" id="btn-autoplay" ${items.length === 0 ? 'disabled' : ''}>
                ${state.autoPlayTimer ? '⏹ Dừng' : '▶ Chiếu từng hình'}
              </button>
              <button class="btn btn-xs btn-ghost" id="btn-clear-hl">Xóa chọn</button>
            </div>
          </div>

          <div class="stage-canvas-wrap">
            <svg id="stage-svg" class="stage-svg" viewBox="0 0 520 370" preserveAspectRatio="xMidYMid meet"></svg>
          </div>

          <div class="stage-footer">
            <div style="font-size:0.82rem; color:var(--ink-2); font-weight:600;" id="stage-status-text">
              ${
                activeItem
                  ? `Đang minh họa (${state.activeIndex + 1}/${items.length}): <strong style="color:var(--primary)">${activeItem.label}</strong> — ${activeItem.groupKey}`
                  : state.studentMode
                    ? `Chế độ Học sinh: Hãy bấm chọn ${moduleType === 'segments' ? '2 điểm' : '3 đỉnh'} trên hình để tìm ${meta.unit}! (Đã tìm: ${state.foundIds.size}/${items.length})`
                    : state.editCellsMode
                      ? 'Bấm vào từng ô vuông trên hình để bỏ bớt hoặc thêm lại ô.'
                      : 'Nhấn "Tiếp ▶" hoặc chọn từng hình ở bảng bên phải để minh họa từng bước.'
              }
            </div>
            ${
              state.studentMode
                ? `<button class="btn btn-xs btn-outline" id="btn-reset-found">Làm lại (${state.foundIds.size}/${items.length})</button>`
                : ''
            }
          </div>
        </section>

        <!-- RIGHT PANEL: Breakdown & Pedagogical Formula -->
        <aside class="panel-card">
          <div class="panel-header">
            <h2 class="panel-title">📋 Phân tích & Đếm từng bước</h2>
          </div>
          <div class="panel-body">
            <div class="answer-banner">
              <div class="answer-count-box ${state.hideAnswer ? 'is-hidden' : ''}">
                ${state.hideAnswer ? '?' : items.length}
              </div>
              <div class="answer-meta">
                <div class="answer-label">Tổng số ${meta.unit}</div>
                <div class="answer-text">
                  ${state.hideAnswer ? 'Đang ẩn đáp án để học sinh suy nghĩ' : `${items.length} ${meta.unit} hợp lệ`}
                </div>
              </div>
            </div>

            ${
              state.hideAnswer
                ? `<div class="formula-box">
                    <strong>Chế độ đặt câu hỏi:</strong><br/>
                    Đáp án và danh sách chi tiết đang được tạm ẩn. Thầy/cô có thể nhấn <em>"Hiện đáp án"</em> hoặc bấm <em>"Tiếp ▶"</em> để cùng học sinh đếm từng hình!
                  </div>`
                : `
                  <div id="breakdown-groups"></div>
                  ${
                    formula
                      ? `<div class="formula-box">
                          <strong>💡 ${formula.title}</strong><br/>
                          ${formula.detail}
                          <span class="formula-math">${formula.math}</span>
                        </div>`
                      : ''
                  }
                `
            }
          </div>
        </aside>
      </div>
    `;

    renderPresetList(presets);
    renderCustomControls();
    renderSVG(data, activeItem);
    if (!state.hideAnswer) renderBreakdown(items);
    bindEvents(data);
  }

  function renderPresetList(list) {
    const wrap = container.querySelector('#preset-list');
    for (const p of list) {
      const btn = document.createElement('button');
      btn.className = `preset-item ${state.presetId === p.id ? 'is-active' : ''}`;
      btn.innerHTML = `
        <div class="preset-thumb">${renderMiniThumb(p)}</div>
        <div class="preset-info">
          <div class="preset-name">${p.name}</div>
          <div class="preset-desc">
            <span class="tag-level">${p.level}</span>
            <span>${p.desc || (p.rows ? `${p.rows}×${p.cols}` : '')}</span>
          </div>
        </div>
      `;
      btn.addEventListener('click', () => {
        applyPreset(p);
        soundEngine.playPop();
        render();
      });
      wrap.appendChild(btn);
    }
  }

  function renderMiniThumb(p) {
    if (moduleType === 'segments') {
      const lines = p.chains
        .map((c) => {
          const pts = p.points;
          const a = pts.find((x) => x.id === c[0]);
          const b = pts.find((x) => x.id === c[c.length - 1]);
          return `<line x1="${a.x / 10}" y1="${a.y / 9}" x2="${b.x / 10}" y2="${b.y / 9}" stroke="#4F46E5" stroke-width="2" stroke-linecap="round"/>`;
        })
        .join('');
      const dots = p.points
        .map((pt) => `<circle cx="${pt.x / 10}" cy="${pt.y / 9}" r="2.3" fill="#0EA5E9"/>`)
        .join('');
      return `<svg viewBox="0 0 52 38">${lines}${dots}</svg>`;
    }
    if (moduleType === 'triangles') {
      const lines = p.chains
        .map((c) => {
          const pts = p.points;
          const a = pts.find((x) => x.id === c[0]);
          const b = pts.find((x) => x.id === c[c.length - 1]);
          return `<line x1="${a.x / 10}" y1="${a.y / 9.5}" x2="${b.x / 10}" y2="${b.y / 9.5}" stroke="#4F46E5" stroke-width="1.6"/>`;
        })
        .join('');
      return `<svg viewBox="0 0 52 38">${lines}</svg>`;
    }
    // Grid thumb
    const cellW = Math.min(9, 38 / p.cols);
    const cellH = Math.min(9, 28 / p.rows);
    const ox = (52 - p.cols * cellW) / 2;
    const oy = (38 - p.rows * cellH) / 2;
    const miss = new Set(p.missing || []);
    let rects = '';
    for (let r = 0; r < p.rows; r++) {
      for (let c = 0; c < p.cols; c++) {
        if (miss.has(`${r},${c}`)) continue;
        rects += `<rect x="${ox + c * cellW}" y="${oy + r * cellH}" width="${cellW}" height="${cellH}" fill="#EEF2FF" stroke="#4F46E5" stroke-width="1"/>`;
      }
    }
    return `<svg viewBox="0 0 52 38">${rects}</svg>`;
  }

  function renderCustomControls() {
    const wrap = container.querySelector('#custom-controls');
    if (moduleType === 'segments') {
      wrap.innerHTML = `
        <div class="section-label"><span>Tùy chỉnh nhanh</span></div>
        <div class="slider-row">
          <div class="slider-head">
            <span>Số điểm thẳng hàng</span>
            <span class="slider-val">${state.customSegPoints} điểm</span>
          </div>
          <input type="range" min="2" max="8" value="${state.customSegPoints}" id="rng-seg-pts" />
        </div>
        <button class="btn btn-sm btn-primary-soft" style="width:100%" id="btn-apply-custom-seg">Áp dụng đường thẳng ${state.customSegPoints} điểm</button>
      `;
    } else if (moduleType === 'triangles') {
      wrap.innerHTML = `
        <div class="section-label"><span>Tùy chỉnh tam giác từ đỉnh</span></div>
        <div class="slider-row">
          <div class="slider-head">
            <span>Số phần đáy</span>
            <span class="slider-val">${state.customTriParts} phần</span>
          </div>
          <input type="range" min="1" max="6" value="${state.customTriParts}" id="rng-tri-parts" />
        </div>
        <div class="slider-row">
          <div class="slider-head">
            <span>Số tầng ngang</span>
            <span class="slider-val">${state.customTriTiers} tầng</span>
          </div>
          <input type="range" min="1" max="3" value="${state.customTriTiers}" id="rng-tri-tiers" />
        </div>
        <button class="btn btn-sm btn-primary-soft" style="width:100%" id="btn-apply-custom-tri">Tạo hình (${state.customTriTiers} tầng × ${state.customTriParts} phần)</button>
      `;
    } else {
      wrap.innerHTML = `
        <div class="section-label"><span>Tùy chỉnh kích thước lưới</span></div>
        <div class="slider-row">
          <div class="slider-head">
            <span>Số hàng (dọc)</span>
            <span class="slider-val">${state.rows} hàng</span>
          </div>
          <input type="range" min="1" max="5" value="${state.rows}" id="rng-grid-rows" />
        </div>
        <div class="slider-row">
          <div class="slider-head">
            <span>Số cột (ngang)</span>
            <span class="slider-val">${state.cols} cột</span>
          </div>
          <input type="range" min="1" max="5" value="${state.cols}" id="rng-grid-cols" />
        </div>
        ${
          moduleType === 'rectangles'
            ? `<label class="toggle-row">
                <span>Tính cả hình vuông</span>
                <input type="checkbox" id="chk-include-sq" ${state.includeSquaresInRect ? 'checked' : ''} />
              </label>`
            : ''
        }
        <button class="btn btn-xs btn-outline" style="width:100%" id="btn-reset-grid-cells">Khôi phục đủ ${state.rows * state.cols} ô</button>
      `;
    }
  }

  function renderSVG(data, activeItem) {
    const svg = container.querySelector('#stage-svg');
    svg.innerHTML = '';

    if (moduleType === 'segments') {
      const { preset } = data;
      // Draw base chains
      for (const chain of preset.chains) {
        const p1 = preset.points.find((p) => p.id === chain[0]);
        const p2 = preset.points.find((p) => p.id === chain[chain.length - 1]);
        svg.appendChild(
          svgEl('line', {
            x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y,
            stroke: '#334155', 'stroke-width': 4, 'stroke-linecap': 'round',
          })
        );
      }

      // Highlight active segment with glowing arc / thick line
      if (activeItem) {
        const { p1, p2, label } = activeItem;
        const dx = p2.x - p1.x;
        const dy = p2.y - p1.y;
        const len = Math.hypot(dx, dy);
        // Subtle curved brace above segment when horizontal/sloped
        const nx = (-dy / len) * 26;
        const ny = (dx / len) * 26;
        const mx = (p1.x + p2.x) / 2 + nx;
        const my = (p1.y + p2.y) / 2 + ny;

        svg.appendChild(
          svgEl('line', {
            x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y,
            stroke: '#F43F5E', 'stroke-width': 9, 'stroke-linecap': 'round', opacity: 0.35,
          })
        );
        svg.appendChild(
          svgEl('line', {
            x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y,
            stroke: '#4F46E5', 'stroke-width': 5.5, 'stroke-linecap': 'round',
          })
        );
        svg.appendChild(
          svgEl('path', {
            d: `M ${p1.x} ${p1.y} Q ${mx} ${my} ${p2.x} ${p2.y}`,
            fill: 'none', stroke: '#F59E0B', 'stroke-width': 2.5, 'stroke-dasharray': '5 4',
          })
        );
        const badge = svgEl('rect', {
          x: mx - 20, y: my - 12, width: 40, height: 22, rx: 8,
          fill: '#4F46E5',
        });
        const txt = svgEl('text', {
          x: mx, y: my + 4, 'text-anchor': 'middle', fill: '#FFFFFF',
          'font-size': 13, 'font-weight': 800, 'font-family': 'JetBrains Mono, monospace',
        }, [label]);
        svg.appendChild(badge);
        svg.appendChild(txt);
      }

      // Draw points & labels
      for (const pt of preset.points) {
        const isSel = state.selectedVertices.includes(pt.id);
        const circle = svgEl('circle', {
          cx: pt.x, cy: pt.y, r: isSel ? 9 : 7,
          fill: isSel ? '#10B981' : '#FFFFFF',
          stroke: isSel ? '#047857' : '#4F46E5',
          'stroke-width': 3,
          class: state.studentMode ? 'svg-node-dot' : '',
        });
        if (state.studentMode) {
          circle.addEventListener('click', () => handleStudentVertexClick(pt.id, data.items));
        }
        const lbl = svgEl('text', {
          x: pt.x, y: pt.y + 26, 'text-anchor': 'middle',
          fill: '#0F172A', 'font-size': 15, 'font-weight': 800,
        }, [pt.label]);
        svg.appendChild(circle);
        svg.appendChild(lbl);
      }
      return;
    }

    if (moduleType === 'triangles') {
      const { preset } = data;
      // Draw highlight polygon underneath lines
      if (activeItem) {
        const ptsAttr = activeItem.pts.map((p) => `${p.x},${p.y}`).join(' ');
        svg.appendChild(
          svgEl('polygon', {
            points: ptsAttr,
            fill: 'rgba(79, 70, 229, 0.25)',
            stroke: '#4F46E5',
            'stroke-width': 5,
            'stroke-linejoin': 'round',
          })
        );
      }

      // Draw all structural lines
      for (const chain of preset.chains) {
        const p1 = preset.points.find((p) => p.id === chain[0]);
        const p2 = preset.points.find((p) => p.id === chain[chain.length - 1]);
        svg.appendChild(
          svgEl('line', {
            x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y,
            stroke: '#334155', 'stroke-width': 3, 'stroke-linecap': 'round',
          })
        );
      }

      // Highlighted triangle label at centroid
      if (activeItem) {
        const cx = (activeItem.pts[0].x + activeItem.pts[1].x + activeItem.pts[2].x) / 3;
        const cy = (activeItem.pts[0].y + activeItem.pts[1].y + activeItem.pts[2].y) / 3;
        svg.appendChild(
          svgEl('rect', { x: cx - 24, y: cy - 13, width: 48, height: 24, rx: 8, fill: '#4F46E5' })
        );
        svg.appendChild(
          svgEl('text', {
            x: cx, y: cy + 4, 'text-anchor': 'middle', fill: '#fff',
            'font-size': 13, 'font-weight': 800, 'font-family': 'JetBrains Mono, monospace',
          }, [activeItem.label])
        );
      }

      // Vertices
      for (const pt of preset.points) {
        const isSel = state.selectedVertices.includes(pt.id);
        const circle = svgEl('circle', {
          cx: pt.x, cy: pt.y, r: isSel ? 9 : 6,
          fill: isSel ? '#10B981' : '#FFFFFF',
          stroke: isSel ? '#047857' : '#0EA5E9',
          'stroke-width': 2.5,
          class: state.studentMode ? 'svg-node-dot' : '',
        });
        if (state.studentMode) {
          circle.addEventListener('click', () => handleStudentVertexClick(pt.id, data.items));
        }
        const offsetY = pt.y < 100 ? -13 : 21;
        const lbl = svgEl('text', {
          x: pt.x, y: pt.y + offsetY, 'text-anchor': 'middle',
          fill: '#0F172A', 'font-size': 13, 'font-weight': 800,
        }, [pt.label]);
        svg.appendChild(circle);
        svg.appendChild(lbl);
      }
      return;
    }

    // Grid (squares or rectangles)
    const size = Math.min(270 / state.rows, 410 / state.cols, 82);
    const totalW = state.cols * size;
    const totalH = state.rows * size;
    const ox = (520 - totalW) / 2;
    const oy = (370 - totalH) / 2;

    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        const key = `${r},${c}`;
        const active = state.activeCells.has(key);
        const rect = svgEl('rect', {
          x: ox + c * size,
          y: oy + r * size,
          width: size,
          height: size,
          fill: active ? '#FFFFFF' : 'rgba(226, 232, 240, 0.35)',
          stroke: active ? '#334155' : '#CBD5E1',
          'stroke-width': active ? 2.5 : 1.5,
          'stroke-dasharray': active ? 'none' : '4 4',
          class: state.editCellsMode ? 'svg-clickable' : '',
        });
        if (state.editCellsMode) {
          rect.addEventListener('click', () => {
            if (state.activeCells.has(key)) state.activeCells.delete(key);
            else state.activeCells.add(key);
            state.activeIndex = -1;
            soundEngine.playPop();
            render();
          });
        }
        svg.appendChild(rect);
      }
    }

    if (activeItem) {
      const color = HIGHLIGHT_PALETTE[(activeItem.h + activeItem.w) % HIGHLIGHT_PALETTE.length];
      const hx = ox + activeItem.c * size;
      const hy = oy + activeItem.r * size;
      const hw = activeItem.w * size;
      const hh = activeItem.h * size;

      svg.appendChild(
        svgEl('rect', {
          x: hx + 2, y: hy + 2, width: hw - 4, height: hh - 4, rx: 4,
          fill: color, 'fill-opacity': 0.28,
          stroke: color, 'stroke-width': 5,
        })
      );
      svg.appendChild(
        svgEl('rect', {
          x: hx + hw / 2 - 26, y: hy + hh / 2 - 13, width: 52, height: 26, rx: 8,
          fill: color,
        })
      );
      svg.appendChild(
        svgEl('text', {
          x: hx + hw / 2, y: hy + hh / 2 + 5, 'text-anchor': 'middle', fill: '#FFFFFF',
          'font-size': 13, 'font-weight': 800, 'font-family': 'JetBrains Mono, monospace',
        }, [`${activeItem.h}×${activeItem.w}`])
      );
    }
  }

  function handleStudentVertexClick(ptId, items) {
    const idx = state.selectedVertices.indexOf(ptId);
    if (idx >= 0) {
      state.selectedVertices.splice(idx, 1);
      render();
      return;
    }
    state.selectedVertices.push(ptId);
    const needed = moduleType === 'segments' ? 2 : 3;
    if (state.selectedVertices.length < needed) {
      soundEngine.playPop();
      render();
      return;
    }

    const picked = [...state.selectedVertices];
    state.selectedVertices = [];

    let matchIdx = -1;
    if (moduleType === 'segments') {
      const key = picked.sort().join('-');
      matchIdx = items.findIndex((it) => it.id === key);
    } else {
      const key = picked.sort().join('');
      matchIdx = items.findIndex((it) => it.id === key);
    }

    if (matchIdx >= 0) {
      const item = items[matchIdx];
      state.activeIndex = matchIdx;
      if (state.foundIds.has(item.id)) {
        showToast(`Hình ${item.label} đã tìm thấy rồi!`, 'info');
      } else {
        state.foundIds.add(item.id);
        soundEngine.playSnap();
        if (state.foundIds.size === items.length) {
          soundEngine.playSuccess();
          showToast(`Tuyệt vời! Đã tìm đủ tất cả ${items.length} ${meta.unit}!`, 'success');
        } else {
          showToast(`Chính xác! Tìm được ${item.label} (${state.foundIds.size}/${items.length})`, 'success');
        }
      }
    } else {
      soundEngine.playFall();
      showToast('Các điểm vừa chọn chưa tạo thành hình hợp lệ!', 'warn');
    }
    render();
  }

  function renderBreakdown(items) {
    const wrap = container.querySelector('#breakdown-groups');
    if (!wrap) return;
    if (items.length === 0) {
      wrap.innerHTML = `<p style="color:var(--ink-muted); font-size:0.84rem;">Chưa có hình hợp lệ nào.</p>`;
      return;
    }

    const groups = new Map();
    items.forEach((item, globalIdx) => {
      if (!groups.has(item.groupKey)) groups.set(item.groupKey, []);
      groups.get(item.groupKey).push({ item, globalIdx });
    });

    wrap.innerHTML = '';
    for (const [groupName, list] of groups.entries()) {
      const block = document.createElement('div');
      block.className = 'group-block';
      block.innerHTML = `
        <div class="group-head">
          <span>${groupName}</span>
          <span class="tag-count">${list.length}</span>
        </div>
        <div class="group-chips"></div>
      `;
      const chipsWrap = block.querySelector('.group-chips');
      for (const { item, globalIdx } of list) {
        const chip = document.createElement('button');
        const isActive = state.activeIndex === globalIdx;
        const isFound = state.foundIds.has(item.id);
        chip.className = `shape-chip ${isActive ? 'is-active' : ''} ${isFound ? 'is-found' : ''}`;
        chip.textContent = item.label;
        chip.addEventListener('click', () => {
          stopAutoPlay();
          state.activeIndex = state.activeIndex === globalIdx ? -1 : globalIdx;
          soundEngine.playStep();
          render();
        });
        chipsWrap.appendChild(chip);
      }
      wrap.appendChild(block);
    }
  }

  function bindEvents(data) {
    const { items } = data;
    container.querySelector('#btn-toggle-hide')?.addEventListener('click', () => {
      state.hideAnswer = !state.hideAnswer;
      render();
    });

    container.querySelector('#btn-student-mode')?.addEventListener('click', () => {
      state.studentMode = !state.studentMode;
      state.selectedVertices = [];
      render();
    });

    container.querySelector('#btn-edit-cells')?.addEventListener('click', () => {
      state.editCellsMode = !state.editCellsMode;
      render();
    });

    container.querySelector('#btn-reset-found')?.addEventListener('click', () => {
      state.foundIds.clear();
      state.selectedVertices = [];
      state.activeIndex = -1;
      render();
    });

    container.querySelector('#btn-prev-step')?.addEventListener('click', () => {
      stopAutoPlay();
      if (!items.length) return;
      state.activeIndex = state.activeIndex <= 0 ? items.length - 1 : state.activeIndex - 1;
      soundEngine.playStep();
      render();
    });

    container.querySelector('#btn-next-step')?.addEventListener('click', () => {
      stopAutoPlay();
      if (!items.length) return;
      state.activeIndex = (state.activeIndex + 1) % items.length;
      soundEngine.playStep();
      render();
    });

    container.querySelector('#btn-autoplay')?.addEventListener('click', () => {
      if (state.autoPlayTimer) {
        stopAutoPlay();
        render();
        return;
      }
      if (!items.length) return;
      state.activeIndex = 0;
      soundEngine.playStep();
      state.autoPlayTimer = setInterval(() => {
        if (state.activeIndex >= items.length - 1) {
          stopAutoPlay();
          soundEngine.playSuccess();
          render();
          return;
        }
        state.activeIndex++;
        soundEngine.playStep();
        render();
      }, 950);
      render();
    });

    container.querySelector('#btn-clear-hl')?.addEventListener('click', () => {
      stopAutoPlay();
      state.activeIndex = -1;
      state.selectedVertices = [];
      render();
    });

    // Custom controls bindings
    container.querySelector('#rng-seg-pts')?.addEventListener('input', (e) => {
      state.customSegPoints = Number(e.target.value);
      state.presetId = 'custom-line';
      state.activeIndex = -1;
      render();
    });
    container.querySelector('#btn-apply-custom-seg')?.addEventListener('click', () => {
      state.presetId = 'custom-line';
      state.activeIndex = -1;
      soundEngine.playPop();
      render();
    });

    container.querySelector('#rng-tri-parts')?.addEventListener('input', (e) => {
      state.customTriParts = Number(e.target.value);
      state.presetId = 'custom-fan';
      state.activeIndex = -1;
      render();
    });
    container.querySelector('#rng-tri-tiers')?.addEventListener('input', (e) => {
      state.customTriTiers = Number(e.target.value);
      state.presetId = 'custom-fan';
      state.activeIndex = -1;
      render();
    });
    container.querySelector('#btn-apply-custom-tri')?.addEventListener('click', () => {
      state.presetId = 'custom-fan';
      state.activeIndex = -1;
      soundEngine.playPop();
      render();
    });

    container.querySelector('#rng-grid-rows')?.addEventListener('input', (e) => {
      state.rows = Number(e.target.value);
      state.presetId = 'custom-grid';
      state.activeCells = makeFullGridCells(state.rows, state.cols);
      state.activeIndex = -1;
      render();
    });
    container.querySelector('#rng-grid-cols')?.addEventListener('input', (e) => {
      state.cols = Number(e.target.value);
      state.presetId = 'custom-grid';
      state.activeCells = makeFullGridCells(state.rows, state.cols);
      state.activeIndex = -1;
      render();
    });
    container.querySelector('#chk-include-sq')?.addEventListener('change', (e) => {
      state.includeSquaresInRect = e.target.checked;
      state.activeIndex = -1;
      render();
    });
    container.querySelector('#btn-reset-grid-cells')?.addEventListener('click', () => {
      state.activeCells = makeFullGridCells(state.rows, state.cols);
      state.activeIndex = -1;
      soundEngine.playPop();
      render();
    });
  }

  render();

  return {
    destroy() {
      stopAutoPlay();
    },
  };
}
