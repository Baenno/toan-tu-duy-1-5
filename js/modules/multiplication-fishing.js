import { soundEngine } from '../utils/audio.js';

const MULTIPLIERS = [2, 3, 4, 5, 6, 7, 8, 9, 10];

// 9 Boats arranged cleanly in 3 staggered rows on the water surface
const BOAT_SLOTS = [
  { x: 118, y: 92 },
  { x: 320, y: 98 },
  { x: 528, y: 90 },
  { x: 734, y: 96 },
  { x: 175, y: 188 },
  { x: 424, y: 196 },
  { x: 646, y: 186 },
  { x: 258, y: 274 },
  { x: 592, y: 272 },
];

const WATER_TOP_Y = 332;
const POND_W = 860;
const POND_H = 560;

// Natural tropical fish palettes (bodyTop, bodyBottom, belly, fin, stripe)
const FISH_PALETTES = [
  { top: '#FB923C', bot: '#EA580C', belly: '#FFEDD5', fin: '#FDBA74', stripe: '#FFF7ED' }, // Clown orange
  { top: '#38BDF8', bot: '#0284C7', belly: '#E0F2FE', fin: '#FBBF24', stripe: '#BAE6FD' }, // Ocean blue-gold
  { top: '#2DD4BF', bot: '#0F766E', belly: '#CCFBF1', fin: '#5EEAD4', stripe: '#99F6E4' }, // Coral teal
  { top: '#FBBF24', bot: '#D97706', belly: '#FEF3C7', fin: '#FDE047', stripe: '#FEF9C3' }, // Sunny tang
  { top: '#FB7185', bot: '#E11D48', belly: '#FFE4E6', fin: '#FDA4AF', stripe: '#FFF1F2' }, // Reef rose
  { top: '#A78BFA', bot: '#6D28D9', belly: '#EDE9FE', fin: '#C4B5FD', stripe: '#F5F3FF' }, // Lavender wrasse
  { top: '#34D399', bot: '#059669', belly: '#D1FAE5', fin: '#6EE7B7', stripe: '#ECFDF5' }, // Emerald parrot
  { top: '#60A5FA', bot: '#1D4ED8', belly: '#DBEAFE', fin: '#93C5FD', stripe: '#EFF6FF' }, // Royal tang
  { top: '#F472B6', bot: '#BE185D', belly: '#FCE7F3', fin: '#F9A8D4', stripe: '#FDF2F8' }, // Pink anthias
];

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function mountMultiplicationFishing(container, { moduleType, onSwitchModule, showToast }) {
  const initialTable = Number(String(moduleType || '').replace('mult-', '')) || 3;

  const state = {
    table: Math.min(9, Math.max(2, initialTable)),
    started: false,
    slowSwim: false,
    isFullscreen: false,
    activeBoatId: null,
    caughtIds: new Set(),
    score: 0,
    streak: 0,
    attempts: 0,
    justCaughtId: null,
    // null | { phase: 'cast'|'reel'|'miss', boat, fish, startTime, duration, ... }
    castAnim: null,
    // Short sparkle/fade-out animations when a boat & fish vanish after being caught
    vanishEffects: [], // { boat, fish, startTime, duration }
    splashes: [], // { x, y, startTime, color }
    boats: [],
    fishes: [],
  };

  let rafId = null;
  let lastFrameTime = performance.now();

  function setupRound() {
    state.started = false;
    state.activeBoatId = null;
    state.caughtIds.clear();
    state.score = 0;
    state.streak = 0;
    state.attempts = 0;
    state.justCaughtId = null;
    state.castAnim = null;
    state.vanishEffects = [];
    state.splashes = [];

    const shuffledMults = shuffleArray(MULTIPLIERS);
    state.boats = shuffledMults.map((m, idx) => ({
      id: m,
      mult: m,
      answer: state.table * m,
      x: BOAT_SLOTS[idx].x,
      y: BOAT_SLOTS[idx].y,
      bobPhase: idx * 0.85,
    }));

    const fishMults = shuffleArray(MULTIPLIERS);
    const palettes = shuffleArray(FISH_PALETTES);
    const laneYs = [372, 444, 514];
    const colXs = [155, 430, 705];
    state.fishes = fishMults.map((m, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const laneY = laneYs[row];
      const x = colXs[col] + (row === 1 ? (col === 1 ? 25 : -15) : 0) + (Math.random() - 0.5) * 30;
      const y = laneY + (Math.random() - 0.5) * 10;
      const dir = (row + col) % 2 === 0 ? 1 : -1;
      const speed = 42 + (idx % 3) * 8 + Math.random() * 10;
      return {
        id: m,
        mult: m,
        value: state.table * m,
        palette: palettes[idx % palettes.length],
        laneY,
        x,
        y,
        vx: dir * speed,
        vy: 0,
        baseSpeed: speed,
        dir,
        phase: idx * 1.15,
        caught: false,
        boostUntil: 0,
      };
    });
  }

  function pickRandomUncaughtBoat() {
    const remaining = state.boats.filter((b) => !state.caughtIds.has(b.id));
    if (!remaining.length) {
      state.activeBoatId = null;
      return null;
    }
    const chosen = remaining[Math.floor(Math.random() * remaining.length)];
    state.activeBoatId = chosen.id;
    return chosen;
  }

  function startGame() {
    if (state.caughtIds.size === MULTIPLIERS.length) {
      setupRound();
    }
    state.started = true;
    const chosen = pickRandomUncaughtBoat();
    soundEngine.playStep();
    render();
    if (chosen) {
      showToast(`🎯 Thuyền ${state.table} × ${chosen.mult} đang chờ! Hãy chọn chú cá mang đáp số đúng!`, 'info');
    }
  }

  setupRound();

  function getRodTip(boat) {
    return {
      x: boat.x - 62,
      y: boat.y - 34,
    };
  }

  // ---------------------------------------------------------------------------
  // RENDERING
  // ---------------------------------------------------------------------------
  function render() {
    const total = MULTIPLIERS.length;
    const caughtCount = state.caughtIds.size;
    const allDone = caughtCount === total;
    const activeBoat = state.boats.find((b) => b.id === state.activeBoatId) || null;

    container.innerHTML = `
      <div class="fish-game-shell ${state.isFullscreen ? 'is-fullscreen' : ''}">
        <!-- Toolbar -->
        <div class="fish-toolbar">
          <div class="fish-toolbar-left">
            <span class="fish-title-badge">🎣 Câu Cá Bảng Nhân ${state.table}</span>
            ${
              !state.started
                ? `<button class="btn btn-sm btn-emerald pulse-cta" id="btn-fish-start">🎮 Bắt đầu chơi</button>`
                : `<button class="btn btn-sm btn-primary-soft" id="btn-fish-start" title="Đổi ngẫu nhiên sang thuyền khác">🎲 Đổi thuyền</button>`
            }
            <span class="fish-instruction" id="fish-prompt-text">
              ${
                allDone
                  ? `🏆 Hoàn thành xuất sắc bảng nhân ${state.table}!`
                  : state.started && activeBoat
                    ? `Tìm chú cá có kết quả của <strong style="color:var(--primary); font-size:0.98rem;">${state.table} × ${activeBoat.mult} = ?</strong>`
                    : 'Bấm <strong>Bắt đầu chơi</strong> để hệ thống chọn ngẫu nhiên 1 chiếc thuyền!'
              }
            </span>
          </div>
          <div class="fish-toolbar-right">
            <div class="fish-stat-pill is-score">
              <span>⭐ Điểm:</span>
              <strong id="fish-score-val">${state.score}</strong>
            </div>
            <div class="fish-stat-pill">
              <span>🐟 Đã câu:</span>
              <strong>${caughtCount}/${total}</strong>
            </div>
            <label class="fish-toggle">
              <input type="checkbox" id="chk-slow-swim" ${state.slowSwim ? 'checked' : ''} />
              <span>Cá bơi chậm</span>
            </label>
            <button class="btn btn-xs btn-outline" id="btn-fish-replay">🔄 Chơi lại</button>
            <button class="btn btn-xs ${state.isFullscreen ? 'btn-rose-soft' : 'btn-primary'}" id="btn-fish-fullscreen" title="Phóng to toàn màn hình (nhấn Esc để thoát)">
              ${state.isFullscreen ? '✕ Thoát full' : '⛶ Full màn hình'}
            </button>
          </div>
        </div>

        <!-- Main Game Board -->
        <div class="fish-board">
          <!-- Left Multiplication Table Card -->
          <aside class="mult-card">
            <div class="mult-ribbon">
              <span class="mult-leaf" aria-hidden="true"></span>
              <span>nhân ${state.table}</span>
            </div>
            <div class="mult-sheet">
              ${MULTIPLIERS.map((m) => {
                const isCaught = state.caughtIds.has(m);
                const isJust = state.justCaughtId === m;
                const isActive = state.started && state.activeBoatId === m && !isCaught;
                const ans = state.table * m;
                return `
                  <div class="mult-row ${isCaught ? 'is-solved' : ''} ${isJust ? 'is-flash' : ''} ${isActive ? 'is-target-row' : ''}" data-row-mult="${m}">
                    <span class="mult-expr">${state.table} × ${m} =</span>
                    <span class="mult-ans ${isCaught ? 'is-visible' : ''}">${isCaught ? ans : '?'}</span>
                  </div>
                `;
              }).join('')}
            </div>
            <div class="mult-footer-tip">
              ${
                allDone
                  ? `<div class="mult-complete-box">
                      <div>🏆 Hoàn thành bảng nhân ${state.table}! (${state.score} điểm)</div>
                      <button class="btn btn-xs btn-emerald" id="btn-next-table" style="margin-top:6px; width:100%;">
                        ${state.table < 9 ? `Sang bảng nhân ${state.table + 1} ▶` : '🔄 Chơi lại bảng nhân 9'}
                      </button>
                    </div>`
                  : `<span>Câu trúng cá nào thì thuyền &amp; cá đó biến mất để không gian gọn gàng hơn!</span>`
              }
            </div>
          </aside>

          <!-- Right Interactive Pond SVG -->
          <div class="pond-stage" id="pond-stage">
            <svg id="pond-svg" class="pond-svg" viewBox="0 0 ${POND_W} ${POND_H}" preserveAspectRatio="xMidYMid meet">
              <defs>
                <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#E0F2FE"/>
                  <stop offset="100%" stop-color="#F8FAFC"/>
                </linearGradient>
                <linearGradient id="waterGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#DDF5FF"/>
                  <stop offset="55%" stop-color="#BAE6FD"/>
                  <stop offset="100%" stop-color="#7DD3FC"/>
                </linearGradient>
                <filter id="softShadow" x="-20%" y="-20%" width="140%" height="140%">
                  <feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="#0F172A" flood-opacity="0.16"/>
                </filter>
                <filter id="activeBoatGlow" x="-30%" y="-30%" width="160%" height="160%">
                  <feDropShadow dx="0" dy="0" stdDeviation="8" flood-color="#F59E0B" flood-opacity="0.85"/>
                </filter>
              </defs>

              <!-- Sky & Water -->
              <rect x="0" y="0" width="${POND_W}" height="334" fill="url(#skyGrad)"/>
              <path d="M 0 332 Q 55 323 110 332 T 220 332 T 330 332 T 440 332 T 550 332 T 660 332 T 770 332 T ${POND_W} 332 L ${POND_W} ${POND_H} L 0 ${POND_H} Z" fill="url(#waterGrad)"/>
              <path d="M 0 332 Q 55 323 110 332 T 220 332 T 330 332 T 440 332 T 550 332 T 660 332 T 770 332 T ${POND_W} 332" fill="none" stroke="#38BDF8" stroke-width="2.5"/>

              <!-- Soft Sunlight Rays Underwater -->
              <g fill="rgba(255,255,255,0.22)">
                <polygon points="160,334 250,334 310,560 110,560"/>
                <polygon points="520,334 620,334 700,560 470,560"/>
              </g>

              <!-- Underwater Bubbles & Seaweed -->
              <g fill="rgba(255,255,255,0.55)">
                <circle cx="135" cy="410" r="5"/>
                <circle cx="145" cy="390" r="3"/>
                <circle cx="430" cy="442" r="6"/>
                <circle cx="445" cy="415" r="3.5"/>
                <circle cx="715" cy="402" r="4.5"/>
                <circle cx="315" cy="524" r="4"/>
              </g>
              <g stroke="#0D9488" stroke-width="4.5" stroke-linecap="round" fill="none" opacity="0.26">
                <path d="M 44 560 Q 34 532 48 504 Q 58 480 44 462"/>
                <path d="M 60 560 Q 70 536 60 512"/>
                <path d="M 812 560 Q 800 532 814 504 Q 824 480 810 460"/>
              </g>

              <!-- Uncaught Boats Only (caught boats disappear!) -->
              <g id="boats-layer">
                ${state.boats
                  .filter((b) => !state.caughtIds.has(b.id))
                  .map((b) => renderBoat(b))
                  .join('')}
              </g>

              <!-- Vanishing Caught Boat + Fish Animation Layer -->
              <g id="vanish-layer"></g>

              <!-- Dynamic Active Casting / Reeling Line Layer -->
              <g id="dynamic-cast-layer"></g>

              <!-- Water Splash Effects Layer -->
              <g id="splash-layer"></g>

              <!-- Uncaught Swimming Fish Only (caught fish disappear!) -->
              <g id="fish-layer">
                ${state.fishes
                  .filter((f) => !f.caught)
                  .map((f) => renderFish(f))
                  .join('')}
              </g>
            </svg>

            ${
              !state.started && !allDone
                ? `<div class="pond-start-overlay" id="pond-start-overlay">
                    <div class="pond-start-card">
                      <div style="font-size:1.8rem; margin-bottom:4px;">🎣</div>
                      <div class="pond-start-title">Sẵn sàng câu cá Bảng nhân ${state.table}?</div>
                      <div class="pond-start-sub">Ngư dân sẽ chọn ngẫu nhiên 1 phép nhân trên thuyền. Em hãy bấm đúng chú cá mang kết quả đang bơi nhé!</div>
                      <button class="btn btn-emerald" id="btn-overlay-start">🎮 Bắt đầu chơi ngay</button>
                    </div>
                  </div>`
                : ''
            }

            <!-- Floating Target Equation Pill (when playing) -->
            ${
              state.started && activeBoat
                ? `<div class="pond-target-pill">
                    <span>🎯 Thuyền đang câu:</span>
                    <strong>${state.table} × ${activeBoat.mult} = ?</strong>
                  </div>`
                : ''
            }

            ${
              allDone
                ? `<div class="pond-victory-overlay">
                    <div class="pond-start-card" style="border-color:#F59E0B;">
                      <div style="font-size:2.2rem; margin-bottom:6px;">🏆</div>
                      <div class="pond-start-title">Xuất sắc! Đã câu hết 9/9 chú cá!</div>
                      <div class="pond-start-sub">Tổng điểm của em: <strong style="color:var(--primary); font-size:1.05rem;">${state.score} điểm</strong></div>
                      <div style="display:flex; gap:8px; justify-content:center; flex-wrap:wrap;">
                        <button class="btn btn-sm btn-outline" id="btn-victory-replay">🔄 Chơi lại</button>
                        ${
                          state.table < 9
                            ? `<button class="btn btn-sm btn-emerald" id="btn-victory-next">Sang bảng nhân ${state.table + 1} ▶</button>`
                            : ''
                        }
                      </div>
                    </div>
                  </div>`
                : ''
            }

            <!-- Congratulatory / Feedback Banner -->
            <div id="fish-congrats-banner" class="fish-congrats-banner hidden"></div>
          </div>
        </div>
      </div>
    `;

    bindEvents();
  }

  function renderBoat(boat) {
    const isActive = state.started && state.activeBoatId === boat.id;
    const scale = isActive ? 1.12 : 1.0;
    // Ocean-teal boats for idle, vibrant golden-indigo highlight for active target boat!
    const hullColor = isActive ? '#F59E0B' : '#0284C7';
    const hullStroke = isActive ? '#B45309' : '#075985';
    const trimColor = isActive ? '#FEF08A' : '#7DD3FC';
    const plaqueStroke = isActive ? '#D97706' : '#0369A1';
    const textColor = isActive ? '#4F46E5' : '#0F172A';

    return `
      <g class="boat-group ${isActive ? 'is-active-boat' : ''}"
         data-boat-id="${boat.id}"
         transform="translate(${boat.x.toFixed(1)}, ${boat.y.toFixed(1)}) scale(${scale})">
        ${
          isActive
            ? `<ellipse class="active-boat-halo" cx="0" cy="10" rx="76" ry="42" fill="rgba(250, 204, 21, 0.24)" stroke="#F59E0B" stroke-width="3" stroke-dasharray="7 4"/>`
            : ''
        }

        <!-- Water ripple under boat -->
        <ellipse cx="0" cy="30" rx="60" ry="7.5" fill="rgba(56, 189, 248, 0.3)"/>

        <!-- Fishing rod sticking out left -->
        <path d="M -26 -2 Q -46 -26 -62 -34" fill="none" stroke="#78350F" stroke-width="3" stroke-linecap="round"/>
        <circle cx="-62" cy="-34" r="2.6" fill="#F59E0B"/>

        <!-- Compact boat cabin (right side) -->
        <path d="M 16 -14 L 40 -14 L 49 0 L 14 0 Z" fill="#E0F2FE" stroke="#0369A1" stroke-width="1.8" stroke-linejoin="round"/>
        <line x1="29" y1="-14" x2="32" y2="0" stroke="#0369A1" stroke-width="1.6"/>

        <!-- Compact Fisherman (Ngư dân) -->
        <g transform="translate(-8, -8) scale(0.9)">
          <path d="M -10 8 C -10 -2, 10 -2, 10 8 Z" fill="#0369A1" stroke="#0C4A6E" stroke-width="1.3"/>
          <path d="M -6.5 8 L -6.5 1.5 L 6.5 1.5 L 6.5 8 Z" fill="#FB923C"/>
          <path d="M -9 3 L -15 -1" stroke="#FDBA74" stroke-width="3" stroke-linecap="round"/>
          <circle cx="0" cy="-6" r="8" fill="#FED7AA" stroke="#9A3412" stroke-width="1.2"/>
          <circle cx="-2.8" cy="-7" r="1.3" fill="#1E293B"/>
          <circle cx="2.8" cy="-7" r="1.3" fill="#1E293B"/>
          <path d="M -2.5 -3.6 Q 0 -1.4 2.5 -3.6" fill="none" stroke="#9A3412" stroke-width="1.1" stroke-linecap="round"/>
          <!-- Nón lá -->
          <path d="M -14 -10 L 0 -21 L 14 -10 Z" fill="#FDE047" stroke="#A16207" stroke-width="1.4" stroke-linejoin="round"/>
          <path d="M -10 -10 L 10 -10" stroke="#CA8A04" stroke-width="1.1"/>
        </g>

        <!-- Wider & taller boat hull prioritizing large readable equation -->
        <path d="M -66 -1 L 66 -1 L 50 30 L -50 30 Z"
              fill="${hullColor}"
              stroke="${hullStroke}"
              stroke-width="2.2"
              stroke-linejoin="round"
              filter="${isActive ? 'url(#activeBoatGlow)' : 'url(#softShadow)'}"/>
        <path d="M -58 2 L 58 2" stroke="${trimColor}" stroke-width="2.2" stroke-linecap="round"/>

        <!-- Large High-Contrast Nameplate for Equation -->
        <rect x="-46" y="3.5" width="92" height="23" rx="8" fill="#FFFFFF" stroke="${plaqueStroke}" stroke-width="1.5"/>

        <!-- Big Prominent Multiplication Expression -->
        <text x="0" y="21.5" text-anchor="middle" fill="${textColor}" font-size="${isActive ? '21' : '19.5'}" font-weight="800" font-family="Be Vietnam Pro, sans-serif">
          ${state.table} × ${boat.mult}
        </text>
      </g>
    `;
  }

  function renderFish(fish) {
    const p = fish.palette;
    const gradId = `fishBody-${fish.id}`;

    return `
      <g class="fish-group is-swimming"
         data-fish-id="${fish.id}"
         data-fish-val="${fish.value}"
         transform="translate(${fish.x.toFixed(1)}, ${fish.y.toFixed(1)})">
        <g class="fish-body-flip" transform="scale(${fish.dir}, 1)">
          <defs>
            <linearGradient id="${gradId}" x1="0" y1="0" x2="0.2" y2="1">
              <stop offset="0%" stop-color="${p.top}"/>
              <stop offset="68%" stop-color="${p.bot}"/>
              <stop offset="100%" stop-color="${p.belly}"/>
            </linearGradient>
          </defs>

          <!-- Graceful Forked Tail Fin -->
          <path d="M -32 0 C -42 -11, -55 -18, -62 -14 C -56 -5, -54 0, -54 0 C -54 0, -56 5, -62 14 C -55 18, -42 11, -32 0 Z"
                fill="${p.fin}" stroke="${p.bot}" stroke-width="1.5" stroke-linejoin="round"/>
          <!-- Delicate tail fin rays -->
          <path d="M -37 0 L -54 -8 M -37 0 L -52 0 M -37 0 L -54 8" stroke="${p.bot}" stroke-width="0.9" opacity="0.45"/>

          <!-- Swept Dorsal Fin (top) -->
          <path d="M -18 -17 C -10 -32, 8 -31, 17 -18 C 6 -16, -6 -16, -18 -17 Z"
                fill="${p.fin}" stroke="${p.bot}" stroke-width="1.4" stroke-linejoin="round"/>

          <!-- Ventral & Anal Fins (bottom) -->
          <path d="M -18 16 C -14 27, -4 27, 2 18 Z" fill="${p.fin}" stroke="${p.bot}" stroke-width="1.3" stroke-linejoin="round"/>

          <!-- Organic Natural Fish Silhouette (tapered snout & tail peduncle) -->
          <path d="M -34 0
                   C -24 -18, 4 -24, 24 -17
                   C 37 -12, 46 -4, 48 0
                   C 46 4, 37 12, 24 17
                   C 4 24, -24 18, -34 0 Z"
                fill="url(#${gradId})" stroke="${p.bot}" stroke-width="1.8" filter="url(#softShadow)"/>

          <!-- Soft Belly Highlight -->
          <path d="M -22 6 C -6 17, 16 17, 32 7 C 18 12, -4 12, -22 6 Z" fill="${p.belly}" opacity="0.55"/>

          <!-- Subtle Natural Reef Stripes / Markings -->
          <path d="M 18 -15 C 14 -6, 14 6, 18 15" fill="none" stroke="${p.stripe}" stroke-width="3.2" stroke-linecap="round" opacity="0.55"/>
          <path d="M -19 -12 C -22 -4, -22 4, -19 12" fill="none" stroke="${p.stripe}" stroke-width="2.6" stroke-linecap="round" opacity="0.45"/>

          <!-- Curved Gill Plate -->
          <path d="M 22 -11 C 18 -4, 18 4, 22 11" fill="none" stroke="${p.bot}" stroke-width="1.6" stroke-linecap="round" opacity="0.7"/>

          <!-- Side Pectoral Fin -->
          <path d="M 15 4 C 8 2, 3 9, 10 13 C 15 14, 18 9, 15 4 Z" fill="${p.fin}" stroke="${p.bot}" stroke-width="1.2" opacity="0.9"/>

          <!-- Natural Smiling Mouth -->
          <path d="M 41 2 Q 45 3 47 0" fill="none" stroke="#1E293B" stroke-width="1.4" stroke-linecap="round"/>

          <!-- Expressive Glossy Eye -->
          <circle cx="32" cy="-5" r="4.6" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.2"/>
          <circle cx="33.2" cy="-5" r="2.4" fill="#0F172A"/>
          <circle cx="32.2" cy="-6.1" r="0.9" fill="#FFFFFF"/>
        </g>

        <!-- Clean Upright Answer Badge on Fish Flank -->
        <circle cx="-3" cy="0" r="16.5" fill="rgba(255,255,255,0.95)" stroke="${p.bot}" stroke-width="2.2"/>
        <text x="-3" y="5.8" text-anchor="middle" fill="#0F172A" font-size="16" font-weight="800" font-family="JetBrains Mono, monospace">
          ${fish.value}
        </text>
      </g>
    `;
  }

  function showCongratsBanner(text, isWarn = false) {
    const banner = container.querySelector('#fish-congrats-banner');
    if (!banner) return;
    banner.innerHTML = `<span>${text}</span>`;
    banner.classList.toggle('is-warn', isWarn);
    banner.classList.remove('hidden');
    clearTimeout(banner._hideTimer);
    banner._hideTimer = setTimeout(() => {
      banner.classList.add('hidden');
    }, 2200);
  }

  // ---------------------------------------------------------------------------
  // CLICK FISH -> CAST LINE -> HIT (REEL UP & VANISH) OR MISS
  // ---------------------------------------------------------------------------
  function handleFishClick(fishId) {
    if (state.castAnim) return;
    const fish = state.fishes.find((f) => f.id === fishId);
    if (!fish || fish.caught) return;

    if (!state.started) {
      startGame();
      return;
    }

    const boat = state.boats.find((b) => b.id === state.activeBoatId);
    if (!boat) return;

    state.attempts++;
    const isCorrect = fish.value === boat.answer;

    if (isCorrect) {
      soundEngine.playPop();
      state.castAnim = {
        phase: 'cast',
        boat,
        fish,
        startTime: performance.now(),
        duration: 230,
        startFishX: fish.x,
        startFishY: fish.y,
      };
    } else {
      state.streak = 0;
      soundEngine.playFall();
      const missOffsetX = fish.x > POND_W / 2 ? -68 : 68;
      const missX = Math.max(40, Math.min(POND_W - 40, fish.x + missOffsetX));
      const missY = Math.max(WATER_TOP_Y + 12, fish.y - 48);

      state.castAnim = {
        phase: 'miss',
        boat,
        fish,
        startTime: performance.now(),
        duration: 500,
        missX,
        missY,
        splashSpawned: false,
      };

      fish.boostUntil = performance.now() + 900;
      fish.dir = fish.x < missX ? -1 : 1;
      fish.vx = fish.dir * 82;

      showCongratsBanner(
        `💦 Trượt rồi! Cần câu không trúng cá (${state.table} × ${boat.mult} ≠ ${fish.value})`,
        true
      );
      showToast(`Chưa đúng! ${state.table} × ${boat.mult} không bằng ${fish.value}. Hãy chọn chú cá khác!`, 'warn');
    }
  }

  // ---------------------------------------------------------------------------
  // ANIMATION LOOP
  // ---------------------------------------------------------------------------
  function animate(now) {
    rafId = requestAnimationFrame(animate);
    const dt = Math.min((now - lastFrameTime) / 1000, 0.05);
    lastFrameTime = now;

    const svg = container.querySelector('#pond-svg');
    if (!svg) return;

    // 1. Gentle boat bobbing
    for (const b of state.boats) {
      if (state.caughtIds.has(b.id)) continue;
      const bobY = Math.sin(now * 0.0022 + b.bobPhase) * 2.2;
      const boatEl = svg.querySelector(`[data-boat-id="${b.id}"]`);
      if (boatEl) {
        const scale = state.started && state.activeBoatId === b.id ? 1.12 : 1.0;
        boatEl.setAttribute('transform', `translate(${b.x.toFixed(1)}, ${(b.y + bobY).toFixed(1)}) scale(${scale})`);
      }
    }

    // 2. Free-swimming fish: glide smoothly past each other without clumping
    const speedFactor = state.slowSwim ? 0.5 : 1.0;
    const activeFishes = state.fishes.filter((f) => {
      if (f.caught) return false;
      if (state.castAnim && (state.castAnim.phase === 'cast' || state.castAnim.phase === 'reel') && state.castAnim.fish.id === f.id) {
        return false;
      }
      return true;
    });

    // Pairwise dodge & anti-clumping pass
    for (let i = 0; i < activeFishes.length; i++) {
      const a = activeFishes[i];
      for (let j = i + 1; j < activeFishes.length; j++) {
        const b = activeFishes[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const absDx = Math.abs(dx);
        const absDy = Math.abs(dy);

        // Smooth lane dodge when approaching horizontally at similar depth so they glide past cleanly
        if (absDx < 135 && absDy < 56) {
          const dodgeSign = dy >= 0 ? 1 : -1;
          const urgency = 1 - absDx / 135;
          a.vy -= dodgeSign * 55 * urgency * dt;
          b.vy += dodgeSign * 55 * urgency * dt;

          // If trailing in same direction too closely, separate speeds slightly
          if (a.vx * b.vx > 0) {
            const aAhead = (a.vx > 0 && a.x > b.x) || (a.vx < 0 && a.x < b.x);
            if (aAhead) {
              a.vx += Math.sign(a.vx) * 28 * dt;
              b.vx -= Math.sign(b.vx) * 24 * dt;
            } else {
              b.vx += Math.sign(b.vx) * 28 * dt;
              a.vx -= Math.sign(a.vx) * 24 * dt;
            }
          }
        }

        // Elliptical hard minimum separation so number circles never overlap each other
        const rx = 108;
        const ry = 50;
        const normDist = Math.hypot(dx / rx, dy / ry);
        if (normDist < 1) {
          const safeDist = Math.max(normDist, 0.05);
          const overlap = 1 - safeDist;
          const nx = normDist > 0.01 ? (dx / rx) / safeDist : (i % 2 === 0 ? 1 : -1);
          const ny = normDist > 0.01 ? (dy / ry) / safeDist : (i % 2 === 0 ? 0.5 : -0.5);
          const sepX = nx * rx * overlap * 0.42;
          const sepY = ny * ry * overlap * 0.48;
          a.x -= sepX;
          a.y -= sepY;
          b.x += sepX;
          b.y += sepY;
        }
      }
    }

    for (const f of activeFishes) {
      const boost = now < f.boostUntil ? 1.75 : 1.0;

      // Gently pull fish back toward its cruising lane depth + natural wave oscillation
      const targetWaveY = f.laneY + Math.sin(now * 0.0022 + f.phase) * 11;
      f.vy += (targetWaveY - f.y) * 1.45 * dt;
      f.vy *= Math.pow(0.25, dt); // smooth vertical damping

      // Keep horizontal speed in natural steady range
      const signX = f.vx >= 0 ? 1 : -1;
      const targetSpd = f.baseSpeed * boost;
      const curSpd = Math.abs(f.vx);
      const nextSpd = Math.max(30, Math.min(82, curSpd + (targetSpd - curSpd) * 1.5 * dt));
      f.vx = signX * nextSpd;
      f.dir = signX;

      f.x += f.vx * dt * speedFactor;
      f.y += f.vy * dt * speedFactor;

      if (f.x < 72) {
        f.x = 72;
        f.vx = Math.abs(f.vx);
        f.dir = 1;
      } else if (f.x > POND_W - 72) {
        f.x = POND_W - 72;
        f.vx = -Math.abs(f.vx);
        f.dir = -1;
      }

      if (f.y < WATER_TOP_Y + 34) {
        f.y = WATER_TOP_Y + 34;
        f.vy = Math.abs(f.vy);
      } else if (f.y > POND_H - 34) {
        f.y = POND_H - 34;
        f.vy = -Math.abs(f.vy);
      }

      const fishEl = svg.querySelector(`[data-fish-id="${f.id}"]`);
      if (fishEl) {
        fishEl.setAttribute('transform', `translate(${f.x.toFixed(1)}, ${f.y.toFixed(1)})`);
        const flipEl = fishEl.querySelector('.fish-body-flip');
        if (flipEl) flipEl.setAttribute('transform', `scale(${f.dir}, 1)`);
      }
    }

    // 3. Dynamic Cast / Reel / Miss Line Animation
    const dynLayer = svg.querySelector('#dynamic-cast-layer');
    if (dynLayer) {
      if (!state.castAnim) {
        if (dynLayer.childElementCount > 0) dynLayer.innerHTML = '';
      } else {
        const anim = state.castAnim;
        const rod = getRodTip(anim.boat);
        const p = Math.min(1, (now - anim.startTime) / anim.duration);

        if (anim.phase === 'cast') {
          const ease = 1 - Math.pow(1 - p, 2);
          const mouthX = anim.fish.x + anim.fish.dir * 44;
          const mouthY = anim.fish.y;
          const curX = rod.x + (mouthX - rod.x) * ease;
          const curY = rod.y + (mouthY - rod.y) * ease;
          const ctrlX = (rod.x + curX) / 2 - 24 * (1 - p);
          const ctrlY = Math.min(rod.y, curY) - 22 * (1 - p);

          dynLayer.innerHTML = `
            <path d="M ${rod.x} ${rod.y} Q ${ctrlX.toFixed(1)} ${ctrlY.toFixed(1)} ${curX.toFixed(1)} ${curY.toFixed(1)}"
                  fill="none" stroke="#451A03" stroke-width="2.5" stroke-linecap="round"/>
            <circle cx="${curX.toFixed(1)}" cy="${curY.toFixed(1)}" r="4" fill="#F59E0B" stroke="#451A03" stroke-width="1.3"/>
          `;

          if (p >= 1) {
            state.splashes.push({ x: mouthX, y: WATER_TOP_Y + 4, startTime: now, color: '#38BDF8' });
            anim.phase = 'reel';
            anim.startTime = now;
            anim.duration = 480;
            anim.startFishX = anim.fish.x;
            anim.startFishY = anim.fish.y;
            anim.endFishX = anim.boat.x - 40;
            anim.endFishY = anim.boat.y + 38;
          }
        } else if (anim.phase === 'reel') {
          const ease = 1 - Math.pow(1 - p, 3);
          const curFishX = anim.startFishX + (anim.endFishX - anim.startFishX) * ease;
          const curFishY = anim.startFishY + (anim.endFishY - anim.startFishY) * ease;
          anim.fish.x = curFishX;
          anim.fish.y = curFishY;

          const fishEl = svg.querySelector(`[data-fish-id="${anim.fish.id}"]`);
          if (fishEl) {
            fishEl.setAttribute('transform', `translate(${curFishX.toFixed(1)}, ${curFishY.toFixed(1)})`);
          }

          const hookX = curFishX + anim.fish.dir * 44;
          const hookY = curFishY;
          dynLayer.innerHTML = `
            <path d="M ${rod.x} ${rod.y} Q ${((rod.x + hookX) / 2 - 6).toFixed(1)} ${((rod.y + hookY) / 2).toFixed(1)} ${hookX.toFixed(1)} ${hookY.toFixed(1)}"
                  fill="none" stroke="#10B981" stroke-width="2.6" stroke-linecap="round"/>
          `;

          if (p >= 1) {
            // Catch complete -> add brief vanish sparkle & remove boat + fish cleanly!
            const caughtFish = anim.fish;
            const boat = anim.boat;
            caughtFish.caught = true;
            state.castAnim = null;
            state.caughtIds.add(boat.id);
            state.justCaughtId = boat.id;
            state.streak++;
            const gained = 10 + (state.streak > 1 ? (state.streak - 1) * 2 : 0);
            state.score += gained;

            state.vanishEffects.push({
              x: boat.x,
              y: boat.y + 12,
              label: `${state.table} × ${boat.mult} = ${boat.answer}`,
              startTime: now,
              duration: 520,
            });

            soundEngine.playSuccess();
            if (state.caughtIds.size < MULTIPLIERS.length) {
              pickRandomUncaughtBoat();
            } else {
              state.activeBoatId = null;
            }
            render();

            if (state.caughtIds.size === MULTIPLIERS.length) {
              showCongratsBanner(`🏆 Tuyệt vời! Em đã câu đủ ${MULTIPLIERS.length}/${MULTIPLIERS.length} chú cá (+${gained} điểm)!`);
              showToast(`🏆 Hoàn thành bảng nhân ${state.table} với ${state.score} điểm!`, 'success');
            } else {
              showCongratsBanner(`🎉 Chính xác! ${state.table} × ${boat.mult} = ${boat.answer} (+${gained} điểm)`);
              showToast(`🎉 Đúng rồi! ${state.table} × ${boat.mult} = ${boat.answer} (+${gained} điểm)`, 'success');
            }
          }
        } else if (anim.phase === 'miss') {
          const reach = p < 0.55 ? p / 0.55 : 1 - (p - 0.55) / 0.45;
          const ease = Math.sin((reach * Math.PI) / 2);
          const curX = rod.x + (anim.missX - rod.x) * ease;
          const curY = rod.y + (anim.missY - rod.y) * ease;

          if (p >= 0.45 && !anim.splashSpawned) {
            anim.splashSpawned = true;
            state.splashes.push({ x: anim.missX, y: anim.missY, startTime: now, color: '#F43F5E' });
          }

          dynLayer.innerHTML = `
            <path d="M ${rod.x} ${rod.y} Q ${((rod.x + curX) / 2 + 24).toFixed(1)} ${((rod.y + curY) / 2 - 22).toFixed(1)} ${curX.toFixed(1)} ${curY.toFixed(1)}"
                  fill="none" stroke="#EF4444" stroke-width="2.2" stroke-dasharray="5 4" stroke-linecap="round"/>
            <circle cx="${curX.toFixed(1)}" cy="${curY.toFixed(1)}" r="4" fill="#F43F5E"/>
          `;

          if (p >= 1) {
            state.castAnim = null;
            dynLayer.innerHTML = '';
          }
        }
      }
    }

    // 4. Vanish Sparkle Pop Effect where caught boat & fish disappeared
    const vanishLayer = svg.querySelector('#vanish-layer');
    if (vanishLayer) {
      if (state.vanishEffects.length === 0) {
        if (vanishLayer.childElementCount > 0) vanishLayer.innerHTML = '';
      } else {
        let html = '';
        for (let i = state.vanishEffects.length - 1; i >= 0; i--) {
          const v = state.vanishEffects[i];
          const p = (now - v.startTime) / v.duration;
          if (p >= 1) {
            state.vanishEffects.splice(i, 1);
            continue;
          }
          const op = (1 - p).toFixed(2);
          const dy = (-p * 26).toFixed(1);
          const rRing = (20 + p * 38).toFixed(1);
          html += `
            <g transform="translate(${v.x.toFixed(1)}, ${(v.y + Number(dy)).toFixed(1)})" opacity="${op}">
              <circle cx="0" cy="0" r="${rRing}" fill="none" stroke="#10B981" stroke-width="3" stroke-dasharray="6 5"/>
              <rect x="-54" y="-15" width="108" height="28" rx="14" fill="#10B981"/>
              <text x="0" y="4" text-anchor="middle" fill="#FFFFFF" font-size="13.5" font-weight="800" font-family="Be Vietnam Pro, sans-serif">✓ ${v.label}</text>
            </g>
          `;
        }
        vanishLayer.innerHTML = html;
      }
    }

    // 5. Water Splash Ripples
    const splashLayer = svg.querySelector('#splash-layer');
    if (splashLayer) {
      if (state.splashes.length === 0) {
        if (splashLayer.childElementCount > 0) splashLayer.innerHTML = '';
      } else {
        let html = '';
        for (let i = state.splashes.length - 1; i >= 0; i--) {
          const sp = state.splashes[i];
          const age = (now - sp.startTime) / 600;
          if (age >= 1) {
            state.splashes.splice(i, 1);
            continue;
          }
          const rx = 10 + age * 28;
          const ry = 4 + age * 10;
          const op = (1 - age).toFixed(2);
          html += `<ellipse cx="${sp.x.toFixed(1)}" cy="${sp.y.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" fill="none" stroke="${sp.color}" stroke-width="2.5" opacity="${op}"/>`;
        }
        splashLayer.innerHTML = html;
      }
    }
  }

  rafId = requestAnimationFrame(animate);

  function syncFullscreenUI() {
    const shell = container.querySelector('.fish-game-shell');
    const btn = container.querySelector('#btn-fish-fullscreen');
    if (shell) shell.classList.toggle('is-fullscreen', state.isFullscreen);
    if (btn) {
      btn.className = `btn btn-xs ${state.isFullscreen ? 'btn-rose-soft' : 'btn-primary'}`;
      btn.textContent = state.isFullscreen ? '✕ Thoát full' : '⛶ Full màn hình';
    }
  }

  function toggleFullscreen(forceValue = null) {
    const next = forceValue !== null ? forceValue : !state.isFullscreen;
    if (next === state.isFullscreen) return;
    state.isFullscreen = next;
    syncFullscreenUI();
    soundEngine.playPop();

    if (state.isFullscreen) {
      if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
      }
    } else if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
  }

  const onFullscreenChange = () => {
    if (!document.fullscreenElement && state.isFullscreen) {
      state.isFullscreen = false;
      syncFullscreenUI();
    }
  };
  const onEscKeyDown = (e) => {
    if (e.key === 'Escape' && state.isFullscreen && !document.fullscreenElement) {
      toggleFullscreen(false);
    }
  };
  document.addEventListener('fullscreenchange', onFullscreenChange);
  window.addEventListener('keydown', onEscKeyDown);

  // ---------------------------------------------------------------------------
  // EVENTS
  // ---------------------------------------------------------------------------
  function bindEvents() {
    container.querySelector('#btn-fish-start')?.addEventListener('click', startGame);
    container.querySelector('#btn-overlay-start')?.addEventListener('click', startGame);
    container.querySelector('#btn-fish-fullscreen')?.addEventListener('click', () => toggleFullscreen());

    container.querySelector('#chk-slow-swim')?.addEventListener('change', (e) => {
      state.slowSwim = e.target.checked;
    });

    const replayFn = () => {
      setupRound();
      soundEngine.playPop();
      render();
    };
    container.querySelector('#btn-fish-replay')?.addEventListener('click', replayFn);
    container.querySelector('#btn-victory-replay')?.addEventListener('click', replayFn);

    const nextTableFn = () => {
      const nextTable = state.table < 9 ? state.table + 1 : 9;
      if (nextTable === state.table) {
        replayFn();
      } else if (typeof onSwitchModule === 'function') {
        onSwitchModule(`mult-${nextTable}`);
      }
    };
    container.querySelector('#btn-next-table')?.addEventListener('click', nextTableFn);
    container.querySelector('#btn-victory-next')?.addEventListener('click', nextTableFn);

    container.querySelectorAll('[data-fish-id]').forEach((el) => {
      el.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        const fid = Number(el.dataset.fishId);
        handleFishClick(fid);
      });
    });
  }

  render();

  return {
    destroy() {
      if (rafId) cancelAnimationFrame(rafId);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      window.removeEventListener('keydown', onEscKeyDown);
      if (state.isFullscreen && document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
    },
  };
}
