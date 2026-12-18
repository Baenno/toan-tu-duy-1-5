import * as THREE from '../../vendor/three/three.module.min.js';
import { OrbitControls } from '../../vendor/three/OrbitControls.js';
import {
  BUILTIN_CUBE_PRESETS,
  CUBE_COLORS,
  LAYER_COLORS,
  renderCubePresetSVG,
  loadCustomPresets,
  saveCustomPresets,
  loadPastedSamples,
  savePastedSamples,
} from './cube-presets.js';
import { soundEngine } from '../utils/audio.js';

export function mountCountingCubes3D(container, { gradeConfig, showToast }) {
  // ---------------------------------------------------------------------------
  // STATE
  // ---------------------------------------------------------------------------
  const customPresets = loadCustomPresets();
  const pastedSamples = loadPastedSamples();

  const recId = gradeConfig?.recommendedPresets?.cubes;
  const initialPreset =
    BUILTIN_CUBE_PRESETS.find((p) => p.id === recId) || BUILTIN_CUBE_PRESETS[0];

  const state = {
    toolMode: 'drag', // 'orbit' | 'build' | 'drag' | 'erase'
    activeColor: CUBE_COLORS[0].hex,
    colorByLayer: true,
    magneticSnap: true,
    hideAnswer: false,
    autoRotate: false,
    layerExplode: 0, // 0..1
    cubeExplode: 0, // 0..1
    hiddenLayers: new Set(),
    highlightLayer: -1,
    activePresetId: initialPreset.id,
    leftTab: 'presets', // 'presets' | 'images'
    pinnedImageId: pastedSamples[0]?.id || null,
    refLarge: false,
    refVisible: Boolean(pastedSamples[0]),
    cubes: [], // { id, x, y, z, color, mesh, popScale }
    fallingCubes: [], // { mesh, vx, vy, vz, rx, ry, rz, targetY, bounces }
    countAnimTimer: null,
  };

  let nextCubeId = 1;

  // ---------------------------------------------------------------------------
  // DOM SKELETON
  // ---------------------------------------------------------------------------
  container.innerHTML = `
    <div class="cube-lab-grid">
      <!-- LEFT PANEL: Presets & Pasted Image Samples -->
      <aside class="panel-card">
        <div class="panel-header" style="padding: 8px 10px;">
          <div style="display:flex; gap:6px; width:100%;">
            <button class="btn btn-sm ${state.leftTab === 'presets' ? 'btn-primary' : 'btn-ghost'}" style="flex:1" id="tab-left-presets">
              🧊 Hình sẵn
            </button>
            <button class="btn btn-sm ${state.leftTab === 'images' ? 'btn-primary' : 'btn-ghost'}" style="flex:1" id="tab-left-images">
              🖼️ Dán ảnh (<span id="img-count-badge">${pastedSamples.length}</span>)
            </button>
          </div>
        </div>
        <div class="panel-body" id="left-panel-body"></div>
      </aside>

      <!-- CENTER: 3D Interactive Stage -->
      <section class="stage-card">
        <div class="stage-toolbar">
          <div class="stage-toolbar-group">
            <button class="btn btn-xs ${state.toolMode === 'drag' ? 'btn-primary' : 'btn-outline'}" data-mode="drag" title="Kéo khối rời ra hoặc chồng lên khối khác">
              🧲 Kéo & Ghép chồng
            </button>
            <button class="btn btn-xs ${state.toolMode === 'build' ? 'btn-primary' : 'btn-outline'}" data-mode="build" title="Bấm vào mặt khối hoặc sàn để thêm khối mới">
              ➕ Thêm khối
            </button>
            <button class="btn btn-xs ${state.toolMode === 'erase' ? 'btn-primary' : 'btn-outline'}" data-mode="erase" title="Bấm vào khối để xóa">
              🗑️ Xóa khối
            </button>
            <button class="btn btn-xs ${state.toolMode === 'orbit' ? 'btn-primary' : 'btn-outline'}" data-mode="orbit" title="Chỉ xoay góc nhìn 3D">
              🔄 Xoay 3D
            </button>
          </div>

          <div class="stage-toolbar-group">
            <button class="btn btn-xs btn-amber-soft" id="btn-demo-overhang" title="Thả thử 1 khối đặt lệch (< 50% tiếp xúc) để xem hiệu ứng rớt xuống">
              🧪 Thử rớt (&lt;50%)
            </button>
            <button class="btn btn-xs btn-outline" id="btn-save-preset" title="Lưu hình đang ghép vào danh sách">
              💾 Lưu mẫu
            </button>
            <button class="btn btn-xs btn-rose-soft" id="btn-clear-cubes">
              🧹 Xóa hết
            </button>
          </div>
        </div>

        <div class="cube-stage-wrap">
          <div id="cube-canvas-container" class="cube-canvas-container mode-${state.toolMode}"></div>

          <!-- Top-Left Count HUD -->
          <div class="hud-top-left">
            <div class="hud-pill">
              <span>🧊 Tổng số khối:</span>
              <span class="hud-count-num" id="hud-total-cubes">${state.hideAnswer ? '?' : 0}</span>
              <button class="btn btn-xs ${state.hideAnswer ? 'btn-amber-soft' : 'btn-ghost'}" id="btn-hud-hide" style="padding:2px 7px;">
                ${state.hideAnswer ? '👁️ Hiện' : '🙈 Ẩn'}
              </button>
            </div>
            <div class="hud-pill" style="font-size:0.74rem; color:var(--ink-muted);">
              <span>💡 Kéo nền để xoay 3D • Kéo khối để tách/chồng • Ctrl+V dán ảnh</span>
            </div>
          </div>

          <!-- Top-Right Quick Camera Views -->
          <div class="hud-top-right">
            <button class="cam-btn" data-view="iso">3D Chuẩn</button>
            <button class="cam-btn" data-view="top">Trên</button>
            <button class="cam-btn" data-view="front">Trước</button>
            <button class="cam-btn" data-view="right">Phải</button>
            <button class="cam-btn" data-view="bottom">Dưới</button>
            <button class="cam-btn ${state.autoRotate ? 'is-active' : ''}" id="btn-autorotate">↻ Tự xoay</button>
          </div>

          <!-- Bottom-Center Live Stability / Snap HUD -->
          <div id="hud-stability" class="hud-stability hidden">
            <span id="hud-stability-text">Tiếp xúc: 100%</span>
            <div class="hud-stability-bar">
              <div id="hud-stability-fill" class="hud-stability-fill" style="width:100%"></div>
            </div>
          </div>

          <!-- Pinned Pasted Image Reference Overlay -->
          <div id="ref-overlay-card" class="ref-overlay-card hidden">
            <div class="ref-overlay-head">
              <span id="ref-overlay-title">Hình mẫu</span>
              <div style="display:flex; gap:4px;">
                <button class="btn btn-xs btn-ghost" id="btn-ref-resize" style="padding:1px 5px;" title="Phóng to / Thu nhỏ">⤢</button>
                <button class="btn btn-xs btn-ghost" id="btn-ref-close" style="padding:1px 5px;" title="Ẩn tạm">✕</button>
              </div>
            </div>
            <img id="ref-overlay-img" class="ref-overlay-img" alt="Hình mẫu" />
            <div class="ref-overlay-foot">
              <span id="ref-overlay-note">Đối chiếu để xếp khối 3D</span>
              <span id="ref-overlay-ans" style="font-family:var(--font-mono); font-weight:700; color:var(--primary);"></span>
            </div>
          </div>
        </div>
      </section>

      <!-- RIGHT PANEL: Explode Layers, Cubes, Snap & Layer Breakdown -->
      <aside class="panel-card">
        <div class="panel-header">
          <h2 class="panel-title">🎛️ Tách khối & Phân tích tầng</h2>
        </div>
        <div class="panel-body">
          <!-- Layer & Individual Explode -->
          <div class="section-label"><span>Tách / Ghép khối trực quan</span></div>
          <div class="slider-row">
            <div class="slider-head">
              <span>📚 Tách theo tầng</span>
              <span class="slider-val" id="val-layer-explode">0%</span>
            </div>
            <input type="range" min="0" max="100" value="0" id="rng-layer-explode" />
          </div>

          <div class="slider-row">
            <div class="slider-head">
              <span>🧩 Tách rời từng khối</span>
              <span class="slider-val" id="val-cube-explode">0%</span>
            </div>
            <input type="range" min="0" max="100" value="0" id="rng-cube-explode" />
          </div>

          <div style="display:flex; gap:6px; margin-bottom:12px;">
            <button class="btn btn-xs btn-primary-soft" style="flex:1" id="btn-explode-layers-toggle">Tách / Ghép tầng</button>
            <button class="btn btn-xs btn-outline" style="flex:1" id="btn-assemble-all">Ghép khít lại</button>
          </div>

          <!-- Physics & Appearance Toggles -->
          <label class="toggle-row">
            <span>🧲 Hít dính nam châm khi ghép</span>
            <input type="checkbox" id="chk-mag-snap" checked />
          </label>
          <label class="toggle-row">
            <span>🎨 Tô màu phân biệt từng tầng</span>
            <input type="checkbox" id="chk-color-layer" checked />
          </label>

          <div id="custom-color-picker" class="hidden" style="margin-bottom:10px;">
            <div class="section-label"><span>Chọn màu khối mới</span></div>
            <div class="color-swatches" id="color-swatches"></div>
          </div>

          <!-- Layer Breakdown -->
          <div class="control-section">
            <div class="section-label">
              <span>Thống kê theo tầng</span>
              <button class="btn btn-xs btn-primary-soft" id="btn-animate-layers">▶ Đếm từng tầng</button>
            </div>
            <div id="layer-breakdown-list" class="layer-list"></div>
          </div>

          <!-- Physics explanation note -->
          <div class="control-section">
            <div class="formula-box" style="font-size:0.77rem;">
              <strong>⚖️ Quy tắc vật lý chồng khối:</strong><br/>
              • Đặt khối gần tâm khối dưới (tiếp xúc <strong>≥ 50%</strong>): tự động <strong>hít dính</strong> chắc chắn.<br/>
              • Đặt lệch quá nửa (tiếp xúc <strong>&lt; 50%</strong>): không đủ điểm tựa → nghiêng và <strong>rớt xuống</strong>!
            </div>
          </div>
        </div>
      </aside>
    </div>
  `;

  // ---------------------------------------------------------------------------
  // THREE.JS SCENE SETUP
  // ---------------------------------------------------------------------------
  const canvasWrap = container.querySelector('#cube-canvas-container');
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf1f6fd);

  const camera = new THREE.PerspectiveCamera(
    42,
    Math.max(canvasWrap.clientWidth, 1) / Math.max(canvasWrap.clientHeight, 1),
    0.1,
    100
  );
  camera.position.set(6.2, 5.4, 7.2);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(Math.max(canvasWrap.clientWidth, 300), Math.max(canvasWrap.clientHeight, 300));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  canvasWrap.appendChild(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.target.set(0, 1.0, 0);
  controls.minDistance = 3.2;
  controls.maxDistance = 24;
  controls.maxPolarAngle = Math.PI * 0.92;

  // Lights
  const hemiLight = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 0.95);
  scene.add(hemiLight);

  const dirLight = new THREE.DirectionalLight(0xffffff, 1.15);
  dirLight.position.set(7, 13, 8);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.width = 1024;
  dirLight.shadow.mapSize.height = 1024;
  dirLight.shadow.camera.near = 1;
  dirLight.shadow.camera.far = 30;
  const d = 7;
  dirLight.shadow.camera.left = -d;
  dirLight.shadow.camera.right = d;
  dirLight.shadow.camera.top = d;
  dirLight.shadow.camera.bottom = -d;
  scene.add(dirLight);

  const fillLight = new THREE.DirectionalLight(0xe0f2fe, 0.45);
  fillLight.position.set(-6, 4, -5);
  scene.add(fillLight);

  // Floor Grid & Shadow Receiver
  const floorGeo = new THREE.PlaneGeometry(12, 12);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.95,
    metalness: 0.0,
  });
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.position.set(0, -0.002, 0);
  floorMesh.receiveShadow = true;
  scene.add(floorMesh);

  // Offset grid by 0.5 so grid lines frame integer voxel centers (x, z)
  const gridHelper = new THREE.GridHelper(11, 11, 0x94a3b8, 0xcbd5e1);
  gridHelper.position.set(0, 0.001, 0);
  // Wait: GridHelper of size 11 with 11 divisions has lines at -5.5, -4.5, ..., 4.5, 5.5!
  // So integer coordinates -5..5 sit right inside each 1x1 square cell! Perfect!
  scene.add(gridHelper);

  // Groups
  const cubesGroup = new THREE.Group();
  scene.add(cubesGroup);

  const fallingGroup = new THREE.Group();
  scene.add(fallingGroup);

  // Shared Geometries
  const boxGeo = new THREE.BoxGeometry(0.985, 0.985, 0.985);
  const edgesGeo = new THREE.EdgesGeometry(boxGeo);
  const edgeMatDefault = new THREE.LineBasicMaterial({ color: 0x1e293b, transparent: true, opacity: 0.55 });

  // Snap Ghost Preview Mesh
  const ghostGeo = new THREE.BoxGeometry(1.0, 1.0, 1.0);
  const ghostMat = new THREE.MeshBasicMaterial({
    color: 0x10b981,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
  });
  const ghostMesh = new THREE.Mesh(ghostGeo, ghostMat);
  const ghostEdges = new THREE.LineSegments(
    new THREE.EdgesGeometry(ghostGeo),
    new THREE.LineBasicMaterial({ color: 0x059669 })
  );
  ghostMesh.add(ghostEdges);
  ghostMesh.visible = false;
  scene.add(ghostMesh);

  // Contact Pad Indicator (shows overlap footprint on top of supporting cube)
  const padGeo = new THREE.PlaneGeometry(0.94, 0.94);
  padGeo.rotateX(-Math.PI / 2);
  const padMat = new THREE.MeshBasicMaterial({
    color: 0x10b981,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const padMesh = new THREE.Mesh(padGeo, padMat);
  padMesh.visible = false;
  scene.add(padMesh);

  // ---------------------------------------------------------------------------
  // CUBE MANAGEMENT & VISUAL SYNC
  // ---------------------------------------------------------------------------
  function getCubeVisualColor(cube) {
    if (state.colorByLayer) {
      return LAYER_COLORS[Math.max(0, Math.round(cube.y)) % LAYER_COLORS.length];
    }
    return cube.color || state.activeColor;
  }

  function createCubeMesh(cube) {
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(getCubeVisualColor(cube)),
      roughness: 0.35,
      metalness: 0.05,
    });
    const mesh = new THREE.Mesh(boxGeo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.cubeId = cube.id;

    const edges = new THREE.LineSegments(edgesGeo, edgeMatDefault.clone());
    mesh.add(edges);
    mesh.userData.edges = edges;

    mesh.position.set(cube.x, cube.y + 0.5, cube.z);
    mesh.scale.setScalar(0.05);
    cubesGroup.add(mesh);
    return mesh;
  }

  function addCube(x, y, z, color = state.activeColor, { pop = true } = {}) {
    // Prevent duplicate exact integer spot
    const rx = Math.round(x);
    const ry = Math.max(0, Math.round(y));
    const rz = Math.round(z);
    const existing = state.cubes.find((c) => Math.round(c.x) === rx && Math.round(c.y) === ry && Math.round(c.z) === rz);
    if (existing) return existing;

    const cube = {
      id: nextCubeId++,
      x: rx,
      y: ry,
      z: rz,
      color,
      popScale: pop ? 0.25 : 1,
      mesh: null,
    };
    cube.mesh = createCubeMesh(cube);
    if (!pop) cube.mesh.scale.setScalar(1);
    state.cubes.push(cube);
    return cube;
  }

  function removeCubeById(id) {
    const idx = state.cubes.findIndex((c) => c.id === id);
    if (idx < 0) return;
    const [cube] = state.cubes.splice(idx, 1);
    cubesGroup.remove(cube.mesh);
    cube.mesh.material.dispose();
  }

  function loadCubeList(list) {
    // Clear current
    for (const c of state.cubes) {
      cubesGroup.remove(c.mesh);
      c.mesh.material.dispose();
    }
    state.cubes = [];
    state.hiddenLayers.clear();
    state.highlightLayer = -1;
    state.layerExplode = 0;
    state.cubeExplode = 0;

    const rngL = container.querySelector('#rng-layer-explode');
    const rngC = container.querySelector('#rng-cube-explode');
    if (rngL) rngL.value = '0';
    if (rngC) rngC.value = '0';
    const valL = container.querySelector('#val-layer-explode');
    const valC = container.querySelector('#val-cube-explode');
    if (valL) valL.textContent = '0%';
    if (valC) valC.textContent = '0%';

    for (const item of list) {
      addCube(item.x, item.y, item.z, item.color || state.activeColor, { pop: true });
    }
    recenterCameraOnCubes();
    refreshUIStats();
  }

  function recenterCameraOnCubes() {
    if (!state.cubes.length) {
      controls.target.set(0, 0.8, 0);
      return;
    }
    let sx = 0, sy = 0, sz = 0;
    for (const c of state.cubes) {
      sx += c.x;
      sy += c.y + 0.5;
      sz += c.z;
    }
    const n = state.cubes.length;
    controls.target.set(sx / n, sy / n, sz / n);
  }

  function computeCentroid() {
    if (!state.cubes.length) return { x: 0, y: 0.5, z: 0 };
    let sx = 0, sy = 0, sz = 0;
    for (const c of state.cubes) {
      sx += c.x;
      sy += c.y;
      sz += c.z;
    }
    const n = state.cubes.length;
    return { x: sx / n, y: sy / n, z: sz / n };
  }

  function updateCubeColorsAndVisibility() {
    for (const c of state.cubes) {
      const layerIdx = Math.round(c.y);
      const isHidden = state.hiddenLayers.has(layerIdx);
      c.mesh.visible = !isHidden;

      const baseHex = getCubeVisualColor(c);
      c.mesh.material.color.set(baseHex);

      if (state.highlightLayer >= 0) {
        if (layerIdx === state.highlightLayer) {
          c.mesh.material.opacity = 1;
          c.mesh.material.transparent = false;
          c.mesh.material.emissive.setHex(0x222233);
        } else {
          c.mesh.material.opacity = 0.22;
          c.mesh.material.transparent = true;
          c.mesh.material.emissive.setHex(0x000000);
        }
      } else {
        c.mesh.material.opacity = 1;
        c.mesh.material.transparent = false;
        c.mesh.material.emissive.setHex(0x000000);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // SUPPORT & OVERLAP PHYSICS ENGINE
  // ---------------------------------------------------------------------------
  /**
   * Computes support information for a unit cube placed horizontally at (cx, cz)
   * resting on top of lower cubes (excluding ignoreId).
   * Returns:
   *  - layerY: integer layer index where this cube's bottom rests (0 = floor, >=1 = on top of layerY-1)
   *  - contactRatio: 0..1 fraction of unit base area supported (1.0 on floor)
   *  - supportCenter: { x, z } weighted center of supporting contact
   *  - bestSnapTarget: { x, y, z } nearest cube cell for magnetic snap
   */
  function evaluateSupportAt(cx, cz, ignoreId = -1) {
    const others = state.cubes.filter((c) => c.id !== ignoreId);

    // Find all cubes whose horizontal footprint overlaps [cx-0.5, cx+0.5] x [cz-0.5, cz+0.5]
    let maxSupportTopY = 0;
    const overlapping = [];
    for (const c of others) {
      const ox = Math.max(0, 1 - Math.abs(cx - c.x));
      const oz = Math.max(0, 1 - Math.abs(cz - c.z));
      const area = ox * oz;
      if (area > 0.001) {
        const topY = c.y + 1;
        overlapping.push({ cube: c, ox, oz, area, topY });
        if (topY > maxSupportTopY) maxSupportTopY = topY;
      }
    }

    if (maxSupportTopY === 0) {
      return {
        layerY: 0,
        contactRatio: 1.0,
        supportCenter: { x: cx, z: cz },
        bestSnapTarget: { x: Math.round(cx), y: 0, z: Math.round(cz) },
      };
    }

    // Sum overlap area with cubes at layer maxSupportTopY - 1
    let totalArea = 0;
    let wX = 0;
    let wZ = 0;
    let bestItem = null;
    for (const item of overlapping) {
      if (item.topY === maxSupportTopY) {
        totalArea += item.area;
        wX += item.cube.x * item.area;
        wZ += item.cube.z * item.area;
        if (!bestItem || item.area > bestItem.area) bestItem = item;
      }
    }

    const contactRatio = Math.min(1, totalArea);
    const supportCenter = totalArea > 0 ? { x: wX / totalArea, z: wZ / totalArea } : { x: cx, z: cz };

    return {
      layerY: maxSupportTopY,
      contactRatio,
      supportCenter,
      bestSnapTarget: bestItem
        ? { x: bestItem.cube.x, y: maxSupportTopY, z: bestItem.cube.z }
        : { x: Math.round(cx), y: maxSupportTopY, z: Math.round(cz) },
    };
  }

  function spawnFallingCube(startX, startY, startZ, color, tipDirX = 0.5, tipDirZ = 0.2) {
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(color),
      roughness: 0.35,
      metalness: 0.05,
    });
    const mesh = new THREE.Mesh(boxGeo, mat);
    mesh.castShadow = true;
    mesh.add(new THREE.LineSegments(edgesGeo, edgeMatDefault.clone()));
    mesh.position.set(startX, startY + 0.5, startZ);
    fallingGroup.add(mesh);

    const len = Math.hypot(tipDirX, tipDirZ) || 1;
    const nx = tipDirX / len;
    const nz = tipDirZ / len;

    state.fallingCubes.push({
      mesh,
      vx: nx * 1.65,
      vy: 0.5,
      vz: nz * 1.65,
      rx: nz * 4.5,
      ry: (Math.random() - 0.5) * 2.0,
      rz: -nx * 4.5,
      bounces: 0,
      life: 0,
    });
    soundEngine.playFall();
  }

  // ---------------------------------------------------------------------------
  // POINTER / RAYCAST INTERACTION (BUILD, ERASE, DRAG+SNAP+DROP)
  // ---------------------------------------------------------------------------
  const raycaster = new THREE.Raycaster();
  const pointerNDC = new THREE.Vector2();
  const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const intersectPt = new THREE.Vector3();

  let hoveredBuildTarget = null;
  let hoveredEraseCubeId = null;
  let dragState = null; // { cube, currentX, currentY, currentZ, supportInfo, snapped }

  function updatePointerNDC(ev) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointerNDC.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNDC.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
  }

  function showStabilityHUD(visible, contactRatio = 1, snapped = false) {
    const hud = container.querySelector('#hud-stability');
    const txt = container.querySelector('#hud-stability-text');
    const fill = container.querySelector('#hud-stability-fill');
    if (!hud) return;
    if (!visible) {
      hud.classList.add('hidden');
      return;
    }
    hud.classList.remove('hidden');
    const pct = Math.round(contactRatio * 100);
    fill.style.width = `${pct}%`;

    if (contactRatio >= 0.5) {
      hud.classList.remove('is-unstable');
      hud.classList.add('is-stable');
      txt.textContent = snapped
        ? `🧲 Đã hít dính lên khối dưới (Tiếp xúc ${pct}%)`
        : `✅ Đủ điểm tựa: ${pct}% (≥ 50%) — Đặt chắc chắn`;
    } else {
      hud.classList.remove('is-stable');
      hud.classList.add('is-unstable');
      txt.textContent = `⚠️ Tiếp xúc chỉ ${pct}% (< 50%) — Thả ra sẽ bị rớt!`;
    }
  }

  function getBuildTargetFromPointer() {
    raycaster.setFromCamera(pointerNDC, camera);
    const meshes = state.cubes.filter((c) => c.mesh.visible).map((c) => c.mesh);
    const hits = raycaster.intersectObjects(meshes, false);
    if (hits.length > 0) {
      const hit = hits[0];
      const cube = state.cubes.find((c) => c.id === hit.object.userData.cubeId);
      if (cube && hit.face) {
        const n = hit.face.normal;
        const tx = Math.round(cube.x + n.x);
        const ty = Math.max(0, Math.round(cube.y + n.y));
        const tz = Math.round(cube.z + n.z);
        return { x: tx, y: ty, z: tz, onTopOf: n.y > 0.5 ? cube : null };
      }
    }
    // Else hit floor
    const floorHits = raycaster.intersectObject(floorMesh, false);
    if (floorHits.length > 0) {
      const pt = floorHits[0].point;
      const tx = Math.max(-5, Math.min(5, Math.round(pt.x)));
      const tz = Math.max(-5, Math.min(5, Math.round(pt.z)));
      return { x: tx, y: 0, z: tz, onTopOf: null };
    }
    return null;
  }

  function onPointerMove(ev) {
    updatePointerNDC(ev);

    // 1. Active Dragging of a Cube
    if (dragState) {
      raycaster.setFromCamera(pointerNDC, camera);
      if (raycaster.ray.intersectPlane(dragPlane, intersectPt)) {
        const rawX = Math.max(-4.8, Math.min(4.8, intersectPt.x - dragState.grabOffsetX));
        const rawZ = Math.max(-4.8, Math.min(4.8, intersectPt.z - dragState.grabOffsetZ));

        const sup = evaluateSupportAt(rawX, rawZ, dragState.cube.id);
        dragState.supportInfo = sup;

        const useSnap = state.magneticSnap && !ev.altKey;
        // Snap when on floor (layerY===0) OR when overlap >= 50% and magnetic snap is ON
        if (sup.layerY === 0) {
          dragState.snapped = true;
          dragState.currentX = useSnap ? Math.round(rawX) : rawX;
          dragState.currentY = 0;
          dragState.currentZ = useSnap ? Math.round(rawZ) : rawZ;
          ghostMesh.visible = true;
          ghostMesh.position.set(Math.round(rawX), 0.5, Math.round(rawZ));
          ghostMat.color.setHex(0x10b981);
          padMesh.visible = false;
          showStabilityHUD(true, 1, useSnap);
        } else if (sup.contactRatio >= 0.5 && useSnap) {
          // Magnetic snap smoothly locks onto the cube below!
          dragState.snapped = true;
          dragState.currentX = sup.bestSnapTarget.x;
          dragState.currentY = sup.bestSnapTarget.y;
          dragState.currentZ = sup.bestSnapTarget.z;
          ghostMesh.visible = true;
          ghostMesh.position.set(dragState.currentX, dragState.currentY + 0.5, dragState.currentZ);
          ghostMat.color.setHex(0x10b981);

          padMesh.visible = true;
          padMesh.position.set(sup.bestSnapTarget.x, sup.layerY + 0.01, sup.bestSnapTarget.z);
          padMat.color.setHex(0x10b981);
          showStabilityHUD(true, 1, true);
        } else {
          // Free overhang / sliding across edge!
          dragState.snapped = false;
          dragState.currentX = rawX;
          dragState.currentY = sup.layerY;
          dragState.currentZ = rawZ;

          ghostMesh.visible = true;
          ghostMesh.position.set(rawX, sup.layerY + 0.5, rawZ);
          const isStable = sup.contactRatio >= 0.5;
          ghostMat.color.setHex(isStable ? 0x0ea5e9 : 0xf43f5e);

          padMesh.visible = true;
          padMesh.position.set(sup.bestSnapTarget.x, sup.layerY + 0.01, sup.bestSnapTarget.z);
          padMat.color.setHex(isStable ? 0x10b981 : 0xf43f5e);

          showStabilityHUD(true, sup.contactRatio, false);
        }

        // Visually update dragged cube position & tilt warning if < 50%
        const m = dragState.cube.mesh;
        m.position.set(dragState.currentX, dragState.currentY + 0.5, dragState.currentZ);
        if (!dragState.snapped && sup.layerY > 0 && sup.contactRatio < 0.5) {
          const dx = dragState.currentX - sup.supportCenter.x;
          const dz = dragState.currentZ - sup.supportCenter.z;
          m.rotation.z = -dx * 0.22;
          m.rotation.x = dz * 0.22;
        } else {
          m.rotation.set(0, 0, 0);
        }
      }
      return;
    }

    // 2. Hover Previews
    hoveredBuildTarget = null;
    hoveredEraseCubeId = null;
    ghostMesh.visible = false;
    padMesh.visible = false;

    if (state.toolMode === 'build') {
      const target = getBuildTargetFromPointer();
      if (target) {
        hoveredBuildTarget = target;
        ghostMesh.visible = true;
        ghostMesh.position.set(target.x, target.y + 0.5, target.z);
        ghostMat.color.setHex(target.onTopOf ? 0x10b981 : 0x0ea5e9);
        if (target.onTopOf) {
          padMesh.visible = true;
          padMesh.position.set(target.x, target.y + 0.01, target.z);
          padMat.color.setHex(0x10b981);
        }
      }
    } else if (state.toolMode === 'erase') {
      raycaster.setFromCamera(pointerNDC, camera);
      const meshes = state.cubes.filter((c) => c.mesh.visible).map((c) => c.mesh);
      const hits = raycaster.intersectObjects(meshes, false);
      if (hits.length > 0) {
        const hitMesh = hits[0].object;
        hoveredEraseCubeId = hitMesh.userData.cubeId;
        ghostMesh.visible = true;
        ghostMesh.position.copy(hitMesh.position);
        ghostMat.color.setHex(0xf43f5e);
      }
    }
  }

  function onPointerDown(ev) {
    if (ev.button !== 0) return;
    updatePointerNDC(ev);

    if (state.toolMode === 'build') {
      const target = getBuildTargetFromPointer();
      if (target) {
        addCube(target.x, target.y, target.z, state.activeColor, { pop: true });
        soundEngine.playSnap();
        refreshUIStats();
      }
      return;
    }

    if (state.toolMode === 'erase') {
      raycaster.setFromCamera(pointerNDC, camera);
      const meshes = state.cubes.filter((c) => c.mesh.visible).map((c) => c.mesh);
      const hits = raycaster.intersectObjects(meshes, false);
      if (hits.length > 0) {
        const id = hits[0].object.userData.cubeId;
        removeCubeById(id);
        soundEngine.playPop();
        ghostMesh.visible = false;
        refreshUIStats();
      }
      return;
    }

    if (state.toolMode === 'drag') {
      raycaster.setFromCamera(pointerNDC, camera);
      const meshes = state.cubes.filter((c) => c.mesh.visible).map((c) => c.mesh);
      const hits = raycaster.intersectObjects(meshes, false);
      if (hits.length > 0) {
        const hitCube = state.cubes.find((c) => c.id === hits[0].object.userData.cubeId);
        if (!hitCube) return;
        controls.enabled = false;

        // Drag along horizontal plane at the cube's current height
        const planeY = hitCube.mesh.position.y;
        dragPlane.set(new THREE.Vector3(0, 1, 0), -planeY);
        raycaster.ray.intersectPlane(dragPlane, intersectPt);

        dragState = {
          cube: hitCube,
          grabOffsetX: intersectPt.x - hitCube.x,
          grabOffsetZ: intersectPt.z - hitCube.z,
          currentX: hitCube.x,
          currentY: hitCube.y,
          currentZ: hitCube.z,
          supportInfo: evaluateSupportAt(hitCube.x, hitCube.z, hitCube.id),
          snapped: true,
        };
        hitCube.mesh.material.emissive.setHex(0x2a2a44);
        showStabilityHUD(true, 1, true);
      }
    }
  }

  function onPointerUp() {
    if (!dragState) return;
    controls.enabled = true;
    ghostMesh.visible = false;
    padMesh.visible = false;
    showStabilityHUD(false);

    const { cube, currentX, currentY, currentZ, supportInfo } = dragState;
    cube.mesh.material.emissive.setHex(0x000000);
    cube.mesh.rotation.set(0, 0, 0);

    // Check stability!
    if (supportInfo.layerY > 0 && supportInfo.contactRatio < 0.5) {
      // Contact area is LESS than 50% (overhang > contact) -> Tip & Fall!
      const pct = Math.round(supportInfo.contactRatio * 100);
      const tipX = currentX - supportInfo.supportCenter.x;
      const tipZ = currentZ - supportInfo.supportCenter.z;
      const visualColor = getCubeVisualColor(cube);

      removeCubeById(cube.id);
      spawnFallingCube(currentX, currentY, currentZ, visualColor, tipX, tipZ);
      showToast(`Tiếp xúc chỉ ${pct}% (< 50%) — Khối không đủ điểm tựa nên bị rớt xuống!`, 'warn');
    } else {
      // Stable placement: snap to supporting integer grid if near, or round to grid
      const finalX = supportInfo.layerY > 0 ? supportInfo.bestSnapTarget.x : Math.round(currentX);
      const finalY = supportInfo.layerY;
      const finalZ = supportInfo.layerY > 0 ? supportInfo.bestSnapTarget.z : Math.round(currentZ);

      // Avoid colliding with another cube in the exact target slot
      const occupied = state.cubes.find(
        (c) => c.id !== cube.id && Math.round(c.x) === finalX && Math.round(c.y) === finalY && Math.round(c.z) === finalZ
      );
      if (!occupied) {
        cube.x = finalX;
        cube.y = finalY;
        cube.z = finalZ;
        cube.popScale = 0.85;
        soundEngine.playSnap();
      } else {
        // Stack on top of occupied if possible
        cube.x = finalX;
        cube.y = finalY + 1;
        cube.z = finalZ;
        cube.popScale = 0.85;
        soundEngine.playSnap();
      }
    }

    dragState = null;
    refreshUIStats();
  }

  renderer.domElement.addEventListener('pointermove', onPointerMove);
  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);

  // ---------------------------------------------------------------------------
  // DEMO OVERHANG DROP (1-CLICK DEMONSTRATION OF <50% RULE)
  // ---------------------------------------------------------------------------
  function runOverhangDropDemo() {
    if (!state.cubes.length) {
      addCube(0, 0, 0);
    }
    // Find a top cube to overhang from
    const topCube = [...state.cubes].sort((a, b) => b.y - a.y)[0];
    const offsetX = topCube.x + 0.68; // only 32% overlap!
    const startY = topCube.y + 1.8;
    const color = LAYER_COLORS[(topCube.y + 1) % LAYER_COLORS.length];

    // Briefly animate drop onto the 32% edge and tip off
    const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: 0.35 });
    const mesh = new THREE.Mesh(boxGeo, mat);
    mesh.castShadow = true;
    mesh.add(new THREE.LineSegments(edgesGeo, edgeMatDefault.clone()));
    mesh.position.set(offsetX, startY + 0.5, topCube.z);
    fallingGroup.add(mesh);

    state.fallingCubes.push({
      mesh,
      vx: 1.35,
      vy: -0.6,
      vz: 0.25,
      rx: 0.8,
      ry: 0.4,
      rz: -4.2,
      bounces: 0,
      life: 0,
    });
    soundEngine.playFall();
    showToast('Thả khối chồng lệch chỉ 32% tiếp xúc (< 50%) → Bị nghiêng và rớt xuống!', 'warn');
  }

  // ---------------------------------------------------------------------------
  // ANIMATION LOOP
  // ---------------------------------------------------------------------------
  let rafId = null;
  let lastTime = performance.now();

  function animate(now) {
    rafId = requestAnimationFrame(animate);
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    controls.autoRotate = state.autoRotate;
    controls.autoRotateSpeed = 2.0;
    controls.update();

    const centroid = computeCentroid();
    const lExp = state.layerExplode;
    const cExp = state.cubeExplode;

    // Update placed cubes smoothly
    for (const c of state.cubes) {
      if (dragState && dragState.cube.id === c.id) continue;

      const targetX = c.x + (c.x - centroid.x) * cExp * 0.65;
      const targetY = c.y + 0.5 + c.y * lExp * 1.15 + (c.y - centroid.y) * cExp * 0.45;
      const targetZ = c.z + (c.z - centroid.z) * cExp * 0.65;

      c.mesh.position.x += (targetX - c.mesh.position.x) * 0.22;
      c.mesh.position.y += (targetY - c.mesh.position.y) * 0.22;
      c.mesh.position.z += (targetZ - c.mesh.position.z) * 0.22;

      if (c.popScale < 1) {
        c.popScale = Math.min(1, c.popScale + dt * 5.2);
        const s = 1 + Math.sin(c.popScale * Math.PI) * 0.09;
        c.mesh.scale.setScalar(c.popScale < 0.99 ? c.popScale * s : 1);
      } else {
        c.mesh.scale.setScalar(1);
      }
    }

    // Update falling physics cubes
    for (let i = state.fallingCubes.length - 1; i >= 0; i--) {
      const f = state.fallingCubes[i];
      f.life += dt;
      f.vy -= 14.5 * dt; // gravity
      f.mesh.position.x += f.vx * dt;
      f.mesh.position.y += f.vy * dt;
      f.mesh.position.z += f.vz * dt;
      f.mesh.rotation.x += f.rx * dt;
      f.mesh.rotation.y += f.ry * dt;
      f.mesh.rotation.z += f.rz * dt;

      if (f.mesh.position.y <= 0.5) {
        f.mesh.position.y = 0.5;
        if (Math.abs(f.vy) > 1.4 && f.bounces < 2) {
          f.vy = -f.vy * 0.36;
          f.vx *= 0.55;
          f.vz *= 0.55;
          f.rx *= 0.45;
          f.rz *= 0.45;
          f.bounces++;
        } else {
          f.vy = 0;
          f.vx *= 0.85;
          f.vz *= 0.85;
          f.rx *= 0.8;
          f.rz *= 0.8;
        }
      }

      if (f.life > 3.0) {
        fallingGroup.remove(f.mesh);
        f.mesh.material.dispose();
        state.fallingCubes.splice(i, 1);
      }
    }

    renderer.render(scene, camera);
  }
  rafId = requestAnimationFrame(animate);

  // Resize observer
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
  // CAMERA PRESET VIEWS
  // ---------------------------------------------------------------------------
  function setCameraView(view) {
    const t = controls.target.clone();
    const dist = 8.8;
    if (view === 'iso') camera.position.set(t.x + 5.8, t.y + 4.8, t.z + 6.2);
    else if (view === 'top') camera.position.set(t.x + 0.01, t.y + dist, t.z + 0.01);
    else if (view === 'front') camera.position.set(t.x, t.y + 0.5, t.z + dist);
    else if (view === 'right') camera.position.set(t.x + dist, t.y + 0.5, t.z);
    else if (view === 'bottom') camera.position.set(t.x + 0.01, t.y - dist * 0.85, t.z + 0.01);
    controls.update();
    soundEngine.playPop();
  }

  // ---------------------------------------------------------------------------
  // LEFT PANEL RENDERING (PRESETS & PASTED IMAGES)
  // ---------------------------------------------------------------------------
  function renderLeftPanel() {
    const body = container.querySelector('#left-panel-body');
    const badge = container.querySelector('#img-count-badge');
    if (badge) badge.textContent = pastedSamples.length;

    if (state.leftTab === 'presets') {
      const allPresets = [
        ...BUILTIN_CUBE_PRESETS,
        ...customPresets.map((p) => ({ ...p, isCustom: true })),
      ];
      body.innerHTML = `<div class="preset-list" id="cube-preset-list"></div>`;
      const listEl = body.querySelector('#cube-preset-list');

      for (const p of allPresets) {
        const card = document.createElement('div');
        card.className = `preset-item ${state.activePresetId === p.id ? 'is-active' : ''}`;
        card.innerHTML = `
          <div class="preset-thumb">${renderCubePresetSVG(p.cubes)}</div>
          <div class="preset-info">
            <div class="preset-name">${p.name}</div>
            <div class="preset-desc">
              <span class="tag-level">${p.level || 'Tự lưu'}</span>
              <span class="tag-count">${p.cubes.length} khối</span>
            </div>
          </div>
          ${p.isCustom ? `<button class="pasted-card-del" title="Xóa mẫu đã lưu">✕</button>` : ''}
        `;
        card.addEventListener('click', (e) => {
          if (e.target.closest('.pasted-card-del')) {
            const idx = customPresets.findIndex((x) => x.id === p.id);
            if (idx >= 0) {
              customPresets.splice(idx, 1);
              saveCustomPresets(customPresets);
              renderLeftPanel();
            }
            return;
          }
          state.activePresetId = p.id;
          loadCubeList(p.cubes);
          soundEngine.playPop();
          renderLeftPanel();
        });
        listEl.appendChild(card);
      }
    } else {
      body.innerHTML = `
        <div class="paste-zone" id="paste-dropzone">
          <div class="paste-zone-title">📋 Dán ảnh hình mẫu (Ctrl + V)</div>
          <div class="paste-zone-sub">Nhấn Ctrl+V, kéo thả file ảnh, hoặc bấm nút bên dưới để thêm mẫu đề bài</div>
          <div style="display:flex; gap:6px; justify-content:center; margin-top:9px;">
            <button class="btn btn-xs btn-primary" id="btn-clipboard-paste">Dán từ Clipboard</button>
            <button class="btn btn-xs btn-outline" id="btn-pick-image">Chọn ảnh...</button>
          </div>
          <input type="file" id="file-image-input" accept="image/*" class="hidden" />
        </div>

        <div class="pasted-gallery" id="pasted-gallery"></div>
        ${
          pastedSamples.length === 0
            ? `<p style="font-size:0.78rem; color:var(--ink-muted); text-align:center; margin-top:14px;">
                Chưa có ảnh mẫu nào. Thầy/cô có thể chụp màn hình đề toán (Win+Shift+S) rồi nhấn <strong>Ctrl+V</strong> ngay tại đây!
              </p>`
            : ''
        }
      `;

      const dz = body.querySelector('#paste-dropzone');
      const fileInput = body.querySelector('#file-image-input');

      body.querySelector('#btn-pick-image').addEventListener('click', (e) => {
        e.stopPropagation();
        fileInput.click();
      });

      fileInput.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (file) handleImageFile(file);
      });

      body.querySelector('#btn-clipboard-paste').addEventListener('click', async (e) => {
        e.stopPropagation();
        try {
          const items = await navigator.clipboard.read();
          for (const item of items) {
            const imgType = item.types.find((t) => t.startsWith('image/'));
            if (imgType) {
              const blob = await item.getType(imgType);
              handleImageFile(blob);
              return;
            }
          }
          showToast('Clipboard chưa có ảnh! Hãy copy ảnh trước hoặc dùng Ctrl+V.', 'warn');
        } catch {
          showToast('Hãy nhấn trực tiếp tổ hợp phím Ctrl + V để dán ảnh!', 'info');
        }
      });

      dz.addEventListener('dragover', (e) => {
        e.preventDefault();
        dz.classList.add('is-dragover');
      });
      dz.addEventListener('dragleave', () => dz.classList.remove('is-dragover'));
      dz.addEventListener('drop', (e) => {
        e.preventDefault();
        dz.classList.remove('is-dragover');
        const file = e.dataTransfer?.files?.[0];
        if (file && file.type.startsWith('image/')) handleImageFile(file);
      });

      const gallery = body.querySelector('#pasted-gallery');
      for (const item of pastedSamples) {
        const card = document.createElement('div');
        card.className = `pasted-card ${state.pinnedImageId === item.id && state.refVisible ? 'is-pinned' : ''}`;
        card.innerHTML = `
          <img src="${item.dataUrl}" alt="${item.title}" />
          <div class="pasted-card-info">
            <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${item.title}</span>
            <button class="pasted-card-del" title="Xóa ảnh mẫu">✕</button>
          </div>
        `;
        card.addEventListener('click', (e) => {
          if (e.target.closest('.pasted-card-del')) {
            const idx = pastedSamples.findIndex((x) => x.id === item.id);
            if (idx >= 0) {
              pastedSamples.splice(idx, 1);
              savePastedSamples(pastedSamples);
              if (state.pinnedImageId === item.id) {
                state.pinnedImageId = pastedSamples[0]?.id || null;
                state.refVisible = Boolean(state.pinnedImageId);
              }
              updateRefOverlay();
              renderLeftPanel();
            }
            return;
          }
          state.pinnedImageId = item.id;
          state.refVisible = true;
          updateRefOverlay();
          renderLeftPanel();
        });
        gallery.appendChild(card);
      }
    }
  }

  function handleImageFile(blob) {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        // Resize cleanly to keep localStorage fast
        const maxDim = 760;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          const scale = maxDim / Math.max(w, h);
          w = Math.round(w * scale);
          h = Math.round(h * scale);
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/png');

        const newSample = {
          id: `img-${Date.now()}`,
          title: `Hình mẫu #${pastedSamples.length + 1}`,
          dataUrl,
          note: 'Ảnh dán từ giáo viên',
        };
        pastedSamples.unshift(newSample);
        savePastedSamples(pastedSamples);
        state.pinnedImageId = newSample.id;
        state.refVisible = true;
        state.leftTab = 'images';
        soundEngine.playSuccess();
        showToast('Đã thêm hình mẫu từ ảnh và ghim lên màn hình 3D!', 'success');
        updateRefOverlay();
        renderLeftPanel();
        updateLeftTabButtons();
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(blob);
  }

  function updateRefOverlay() {
    const card = container.querySelector('#ref-overlay-card');
    if (!card) return;
    const item = pastedSamples.find((x) => x.id === state.pinnedImageId);
    if (!item || !state.refVisible) {
      card.classList.add('hidden');
      return;
    }
    card.classList.remove('hidden');
    card.classList.toggle('is-large', state.refLarge);
    container.querySelector('#ref-overlay-title').textContent = `🖼️ ${item.title}`;
    container.querySelector('#ref-overlay-img').src = item.dataUrl;
    container.querySelector('#ref-overlay-note').textContent = item.note || 'Đối chiếu để xếp khối 3D';
  }

  // Global Ctrl+V listener while Cube Lab is mounted
  function onWindowPaste(e) {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const blob = item.getAsFile();
        if (blob) {
          e.preventDefault();
          handleImageFile(blob);
          break;
        }
      }
    }
  }
  window.addEventListener('paste', onWindowPaste);

  // ---------------------------------------------------------------------------
  // RIGHT PANEL STATS & LAYER BREAKDOWN
  // ---------------------------------------------------------------------------
  function refreshUIStats() {
    updateCubeColorsAndVisibility();

    const totalEl = container.querySelector('#hud-total-cubes');
    if (totalEl) {
      totalEl.textContent = state.hideAnswer ? '?' : state.cubes.length;
    }

    const listEl = container.querySelector('#layer-breakdown-list');
    if (!listEl) return;

    const layersMap = new Map();
    for (const c of state.cubes) {
      const ly = Math.round(c.y);
      layersMap.set(ly, (layersMap.get(ly) || 0) + 1);
    }
    const sortedLayers = [...layersMap.keys()].sort((a, b) => b - a); // top layer first

    if (sortedLayers.length === 0) {
      listEl.innerHTML = `<div style="font-size:0.8rem; color:var(--ink-muted);">Chưa có khối lập phương nào.</div>`;
      return;
    }

    listEl.innerHTML = '';
    for (const ly of sortedLayers) {
      const count = layersMap.get(ly);
      const isHidden = state.hiddenLayers.has(ly);
      const row = document.createElement('div');
      row.className = `layer-row ${isHidden ? 'is-dimmed' : ''}`;
      const swatchColor = LAYER_COLORS[ly % LAYER_COLORS.length];
      row.innerHTML = `
        <span class="layer-swatch" style="background:${swatchColor}"></span>
        <span class="layer-name">Tầng ${ly + 1}</span>
        <span class="layer-count">${state.hideAnswer ? '?' : `${count} khối`}</span>
        <button class="btn btn-xs btn-ghost" data-hl-layer="${ly}" title="Làm nổi bật riêng tầng này">🔦</button>
        <button class="btn btn-xs btn-ghost" data-toggle-layer="${ly}" title="Ẩn / Hiện tầng này">${isHidden ? '🙈' : '👁️'}</button>
      `;
      row.querySelector(`[data-toggle-layer]`).addEventListener('click', () => {
        if (state.hiddenLayers.has(ly)) state.hiddenLayers.delete(ly);
        else state.hiddenLayers.add(ly);
        refreshUIStats();
      });
      row.querySelector(`[data-hl-layer]`).addEventListener('click', () => {
        state.highlightLayer = state.highlightLayer === ly ? -1 : ly;
        updateCubeColorsAndVisibility();
      });
      listEl.appendChild(row);
    }
  }

  function updateLeftTabButtons() {
    const t1 = container.querySelector('#tab-left-presets');
    const t2 = container.querySelector('#tab-left-images');
    t1.className = `btn btn-sm ${state.leftTab === 'presets' ? 'btn-primary' : 'btn-ghost'}`;
    t2.className = `btn btn-sm ${state.leftTab === 'images' ? 'btn-primary' : 'btn-ghost'}`;
  }

  // ---------------------------------------------------------------------------
  // EVENT BINDINGS
  // ---------------------------------------------------------------------------
  container.querySelector('#tab-left-presets').addEventListener('click', () => {
    state.leftTab = 'presets';
    updateLeftTabButtons();
    renderLeftPanel();
  });
  container.querySelector('#tab-left-images').addEventListener('click', () => {
    state.leftTab = 'images';
    updateLeftTabButtons();
    renderLeftPanel();
  });

  // Mode buttons
  container.querySelectorAll('[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.toolMode = btn.dataset.mode;
      container.querySelectorAll('[data-mode]').forEach((b) => {
        b.className = `btn btn-xs ${b.dataset.mode === state.toolMode ? 'btn-primary' : 'btn-outline'}`;
      });
      canvasWrap.className = `cube-canvas-container mode-${state.toolMode}`;
      ghostMesh.visible = false;
      padMesh.visible = false;
      soundEngine.playPop();
    });
  });

  // Camera buttons
  container.querySelectorAll('[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => setCameraView(btn.dataset.view));
  });

  container.querySelector('#btn-autorotate').addEventListener('click', (e) => {
    state.autoRotate = !state.autoRotate;
    e.currentTarget.classList.toggle('is-active', state.autoRotate);
  });

  container.querySelector('#btn-hud-hide').addEventListener('click', (e) => {
    state.hideAnswer = !state.hideAnswer;
    e.currentTarget.innerHTML = state.hideAnswer ? '👁️ Hiện' : '🙈 Ẩn';
    e.currentTarget.className = `btn btn-xs ${state.hideAnswer ? 'btn-amber-soft' : 'btn-ghost'}`;
    refreshUIStats();
  });

  container.querySelector('#btn-demo-overhang').addEventListener('click', runOverhangDropDemo);

  container.querySelector('#btn-clear-cubes').addEventListener('click', () => {
    loadCubeList([]);
    state.activePresetId = null;
    renderLeftPanel();
    soundEngine.playPop();
  });

  container.querySelector('#btn-save-preset').addEventListener('click', () => {
    if (state.cubes.length === 0) {
      showToast('Chưa có khối nào để lưu!', 'warn');
      return;
    }
    const name = window.prompt('Đặt tên cho hình mẫu này:', `Hình tự tạo (${state.cubes.length} khối)`);
    if (!name) return;
    const saved = {
      id: `custom-${Date.now()}`,
      name: name.trim(),
      level: 'Tự tạo',
      cubes: state.cubes.map((c) => ({ x: c.x, y: c.y, z: c.z, color: c.color })),
    };
    customPresets.unshift(saved);
    saveCustomPresets(customPresets);
    state.activePresetId = saved.id;
    state.leftTab = 'presets';
    updateLeftTabButtons();
    renderLeftPanel();
    soundEngine.playSuccess();
    showToast(`Đã lưu "${saved.name}" vào danh sách hình sẵn!`, 'success');
  });

  // Explode Sliders
  container.querySelector('#rng-layer-explode').addEventListener('input', (e) => {
    const val = Number(e.target.value);
    state.layerExplode = val / 100;
    container.querySelector('#val-layer-explode').textContent = `${val}%`;
  });

  container.querySelector('#rng-cube-explode').addEventListener('input', (e) => {
    const val = Number(e.target.value);
    state.cubeExplode = val / 100;
    container.querySelector('#val-cube-explode').textContent = `${val}%`;
  });

  container.querySelector('#btn-explode-layers-toggle').addEventListener('click', () => {
    const target = state.layerExplode > 0.2 ? 0 : 75;
    state.layerExplode = target / 100;
    container.querySelector('#rng-layer-explode').value = String(target);
    container.querySelector('#val-layer-explode').textContent = `${target}%`;
    soundEngine.playPop();
  });

  container.querySelector('#btn-assemble-all').addEventListener('click', () => {
    state.layerExplode = 0;
    state.cubeExplode = 0;
    state.highlightLayer = -1;
    state.hiddenLayers.clear();
    container.querySelector('#rng-layer-explode').value = '0';
    container.querySelector('#rng-cube-explode').value = '0';
    container.querySelector('#val-layer-explode').textContent = '0%';
    container.querySelector('#val-cube-explode').textContent = '0%';
    soundEngine.playSnap();
    refreshUIStats();
  });

  container.querySelector('#chk-mag-snap').addEventListener('change', (e) => {
    state.magneticSnap = e.target.checked;
  });

  container.querySelector('#chk-color-layer').addEventListener('change', (e) => {
    state.colorByLayer = e.target.checked;
    container.querySelector('#custom-color-picker').classList.toggle('hidden', state.colorByLayer);
    updateCubeColorsAndVisibility();
  });

  // Render color swatches
  const swatchesWrap = container.querySelector('#color-swatches');
  for (const col of CUBE_COLORS) {
    const sw = document.createElement('button');
    sw.className = `color-swatch ${state.activeColor === col.hex ? 'is-active' : ''}`;
    sw.style.background = col.hex;
    sw.title = col.name;
    sw.addEventListener('click', () => {
      state.activeColor = col.hex;
      swatchesWrap.querySelectorAll('.color-swatch').forEach((s) => s.classList.remove('is-active'));
      sw.classList.add('is-active');
    });
    swatchesWrap.appendChild(sw);
  }

  // Layer-by-layer animated counting
  container.querySelector('#btn-animate-layers').addEventListener('click', () => {
    if (state.countAnimTimer) {
      clearInterval(state.countAnimTimer);
      state.countAnimTimer = null;
      state.highlightLayer = -1;
      updateCubeColorsAndVisibility();
      return;
    }
    const layers = [...new Set(state.cubes.map((c) => Math.round(c.y)))].sort((a, b) => a - b);
    if (!layers.length) return;
    let idx = 0;
    const step = () => {
      if (idx >= layers.length) {
        clearInterval(state.countAnimTimer);
        state.countAnimTimer = null;
        state.highlightLayer = -1;
        updateCubeColorsAndVisibility();
        soundEngine.playSuccess();
        return;
      }
      state.highlightLayer = layers[idx];
      updateCubeColorsAndVisibility();
      soundEngine.playStep();
      const cnt = state.cubes.filter((c) => Math.round(c.y) === layers[idx]).length;
      showToast(`Tầng ${layers[idx] + 1}: ${state.hideAnswer ? '?' : cnt} khối`, 'info');
      idx++;
    };
    step();
    state.countAnimTimer = setInterval(step, 1200);
  });

  // Reference overlay controls
  container.querySelector('#btn-ref-resize').addEventListener('click', () => {
    state.refLarge = !state.refLarge;
    updateRefOverlay();
  });
  container.querySelector('#btn-ref-close').addEventListener('click', () => {
    state.refVisible = false;
    updateRefOverlay();
    renderLeftPanel();
  });

  // ---------------------------------------------------------------------------
  // INITIALIZE SCENE
  // ---------------------------------------------------------------------------
  loadCubeList(initialPreset.cubes);
  renderLeftPanel();
  updateRefOverlay();

  return {
    destroy() {
      if (rafId) cancelAnimationFrame(rafId);
      if (state.countAnimTimer) clearInterval(state.countAnimTimer);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('paste', onWindowPaste);
      controls.dispose();
      renderer.dispose();
    },
  };
}
