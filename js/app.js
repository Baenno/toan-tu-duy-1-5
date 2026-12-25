import { CURRICULUM, getGradeConfig } from './data/curriculum.js';
import { mountCounting2D } from './modules/counting-2d.js';
import { mountCountingCubes3D } from './modules/counting-cubes-3d.js';
import { mountProbability3D } from './modules/probability-3d.js';
import { mountMultiplicationFishing } from './modules/multiplication-fishing.js';
import { soundEngine } from './utils/audio.js';

const COUNTING_SUBMODULES = [
  { id: 'segments', label: 'Đếm đoạn thẳng', icon: '📏' },
  { id: 'triangles', label: 'Đếm tam giác', icon: '📐' },
  { id: 'squares', label: 'Đếm hình vuông', icon: '🟦' },
  { id: 'rectangles', label: 'Đếm hình chữ nhật', icon: '▭' },
  { id: 'cubes', label: 'Đếm hình lập phương', icon: '🧊', badge: '3D' },
];

const MODULE_TITLES = {
  segments: 'Đếm đoạn thẳng',
  triangles: 'Đếm tam giác',
  squares: 'Đếm hình vuông',
  rectangles: 'Đếm hình chữ nhật',
  cubes: 'Đếm hình lập phương 3D',
  dice: 'Tung xúc xắc 3D',
  coin: 'Tung đồng xu 3D',
  'mult-2': 'Bảng nhân 2',
  'mult-3': 'Bảng nhân 3',
  'mult-4': 'Bảng nhân 4',
  'mult-5': 'Bảng nhân 5',
  'mult-6': 'Bảng nhân 6',
  'mult-7': 'Bảng nhân 7',
  'mult-8': 'Bảng nhân 8',
  'mult-9': 'Bảng nhân 9',
};

function getSubModulesForTopic(topic) {
  if (topic?.subModules?.length) return topic.subModules;
  return COUNTING_SUBMODULES;
}

function readInitialStateFromUrl() {
  let grade = 1;
  let topicId = 'counting-basic';
  let module = 'segments';
  try {
    const search = new URLSearchParams(window.location.search);
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const rawGrade = Number(search.get('grade') || search.get('lop') || hash.get('grade'));
    const rawTopic = search.get('topic') || hash.get('topic');
    const rawModule = search.get('module') || search.get('bai') || hash.get('module');

    if (Number.isInteger(rawGrade) && rawGrade >= 1 && rawGrade <= 5) {
      grade = rawGrade;
    }

    const gradeCfg = getGradeConfig(grade);
    const readyTopics = gradeCfg.topics.filter((t) => t.status === 'ready');

    if (rawTopic && readyTopics.some((t) => t.id === rawTopic)) {
      topicId = rawTopic;
    } else if (rawModule === 'dice' || rawModule === 'coin') {
      const probTopic = readyTopics.find((t) => t.id === 'g5-probability');
      if (probTopic) topicId = probTopic.id;
    } else if (rawModule && rawModule.startsWith('mult-')) {
      const multTopic = readyTopics.find((t) => t.id === 'multiplication-fishing');
      if (multTopic) topicId = multTopic.id;
    } else if (!readyTopics.some((t) => t.id === topicId)) {
      topicId = readyTopics[0]?.id || 'counting-basic';
    }

    const activeTopic = readyTopics.find((t) => t.id === topicId) || readyTopics[0];
    const validSubs = getSubModulesForTopic(activeTopic);
    if (rawModule && validSubs.some((m) => m.id === rawModule)) {
      module = rawModule;
    } else {
      module = activeTopic.defaultModule || validSubs[0].id;
    }
  } catch {
    // Ignore malformed URL params in restricted environments
  }
  return { grade, topicId, module, presentation: false };
}

const appState = readInitialStateFromUrl();
let currentController = null;

const workspaceMain = document.getElementById('workspace-main');
const gradeTabs = document.querySelectorAll('.grade-tab');
const moduleTabsEl = document.getElementById('module-tabs');
const topicSwitcherEl = document.getElementById('topic-switcher');
const currentGradeBadge = document.getElementById('current-grade-badge');

function syncUrlAndTitle() {
  const gradeCfg = getGradeConfig(appState.grade);
  const modTitle = MODULE_TITLES[appState.module] || 'Toán Tư Duy';
  document.title = `${gradeCfg.label} • ${modTitle} | Toán Tư Duy Studio`;
  try {
    const url = new URL(window.location.href);
    url.searchParams.set('grade', String(appState.grade));
    url.searchParams.set('topic', appState.topicId);
    url.searchParams.set('module', appState.module);
    window.history.replaceState(null, '', url.toString());
  } catch {
    // Ignore if history API is unavailable
  }
}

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

