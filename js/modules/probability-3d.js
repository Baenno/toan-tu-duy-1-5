import * as THREE from '../../vendor/three/three.module.min.js';
import { OrbitControls } from '../../vendor/three/OrbitControls.js';
import { soundEngine } from '../utils/audio.js';

const DIE_SIZE = 1.04;
const DIE_HALF = DIE_SIZE / 2;
const COIN_RADIUS = 0.74;
const COIN_THICKNESS = 0.12;
const COIN_HALF_H = COIN_THICKNESS / 2;
const TRAY_LIMIT = 2.85;

// BoxGeometry material order: [+X, -X, +Y, -Y, +Z, -Z]
// Opposite faces sum to 7: (3,4), (1,6), (2,5)
const DIE_FACES = [
  { value: 3, normal: new THREE.Vector3(1, 0, 0) },
  { value: 4, normal: new THREE.Vector3(-1, 0, 0) },
  { value: 1, normal: new THREE.Vector3(0, 1, 0) },
  { value: 6, normal: new THREE.Vector3(0, -1, 0) },
  { value: 2, normal: new THREE.Vector3(0, 0, 1) },
  { value: 5, normal: new THREE.Vector3(0, 0, -1) },
];

const PIP_LAYOUTS = {
  1: [[0.5, 0.5]],
  2: [[0.27, 0.27], [0.73, 0.73]],
  3: [[0.26, 0.26], [0.5, 0.5], [0.74, 0.74]],
  4: [[0.28, 0.28], [0.72, 0.28], [0.28, 0.72], [0.72, 0.72]],
  5: [[0.26, 0.26], [0.74, 0.26], [0.5, 0.5], [0.26, 0.74], [0.74, 0.74]],
  6: [[0.29, 0.24], [0.71, 0.24], [0.29, 0.5], [0.71, 0.5], [0.29, 0.76], [0.71, 0.76]],
};

