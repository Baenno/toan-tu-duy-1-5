import { soundEngine } from '../utils/audio.js';

const MULTIPLIERS = [2, 3, 4, 5, 6, 7, 8, 9, 10];

// Boat coordinates (x, y) in 860x560 pond viewBox, arranged in 3 rows like the classic worksheet
const BOAT_SLOTS = [
  { x: 142, y: 100 },
  { x: 332, y: 106 },
  { x: 525, y: 98 },
  { x: 716, y: 102 },
  { x: 152, y: 204 },
  { x: 400, y: 214 },
  { x: 602, y: 192 },
  { x: 190, y: 292 },
  { x: 726, y: 274 },
];

// Fish coordinates (x, y) underwater in 860x560 pond viewBox
const FISH_SLOTS = [
  { x: 108, y: 446 },
  { x: 215, y: 500 },
  { x: 295, y: 404 },
  { x: 382, y: 472 },
  { x: 536, y: 502 },
  { x: 558, y: 396 },
  { x: 668, y: 452 },
  { x: 765, y: 504 },
  { x: 765, y: 378 },
];

// Hanging number token positions suspended along the sky/sides around the pond
const HANGING_SLOTS = [
  { x: 44, y: 38, stringTopY: 0 },
  { x: 234, y: 32, stringTopY: 0 },
  { x: 428, y: 32, stringTopY: 0 },
  { x: 622, y: 32, stringTopY: 0 },
  { x: 816, y: 38, stringTopY: 0 },
  { x: 44, y: 142, stringTopY: 0 },
  { x: 44, y: 248, stringTopY: 0 },
  { x: 816, y: 158, stringTopY: 0 },
  { x: 816, y: 274, stringTopY: 0 },
];

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildLinePath(rodX, rodY, hookX, hookY, index, tangled) {
  if (!tangled) {
    const midY = (rodY + hookY) / 2;
    return `M ${rodX} ${rodY} C ${rodX} ${midY}, ${hookX} ${midY}, ${hookX} ${hookY}`;
  }
  // Smooth organic fishing-line curves that cross cleanly like the worksheet
  const dx = hookX - rodX;
  const dy = hookY - rodY;
  const sway = (index % 2 === 0 ? 1 : -1) * (42 + (index % 3) * 26);
  const c1x = rodX + dx * 0.22 + sway;
  const c1y = rodY + dy * 0.42;
  const c2x = hookX - dx * 0.18 - sway * 0.75;
  const c2y = rodY + dy * 0.72;
  return `M ${rodX} ${rodY} C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${hookX} ${hookY}`;
}