function renderTopicAndModuleTabs(gradeCfg, activeTopic) {
  const readyTopics = gradeCfg.topics.filter((t) => t.status === 'ready');

  if (readyTopics.length <= 1) {
    topicSwitcherEl.innerHTML = `<span class="topic-name" id="current-topic-name">${activeTopic.title}</span>`;
  } else {
    topicSwitcherEl.innerHTML = readyTopics
      .map(
        (t) => `
        <button class="topic-switch-btn ${t.id === activeTopic.id ? 'is-active' : ''}" data-topic-id="${t.id}">
          <span>${t.id === 'g5-probability' ? '🎲' : t.id === 'multiplication-fishing' ? '🎣' : '📐'}</span>
          <span>${t.title}</span>
        </button>
      `
      )
      .join('');

    topicSwitcherEl.querySelectorAll('[data-topic-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextTopicId = btn.dataset.topicId;
        if (nextTopicId === appState.topicId) return;
        appState.topicId = nextTopicId;
        const nextTopic = readyTopics.find((t) => t.id === nextTopicId) || readyTopics[0];
        appState.module = nextTopic.defaultModule || getSubModulesForTopic(nextTopic)[0].id;
        soundEngine.playPop();
        mountCurrentModule();
      });
    });
  }

  const subModules = getSubModulesForTopic(activeTopic);
  if (!subModules.some((m) => m.id === appState.module)) {
    appState.module = activeTopic.defaultModule || subModules[0].id;
  }

  moduleTabsEl.innerHTML = subModules
    .map(
      (m) => `
      <button class="module-tab ${m.id === appState.module ? 'is-active' : ''}" data-module="${m.id}" role="tab">
        <span class="m-icon">${m.icon}</span>
        <span>${m.label}</span>
        ${m.badge ? `<span class="badge-3d">${m.badge}</span>` : ''}
      </button>
    `
    )
    .join('');

  moduleTabsEl.querySelectorAll('.module-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mod = btn.dataset.module;
      if (mod === appState.module) return;
      appState.module = mod;
      soundEngine.playPop();
      mountCurrentModule();
    });
  });
}

function mountCurrentModule() {
  if (currentController && typeof currentController.destroy === 'function') {
    currentController.destroy();
    currentController = null;
  }

  const gradeCfg = getGradeConfig(appState.grade);
  const readyTopics = gradeCfg.topics.filter((t) => t.status === 'ready');
  let activeTopic = readyTopics.find((t) => t.id === appState.topicId);
  if (!activeTopic) {
    activeTopic = readyTopics[0];
    appState.topicId = activeTopic.id;
  }

  currentGradeBadge.textContent = gradeCfg.label;
  gradeTabs.forEach((btn) => {
    btn.classList.toggle('is-active', Number(btn.dataset.grade) === appState.grade);
  });

  renderTopicAndModuleTabs(gradeCfg, activeTopic);
  syncUrlAndTitle();

  if (appState.topicId === 'g5-probability') {
    currentController = mountProbability3D(workspaceMain, {
      moduleType: appState.module,
      showToast,
    });
  } else if (appState.topicId === 'multiplication-fishing') {
    currentController = mountMultiplicationFishing(workspaceMain, {
      moduleType: appState.module,
      onSwitchModule: (nextMod) => {
        appState.module = nextMod;
        mountCurrentModule();
      },
      showToast,
    });
  } else if (appState.module === 'cubes') {
    currentController = mountCountingCubes3D(workspaceMain, {
      gradeConfig: activeTopic,
      showToast,
    });
  } else {
    currentController = mountCounting2D(workspaceMain, {
      moduleType: appState.module,
      gradeConfig: activeTopic,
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
    const gradeCfg = getGradeConfig(g);
    const readyTopics = gradeCfg.topics.filter((t) => t.status === 'ready');
    if (!readyTopics.some((t) => t.id === appState.topicId)) {
      appState.topicId = readyTopics[0].id;
      appState.module = readyTopics[0].defaultModule || getSubModulesForTopic(readyTopics[0])[0].id;
    }
    soundEngine.playPop();
    showToast(`Đã chuyển sang chương trình ${gradeCfg.label}`, 'info');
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
                  t.status === 'ready' ? `data-jump-grade="${g.grade}" data-jump-topic="${t.id}"` : ''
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
      appState.topicId = el.dataset.jumpTopic || 'counting-basic';
      const gradeCfg = getGradeConfig(appState.grade);
      const t = gradeCfg.topics.find((x) => x.id === appState.topicId);
      appState.module = t?.defaultModule || getSubModulesForTopic(t)[0].id;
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
