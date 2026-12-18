import { CURRICULUM, getGradeConfig } from './data/curriculum.js';
import { mountCounting2D } from './modules/counting-2d.js';
import { mountCountingCubes3D } from './modules/counting-cubes-3d.js';
import { soundEngine } from './utils/audio.js';

const VALID_MODULES = new Set(['segments', 'triangles', 'squares', 'rectangles', 'cubes']);
const MODULE_TITLES = {
  segments: 'Đếm đoạn thẳng',
  triangles: 'Đếm tam giác',
  squares: 'Đếm hình vuông',
  rectangles: 'Đếm hình chữ nhật',
  cubes: 'Đếm hình lập phương 3D',
};

function readInitialStateFromUrl() {
  let grade = 1;
  let module = 'segments';
  try {
    const search = new URLSearchParams(window.location.search);
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const rawGrade = Number(search.get('grade') || search.get('lop') || hash.get('grade'));
    const rawModule = search.get('module') || search.get('bai') || hash.get('module');
    if (Number.isInteger(rawGrade) && rawGrade >= 1 && rawGrade <= 5) {
      grade = rawGrade;
    }
    if (rawModule && VALID_MODULES.has(rawModule)) {
      module = rawModule;
    }
  } catch {
    // Ignore malformed URL params in restricted environments
  }
  return { grade, module, presentation: false };
}

const appState = readInitialStateFromUrl();

let currentController = null;

function syncUrlAndTitle() {
  const gradeCfg = getGradeConfig(appState.grade);
  const modTitle = MODULE_TITLES[appState.module] || 'Toán Tư Duy';
  document.title = `${gradeCfg.label} • ${modTitle} | Toán Tư Duy Studio`;
  try {
    const url = new URL(window.location.href);
    url.searchParams.set('grade', String(appState.grade));
    url.searchParams.set('module', appState.module);
    window.history.replaceState(null, '', url.toString());
  } catch {
    // Ignore if history API is unavailable (e.g. file:// or sandboxed iframe)
  }
}

const workspaceMain = document.getElementById('workspace-main');
const gradeTabs = document.querySelectorAll('.grade-tab');
const moduleTabs = document.querySelectorAll('.module-tab');
const currentGradeBadge = document.getElementById('current-grade-badge');
const currentTopicName = document.getElementById('current-topic-name');