function createDieFaceTexture(value) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Ivory-white die face with subtle bevel gradient
  const grad = ctx.createRadialGradient(size * 0.5, size * 0.5, size * 0.1, size * 0.5, size * 0.5, size * 0.72);
  grad.addColorStop(0, '#FFFFFF');
  grad.addColorStop(0.75, '#F8FAFC');
  grad.addColorStop(1, '#CBD5E1');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Inner rounded face highlight
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.roundRect(18, 18, size - 36, size - 36, 56);
  ctx.stroke();

  const isRed = value === 1 || value === 4;
  const pipRadius = value === 1 ? 58 : 42;
  const pips = PIP_LAYOUTS[value];

  for (const [px, py] of pips) {
    const cx = px * size;
    const cy = py * size;

    // Subtle inset shadow
    ctx.beginPath();
    ctx.arc(cx, cy + 4, pipRadius + 2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.18)';
    ctx.fill();

    // Pip body
    const pGrad = ctx.createRadialGradient(cx - pipRadius * 0.28, cy - pipRadius * 0.28, pipRadius * 0.1, cx, cy, pipRadius);
    if (isRed) {
      pGrad.addColorStop(0, '#FB7185');
      pGrad.addColorStop(0.55, '#E11D48');
      pGrad.addColorStop(1, '#9F1239');
    } else {
      pGrad.addColorStop(0, '#334155');
      pGrad.addColorStop(0.6, '#0F172A');
      pGrad.addColorStop(1, '#020617');
    }
    ctx.beginPath();
    ctx.arc(cx, cy, pipRadius, 0, Math.PI * 2);
    ctx.fillStyle = pGrad;
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createCoinFaceTexture(side) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  const isHeads = side === 'N'; // Ngửa (vàng đồng) vs Sấp (bạc ánh xanh)

  // Metallic radial background
  const bg = ctx.createRadialGradient(cx - 55, cy - 55, 24, cx, cy, 250);
  if (isHeads) {
    bg.addColorStop(0, '#FEF08A');
    bg.addColorStop(0.45, '#F59E0B');
    bg.addColorStop(0.85, '#D97706');
    bg.addColorStop(1, '#92400E');
  } else {
    bg.addColorStop(0, '#F8FAFC');
    bg.addColorStop(0.45, '#CBD5E1');
    bg.addColorStop(0.85, '#94A3B8');
    bg.addColorStop(1, '#475569');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Outer milled rim
  ctx.strokeStyle = isHeads ? '#FFFBEB' : '#F1F5F9';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(cx, cy, 224, 0, Math.PI * 2);
  ctx.stroke();

  // Dashed inner ring
  ctx.save();
  ctx.setLineDash([12, 10]);
  ctx.strokeStyle = isHeads ? 'rgba(120, 53, 15, 0.55)' : 'rgba(15, 23, 42, 0.45)';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(cx, cy, 190, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Emblem icon
  ctx.fillStyle = isHeads ? '#78350F' : '#1E293B';
  ctx.font = '800 132px "Be Vietnam Pro", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(isHeads ? 'N' : 'S', cx, cy - 22);

  // Subtitle word
  ctx.font = '800 48px "Be Vietnam Pro", system-ui, sans-serif';
  ctx.fillText(isHeads ? 'NGỬA' : 'SẤP', cx, cy + 78);

  // Top star / diamond ornament
  ctx.font = '700 36px system-ui, sans-serif';
  ctx.fillText(isHeads ? '★ ★ ★' : '◆ ◆ ◆', cx, cy - 125);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createCoinEdgeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#B45309';
  ctx.fillRect(0, 0, 512, 64);
  for (let x = 0; x < 512; x += 8) {
    ctx.fillStyle = x % 16 === 0 ? '#FDE68A' : '#78350F';
    ctx.fillRect(x, 0, 4, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function miniDieHTML(value) {
  const dots = PIP_LAYOUTS[value] || [];
  const isRed = value === 1 || value === 4;
  const color = isRed ? '#E11D48' : '#0F172A';
  const r = value === 1 ? 3.3 : 2.3;
  const circles = dots
    .map(([x, y]) => `<circle cx="${(x * 26).toFixed(1)}" cy="${(y * 26).toFixed(1)}" r="${r}" fill="${color}"/>`)
    .join('');
  return `<svg class="mini-die-svg" viewBox="0 0 26 26" aria-hidden="true"><rect x="1" y="1" width="24" height="24" rx="5" fill="#fff" stroke="#CBD5E1" stroke-width="1.5"/>${circles}</svg>`;
}

export function mountProbability3D(container, { moduleType, showToast }) {
  // moduleType: 'dice' | 'coin'
  const state = {
    mode: moduleType === 'coin' ? 'coin' : 'dice',
    countPerToss: 1, // 1 or 2
    showTheory: true,
    autoRotate: false,
    isTossing: false,
    batchTimer: null,
    totalTosses: 0,
    lastResult: null,
    counts: {}, // outcomeKey -> count
    history: [], // newest first: [{ rollNo, label, key, ratioAtTime, ratioPct }]
  };

  function getOutcomeDefs() {
    if (state.mode === 'dice') {
      if (state.countPerToss === 1) {
        return [1, 2, 3, 4, 5, 6].map((n) => ({
          key: String(n),
          label: `Mặt ${n} chấm`,
          badgeHtml: miniDieHTML(n),
          theoryFrac: '1/6',
          theoryPct: 100 / 6,
          color: n === 1 || n === 4 ? '#E11D48' : '#4F46E5',
        }));
      }
      // 2 dice: sum 2..12
      const defs = [];
      for (let sum = 2; sum <= 12; sum++) {
        const ways = 6 - Math.abs(sum - 7);
        defs.push({
          key: String(sum),
          label: `Tổng ${sum} chấm`,
          badgeHtml: `<span class="outcome-pill-num">${sum}</span>`,
          theoryFrac: `${ways}/36`,
          theoryPct: (ways / 36) * 100,
          color: '#4F46E5',
        });
      }
      return defs;
    }

    // Coin mode
    if (state.countPerToss === 1) {
      return [
        {
          key: 'N',
          label: 'Mặt Ngửa (N)',
          badgeHtml: `<span class="coin-chip is-heads">N</span>`,
          theoryFrac: '1/2',
          theoryPct: 50,
          color: '#D97706',
        },
        {
          key: 'S',
          label: 'Mặt Sấp (S)',
          badgeHtml: `<span class="coin-chip is-tails">S</span>`,
          theoryFrac: '1/2',
          theoryPct: 50,
          color: '#475569',
        },
      ];
    }

    // 2 coins
    return [
      {
        key: 'NN',
        label: '2 Mặt Ngửa (N - N)',
        badgeHtml: `<span class="coin-chip is-heads">NN</span>`,
        theoryFrac: '1/4',
        theoryPct: 25,
        color: '#D97706',
      },
      {
        key: 'NS',
        label: '1 Ngửa, 1 Sấp (N - S)',
        badgeHtml: `<span class="coin-chip is-mixed">NS</span>`,
        theoryFrac: '2/4',
        theoryPct: 50,
        color: '#0EA5E9',
      },
      {
        key: 'SS',
        label: '2 Mặt Sấp (S - S)',
        badgeHtml: `<span class="coin-chip is-tails">SS</span>`,
        theoryFrac: '1/4',
        theoryPct: 25,
        color: '#475569',
      },
    ];
  }

  function resetStats() {
    stopBatch();
    state.totalTosses = 0;
    state.lastResult = null;
    state.history = [];
    state.counts = {};
    for (const d of getOutcomeDefs()) state.counts[d.key] = 0;
    renderStatsPanel();
    updateStageHUD();
  }

  // ---------------------------------------------------------------------------
  // DOM STRUCTURE
  // ---------------------------------------------------------------------------
  const isDice = state.mode === 'dice';
  const itemNoun = isDice ? 'xúc xắc' : 'đồng xu';

  container.innerHTML = `
    <div class="prob-lab-grid">
      <!-- LEFT/CENTER: 3D TOSS STAGE -->
      <section class="stage-card">
        <div class="stage-toolbar">
          <div class="stage-toolbar-group">
            <div class="segmented-group" role="group" aria-label="Số lượng tung">
              <button class="btn btn-xs ${state.countPerToss === 1 ? 'btn-primary' : 'btn-outline'}" data-qty="1">
                ${isDice ? '1 viên xúc xắc' : '1 đồng xu'}
              </button>
              <button class="btn btn-xs ${state.countPerToss === 2 ? 'btn-primary' : 'btn-outline'}" data-qty="2">
                ${isDice ? '2 viên xúc xắc' : '2 đồng xu'}
              </button>
            </div>
          </div>

          <div class="stage-toolbar-group">
            <button class="btn btn-sm btn-primary" id="btn-toss-one">
              ${isDice ? '🎲 Tung 1 lần' : '🪙 Tung 1 lần'}
            </button>
            <button class="btn btn-sm btn-emerald" id="btn-toss-10" title="Tung nhanh liên tiếp 10 lần để quan sát quy luật">
              ⚡ Tung nhanh 10 lần
            </button>
            <button class="btn btn-sm btn-outline" id="btn-toss-50" title="Mô phỏng thêm 50 lần tung ngay lập tức">
              🚀 +50 lần
            </button>
            <button class="btn btn-sm btn-rose-soft" id="btn-reset-prob">
              🔄 Đặt lại
            </button>
          </div>
        </div>

        <div class="cube-stage-wrap prob-stage-wrap">
          <div id="prob-canvas-container" class="cube-canvas-container" title="Bấm vào khay hoặc nhấn phím Space để tung!"></div>

          <div class="hud-top-left">
            <div class="hud-pill">
              <span>📊 Tổng số lần tung:</span>
              <span class="hud-count-num" id="prob-hud-total">0</span>
            </div>
            <div class="hud-pill prob-result-pill" id="prob-hud-last">
              <span>💡 Bấm <strong>Tung 1 lần</strong> (hoặc phím <strong>Space</strong>) để tung ${itemNoun} 3D</span>
            </div>
          </div>

          <div class="hud-top-right">
            <button class="cam-btn" data-cam="iso">Góc 3D</button>
            <button class="cam-btn" data-cam="top">Từ trên</button>
            <button class="cam-btn" data-cam="close">Cận cảnh</button>
            <button class="cam-btn ${state.autoRotate ? 'is-active' : ''}" id="btn-prob-autorotate">↻ Tự xoay</button>
          </div>
        </div>
      </section>

      <!-- RIGHT PANEL: TALLY & RATIO TABLE -->
      <aside class="panel-card">
        <div class="panel-header">
          <h2 class="panel-title">📋 Bảng ghi nhận kết quả & Tỉ số</h2>
          <button class="btn btn-xs btn-outline" id="btn-copy-table" title="Sao chép bảng kết quả">📋 Chép</button>
        </div>
        <div class="panel-body">
          <div class="answer-banner" style="margin-bottom:10px;">
            <div class="answer-count-box" id="panel-total-box">0</div>
            <div class="answer-meta">
              <div class="answer-label">Tổng số lần thực hiện</div>
              <div class="answer-text" id="panel-last-summary">Chưa thực hiện lần tung nào</div>
            </div>
          </div>

          <label class="toggle-row" style="margin-bottom:10px;">
            <span>📐 Hiện tỉ số lí thuyết (đối chiếu Lớp 5)</span>
            <input type="checkbox" id="chk-show-theory" checked />
          </label>

          <div class="prob-table-wrap">
            <table class="prob-table">
              <thead>
                <tr>
                  <th>Kết quả</th>
                  <th class="num-col">Số lần</th>
                  <th class="num-col">Tỉ số / Tổng</th>
                  ${state.showTheory ? '<th class="num-col">Lí thuyết</th>' : ''}
                </tr>
              </thead>
              <tbody id="prob-table-body"></tbody>
            </table>
          </div>

          <div class="formula-box" style="margin-top:12px; font-size:0.78rem;">
            <strong>💡 Kiến thức Toán Lớp 5:</strong><br/>
            Tỉ số của số lần lặp lại một sự kiện so với tổng số lần thực hiện bằng:
            <span class="formula-math">Số lần xuất hiện / Tổng số lần tung</span>
            <span style="display:block; margin-top:5px; color:var(--ink-muted);">
              Khi số lần tung càng lớn, tỉ số thực nghiệm càng tiến gần tỉ số lí thuyết.
            </span>
          </div>

          <div class="control-section">
            <div class="section-label">
              <span>Nhật ký từng lần tung</span>
              <span id="history-count-label" style="font-family:var(--font-mono);">0 lần</span>
            </div>
            <div id="prob-history-list" class="prob-history-list"></div>
          </div>
        </div>
      </aside>
    </div>
  `;

  // ---------------------------------------------------------------------------
  // THREE.JS SCENE SETUP (WOODEN FELT TRAY + DICE / COINS)
  // ---------------------------------------------------------------------------
  const canvasWrap = container.querySelector('#prob-canvas-container');
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xeef4fb);

  const camera = new THREE.PerspectiveCamera(
    42,
    Math.max(canvasWrap.clientWidth, 1) / Math.max(canvasWrap.clientHeight, 1),
    0.1,
    60
  );
  camera.position.set(0, 5.6, 5.8);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(Math.max(canvasWrap.clientWidth, 300), Math.max(canvasWrap.clientHeight, 300));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  canvasWrap.appendChild(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.target.set(0, 0.25, 0);
  controls.minDistance = 3.2;
  controls.maxDistance = 15;
  controls.maxPolarAngle = Math.PI * 0.46;

  // Lighting
  scene.add(new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 0.95));

  const mainLight = new THREE.DirectionalLight(0xfffbeb, 1.3);
  mainLight.position.set(4.5, 9.5, 5.0);
  mainLight.castShadow = true;
  mainLight.shadow.mapSize.width = 1024;
  mainLight.shadow.mapSize.height = 1024;
  mainLight.shadow.camera.near = 1;
  mainLight.shadow.camera.far = 22;
  mainLight.shadow.camera.left = -4.5;
  mainLight.shadow.camera.right = 4.5;
  mainLight.shadow.camera.top = 4.5;
  mainLight.shadow.camera.bottom = -4.5;
  scene.add(mainLight);

  const rimLight = new THREE.DirectionalLight(0xe0f2fe, 0.5);
  rimLight.position.set(-5, 4, -4);
  scene.add(rimLight);

  // Classroom Tray (Felt inner base + wooden rim)
  const trayGroup = new THREE.Group();
  scene.add(trayGroup);

  const feltMat = new THREE.MeshStandardMaterial({
    color: 0x0f766e,
    roughness: 0.92,
    metalness: 0.02,
  });
  const feltMesh = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.16, 6.8), feltMat);
  feltMesh.position.set(0, -0.08, 0);
  feltMesh.receiveShadow = true;
  trayGroup.add(feltMesh);

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x92400e,
    roughness: 0.55,
    metalness: 0.05,
  });
  const wallH = 0.55;
  const wallT = 0.28;
  const span = 6.8 + wallT * 2;
  const wallSpecs = [
    [span, wallH, wallT, 0, wallH / 2 - 0.14, 3.4 + wallT / 2],
    [span, wallH, wallT, 0, wallH / 2 - 0.14, -(3.4 + wallT / 2)],
    [wallT, wallH, 6.8, 3.4 + wallT / 2, wallH / 2 - 0.14, 0],
    [wallT, wallH, 6.8, -(3.4 + wallT / 2), wallH / 2 - 0.14, 0],
  ];
  for (const [w, h, d, x, y, z] of wallSpecs) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), woodMat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    trayGroup.add(m);
  }

  // Subtle decorative table plane under tray
  const tableMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(36, 36),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.95 })
  );
  tableMesh.rotation.x = -Math.PI / 2;
  tableMesh.position.y = -0.165;
  tableMesh.receiveShadow = true;
  scene.add(tableMesh);

  // Shared Assets for Dice & Coins
  const dieGeo = new THREE.BoxGeometry(DIE_SIZE, DIE_SIZE, DIE_SIZE);
  const dieMaterials = [3, 4, 1, 6, 2, 5].map(
    (val) =>
      new THREE.MeshStandardMaterial({
        map: createDieFaceTexture(val),
        roughness: 0.24,
        metalness: 0.04,
      })
  );

  const coinGeo = new THREE.CylinderGeometry(COIN_RADIUS, COIN_RADIUS, COIN_THICKNESS, 48);
  const coinMaterials = [
    new THREE.MeshStandardMaterial({ map: createCoinEdgeTexture(), roughness: 0.35, metalness: 0.65 }),
    new THREE.MeshStandardMaterial({ map: createCoinFaceTexture('N'), roughness: 0.28, metalness: 0.45 }),
    new THREE.MeshStandardMaterial({ map: createCoinFaceTexture('S'), roughness: 0.3, metalness: 0.5 }),
  ];

  // Active 3D Physics Bodies
  const bodiesGroup = new THREE.Group();
  scene.add(bodiesGroup);
  let activeBodies = []; // { mesh, vx, vy, vz, wx, wy, wz, settled, targetQuat, resultVal }

  function rebuildBodies() {
    for (const b of activeBodies) {
      bodiesGroup.remove(b.mesh);
    }
    activeBodies = [];

    const n = state.countPerToss;
    for (let i = 0; i < n; i++) {
      const mesh =
        state.mode === 'dice'
          ? new THREE.Mesh(dieGeo, dieMaterials)
          : new THREE.Mesh(coinGeo, coinMaterials);
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      const offsetX = n === 1 ? 0 : i === 0 ? -0.95 : 0.95;
      const restY = state.mode === 'dice' ? DIE_HALF : COIN_HALF_H;
      mesh.position.set(offsetX, restY, 0);
      mesh.rotation.set(0, (i === 0 ? 0.25 : -0.35), 0);

      bodiesGroup.add(mesh);
      activeBodies.push({
        mesh,
        vx: 0,
        vy: 0,
        vz: 0,
        wx: 0,
        wy: 0,
        wz: 0,
        settled: true,
        targetQuat: null,
        resultVal: null,
      });
    }
  }

  // ---------------------------------------------------------------------------
  // PHYSICS TOSS & ORIENTATION DETECTION
  // ---------------------------------------------------------------------------
  function readDieTopFace(quat) {
    const up = new THREE.Vector3(0, 1, 0);
    let bestDot = -Infinity;
    let bestFace = DIE_FACES[2];
    const tmp = new THREE.Vector3();
    for (const face of DIE_FACES) {
      tmp.copy(face.normal).applyQuaternion(quat);
      const d = tmp.dot(up);
      if (d > bestDot) {
        bestDot = d;
        bestFace = face;
      }
    }
    const worldN = bestFace.normal.clone().applyQuaternion(quat);
    const alignQ = new THREE.Quaternion().setFromUnitVectors(worldN, up);
    const targetQuat = alignQ.multiply(quat.clone()).normalize();
    return { value: bestFace.value, targetQuat };
  }

  function readCoinTopFace(quat) {
    const up = new THREE.Vector3(0, 1, 0);
    const localTop = new THREE.Vector3(0, 1, 0).applyQuaternion(quat);
    const isHeads = localTop.y >= 0;
    const faceNormal = isHeads ? localTop : localTop.clone().negate();
    const alignQ = new THREE.Quaternion().setFromUnitVectors(faceNormal, up);
    const targetQuat = alignQ.multiply(quat.clone()).normalize();
    return { value: isHeads ? 'N' : 'S', targetQuat };
  }

  function launchPhysicsToss({ fast = false } = {}) {
    state.isTossing = true;
    const n = activeBodies.length;
    const speedScale = fast ? 1.35 : 1.0;

    if (state.mode === 'coin') soundEngine.playCoinFlip();
    else soundEngine.playDiceBounce(1.1);

    for (let i = 0; i < n; i++) {
      const b = activeBodies[i];
      b.settled = false;
      b.targetQuat = null;
      b.resultVal = null;

      const startX = (n === 1 ? 0 : i === 0 ? -0.9 : 0.9) + (Math.random() - 0.5) * 0.4;
      const startZ = 1.6 + (Math.random() - 0.5) * 0.4;
      b.mesh.position.set(startX, state.mode === 'dice' ? 2.6 : 2.3, startZ);
      b.mesh.rotation.set(
        Math.random() * Math.PI * 2,
        Math.random() * Math.PI * 2,
        Math.random() * Math.PI * 2
      );

      b.vx = ((n === 1 ? 0 : i === 0 ? -0.45 : 0.45) - startX * 0.4 + (Math.random() - 0.5) * 2.4) * speedScale;
      b.vy = (3.4 + Math.random() * 1.4) * speedScale;
      b.vz = (-2.6 + (Math.random() - 0.5) * 1.4) * speedScale;

      if (state.mode === 'dice') {
        b.wx = (Math.random() > 0.5 ? 1 : -1) * (8 + Math.random() * 9);
        b.wy = (Math.random() - 0.5) * 10;
        b.wz = (Math.random() > 0.5 ? 1 : -1) * (8 + Math.random() * 9);
      } else {
        // High flip rate around X/Z for coin toss look
        b.wx = (Math.random() > 0.5 ? 1 : -1) * (16 + Math.random() * 12);
        b.wy = (Math.random() - 0.5) * 6;
        b.wz = (Math.random() - 0.5) * 7;
      }
    }
  }

  function recordOutcomeFromValues(vals) {
    state.totalTosses++;
    let key = '';
    let label = '';

    if (state.mode === 'dice') {
      if (vals.length === 1) {
        key = String(vals[0]);
        label = `Mặt ${vals[0]} chấm`;
      } else {
        const sum = vals[0] + vals[1];
        key = String(sum);
        label = `${vals[0]} + ${vals[1]} = ${sum} chấm`;
      }
    } else {
      if (vals.length === 1) {
        key = vals[0];
        label = vals[0] === 'N' ? 'Mặt Ngửa (N)' : 'Mặt Sấp (S)';
      } else {
        const nHeads = vals.filter((v) => v === 'N').length;
        if (nHeads === 2) {
          key = 'NN';
          label = '2 Mặt Ngửa (N - N)';
        } else if (nHeads === 1) {
          key = 'NS';
          label = `1 Ngửa, 1 Sấp (${vals[0]} - ${vals[1]})`;
        } else {
          key = 'SS';
          label = '2 Mặt Sấp (S - S)';
        }
      }
    }

    state.counts[key] = (state.counts[key] || 0) + 1;
    const k = state.counts[key];
    const total = state.totalTosses;
    const ratioPct = ((k / total) * 100).toFixed(1);

    state.lastResult = { rollNo: total, key, label, vals };
    state.history.unshift({
      rollNo: total,
      key,
      label,
      ratioStr: `${k}/${total}`,
      ratioPct,
    });
    if (state.history.length > 120) state.history.pop();

    renderStatsPanel();
    updateStageHUD();
  }

  function stopBatch() {
    if (state.batchTimer) {
      clearInterval(state.batchTimer);
      state.batchTimer = null;
    }
  }

  function snapBodyToRandomVisual(vals) {
    // Orient each 3D mesh to visually match the sampled result on the tray
    for (let i = 0; i < activeBodies.length; i++) {
      const b = activeBodies[i];
      const v = vals[i];
      b.settled = true;
      b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0;
      const offsetX = activeBodies.length === 1 ? 0 : i === 0 ? -0.95 : 0.95;
      if (state.mode === 'dice') {
        const face = DIE_FACES.find((f) => f.value === v) || DIE_FACES[2];
        const q = new THREE.Quaternion().setFromUnitVectors(face.normal, new THREE.Vector3(0, 1, 0));
        const yaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (Math.random() - 0.5) * 0.8);
        b.mesh.quaternion.copy(yaw.multiply(q));
        b.targetQuat = b.mesh.quaternion.clone();
        b.mesh.position.set(offsetX + (Math.random() - 0.5) * 0.35, DIE_HALF, (Math.random() - 0.5) * 0.35);
      } else {
        const localTop = v === 'N' ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, -1, 0);
        const q = new THREE.Quaternion().setFromUnitVectors(localTop, new THREE.Vector3(0, 1, 0));
        const yaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (Math.random() - 0.5) * 1.4);
        b.mesh.quaternion.copy(yaw.multiply(q));
        b.targetQuat = b.mesh.quaternion.clone();
        b.mesh.position.set(offsetX + (Math.random() - 0.5) * 0.35, COIN_HALF_H, (Math.random() - 0.5) * 0.35);
      }
    }
  }

  function sampleRandomValues() {
    const vals = [];
    for (let i = 0; i < state.countPerToss; i++) {
      if (state.mode === 'dice') vals.push(Math.floor(Math.random() * 6) + 1);
      else vals.push(Math.random() < 0.5 ? 'N' : 'S');
    }
    return vals;
  }

  function runAnimatedBatch(times) {
    stopBatch();
    state.isTossing = false;
    let remaining = times;
    const tick = () => {
      if (remaining <= 0) {
        stopBatch();
        soundEngine.playSuccess();
        return;
      }
      remaining--;
      const vals = sampleRandomValues();
      snapBodyToRandomVisual(vals);
      recordOutcomeFromValues(vals);
      if (state.mode === 'dice') soundEngine.playDiceBounce(0.75);
      else soundEngine.playCoinLand(0.75);
    };
    tick();
    state.batchTimer = setInterval(tick, 110);
  }

  function runInstantBatch(times) {
    stopBatch();
    state.isTossing = false;
    let lastVals = null;
    for (let i = 0; i < times; i++) {
      lastVals = sampleRandomValues();
      recordOutcomeFromValues(lastVals);
    }
    if (lastVals) snapBodyToRandomVisual(lastVals);
    soundEngine.playSuccess();
    showToast(`Đã mô phỏng thêm ${times} lần tung! (Tổng: ${state.totalTosses} lần)`, 'success');
  }

  // ---------------------------------------------------------------------------
  // ANIMATION LOOP
  // ---------------------------------------------------------------------------
  let rafId = null;
  let lastTime = performance.now();
  const deltaEuler = new THREE.Euler();
  const deltaQuat = new THREE.Quaternion();

  function stepPhysics(dt) {
    if (!state.isTossing) {
      // Smoothly slerp settled objects if any
      for (const b of activeBodies) {
        if (b.targetQuat) {
          b.mesh.quaternion.slerp(b.targetQuat, 0.25);
        }
      }
      return;
    }

    const gravity = -25.5;
    let allSettled = true;

    for (const b of activeBodies) {
      if (b.settled) {
        if (b.targetQuat) b.mesh.quaternion.slerp(b.targetQuat, 0.35);
        continue;
      }
      allSettled = false;

      b.vy += gravity * dt;
      b.mesh.position.x += b.vx * dt;
      b.mesh.position.y += b.vy * dt;
      b.mesh.position.z += b.vz * dt;

      deltaEuler.set(b.wx * dt, b.wy * dt, b.wz * dt);
      deltaQuat.setFromEuler(deltaEuler);
      b.mesh.quaternion.premultiply(deltaQuat).normalize();

      // Dynamic lowest-point height so edges don't clip the felt
      let minCenterY;
      if (state.mode === 'dice') {
        const m = new THREE.Matrix4().makeRotationFromQuaternion(b.mesh.quaternion).elements;
        minCenterY =
          DIE_HALF * (Math.abs(m[1]) + Math.abs(m[5]) + Math.abs(m[9]));
      } else {
        const upVec = new THREE.Vector3(0, 1, 0).applyQuaternion(b.mesh.quaternion);
        const absCos = Math.min(1, Math.abs(upVec.y));
        const sinT = Math.sqrt(Math.max(0, 1 - absCos * absCos));
        minCenterY = COIN_HALF_H * absCos + COIN_RADIUS * sinT;
      }

      // Floor collision
      if (b.mesh.position.y <= minCenterY) {
        b.mesh.position.y = minCenterY;
        if (Math.abs(b.vy) > 1.35) {
          const impact = Math.min(1, Math.abs(b.vy) / 10);
          if (state.mode === 'dice') soundEngine.playDiceBounce(impact);
          else soundEngine.playCoinLand(impact);

          b.vy = -b.vy * (state.mode === 'dice' ? 0.44 : 0.38);
          b.vx *= 0.72;
          b.vz *= 0.72;
          b.wx *= 0.68;
          b.wy *= 0.68;
          b.wz *= 0.68;
        } else {
          b.vy = 0;
          b.vx *= 0.8;
          b.vz *= 0.8;
          b.wx *= 0.65;
          b.wy *= 0.65;
          b.wz *= 0.65;
        }
      }

      // Tray wall collisions
      const bound = TRAY_LIMIT - (state.mode === 'dice' ? DIE_HALF : COIN_RADIUS);
      if (b.mesh.position.x > bound) {
        b.mesh.position.x = bound;
        b.vx = -Math.abs(b.vx) * 0.6;
      } else if (b.mesh.position.x < -bound) {
        b.mesh.position.x = -bound;
        b.vx = Math.abs(b.vx) * 0.6;
      }
      if (b.mesh.position.z > bound) {
        b.mesh.position.z = bound;
        b.vz = -Math.abs(b.vz) * 0.6;
      } else if (b.mesh.position.z < -bound) {
        b.mesh.position.z = -bound;
        b.vz = Math.abs(b.vz) * 0.6;
      }

      // Settle check
      const speed = Math.hypot(b.vx, b.vy, b.vz);
      const spin = Math.hypot(b.wx, b.wy, b.wz);
      const restH = state.mode === 'dice' ? DIE_HALF : COIN_HALF_H;
      if (speed < 0.25 && spin < 1.2 && b.mesh.position.y <= minCenterY + 0.04) {
        b.settled = true;
        b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0;
        const read =
          state.mode === 'dice'
            ? readDieTopFace(b.mesh.quaternion)
            : readCoinTopFace(b.mesh.quaternion);
        b.targetQuat = read.targetQuat;
        b.resultVal = read.value;
        b.mesh.position.y = restH;
      }
    }

    // Body-to-body elastic separation when tossing 2 objects
    if (activeBodies.length === 2) {
      const a = activeBodies[0];
      const b = activeBodies[1];
      const dx = b.mesh.position.x - a.mesh.position.x;
      const dy = b.mesh.position.y - a.mesh.position.y;
      const dz = b.mesh.position.z - a.mesh.position.z;
      const minDist = state.mode === 'dice' ? DIE_SIZE * 1.18 : COIN_RADIUS * 2.05;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > 0.001 && dist < minDist) {
        const push = (minDist - dist) * 0.5;
        const nx = dx / dist;
        const nz = dz / dist;
        a.mesh.position.x -= nx * push;
        a.mesh.position.z -= nz * push;
        b.mesh.position.x += nx * push;
        b.mesh.position.z += nz * push;
        const relVx = a.vx - b.vx;
        const relVz = a.vz - b.vz;
        a.vx -= relVx * 0.35;
        b.vx += relVx * 0.35;
        a.vz -= relVz * 0.35;
        b.vz += relVz * 0.35;
      }
    }

    if (allSettled) {
      state.isTossing = false;
      const vals = activeBodies.map((b) => b.resultVal);
      recordOutcomeFromValues(vals);
      soundEngine.playSnap();
    }
  }

  function animate(now) {
    rafId = requestAnimationFrame(animate);
    const dt = Math.min((now - lastTime) / 1000, 0.04);
    lastTime = now;

    // Step in 2 sub-steps for crisp collision accuracy
    stepPhysics(dt * 0.5);
    stepPhysics(dt * 0.5);

    controls.autoRotate = state.autoRotate;
    controls.autoRotateSpeed = 1.6;
    controls.update();

    renderer.render(scene, camera);
  }
  rafId = requestAnimationFrame(animate);

  const resizeObserver = new ResizeObserver(() => {
    const w = canvasWrap.clientWidth;
    const h = canvasWrap.clientHeight;
    if (w > 0 && h > 0) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    }
  });
  resizeObserver.observe(canvasWrap);

  // ---------------------------------------------------------------------------
  // UI RENDERING (HUD + TALLY TABLE + HISTORY)
  // ---------------------------------------------------------------------------
  function updateStageHUD() {
    const totalEl = container.querySelector('#prob-hud-total');
    const lastEl = container.querySelector('#prob-hud-last');
    if (totalEl) totalEl.textContent = state.totalTosses;
    if (lastEl) {
      if (state.isTossing) {
        lastEl.innerHTML = `<span>🌀 Đang tung ${itemNoun}...</span>`;
      } else if (state.lastResult) {
        lastEl.innerHTML = `<span>🎯 Lần <strong>#${state.lastResult.rollNo}</strong>: <strong style="color:var(--primary)">${state.lastResult.label}</strong></span>`;
      } else {
        lastEl.innerHTML = `<span>💡 Bấm <strong>Tung 1 lần</strong> (hoặc phím <strong>Space</strong>) để tung ${itemNoun} 3D</span>`;
      }
    }
  }

  function renderStatsPanel() {
    const total = state.totalTosses;
    const totalBox = container.querySelector('#panel-total-box');
    const lastSum = container.querySelector('#panel-last-summary');
    const tbody = container.querySelector('#prob-table-body');
    const theadRow = container.querySelector('.prob-table thead tr');
    const histList = container.querySelector('#prob-history-list');
    const histCountLbl = container.querySelector('#history-count-label');

    if (totalBox) totalBox.textContent = total;
    if (lastSum) {
      lastSum.textContent = state.lastResult
        ? `Vừa tung (#${state.lastResult.rollNo}): ${state.lastResult.label}`
        : 'Chưa thực hiện lần tung nào';
    }

    if (theadRow) {
      theadRow.innerHTML = `
        <th>Kết quả</th>
        <th class="num-col">Số lần</th>
        <th class="num-col">Tỉ số / Tổng</th>
        ${state.showTheory ? '<th class="num-col">Lí thuyết</th>' : ''}
      `;
    }

    const defs = getOutcomeDefs();
    if (tbody) {
      tbody.innerHTML = defs
        .map((d) => {
          const count = state.counts[d.key] || 0;
          const pct = total > 0 ? (count / total) * 100 : 0;
          const ratioText = total > 0 ? `${count}/${total}` : '0/0';
          const isLast = state.lastResult && state.lastResult.key === d.key;
          return `
            <tr class="${isLast ? 'is-last-hit' : ''}">
              <td>
                <div class="outcome-cell">
                  ${d.badgeHtml}
                  <span>${d.label}</span>
                </div>
              </td>
              <td class="num-col">
                <span class="count-pill">${count}</span>
              </td>
              <td class="num-col">
                <div class="ratio-cell">
                  <div class="ratio-top">
                    <span class="ratio-frac">${ratioText}</span>
                    <span class="ratio-pct">${pct.toFixed(1)}%</span>
                  </div>
                  <div class="ratio-bar">
                    <div class="ratio-bar-fill" style="width:${pct.toFixed(1)}%; background:${d.color};"></div>
                  </div>
                </div>
              </td>
              ${
                state.showTheory
                  ? `<td class="num-col theory-col"><span>${d.theoryFrac}</span><small>${d.theoryPct.toFixed(1)}%</small></td>`
                  : ''
              }
            </tr>
          `;
        })
        .join('');
    }

    if (histCountLbl) histCountLbl.textContent = `${total} lần`;
    if (histList) {
      if (state.history.length === 0) {
        histList.innerHTML = `<div class="prob-history-empty">Chưa có lịch sử tung. Kết quả mỗi lần tung sẽ được ghi lại tại đây.</div>`;
      } else {
        histList.innerHTML = state.history
          .map(
            (h, idx) => `
            <div class="prob-history-row ${idx === 0 ? 'is-newest' : ''}">
              <span class="hist-no">#${h.rollNo}</span>
              <span class="hist-val">${h.label}</span>
              <span class="hist-ratio">${h.ratioStr} (${h.ratioPct}%)</span>
            </div>
          `
          )
          .join('');
      }
    }
  }

  // ---------------------------------------------------------------------------
  // EVENTS & CAMERA PRESETS
  // ---------------------------------------------------------------------------
  function setCamView(view) {
    if (view === 'iso') {
      camera.position.set(0, 5.6, 5.8);
      controls.target.set(0, 0.25, 0);
    } else if (view === 'top') {
      camera.position.set(0, 7.8, 0.05);
      controls.target.set(0, 0, 0);
    } else if (view === 'close') {
      camera.position.set(1.6, 2.7, 3.2);
      controls.target.set(0, 0.3, 0);
    }
    controls.update();
    soundEngine.playPop();
  }

  container.querySelectorAll('[data-qty]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const qty = Number(btn.dataset.qty);
      if (qty === state.countPerToss) return;
      state.countPerToss = qty;
      container.querySelectorAll('[data-qty]').forEach((b) => {
        b.className = `btn btn-xs ${Number(b.dataset.qty) === qty ? 'btn-primary' : 'btn-outline'}`;
      });
      rebuildBodies();
      resetStats();
      soundEngine.playPop();
    });
  });

  container.querySelector('#btn-toss-one').addEventListener('click', () => {
    stopBatch();
    launchPhysicsToss({ fast: false });
    updateStageHUD();
  });

  container.querySelector('#btn-toss-10').addEventListener('click', () => {
    runAnimatedBatch(10);
  });

  container.querySelector('#btn-toss-50').addEventListener('click', () => {
    runInstantBatch(50);
  });

  container.querySelector('#btn-reset-prob').addEventListener('click', () => {
    state.isTossing = false;
    rebuildBodies();
    resetStats();
    soundEngine.playPop();
  });

  container.querySelector('#chk-show-theory').addEventListener('change', (e) => {
    state.showTheory = e.target.checked;
    renderStatsPanel();
  });

  container.querySelectorAll('[data-cam]').forEach((btn) => {
    btn.addEventListener('click', () => setCamView(btn.dataset.cam));
  });

  container.querySelector('#btn-prob-autorotate').addEventListener('click', (e) => {
    state.autoRotate = !state.autoRotate;
    e.currentTarget.classList.toggle('is-active', state.autoRotate);
  });

  container.querySelector('#btn-copy-table').addEventListener('click', async () => {
    const defs = getOutcomeDefs();
    const lines = [`Kết quả\tSố lần\tTổng số lần\tTỉ số (${state.totalTosses} lần)`];
    for (const d of defs) {
      const c = state.counts[d.key] || 0;
      const pct = state.totalTosses > 0 ? ((c / state.totalTosses) * 100).toFixed(1) : '0.0';
      lines.push(`${d.label}\t${c}\t${state.totalTosses}\t${c}/${state.totalTosses} (${pct}%)`);
    }
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      showToast('Đã sao chép bảng thống kê (dán được vào Excel/Word)!', 'success');
    } catch {
      showToast('Không thể sao chép tự động trên trình duyệt này.', 'warn');
    }
  });

  // Click on canvas without dragging -> trigger toss!
  let downPos = null;
  const onCanvasPointerDown = (e) => {
    if (e.button === 0) downPos = { x: e.clientX, y: e.clientY };
  };
  const onCanvasPointerUp = (e) => {
    if (!downPos || e.button !== 0) return;
    const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
    downPos = null;
    if (dist < 5) {
      stopBatch();
      launchPhysicsToss({ fast: false });
      updateStageHUD();
    }
  };
  renderer.domElement.addEventListener('pointerdown', onCanvasPointerDown);
  renderer.domElement.addEventListener('pointerup', onCanvasPointerUp);

  // Spacebar shortcut to toss
  const onKeyDown = (e) => {
    if (e.code === 'Space' && !e.target.closest('input, textarea, button')) {
      e.preventDefault();
      stopBatch();
      launchPhysicsToss({ fast: false });
      updateStageHUD();
    }
  };
  window.addEventListener('keydown', onKeyDown);

  // Init
  rebuildBodies();
  resetStats();

  return {
    destroy() {
      stopBatch();
      if (rafId) cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onCanvasPointerDown);
      renderer.domElement.removeEventListener('pointerup', onCanvasPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      controls.dispose();
      renderer.dispose();
    },
  };
}
