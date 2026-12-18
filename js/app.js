import { CURRICULUM, getGradeConfig } from './data/curriculum.js';
import { mountCounting2D } from './modules/counting-2d.js';
import { mountCountingCubes3D } from './modules/counting-cubes-3d.js';
import { soundEngine } from './utils/audio.js';

const appState = {
  grade: 1,
  module: 'segments', // 'segments' | 'triangles' | 'squares' | 'rectangles' | 'cubes'
  presentation: false,
};

let currentController = null;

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
const appShell = document.getElementById('app');
btnPresent.addEventListener('click', () => {
  appState.presentation = !appState.presentation;
  appShell.classList.toggle('presentation-mode', appState.presentation);
  if (appState.presentation && document.documentElement.requestFullscreen) {
    document.documentElement.requestFullscreen().catch(() => {});
  } else if (!appState.presentation && document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  }
});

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