function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = `toast ${type === 'warn' ? 'is-warn' : type === 'success' ? 'is-success' : ''}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.2s ease';
    setTimeout(() => el.remove(), 220);
  }, 2600);
}

function mountCurrentModule() {
  if (currentController && typeof currentController.destroy === 'function') {
    currentController.destroy();
    currentController = null;
  }

  const gradeCfg = getGradeConfig(appState.grade);
  const countingTopic = gradeCfg.topics.find((t) => t.id === 'counting-basic');

  syncUrlAndTitle();

  currentGradeBadge.textContent = gradeCfg.label;
  currentTopicName.textContent = countingTopic ? countingTopic.title : 'Các bài toán đếm cơ bản';

  gradeTabs.forEach((btn) => {
    btn.classList.toggle('is-active', Number(btn.dataset.grade) === appState.grade);
  });
  moduleTabs.forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.module === appState.module);
  });

  if (appState.module === 'cubes') {
    currentController = mountCountingCubes3D(workspaceMain, {
      gradeConfig: countingTopic,
      showToast,
    });
  } else {
    currentController = mountCounting2D(workspaceMain, {
      moduleType: appState.module,
      gradeConfig: countingTopic,
      showToast,
    });
  }
}

// Grade switching
gradeTabs.forEach((btn) => {
  btn.addEventListener('click', () => {
    const g = Number(btn.dataset.grade);
    if (g === appState.grade) return;
    appState.grade = g;
    soundEngine.playPop();
    showToast(`Đã chuyển sang chương trình ${getGradeConfig(g).label}`, 'info');
    mountCurrentModule();
  });
});

// Sub-module switching
moduleTabs.forEach((btn) => {
  btn.addEventListener('click', () => {
    const mod = btn.dataset.module;
    if (mod === appState.module) return;
    appState.module = mod;
    soundEngine.playPop();
    mountCurrentModule();
  });
});

// Sound toggle
const btnSound = document.getElementById('btn-sound');
const soundIcon = document.getElementById('sound-icon');
btnSound.addEventListener('click', () => {
  soundEngine.enabled = !soundEngine.enabled;
  btnSound.classList.toggle('is-active', soundEngine.enabled);
  soundIcon.textContent = soundEngine.enabled ? '🔊' : '🔇';
  if (soundEngine.enabled) soundEngine.playPop();
});

// Presentation mode toggle
const btnPresent = document.getElementById('btn-present');
const presentLabel = document.getElementById('present-label');
const appShell = document.getElementById('app');

function updatePresentationUI() {
  appShell.classList.toggle('presentation-mode', appState.presentation);
  if (presentLabel) {
    presentLabel.textContent = appState.presentation ? 'Thu gọn' : 'Trình chiếu';
  }
}

btnPresent.addEventListener('click', () => {
  appState.presentation = !appState.presentation;
  updatePresentationUI();
  if (appState.presentation && document.documentElement.requestFullscreen) {
    document.documentElement.requestFullscreen().catch(() => {});
  } else if (!appState.presentation && document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  }
});

document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement && appState.presentation) {
    appState.presentation = false;
    updatePresentationUI();
  }
});

// Public Link Share button
async function copyTextFallback(text) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return true;
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  const ok = document.execCommand('copy');
  ta.remove();
  return ok;
}

const btnShare = document.getElementById('btn-share');
if (btnShare) {
  btnShare.addEventListener('click', async () => {
    syncUrlAndTitle();
    const shareUrl = window.location.href;
    const gradeCfg = getGradeConfig(appState.grade);
    const modTitle = MODULE_TITLES[appState.module] || 'Toán Tư Duy';
    soundEngine.playPop();

    const isCoarsePointer = window.matchMedia?.('(pointer: coarse)').matches;
    if (isCoarsePointer && navigator.share) {
      try {
        await navigator.share({
          title: `${gradeCfg.label} • ${modTitle} | Toán Tư Duy Studio`,
          text: `Mời vào học trực quan: ${gradeCfg.label} - ${modTitle}`,
          url: shareUrl,
        });
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }

    try {
      const copied = await copyTextFallback(shareUrl);
      if (copied) {
        showToast('Đã sao chép link! Ai có link đều bấm vào dùng được ngay.', 'success');
        return;
      }
    } catch {
      // Fallback below
    }
    window.prompt('Sao chép link để chia sẻ:', shareUrl);
  });
}

// Curriculum Roadmap Modal
const modal = document.getElementById('curriculum-modal');
const modalBody = document.getElementById('curriculum-modal-body');

function openCurriculumModal() {
  modalBody.innerHTML = `
    <div class="roadmap-grid">
      ${CURRICULUM.grades
        .map(
          (g) => `
          <div class="roadmap-grade-card">
            <h3>
              <span>${g.label}</span>
              <span style="font-size:0.72rem; font-weight:600; color:var(--ink-muted);">${g.topics.length} chủ đề</span>
            </h3>
            <p style="font-size:0.76rem; color:var(--ink-muted); margin:0 0 10px;">${g.subtitle}</p>
            ${g.topics
              .map(
                (t) => `
                <div class="roadmap-topic ${t.status === 'ready' ? 'is-ready' : ''}" ${
                  t.status === 'ready' ? `data-jump-grade="${g.grade}"` : ''
                }>
                  <div class="roadmap-topic-title">
                    <span>${t.title}</span>
                    <span class="status-pill ${t.status}">
                      ${t.status === 'ready' ? 'Sẵn sàng' : 'Sắp cập nhật'}
                    </span>
                  </div>
                  <div style="font-size:0.75rem; color:var(--ink-muted); margin-top:4px;">${t.description}</div>
                </div>
              `
              )
              .join('')}
          </div>
        `
        )
        .join('')}
    </div>
  `;

  modalBody.querySelectorAll('[data-jump-grade]').forEach((el) => {
    el.addEventListener('click', () => {
      appState.grade = Number(el.dataset.jumpGrade);
      modal.classList.add('hidden');
      mountCurrentModule();
    });
  });

  modal.classList.remove('hidden');
}

document.getElementById('btn-curriculum').addEventListener('click', openCurriculumModal);
document.getElementById('close-curriculum-modal').addEventListener('click', () => modal.classList.add('hidden'));
modal.addEventListener('click', (e) => {
  if (e.target === modal) modal.classList.add('hidden');
});

// Initial boot
mountCurrentModule();