export function mountMultiplicationFishing(container, { moduleType, onSwitchModule, showToast }) {
  const initialTable = Number(String(moduleType || '').replace('mult-', '')) || 3;

  const state = {
    table: Math.min(9, Math.max(2, initialTable)),
    tangledLines: true,
    highlightHint: true,
    caughtIds: new Set(), // multipliers already caught
    attempts: 0,
    wrongAttempts: 0,
    selectedTokenId: null, // tap-to-place fallback
    hoveredPairId: null,
    dragging: null, // { id, value, startClientX, startClientY, dx, dy, overFishId }
    justCaughtId: null,
    pairs: [],
    tokens: [],
    confetti: [],
  };

  function setupRound() {
    state.caughtIds.clear();
    state.attempts = 0;
    state.wrongAttempts = 0;
    state.selectedTokenId = null;
    state.hoveredPairId = null;
    state.dragging = null;
    state.justCaughtId = null;

    const shuffledMults = shuffleArray(MULTIPLIERS);
    const shuffledFishSlots = shuffleArray(FISH_SLOTS);
    const shuffledTokenMults = shuffleArray(MULTIPLIERS);

    state.pairs = shuffledMults.map((m, idx) => ({
      id: m,
      mult: m,
      answer: state.table * m,
      boat: { ...BOAT_SLOTS[idx] },
      fish: { ...shuffledFishSlots[idx] },
      curveSeed: idx,
    }));

    state.tokens = shuffledTokenMults.map((m, idx) => ({
      id: `tok-${m}`,
      mult: m,
      value: state.table * m,
      slot: { ...HANGING_SLOTS[idx] },
    }));
  }

  setupRound();

  function render() {
    const total = MULTIPLIERS.length;
    const caughtCount = state.caughtIds.size;
    const allDone = caughtCount === total;

    container.innerHTML = `
      <div class="fish-game-shell">
        <!-- Toolbar -->
        <div class="fish-toolbar">
          <div class="fish-toolbar-left">
            <span class="fish-title-badge">🎣 Trò chơi Câu Cá Bảng Nhân ${state.table}</span>
            <span class="fish-instruction">Kéo các con số treo lơ lửng thả vào <strong>ô tròn trên thân con cá</strong> nối với phép nhân đúng!</span>
          </div>
          <div class="fish-toolbar-right">
            <div class="fish-stat-pill">
              <span>🐟 Đã câu:</span>
              <strong>${caughtCount}/${total}</strong>
            </div>
            <label class="fish-toggle">
              <input type="checkbox" id="chk-tangled" ${state.tangledLines ? 'checked' : ''} />
              <span>Dây câu đan xen</span>
            </label>
            <label class="fish-toggle">
              <input type="checkbox" id="chk-line-hint" ${state.highlightHint ? 'checked' : ''} />
              <span>Sáng dây khi rê chuột</span>
            </label>
            <button class="btn btn-xs btn-primary-soft" id="btn-fish-replay">🔄 Chơi lại</button>
          </div>
        </div>

        <!-- Main Game Board (Left Table + Right Pond) -->
        <div class="fish-board">
          <!-- Left Multiplication Table Card (mirrors the worksheet) -->
          <aside class="mult-card">
            <div class="mult-ribbon">
              <span class="mult-leaf" aria-hidden="true"></span>
              <span>nhân ${state.table}</span>
            </div>
            <div class="mult-sheet">
              ${MULTIPLIERS.map((m) => {
                const isCaught = state.caughtIds.has(m);
                const isJust = state.justCaughtId === m;
                const ans = state.table * m;
                return `
                  <div class="mult-row ${isCaught ? 'is-solved' : ''} ${isJust ? 'is-flash' : ''}" data-row-mult="${m}">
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
                      <div>🏆 Hoàn thành bảng nhân ${state.table}!</div>
                      <button class="btn btn-xs btn-emerald" id="btn-next-table" style="margin-top:6px; width:100%;">
                        ${state.table < 9 ? `Sang bảng nhân ${state.table + 1} ▶` : '🔄 Chơi lại bảng nhân 9'}
                      </button>
                    </div>`
                  : `<span>Mỗi khi câu được 1 chú cá, kết quả sẽ tự hiện trên bảng này.</span>`
              }
            </div>
          </aside>

          <!-- Right Interactive Pond SVG -->
          <div class="pond-stage" id="pond-stage">
            <svg id="pond-svg" class="pond-svg" viewBox="0 0 860 560" preserveAspectRatio="xMidYMid meet">
              <defs>
                <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#F0F9FF"/>
                  <stop offset="100%" stop-color="#FFFFFF"/>
                </linearGradient>
                <linearGradient id="waterGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#DFF4FF"/>
                  <stop offset="100%" stop-color="#BAE6FD"/>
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
              </defs>

              <!-- Sky & Pond Backdrop -->
              <rect x="0" y="0" width="860" height="325" fill="url(#skyGrad)"/>
              <path d="M 0 322 Q 55 313 110 322 T 220 322 T 330 322 T 440 322 T 550 322 T 660 322 T 770 322 T 860 322 L 860 560 L 0 560 Z" fill="url(#waterGrad)"/>
              <path d="M 0 322 Q 55 313 110 322 T 220 322 T 330 322 T 440 322 T 550 322 T 660 322 T 770 322 T 860 322" fill="none" stroke="#7DD3FC" stroke-width="2.5"/>

              <!-- Subtle Underwater Bubbles -->
              <g fill="rgba(255,255,255,0.55)">
                <circle cx="155" cy="405" r="5"/>
                <circle cx="165" cy="385" r="3"/>
                <circle cx="445" cy="435" r="6"/>
                <circle cx="458" cy="410" r="3.5"/>
                <circle cx="695" cy="395" r="4.5"/>
                <circle cx="315" cy="520" r="4"/>
              </g>

              <!-- Fishing Lines Layer -->
              <g id="lines-layer">
                ${state.pairs.map((p) => renderFishingLine(p)).join('')}
              </g>

              <!-- Boats with Puppy Captains Layer -->
              <g id="boats-layer">
                ${state.pairs.map((p) => renderBoat(p)).join('')}
              </g>

              <!-- Fish Layer -->
              <g id="fish-layer">
                ${state.pairs.map((p) => renderFish(p)).join('')}
              </g>

              <!-- Hanging Number Tokens Layer (un-caught) -->
              <g id="tokens-layer">
                ${state.tokens
                  .filter((t) => !state.caughtIds.has(t.mult))
                  .map((t) => renderHangingToken(t))
                  .join('')}
              </g>
            </svg>

            <!-- Congratulatory Floating Banner -->
            <div id="fish-congrats-banner" class="fish-congrats-banner hidden"></div>
          </div>
        </div>
      </div>
    `;

    bindEvents();
  }

  function getBoatAnchor(pair) {
    // Rod tip position relative to boat center
    const rodTipX = pair.boat.x - 62;
    const rodTipY = pair.boat.y - 36;
    return { rodTipX, rodTipY };
  }

  function getFishTargetPos(pair) {
    const isCaught = state.caughtIds.has(pair.id);
    if (isCaught) {
      // Reeled up just below the boat's rod above the water!
      return {
        x: pair.boat.x - 52,
        y: pair.boat.y + 34,
        isCaught: true,
      };
    }
    return {
      x: pair.fish.x,
      y: pair.fish.y,
      isCaught: false,
    };
  }

  function renderFishingLine(pair) {
    const { rodTipX, rodTipY } = getBoatAnchor(pair);
    const fishPos = getFishTargetPos(pair);
    // Hook sits right at mouth of fish (right side of fish, facing right)
    const hookX = fishPos.x + 56;
    const hookY = fishPos.y + 6;
    const isHover = state.highlightHint && state.hoveredPairId === pair.id;
    const isCaught = fishPos.isCaught;
    const d = isCaught
      ? `M ${rodTipX} ${rodTipY} Q ${(rodTipX + hookX) / 2 - 8} ${(rodTipY + hookY) / 2} ${hookX} ${hookY}`
      : buildLinePath(rodTipX, rodTipY, hookX, hookY, pair.curveSeed, state.tangledLines);

    return `
      <path
        d="${d}"
        class="fishing-line ${isHover ? 'is-highlighted' : ''} ${isCaught ? 'is-caught' : ''}"
        data-line-pair="${pair.id}"
        fill="none"
        stroke="${isCaught ? '#10B981' : isHover ? '#4F46E5' : '#6B4423'}"
        stroke-width="${isHover ? '3.4' : '2.1'}"
        stroke-linecap="round"
      />
    `;
  }

  function renderBoat(pair) {
    const { x, y } = pair.boat;
    const isCaught = state.caughtIds.has(pair.id);
    const isHover = state.highlightHint && state.hoveredPairId === pair.id;

    return `
      <g class="boat-group ${isCaught ? 'is-caught' : ''} ${isHover ? 'is-hovered' : ''}"
         data-pair-id="${pair.id}"
         transform="translate(${x}, ${y})">
        <!-- Water ripple under boat -->
        <ellipse cx="0" cy="24" rx="54" ry="7" fill="rgba(56, 189, 248, 0.25)"/>

        <!-- Fishing rod sticking out left -->
        <path d="M -22 2 Q -46 -28 -62 -36" fill="none" stroke="#451A03" stroke-width="3" stroke-linecap="round"/>

        <!-- Boat cabin glass (right side) -->
        <path d="M 8 -14 L 34 -14 L 44 2 L 6 2 Z" fill="#E0F2FE" stroke="#0369A1" stroke-width="2" stroke-linejoin="round"/>
        <line x1="23" y1="-14" x2="26" y2="2" stroke="#0369A1" stroke-width="1.8"/>

        <!-- Puppy Captain -->
        <g transform="translate(-8, -10)">
          <!-- Ears -->
          <ellipse cx="-14" cy="-3" rx="6" ry="9" transform="rotate(14 -14 -3)" fill="#A16207" stroke="#451A03" stroke-width="1.5"/>
          <ellipse cx="14" cy="-3" rx="6" ry="9" transform="rotate(-14 14 -3)" fill="#A16207" stroke="#451A03" stroke-width="1.5"/>
          <!-- Head -->
          <circle cx="0" cy="-2" r="14" fill="#FDE68A" stroke="#78350F" stroke-width="1.6"/>
          <!-- Eyes -->
          <circle cx="-5" cy="-5" r="2.2" fill="#1E293B"/>
          <circle cx="5" cy="-5" r="2.2" fill="#1E293B"/>
          <circle cx="-5.6" cy="-5.8" r="0.8" fill="#FFF"/>
          <circle cx="4.4" cy="-5.8" r="0.8" fill="#FFF"/>
          <!-- Muzzle & Nose -->
          <ellipse cx="0" cy="2" rx="6.5" ry="4.8" fill="#FFFBEB"/>
          <ellipse cx="0" cy="0" rx="2.6" ry="1.9" fill="#451A03"/>
          <path d="M -3 3 Q 0 6 3 3" fill="none" stroke="#451A03" stroke-width="1.3" stroke-linecap="round"/>
        </g>

        <!-- Red Boat Hull -->
        <path d="M -52 0 L 52 0 L 38 22 L -38 22 Z" fill="${isCaught ? '#10B981' : '#EF4444'}" stroke="#7F1D1D" stroke-width="2" stroke-linejoin="round" filter="url(#softShadow)"/>
        <path d="M -46 4 L 46 4" stroke="#DBEAFE" stroke-width="2.5" stroke-linecap="round"/>

        <!-- Equation on Boat Hull -->
        <text x="0" y="16" text-anchor="middle" fill="#FFFFFF" font-size="14" font-weight="800" font-family="Be Vietnam Pro, sans-serif">
          ${state.table} × ${pair.mult}${isCaught ? ` = ${pair.answer}` : ''}
        </text>
      </g>
    `;
  }

  function renderFish(pair) {
    const pos = getFishTargetPos(pair);
    const isCaught = pos.isCaught;
    const isJust = state.justCaughtId === pair.id;
    const isHover = state.highlightHint && state.hoveredPairId === pair.id;

    return `
      <g class="fish-group ${isCaught ? 'is-caught' : ''} ${isJust ? 'is-just-caught' : ''} ${isHover ? 'is-hovered' : ''}"
         data-fish-id="${pair.id}"
         transform="translate(${pos.x}, ${pos.y})">
        <!-- Hook on mouth (right side) -->
        <path d="M 46 0 Q 57 0 56 8 Q 55 15 47 13" fill="none" stroke="#1E293B" stroke-width="2.4" stroke-linecap="round"/>

        <!-- Tail fin (left) -->
        <path d="M -38 0 L -58 -15 Q -52 0 -58 15 Z" fill="url(#fishGold)" stroke="#92400E" stroke-width="1.6" stroke-linejoin="round"/>
        <!-- Top & Bottom fins -->
        <path d="M -14 -16 Q 0 -30 14 -18 Z" fill="url(#fishGold)" stroke="#92400E" stroke-width="1.4"/>
        <path d="M -6 17 Q 4 27 12 16 Z" fill="url(#fishGold)" stroke="#92400E" stroke-width="1.4"/>

        <!-- Fish Body (Blue-to-Yellow) -->
        <ellipse cx="0" cy="0" rx="44" ry="22" fill="url(#fishBodyBlue)" stroke="#075985" stroke-width="1.8" filter="url(#softShadow)"/>
        <!-- Yellow Head Patch -->
        <path d="M 14 -20 C 34 -16, 44 -8, 44 0 C 44 8, 34 16, 14 20 C 22 10, 22 -10, 14 -20 Z" fill="url(#fishGold)"/>

        <!-- Eye -->
        <circle cx="29" cy="-5" r="4.5" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.3"/>
        <circle cx="30" cy="-5" r="2.1" fill="#0F172A"/>

        <!-- Circular Drop Slot on Fish Body -->
        <circle
          cx="-4" cy="0" r="17.5"
          class="fish-drop-circle"
          data-drop-fish="${pair.id}"
          fill="${isCaught ? '#ECFDF5' : '#EFF6FF'}"
          stroke="${isCaught ? '#10B981' : '#EC4899'}"
          stroke-width="${isCaught ? '2.8' : '2.2'}"
        />

        ${
          isCaught
            ? `<text x="-4" y="6" text-anchor="middle" fill="#047857" font-size="15" font-weight="800" font-family="JetBrains Mono, monospace">${pair.answer}</text>`
            : `<text x="-4" y="5" text-anchor="middle" fill="#94A3B8" font-size="13" font-weight="700">?</text>`
        }
      </g>
    `;
  }

  function renderHangingToken(token) {
    const { x, y, stringTopY } = token.slot;
    const isSel = state.selectedTokenId === token.id;
    return `
      <g class="hanging-token ${isSel ? 'is-selected' : ''}"
         data-token-id="${token.id}"
         data-token-mult="${token.mult}"
         data-token-val="${token.value}"
         data-base-x="${x}"
         data-base-y="${y}"
         transform="translate(${x}, ${y})">
        <!-- Hanging thread from top -->
        <line x1="0" y1="${stringTopY - y}" x2="0" y2="-22" stroke="#94A3B8" stroke-width="1.6" stroke-dasharray="3 3" class="token-string"/>
        <!-- Little knot / ring -->
        <circle cx="0" cy="-22" r="3.5" fill="#F59E0B" stroke="#B45309" stroke-width="1.2" class="token-knot"/>
        <!-- Floating Number Bubble -->
        <circle cx="0" cy="0" r="22" fill="${isSel ? '#EEF2FF' : '#FFFFFF'}" stroke="${isSel ? '#4F46E5' : '#F59E0B'}" stroke-width="3" filter="url(#softShadow)"/>
        <text x="0" y="6" text-anchor="middle" fill="#1E293B" font-size="16" font-weight="800" font-family="JetBrains Mono, monospace">${token.value}</text>
      </g>
    `;
  }

  function showCongratsBanner(pair) {
    const banner = container.querySelector('#fish-congrats-banner');
    if (!banner) return;
    banner.innerHTML = `
      <span>🎉 Tuyệt vời! <strong>${state.table} × ${pair.mult} = ${pair.answer}</strong> — Đã kéo cá lên!</span>
    `;
    banner.classList.remove('hidden');
    clearTimeout(banner._hideTimer);
    banner._hideTimer = setTimeout(() => {
      banner.classList.add('hidden');
    }, 2200);
  }

  function animateReelUp(pair) {
    const fishEl = container.querySelector(`[data-fish-id="${pair.id}"]`);
    const lineEl = container.querySelector(`[data-line-pair="${pair.id}"]`);
    if (!fishEl || !lineEl) return;

    const startX = pair.fish.x;
    const startY = pair.fish.y;
    const endX = pair.boat.x - 50;
    const endY = pair.boat.y + 34;
    const { rodTipX, rodTipY } = getBoatAnchor(pair);
    const duration = 520;
    const t0 = performance.now();

    function step(now) {
      const p = Math.min(1, (now - t0) / duration);
      const ease = 1 - Math.pow(1 - p, 3);
      const curX = startX + (endX - startX) * ease;
      const curY = startY + (endY - startY) * ease;
      fishEl.setAttribute('transform', `translate(${curX.toFixed(1)}, ${curY.toFixed(1)})`);
      const hookX = curX + 56;
      const hookY = curY + 6;
      lineEl.setAttribute(
        'd',
        `M ${rodTipX} ${rodTipY} Q ${((rodTipX + hookX) / 2 - 8).toFixed(1)} ${((rodTipY + hookY) / 2).toFixed(1)} ${hookX.toFixed(1)} ${hookY.toFixed(1)}`
      );
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function handleAnswerDrop(tokenMult, fishId) {
    const pair = state.pairs.find((p) => p.id === fishId);
    if (!pair || state.caughtIds.has(fishId)) return false;

    state.attempts++;
    const tokenVal = state.table * tokenMult;

    if (pair.answer === tokenVal) {
      state.caughtIds.add(pair.id);
      state.justCaughtId = pair.id;
      state.selectedTokenId = null;
      soundEngine.playSuccess();
      render();
      animateReelUp(pair);
      showCongratsBanner(pair);

      if (state.caughtIds.size === MULTIPLIERS.length) {
        showToast(`🏆 Xuất sắc! Em đã hoàn thành bảng nhân ${state.table} (${state.caughtIds.size}/${MULTIPLIERS.length})!`, 'success');
      } else {
        showToast(`🎉 Đúng rồi! ${state.table} × ${pair.mult} = ${pair.answer}`, 'success');
      }
      return true;
    } else {
      state.wrongAttempts++;
      soundEngine.playFall();
      const fishEl = container.querySelector(`[data-fish-id="${fishId}"]`);
      if (fishEl) {
        fishEl.classList.add('is-wrong-shake');
        setTimeout(() => fishEl.classList.remove('is-wrong-shake'), 420);
      }
      showToast(`Chưa đúng! Hãy lần theo dây câu xem chú cá này nối với thuyền phép nhân nào nhé.`, 'warn');
      return false;
    }
  }

  function bindEvents() {
    const svg = container.querySelector('#pond-svg');

    container.querySelector('#chk-tangled')?.addEventListener('change', (e) => {
      state.tangledLines = e.target.checked;
      render();
    });

    container.querySelector('#chk-line-hint')?.addEventListener('change', (e) => {
      state.highlightHint = e.target.checked;
      render();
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

    // Hover highlight on boats or fish to help trace fishing line
    svg.querySelectorAll('[data-pair-id], [data-fish-id]').forEach((el) => {
      const pid = Number(el.dataset.pairId || el.dataset.fishId);
      el.addEventListener('pointerenter', () => {
        if (state.dragging) return;
        state.hoveredPairId = pid;
        updateHoverClasses(svg);
      });
      el.addEventListener('pointerleave', () => {
        if (state.dragging) return;
        if (state.hoveredPairId === pid) {
          state.hoveredPairId = null;
          updateHoverClasses(svg);
        }
      });
    });

    // Tap-to-place fallback on fish
    svg.querySelectorAll('[data-fish-id]').forEach((el) => {
      el.addEventListener('click', () => {
        if (state.selectedTokenId == null) return;
        const tok = state.tokens.find((t) => t.id === state.selectedTokenId);
        const fid = Number(el.dataset.fishId);
        if (tok && !state.caughtIds.has(fid)) {
          handleAnswerDrop(tok.mult, fid);
        }
      });
    });

    // Pointer-based Drag & Drop for Hanging Number Tokens (works on mouse + touch)
    svg.querySelectorAll('.hanging-token').forEach((tokEl) => {
      tokEl.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        e.preventDefault();

        const tokId = tokEl.dataset.tokenId;
        const tokMult = Number(tokEl.dataset.tokenMult);
        const baseX = Number(tokEl.dataset.baseX);
        const baseY = Number(tokEl.dataset.baseY);

        // Move dragged token to top of SVG stack
        svg.appendChild(tokEl);
        tokEl.classList.add('is-dragging');
        const stringEl = tokEl.querySelector('.token-string');
        const knotEl = tokEl.querySelector('.token-knot');
        if (stringEl) stringEl.style.display = 'none';
        if (knotEl) knotEl.style.display = 'none';

        const ptStart = clientToSvgPoint(svg, e.clientX, e.clientY);
        state.dragging = {
          el: tokEl,
          id: tokId,
          mult: tokMult,
          baseX,
          baseY,
          offsetX: ptStart.x - baseX,
          offsetY: ptStart.y - baseY,
          moved: false,
          overFishId: null,
        };
        soundEngine.playPop();

        try {
          tokEl.setPointerCapture(e.pointerId);
        } catch {}
      });

      tokEl.addEventListener('pointermove', (e) => {
        if (!state.dragging || state.dragging.el !== tokEl) return;
        const pt = clientToSvgPoint(svg, e.clientX, e.clientY);
        const nx = pt.x - state.dragging.offsetX;
        const ny = pt.y - state.dragging.offsetY;

        if (Math.hypot(nx - state.dragging.baseX, ny - state.dragging.baseY) > 6) {
          state.dragging.moved = true;
        }
        tokEl.setAttribute('transform', `translate(${nx.toFixed(1)}, ${ny.toFixed(1)})`);

        // Hit-test against uncaught fish circular slots
        let hitFishId = null;
        let bestDist = 48;
        for (const pair of state.pairs) {
          if (state.caughtIds.has(pair.id)) continue;
          const fx = pair.fish.x - 4;
          const fy = pair.fish.y;
          const dist = Math.hypot(nx - fx, ny - fy);
          if (dist < bestDist) {
            bestDist = dist;
            hitFishId = pair.id;
          }
        }
        state.dragging.overFishId = hitFishId;
        svg.querySelectorAll('.fish-drop-circle').forEach((c) => {
          const fid = Number(c.dataset.dropFish);
          c.classList.toggle('is-drop-target', fid === hitFishId);
        });
      });

      const endDrag = (e) => {
        if (!state.dragging || state.dragging.el !== tokEl) return;
        const d = state.dragging;
        state.dragging = null;

        try {
          tokEl.releasePointerCapture(e.pointerId);
        } catch {}

        tokEl.classList.remove('is-dragging');
        svg.querySelectorAll('.fish-drop-circle').forEach((c) => c.classList.remove('is-drop-target'));

        if (d.overFishId !== null) {
          const matched = handleAnswerDrop(d.mult, d.overFishId);
          if (matched) return;
        }

        // If user merely clicked/tapped without dragging, toggle selected state for tap-to-place
        if (!d.moved) {
          state.selectedTokenId = state.selectedTokenId === d.id ? null : d.id;
          render();
          return;
        }

        // Snap back to hanging slot
        tokEl.setAttribute('transform', `translate(${d.baseX}, ${d.baseY})`);
        const stringEl = tokEl.querySelector('.token-string');
        const knotEl = tokEl.querySelector('.token-knot');
        if (stringEl) stringEl.style.display = '';
        if (knotEl) knotEl.style.display = '';
      };

      tokEl.addEventListener('pointerup', endDrag);
      tokEl.addEventListener('pointercancel', endDrag);
    });
  }

  function updateHoverClasses(svg) {
    svg.querySelectorAll('[data-line-pair]').forEach((el) => {
      const id = Number(el.dataset.linePair);
      const active = state.highlightHint && state.hoveredPairId === id;
      const caught = state.caughtIds.has(id);
      el.classList.toggle('is-highlighted', active);
      if (!caught) {
        el.setAttribute('stroke', active ? '#4F46E5' : '#6B4423');
        el.setAttribute('stroke-width', active ? '3.4' : '2.1');
      }
    });
    svg.querySelectorAll('[data-pair-id]').forEach((el) => {
      el.classList.toggle('is-hovered', state.highlightHint && Number(el.dataset.pairId) === state.hoveredPairId);
    });
    svg.querySelectorAll('[data-fish-id]').forEach((el) => {
      el.classList.toggle('is-hovered', state.highlightHint && Number(el.dataset.fishId) === state.hoveredPairId);
    });
  }

  function clientToSvgPoint(svg, clientX, clientY) {
    const ctm = svg.getScreenCTM();
    if (ctm) {
      const pt = svg.createSVGPoint();
      pt.x = clientX;
      pt.y = clientY;
      return pt.matrixTransform(ctm.inverse());
    }
    const rect = svg.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * 860,
      y: ((clientY - rect.top) / rect.height) * 560,
    };
  }

  render();

  return {
    destroy() {},
  };
}
