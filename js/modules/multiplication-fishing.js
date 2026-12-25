import { soundEngine } from '../utils/audio.js';

const MULTIPLIERS = [2, 3, 4, 5, 6, 7, 8, 9, 10];

// 9 Boats with fishermen arranged cleanly in 3 staggered rows on the water surface
const BOAT_SLOTS = [
  { x: 118, y: 102 },
  { x: 318, y: 108 },
  { x: 525, y: 100 },
  { x: 730, y: 106 },
  { x: 175, y: 198 },
  { x: 420, y: 206 },
  { x: 642, y: 194 },
  { x: 255, y: 282 },
  { x: 590, y: 280 },
];

const WATER_TOP_Y = 330;
const POND_W = 860;
const POND_H = 560;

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
    activeBoatId: null, // multiplier of currently selected target boat
    caughtIds: new Set(),
    score: 0,
    streak: 0,
    attempts: 0,
    justCaughtId: null,
    // Casting / reeling animation state:
    // null | { phase: 'cast'|'reel'|'miss', boatPair, fish, startTime, duration, missTargetX, missTargetY }
    castAnim: null,
    splashes: [], // { x, y, startTime, color }
    boats: [], // { id, mult, answer, x, y, bobPhase }
    fishes: [], // { id, mult, value, x, y, vx, vy, dir, phase, caught, caughtX, caughtY }
  };

  let rafId = null;
  let lastFrameTime = performance.now();
  let nextTurnTimer = null;

  function setupRound() {
    if (nextTurnTimer) {
      clearTimeout(nextTurnTimer);
      nextTurnTimer = null;
    }
    state.started = false;
    state.activeBoatId = null;
    state.caughtIds.clear();
    state.score = 0;
    state.streak = 0;
    state.attempts = 0;
    state.justCaughtId = null;
    state.castAnim = null;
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
    state.fishes = fishMults.map((m, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const x = 135 + col * 265 + (Math.random() - 0.5) * 90;
      const y = 376 + row * 62 + (Math.random() - 0.5) * 20;
      const dir = Math.random() > 0.5 ? 1 : -1;
      const speed = 34 + Math.random() * 26;
      return {
        id: m,
        mult: m,
        value: state.table * m,
        x,
        y,
        vx: dir * speed,
        vy: (Math.random() - 0.5) * 16,
        dir,
        phase: idx * 1.1,
        caught: false,
        caughtX: 0,
        caughtY: 0,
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
      y: boat.y - 38,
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
      <div class="fish-game-shell">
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
                    ? `Tìm chú cá có kết quả của <strong style="color:var(--primary); font-size:0.95rem;">${state.table} × ${activeBoat.mult} = ?</strong>`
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
                  : `<span>Chọn đúng chú cá đang bơi để ngư dân quăng cần câu kéo cá lên!</span>`
              }
            </div>
          </aside>

          <!-- Right Interactive Pond SVG -->
          <div class="pond-stage" id="pond-stage">
            <svg id="pond-svg" class="pond-svg" viewBox="0 0 ${POND_W} ${POND_H}" preserveAspectRatio="xMidYMid meet">
              <defs>
                <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#E0F2FE"/>
                  <stop offset="100%" stop-color="#FFFFFF"/>
                </linearGradient>
                <linearGradient id="waterGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#D8F3FF"/>
                  <stop offset="100%" stop-color="#93D8FA"/>
                </linearGradient>
                <linearGradient id="fishBodyBlue" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stop-color="#38BDF8"/>
                  <stop offset="100%" stop-color="#0284C7"/>
                </linearGradient>
                <linearGradient id="fishGold" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#FDE047"/>
                  <stop offset="100%" stop-color="#F59E0B"/>
                </linearGradient>
                <filter id="softShadow" x="-20%" y="-20%" width="140%" height="140%">
                  <feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="#0F172A" flood-opacity="0.16"/>
                </filter>
                <filter id="activeBoatGlow" x="-30%" y="-30%" width="160%" height="160%">
                  <feDropShadow dx="0" dy="0" stdDeviation="7" flood-color="#F59E0B" flood-opacity="0.9"/>
                </filter>
              </defs>

              <!-- Sky & Water -->
              <rect x="0" y="0" width="${POND_W}" height="332" fill="url(#skyGrad)"/>
              <path d="M 0 330 Q 55 321 110 330 T 220 330 T 330 330 T 440 330 T 550 330 T 660 330 T 770 330 T ${POND_W} 330 L ${POND_W} ${POND_H} L 0 ${POND_H} Z" fill="url(#waterGrad)"/>
              <path d="M 0 330 Q 55 321 110 330 T 220 330 T 330 330 T 440 330 T 550 330 T 660 330 T 770 330 T ${POND_W} 330" fill="none" stroke="#38BDF8" stroke-width="2.5"/>

              <!-- Underwater Bubbles & Seaweed -->
              <g fill="rgba(255,255,255,0.5)">
                <circle cx="135" cy="410" r="5"/>
                <circle cx="145" cy="390" r="3"/>
                <circle cx="430" cy="442" r="6"/>
                <circle cx="445" cy="415" r="3.5"/>
                <circle cx="715" cy="402" r="4.5"/>
                <circle cx="315" cy="524" r="4"/>
              </g>
              <g stroke="#0D9488" stroke-width="4" stroke-linecap="round" fill="none" opacity="0.28">
                <path d="M 48 560 Q 40 532 52 506 Q 60 484 48 468"/>
                <path d="M 62 560 Q 72 536 62 514"/>
                <path d="M 808 560 Q 798 532 810 505 Q 818 482 806 462"/>
              </g>

              <!-- Boats with Fishermen -->
              <g id="boats-layer">
                ${state.boats.map((b) => renderBoat(b)).join('')}
              </g>

              <!-- Caught Fish Lines (only for already-caught fish suspended at their boat) -->
              <g id="caught-lines-layer">
                ${state.fishes
                  .filter((f) => f.caught)
                  .map((f) => renderCaughtLine(f))
                  .join('')}
              </g>

              <!-- Dynamic Active Casting / Reeling Line Layer -->
              <g id="dynamic-cast-layer"></g>

              <!-- Water Splash Effects Layer -->
              <g id="splash-layer"></g>

              <!-- Swimming & Caught Fish Layer -->
              <g id="fish-layer">
                ${state.fishes.map((f) => renderFish(f)).join('')}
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

            <!-- Congratulatory / Feedback Banner -->
            <div id="fish-congrats-banner" class="fish-congrats-banner hidden"></div>
          </div>
        </div>
      </div>
    `;

    bindEvents();
  }

  function renderBoat(boat) {
    const isCaught = state.caughtIds.has(boat.id);
    const isActive = state.started && state.activeBoatId === boat.id && !isCaught;

    return `
      <g class="boat-group ${isCaught ? 'is-caught' : ''} ${isActive ? 'is-active-boat' : ''}"
         data-boat-id="${boat.id}"
         transform="translate(${boat.x.toFixed(1)}, ${boat.y.toFixed(1)})">
        <!-- Pulsing spotlight ring on active boat -->
        ${
          isActive
            ? `<ellipse class="active-boat-halo" cx="0" cy="4" rx="68" ry="38" fill="rgba(250, 204, 21, 0.22)" stroke="#F59E0B" stroke-width="3" stroke-dasharray="6 4"/>`
            : ''
        }

        <!-- Water ripple under boat -->
        <ellipse cx="0" cy="24" rx="54" ry="7" fill="rgba(56, 189, 248, 0.28)"/>

        <!-- Fishing rod sticking out left -->
        <path d="M -20 0 Q -44 -28 -62 -38" fill="none" stroke="#451A03" stroke-width="3.2" stroke-linecap="round"/>
        <circle cx="-62" cy="-38" r="2.8" fill="#F59E0B"/>

        <!-- Boat cabin glass (right side) -->
        <path d="M 8 -14 L 34 -14 L 44 2 L 6 2 Z" fill="#E0F2FE" stroke="#0369A1" stroke-width="2" stroke-linejoin="round"/>
        <line x1="23" y1="-14" x2="26" y2="2" stroke="#0369A1" stroke-width="1.8"/>

        <!-- Fisherman (Ngư dân) -->
        <g transform="translate(-8, -8)">
          <!-- Torso / Shirt & Life Vest -->
          <path d="M -11 8 C -11 -2, 11 -2, 11 8 Z" fill="#0284C7" stroke="#075985" stroke-width="1.4"/>
          <path d="M -7 8 L -7 1 L 7 1 L 7 8 Z" fill="#F97316" opacity="0.9"/>
          <!-- Arms holding rod -->
          <path d="M -9 3 L -15 -1" stroke="#FDBA74" stroke-width="3.4" stroke-linecap="round"/>
          <!-- Head -->
          <circle cx="0" cy="-6" r="8.5" fill="#FED7AA" stroke="#9A3412" stroke-width="1.3"/>
          <!-- Eyes & Smile -->
          <circle cx="-3" cy="-7" r="1.4" fill="#1E293B"/>
          <circle cx="3" cy="-7" r="1.4" fill="#1E293B"/>
          <path d="M -2.8 -3.5 Q 0 -1.3 2.8 -3.5" fill="none" stroke="#9A3412" stroke-width="1.2" stroke-linecap="round"/>
          <!-- Traditional Vietnamese Fisherman Conical Hat (Nón lá) -->
          <path d="M -15 -10 L 0 -22 L 15 -10 Z" fill="#FDE047" stroke="#A16207" stroke-width="1.5" stroke-linejoin="round"/>
          <path d="M -11 -10 L 11 -10" stroke="#CA8A04" stroke-width="1.2"/>
        </g>

        <!-- Boat Hull -->
        <path d="M -54 0 L 54 0 L 40 23 L -40 23 Z"
              fill="${isCaught ? '#10B981' : isActive ? '#F59E0B' : '#EF4444'}"
              stroke="${isCaught ? '#065F46' : isActive ? '#B45309' : '#7F1D1D'}"
              stroke-width="2.2"
              stroke-linejoin="round"
              filter="${isActive ? 'url(#activeBoatGlow)' : 'url(#softShadow)'}"/>
        <path d="M -47 4.5 L 47 4.5" stroke="#E0F2FE" stroke-width="2.4" stroke-linecap="round"/>

        <!-- Equation on Boat Hull -->
        <text x="0" y="17" text-anchor="middle" fill="#FFFFFF" font-size="14" font-weight="800" font-family="Be Vietnam Pro, sans-serif">
          ${state.table} × ${boat.mult}${isCaught ? ` = ${boat.answer}` : ''}
        </text>
      </g>
    `;
  }

  function renderCaughtLine(fish) {
    const boat = state.boats.find((b) => b.id === fish.id);
    if (!boat) return '';
    const rod = getRodTip(boat);
    const hookX = fish.caughtX + 46;
    const hookY = fish.caughtY + 2;
    return `
      <path d="M ${rod.x.toFixed(1)} ${rod.y.toFixed(1)} Q ${((rod.x + hookX) / 2 - 6).toFixed(1)} ${((rod.y + hookY) / 2).toFixed(1)} ${hookX.toFixed(1)} ${hookY.toFixed(1)}"
            fill="none" stroke="#10B981" stroke-width="2.2" stroke-linecap="round"/>
    `;
  }

  function renderFish(fish) {
    const posX = fish.caught ? fish.caughtX : fish.x;
    const posY = fish.caught ? fish.caughtY : fish.y;
    const dir = fish.caught ? 1 : fish.dir;
    const isJust = state.justCaughtId === fish.id;

    return `
      <g class="fish-group ${fish.caught ? 'is-caught' : 'is-swimming'} ${isJust ? 'is-just-caught' : ''}"
         data-fish-id="${fish.id}"
         data-fish-val="${fish.value}"
         transform="translate(${posX.toFixed(1)}, ${posY.toFixed(1)})">
        <!-- Flip only the fish visual body so it faces swim direction; keep text upright & readable -->
        <g class="fish-body-flip" transform="scale(${dir}, 1)">
          <!-- Hook at mouth if caught -->
          ${
            fish.caught
              ? `<path d="M 44 0 Q 54 0 53 7 Q 52 13 45 11" fill="none" stroke="#1E293B" stroke-width="2.2" stroke-linecap="round"/>`
              : ''
          }
          <!-- Tail fin (left) -->
          <path d="M -36 0 L -56 -14 Q -50 0 -56 14 Z" fill="url(#fishGold)" stroke="#92400E" stroke-width="1.6" stroke-linejoin="round"/>
          <!-- Top & Bottom fins -->
          <path d="M -12 -16 Q 0 -29 14 -18 Z" fill="url(#fishGold)" stroke="#92400E" stroke-width="1.4"/>
          <path d="M -6 17 Q 4 26 12 16 Z" fill="url(#fishGold)" stroke="#92400E" stroke-width="1.4"/>
          <!-- Body -->
          <ellipse cx="0" cy="0" rx="43" ry="22" fill="url(#fishBodyBlue)" stroke="#075985" stroke-width="1.8" filter="url(#softShadow)"/>
          <!-- Yellow Head -->
          <path d="M 14 -20 C 33 -16, 43 -8, 43 0 C 43 8, 33 16, 14 20 C 21 10, 21 -10, 14 -20 Z" fill="url(#fishGold)"/>
          <!-- Eye -->
          <circle cx="28" cy="-5" r="4.3" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.3"/>
          <circle cx="29" cy="-5" r="2" fill="#0F172A"/>
        </g>

        <!-- Result Number Circle (always upright & crisp!) -->
        <circle
          cx="0" cy="0" r="17.5"
          class="fish-drop-circle"
          fill="${fish.caught ? '#ECFDF5' : '#FFFFFF'}"
          stroke="${fish.caught ? '#10B981' : '#F59E0B'}"
          stroke-width="${fish.caught ? '2.8' : '2.4'}"
        />
        <text x="0" y="6" text-anchor="middle" fill="${fish.caught ? '#047857' : '#0F172A'}" font-size="15.5" font-weight="800" font-family="JetBrains Mono, monospace">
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
    }, 2300);
  }

  // ---------------------------------------------------------------------------
  // CLICK FISH -> CAST LINE -> HIT (REEL UP) OR MISS (CANNOT REACH)
  // ---------------------------------------------------------------------------
  function handleFishClick(fishId) {
    if (state.castAnim) return; // wait for current cast animation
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
      // Phase 1: Cast line straight to the fish (240ms), then Phase 2: Reel fish up to boat (500ms)
      soundEngine.playPop();
      state.castAnim = {
        phase: 'cast',
        boat,
        fish,
        startTime: performance.now(),
        duration: 240,
        startFishX: fish.x,
        startFishY: fish.y,
      };
    } else {
      // Wrong fish! Fisherman casts, line falls short / misses beside the fish!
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
        duration: 520,
        missX,
        missY,
        splashSpawned: false,
      };
      // Fish darts away slightly
      fish.boostUntil = performance.now() + 900;
      fish.dir = fish.x < missX ? -1 : 1;
      fish.vx = fish.dir * 85;

      showCongratsBanner(
        `💦 Trượt rồi! Cần câu không trúng cá (${state.table} × ${boat.mult} ≠ ${fish.value})`,
        true
      );
      showToast(`Chưa đúng! ${state.table} × ${boat.mult} không bằng ${fish.value}. Hãy chọn chú cá khác!`, 'warn');
    }
  }

  // ---------------------------------------------------------------------------
  // ANIMATION LOOP (SWIMMING FISH + BOBBING BOATS + CAST/REEL/MISS LINE)
  // ---------------------------------------------------------------------------
  function animate(now) {
    rafId = requestAnimationFrame(animate);
    const dt = Math.min((now - lastFrameTime) / 1000, 0.05);
    lastFrameTime = now;

    const svg = container.querySelector('#pond-svg');
    if (!svg) return;

    // 1. Gentle boat bobbing on waves
    for (const b of state.boats) {
      const bobY = Math.sin(now * 0.0022 + b.bobPhase) * 2.3;
      const boatEl = svg.querySelector(`[data-boat-id="${b.id}"]`);
      if (boatEl) {
        boatEl.setAttribute('transform', `translate(${b.x.toFixed(1)}, ${(b.y + bobY).toFixed(1)})`);
      }
    }

    // 2. Free-swimming fish in the water zone
    const speedFactor = state.slowSwim ? 0.52 : 1.0;
    for (const f of state.fishes) {
      if (f.caught) continue;
      // Pause the fish being reeled/caught so line stays locked cleanly
      if (state.castAnim && (state.castAnim.phase === 'cast' || state.castAnim.phase === 'reel') && state.castAnim.fish.id === f.id) {
        continue;
      }

      const boost = now < f.boostUntil ? 1.8 : 1.0;
      f.x += f.vx * dt * speedFactor * boost;
      f.y += f.vy * dt * speedFactor + Math.sin(now * 0.0028 + f.phase) * 14 * dt;

      // Gently separate swimming fish so numbers never stack on top of each other
      for (const other of state.fishes) {
        if (other === f || other.caught) continue;
        if (state.castAnim && (state.castAnim.phase === 'cast' || state.castAnim.phase === 'reel') && state.castAnim.fish.id === other.id) {
          continue;
        }
        const dx = f.x - other.x;
        const dy = f.y - other.y;
        const minDx = 96;
        const minDy = 46;
        if (Math.abs(dx) < minDx && Math.abs(dy) < minDy) {
          const pushX = (dx >= 0 ? 1 : -1) * (minDx - Math.abs(dx)) * 0.65 * dt;
          const pushY = (dy >= 0 ? 1 : -1) * (minDy - Math.abs(dy)) * 1.15 * dt;
          f.x += pushX;
          f.y += pushY;
        }
      }

      if (f.x < 68) {
        f.x = 68;
        f.vx = Math.abs(f.vx);
        f.dir = 1;
      } else if (f.x > POND_W - 68) {
        f.x = POND_W - 68;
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

      // Gently calm speed back to normal cruising speed after boost
      if (now >= f.boostUntil && Math.abs(f.vx) > 65) {
        f.vx = f.dir * (38 + Math.random() * 18);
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
          const mouthX = anim.fish.x + anim.fish.dir * 42;
          const mouthY = anim.fish.y;
          const curX = rod.x + (mouthX - rod.x) * ease;
          const curY = rod.y + (mouthY - rod.y) * ease;
          const ctrlX = (rod.x + curX) / 2 - 25 * (1 - p);
          const ctrlY = Math.min(rod.y, curY) - 24 * (1 - p);

          dynLayer.innerHTML = `
            <path d="M ${rod.x} ${rod.y} Q ${ctrlX.toFixed(1)} ${ctrlY.toFixed(1)} ${curX.toFixed(1)} ${curY.toFixed(1)}"
                  fill="none" stroke="#451A03" stroke-width="2.4" stroke-linecap="round"/>
            <circle cx="${curX.toFixed(1)}" cy="${curY.toFixed(1)}" r="4" fill="#F59E0B" stroke="#451A03" stroke-width="1.3"/>
          `;

          if (p >= 1) {
            // Switch to reel phase!
            state.splashes.push({ x: mouthX, y: WATER_TOP_Y + 4, startTime: now, color: '#38BDF8' });
            anim.phase = 'reel';
            anim.startTime = now;
            anim.duration = 520;
            anim.startFishX = anim.fish.x;
            anim.startFishY = anim.fish.y;
            anim.endFishX = anim.boat.x - 58;
            anim.endFishY = anim.boat.y + 48;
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

          const hookX = curFishX + anim.fish.dir * 42;
          const hookY = curFishY;
          dynLayer.innerHTML = `
            <path d="M ${rod.x} ${rod.y} Q ${((rod.x + hookX) / 2 - 6).toFixed(1)} ${((rod.y + hookY) / 2).toFixed(1)} ${hookX.toFixed(1)} ${hookY.toFixed(1)}"
                  fill="none" stroke="#10B981" stroke-width="2.5" stroke-linecap="round"/>
          `;

          if (p >= 1) {
            // Complete catch!
            const caughtFish = anim.fish;
            const boat = anim.boat;
            caughtFish.caught = true;
            caughtFish.caughtX = anim.endFishX;
            caughtFish.caughtY = anim.endFishY;
            caughtFish.dir = 1;

            state.castAnim = null;
            state.caughtIds.add(boat.id);
            state.justCaughtId = boat.id;
            state.streak++;
            const gained = 10 + (state.streak > 1 ? (state.streak - 1) * 2 : 0);
            state.score += gained;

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
              showCongratsBanner(`🎉 Đúng rồi! ${state.table} × ${boat.mult} = ${boat.answer} (+${gained} điểm)`);
              showToast(`🎉 Đúng rồi! ${state.table} × ${boat.mult} = ${boat.answer} (+${gained} điểm)`, 'success');
            }
          }
        } else if (anim.phase === 'miss') {
          // Line shoots halfway toward missX/missY then snaps back!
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

    // 4. Water Splash Ripples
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

  // ---------------------------------------------------------------------------
  // EVENTS
  // ---------------------------------------------------------------------------
  function bindEvents() {
    container.querySelector('#btn-fish-start')?.addEventListener('click', startGame);
    container.querySelector('#btn-overlay-start')?.addEventListener('click', startGame);

    container.querySelector('#chk-slow-swim')?.addEventListener('change', (e) => {
      state.slowSwim = e.target.checked;
    });

    container.querySelector('#btn-fish-replay')?.addEventListener('click', () => {
      setupRound();
      soundEngine.playPop();
      render();
    });

    container.querySelector('#btn-next-table')?.addEventListener('click', () => {
      const nextTable = state.table < 9 ? state.table + 1 : 9;
      if (nextTable === state.table) {
        setupRound();
        render();
      } else if (typeof onSwitchModule === 'function') {
        onSwitchModule(`mult-${nextTable}`);
      }
    });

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
      if (nextTurnTimer) clearTimeout(nextTurnTimer);
    },
  };
}
