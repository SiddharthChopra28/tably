/* ═══════════════════════════════════════════════════════════════
   STATE
═══════════════════════════════════════════════════════════════ */
const STORAGE_KEY = 'startpage_v2';

function uid() { return Math.random().toString(36).slice(2, 10); }

const defaultGroups = [
  {
    id: uid(), name: 'Work',
    links: [
      { id: uid(), name: 'GitHub',  url: 'https://github.com' },
      { id: uid(), name: 'Linear',  url: 'https://linear.app' },
      { id: uid(), name: 'Notion',  url: 'https://notion.so' },
      { id: uid(), name: 'Figma',   url: 'https://figma.com' },
    ]
  },
  {
    id: uid(), name: 'News',
    links: [
      { id: uid(), name: 'Hacker News', url: 'https://news.ycombinator.com' },
      { id: uid(), name: 'Reddit',      url: 'https://reddit.com' },
      { id: uid(), name: 'The Guardian',url: 'https://theguardian.com' },
    ]
  },
  {
    id: uid(), name: 'Media',
    links: [
      { id: uid(), name: 'YouTube', url: 'https://youtube.com' },
      { id: uid(), name: 'Spotify', url: 'https://open.spotify.com' },
      { id: uid(), name: 'Twitch',  url: 'https://twitch.tv' },
    ]
  },
];

const DEFAULT_BG = 'default-bg.jpg';

let state = {
  groups:  defaultGroups,
  columns: 3,
  theme:   'dark',
  bgUrl:   '',
  tint:    0,
  bgBlur:  0,
};

/* ═══════════════════════════════════════════════════════════════
   PERSIST
═══════════════════════════════════════════════════════════════ */
function save() {
  const toSave = { ...state };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
  } catch(e) {
    const slim = { ...toSave, bgUrl: toSave.bgUrl.startsWith('data:') ? '' : toSave.bgUrl };
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(slim)); } catch(e2) {}
  }
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    state = { ...state, ...parsed };
    // Ensure IDs
    state.groups = (state.groups || []).map(g => ({
      id: g.id || uid(),
      name: g.name || 'Links',
      links: (g.links || []).map(l => ({ id: l.id || uid(), name: l.name, url: l.url }))
    }));
  } catch(e) {}
}

/* ═══════════════════════════════════════════════════════════════
   CLOCK
═══════════════════════════════════════════════════════════════ */
const clockEl = document.getElementById('clock');
const dateEl  = document.getElementById('date');
const DAYS    = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const MONTHS  = ['January','February','March','April','May','June','July','August','September','October','November','December'];

function updateClock() {
  const now = new Date();
  const h = String(now.getHours()).padStart(2,'0');
  const m = String(now.getMinutes()).padStart(2,'0');
  clockEl.textContent = `${h}:${m}`;
  dateEl.textContent  = `${DAYS[now.getDay()]}, ${now.getDate()} ${MONTHS[now.getMonth()]} ${now.getFullYear()}`;
}
updateClock();
setInterval(updateClock, 1000);

/* ═══════════════════════════════════════════════════════════════
   APPLY STATE
═══════════════════════════════════════════════════════════════ */
const bgLayer      = document.getElementById('bg-layer');
const tintLayer    = document.getElementById('tint-layer');
const linksColumns = document.getElementById('links-columns');

function applyBackground() {
  const url = state.bgUrl || DEFAULT_BG;
  bgLayer.style.backgroundImage = `url("${url}")`;
}
function applyBlur() {
  bgLayer.style.filter = state.bgBlur > 0 ? `blur(${state.bgBlur}px)` : '';
  // Scale up slightly to hide blur edges
  bgLayer.style.transform = state.bgBlur > 0 ? `scale(${1 + state.bgBlur * 0.006})` : '';
}
function applyTint()  { tintLayer.style.opacity = (state.tint / 100).toFixed(2); }
function applyTheme() { document.body.classList.toggle('light-theme', state.theme === 'light'); }
function applyCols() {
  state.columns = state.groups.length;
  linksColumns.style.setProperty('--cols', state.columns);
}

function applyAll() {
  applyBackground(); applyTint(); applyBlur(); applyTheme(); applyCols();
  renderColumns();   syncSettingsUI();
}

/* ═══════════════════════════════════════════════════════════════
   FAVICON / INITIALS
═══════════════════════════════════════════════════════════════ */
function faviconUrl(url) {
  try {
    const u = new URL(url.startsWith('http') ? url : 'https://' + url);
    return `https://www.google.com/s2/favicons?domain=${u.hostname}&sz=32`;
  } catch { return null; }
}
function initials(name) {
  return (name || '?').split(' ').map(w => w[0]).join('').slice(0,2).toUpperCase();
}
function stringColor(str) {
  let h = 0;
  for (const c of (str || '')) h = ((h << 5) - h) + c.charCodeAt(0);
  const cols = ['#6366f1','#8b5cf6','#ec4899','#f59e0b','#10b981','#3b82f6','#ef4444','#14b8a6'];
  return cols[Math.abs(h) % cols.length];
}

function makeFavicon(link) {
  const src = faviconUrl(link.url);
  if (src) {
    const img = document.createElement('img');
    img.className = 'link-favicon';
    img.src = src; img.alt = '';
    img.onerror = function() { this.replaceWith(makePlaceholder(link.name)); };
    return img;
  }
  return makePlaceholder(link.name);
}
function makePlaceholder(name) {
  const el = document.createElement('div');
  el.className = 'link-favicon-placeholder';
  el.textContent = initials(name);
  el.style.background = stringColor(name);
  return el;
}

/* ═══════════════════════════════════════════════════════════════
   DRAG & DROP  (cross-panel support)
═══════════════════════════════════════════════════════════════ */
let dragInfo = null; // { linkId, fromGroupId }

function onRowDragStart(e, linkId, groupId) {
  dragInfo = { linkId, fromGroupId: groupId };
  e.dataTransfer.effectAllowed = 'move';
  e.currentTarget.classList.add('dragging');
}
function onRowDragEnd(e) {
  e.currentTarget.classList.remove('dragging');
  document.querySelectorAll('.link-row').forEach(r => r.classList.remove('drag-over'));
  document.querySelectorAll('.link-panel').forEach(p => p.classList.remove('drag-target'));
}
function onRowDragOver(e, linkId, groupId) {
  e.preventDefault();
  if (!dragInfo || (dragInfo.linkId === linkId)) return;
  document.querySelectorAll('.link-row').forEach(r => r.classList.remove('drag-over'));
  e.currentTarget.classList.add('drag-over');
}
function onRowDrop(e, targetLinkId, targetGroupId) {
  e.preventDefault();
  if (!dragInfo) return;
  const { linkId: srcLinkId, fromGroupId: srcGroupId } = dragInfo;
  if (srcLinkId === targetLinkId) return;

  const srcGroup = state.groups.find(g => g.id === srcGroupId);
  const tgtGroup = state.groups.find(g => g.id === targetGroupId);
  if (!srcGroup || !tgtGroup) return;

  const srcIdx = srcGroup.links.findIndex(l => l.id === srcLinkId);
  const [moved] = srcGroup.links.splice(srcIdx, 1);

  const tgtIdx = tgtGroup.links.findIndex(l => l.id === targetLinkId);
  tgtGroup.links.splice(tgtIdx, 0, moved);

  dragInfo = null;
  save(); renderColumns();
}

// Drop onto panel body (append to end)
function onPanelDragOver(e) {
  e.preventDefault();
  e.currentTarget.classList.add('drag-target');
}
function onPanelDragLeave(e) {
  if (!e.currentTarget.contains(e.relatedTarget)) {
    e.currentTarget.classList.remove('drag-target');
  }
}
function onPanelDrop(e, groupId) {
  e.preventDefault();
  e.currentTarget.classList.remove('drag-target');
  if (!dragInfo) return;
  const { linkId: srcLinkId, fromGroupId: srcGroupId } = dragInfo;
  if (srcGroupId === groupId) return; // only act if cross-panel

  const srcGroup = state.groups.find(g => g.id === srcGroupId);
  const tgtGroup = state.groups.find(g => g.id === groupId);
  if (!srcGroup || !tgtGroup) return;

  const srcIdx = srcGroup.links.findIndex(l => l.id === srcLinkId);
  const [moved] = srcGroup.links.splice(srcIdx, 1);
  tgtGroup.links.push(moved);

  dragInfo = null;
  save(); renderColumns();
}

/* ═══════════════════════════════════════════════════════════════
   RENDER
═══════════════════════════════════════════════════════════════ */
function renderColumns() {
  linksColumns.innerHTML = '';

  state.groups.forEach(group => {
    const panel = document.createElement('div');
    panel.className = 'link-panel';
    panel.dataset.gid = group.id;

    // Panel drop target (cross-panel drop to end)
    panel.addEventListener('dragover',  (e) => { if (dragInfo && dragInfo.fromGroupId !== group.id) onPanelDragOver(e); else e.preventDefault(); });
    panel.addEventListener('dragleave', onPanelDragLeave);
    panel.addEventListener('drop',      (e) => onPanelDrop(e, group.id));

    // Header
    const header = document.createElement('div');
    header.className = 'panel-header';

    const titleInput = document.createElement('input');
    titleInput.type = 'text';
    titleInput.className = 'panel-title';
    titleInput.value = group.name;
    titleInput.spellcheck = false;
    titleInput.addEventListener('change', () => {
      group.name = titleInput.value.trim() || 'Links';
      titleInput.value = group.name;
      save();
    });
    titleInput.addEventListener('keydown', e => { if (e.key === 'Enter') titleInput.blur(); });

    // Prevent click on title from propagating as panel click
    titleInput.addEventListener('click', e => e.stopPropagation());

    const headerRight = document.createElement('div');
    headerRight.style.display = 'flex';
    headerRight.style.gap = '4px';
    headerRight.style.alignItems = 'center';

    const addBtn = document.createElement('button');
    addBtn.className = 'panel-add-btn';
    addBtn.title = 'Add link';
    addBtn.textContent = '+';
    addBtn.addEventListener('click', () => openLinkModal(null, group.id));

    const delGroupBtn = document.createElement('button');
    delGroupBtn.className = 'panel-add-btn';
    delGroupBtn.title = 'Delete column';
    delGroupBtn.style.fontSize = '12px';
    delGroupBtn.style.color = 'var(--danger)';
    delGroupBtn.textContent = '✕';
    delGroupBtn.style.display = 'none';
    delGroupBtn.addEventListener('click', () => {
      if (state.groups.length <= 1) { showToast("Can't delete the last column"); return; }
      state.groups = state.groups.filter(g => g.id !== group.id);
      save(); renderColumns();
    });

    // Show delete on header hover
    header.addEventListener('mouseenter', () => delGroupBtn.style.display = 'flex');
    header.addEventListener('mouseleave', () => delGroupBtn.style.display = 'none');

    headerRight.appendChild(delGroupBtn);
    headerRight.appendChild(addBtn);
    header.appendChild(titleInput);
    header.appendChild(headerRight);
    panel.appendChild(header);

    // Link rows — wrapped in scrollable body
    const ROW_H       = 44;   // min-height of each link row (px)
    const HEADER_H    = 42;   // panel header height (px)
    const CAP_RATIO   = 0.50; // 60% of viewport height
    const maxBodyH    = Math.floor(window.innerHeight * CAP_RATIO) - HEADER_H;
    const naturalBodyH = group.links.length * ROW_H;

    const body = document.createElement('div');
    body.className = 'panel-body';
    if (naturalBodyH > maxBodyH) {
      body.style.maxHeight = maxBodyH + 'px';
    }

    group.links.forEach(link => {
      const row = document.createElement('div');
      row.className = 'link-row';
      row.draggable = true;
      row.dataset.lid = link.id;

      row.appendChild(makeFavicon(link));

      const name = document.createElement('div');
      name.className = 'link-row-name';
      name.textContent = link.name;
      row.appendChild(name);

      const actions = document.createElement('div');
      actions.className = 'row-actions';

      const editBtn = document.createElement('button');
      editBtn.className = 'row-action-btn';
      editBtn.title = 'Edit'; editBtn.textContent = '✎';
      editBtn.addEventListener('click', e => { e.stopPropagation(); openLinkModal(link.id, group.id); });

      const delBtn = document.createElement('button');
      delBtn.className = 'row-action-btn del';
      delBtn.title = 'Delete'; delBtn.textContent = '✕';
      delBtn.addEventListener('click', e => {
        e.stopPropagation();
        group.links = group.links.filter(l => l.id !== link.id);
        save(); renderColumns();
      });

      actions.appendChild(editBtn);
      actions.appendChild(delBtn);
      row.appendChild(actions);

      row.addEventListener('click', () => {
        const url = link.url.startsWith('http') ? link.url : 'https://' + link.url;
        window.location.href = url;
      });

      row.addEventListener('dragstart', e => onRowDragStart(e, link.id, group.id));
      row.addEventListener('dragend',   e => onRowDragEnd(e));
      row.addEventListener('dragover',  e => onRowDragOver(e, link.id, group.id));
      row.addEventListener('drop',      e => { e.stopPropagation(); onRowDrop(e, link.id, group.id); });

      body.appendChild(row);
    });

    panel.appendChild(body);
    linksColumns.appendChild(panel);
  });
}

/* ═══════════════════════════════════════════════════════════════
   LINK MODAL
═══════════════════════════════════════════════════════════════ */
const linkModalOverlay = document.getElementById('link-modal-overlay');
const linkModalTitle   = document.getElementById('link-modal-title');
const linkNameInput    = document.getElementById('link-name-input');
const linkUrlInput     = document.getElementById('link-url-input');

let editLinkId = null, editGroupId = null;

function openLinkModal(linkId, groupId) {
  editLinkId  = linkId;
  editGroupId = groupId;
  if (linkId) {
    const grp  = state.groups.find(g => g.id === groupId);
    const link = grp && grp.links.find(l => l.id === linkId);
    if (!link) return;
    linkModalTitle.textContent = 'Edit Link';
    linkNameInput.value = link.name;
    linkUrlInput.value  = link.url;
  } else {
    linkModalTitle.textContent = 'Add Link';
    linkNameInput.value = '';
    linkUrlInput.value  = '';
  }
  linkModalOverlay.classList.add('open');
  setTimeout(() => linkNameInput.focus(), 80);
}

function closeLinkModal() { linkModalOverlay.classList.remove('open'); }

function saveLinkModal() {
  const name = linkNameInput.value.trim();
  const url  = linkUrlInput.value.trim();
  if (!name || !url) { showToast('Name and URL are required'); return; }
  const grp = state.groups.find(g => g.id === editGroupId);
  if (!grp) return;
  if (editLinkId) {
    const idx = grp.links.findIndex(l => l.id === editLinkId);
    if (idx >= 0) grp.links[idx] = { id: editLinkId, name, url };
  } else {
    grp.links.push({ id: uid(), name, url });
  }
  save(); renderColumns(); renderColManager(); closeLinkModal();
}

document.getElementById('link-modal-close').addEventListener('click', closeLinkModal);
document.getElementById('link-cancel-btn').addEventListener('click',  closeLinkModal);
document.getElementById('link-save-btn').addEventListener('click',    saveLinkModal);
linkModalOverlay.addEventListener('click', e => { if (e.target === linkModalOverlay) closeLinkModal(); });
linkUrlInput.addEventListener('keydown',  e => { if (e.key === 'Enter') saveLinkModal(); });
linkNameInput.addEventListener('keydown', e => { if (e.key === 'Enter') linkUrlInput.focus(); });

/* ═══════════════════════════════════════════════════════════════
   SETTINGS MODAL
═══════════════════════════════════════════════════════════════ */
const settingsOverlay = document.getElementById('modal-overlay');

document.getElementById('settings-btn').addEventListener('click', () => {
  settingsOverlay.classList.add('open');
  syncSettingsUI();
});
document.getElementById('modal-close-btn').addEventListener('click', () => settingsOverlay.classList.remove('open'));
settingsOverlay.addEventListener('click', e => { if (e.target === settingsOverlay) settingsOverlay.classList.remove('open'); });

/* ── Column Manager ── */
const colManager = document.getElementById('col-manager');

function renderColManager() {
  colManager.innerHTML = '';

  state.groups.forEach((group, gi) => {
    const panel = document.createElement('div');
    panel.className = 'cm-panel';

    // Header
    const header = document.createElement('div');
    header.className = 'cm-panel-header';

    const nameInput = document.createElement('input');
    nameInput.className = 'cm-panel-name';
    nameInput.value = group.name;
    nameInput.spellcheck = false;
    nameInput.addEventListener('change', () => {
      group.name = nameInput.value.trim() || 'Links';
      nameInput.value = group.name;
      save(); renderColumns();
    });
    nameInput.addEventListener('keydown', e => { if (e.key === 'Enter') nameInput.blur(); });

    const delColBtn = document.createElement('button');
    delColBtn.className = 'cm-del-col-btn';
    delColBtn.title = 'Remove column';
    delColBtn.textContent = '✕';
    delColBtn.addEventListener('click', () => {
      state.groups = state.groups.filter(g => g.id !== group.id);
      state.columns = Math.max(0, Math.min(state.columns, state.groups.length));
      save(); applyCols(); renderColumns(); renderColManager();
    });

    header.appendChild(nameInput);
    header.appendChild(delColBtn);
    panel.appendChild(header);

    // Link list
    const linkList = document.createElement('div');
    linkList.className = 'cm-link-list';

    group.links.forEach(link => {
      const row = document.createElement('div');
      row.className = 'cm-link-row';

      const nameEl = document.createElement('div');
      nameEl.className = 'cm-link-name';
      nameEl.textContent = link.name;

      const urlEl = document.createElement('div');
      urlEl.className = 'cm-link-url';
      try { urlEl.textContent = new URL(link.url).hostname; } catch { urlEl.textContent = link.url; }

      const actions = document.createElement('div');
      actions.className = 'cm-link-actions';

      const editBtn = document.createElement('button');
      editBtn.className = 'cm-icon-btn';
      editBtn.title = 'Edit';
      editBtn.textContent = '✎';
      editBtn.addEventListener('click', () => {
        openLinkModal(link.id, group.id);
      });

      const delBtn = document.createElement('button');
      delBtn.className = 'cm-icon-btn del';
      delBtn.title = 'Delete';
      delBtn.textContent = '✕';
      delBtn.addEventListener('click', () => {
        group.links = group.links.filter(l => l.id !== link.id);
        save(); renderColumns(); renderColManager();
      });

      actions.appendChild(editBtn);
      actions.appendChild(delBtn);
      row.appendChild(nameEl);
      row.appendChild(urlEl);
      row.appendChild(actions);
      linkList.appendChild(row);
    });

    // Add link button
    const addLinkBtn = document.createElement('button');
    addLinkBtn.className = 'cm-add-link-btn';
    addLinkBtn.innerHTML = '<span style="font-size:14px;line-height:1">+</span> Add link';
    addLinkBtn.addEventListener('click', () => openLinkModal(null, group.id));
    linkList.appendChild(addLinkBtn);

    panel.appendChild(linkList);
    colManager.appendChild(panel);
  });

  // Add column button
  const addColBtn = document.createElement('button');
  addColBtn.className = 'cm-add-col-btn';
  addColBtn.innerHTML = '<span style="font-size:15px;line-height:1">+</span> Add column';
  if (state.groups.length >= 4) addColBtn.disabled = true;
  addColBtn.addEventListener('click', () => {
    if (state.groups.length >= 4) { showToast('Maximum 4 columns'); return; }
    state.groups.push({ id: uid(), name: 'Links', links: [] });
    state.columns = state.groups.length;
    save(); applyCols(); renderColumns(); renderColManager();
  });
  colManager.appendChild(addColBtn);
}

/* Theme */
document.getElementById('theme-dark').addEventListener('click',  () => setTheme('dark'));
document.getElementById('theme-light').addEventListener('click', () => setTheme('light'));
function setTheme(t) {
  state.theme = t; save(); applyTheme();
  document.getElementById('theme-dark').classList.toggle('active',  t === 'dark');
  document.getElementById('theme-light').classList.toggle('active', t === 'light');
}

/* Tint */
const tintSlider = document.getElementById('tint-slider');
const tintLabel  = document.getElementById('tint-label');
tintSlider.addEventListener('input', () => {
  state.tint = parseInt(tintSlider.value);
  tintLabel.textContent = state.tint + '%';
  applyTint(); save();
});

/* Blur */
const blurSlider = document.getElementById('blur-slider');
const blurLabel  = document.getElementById('blur-label');
blurSlider.addEventListener('input', () => {
  state.bgBlur = parseInt(blurSlider.value);
  blurLabel.textContent = state.bgBlur + 'px';
  applyBlur(); save();
});

/* BG */
document.getElementById('bg-set-btn').addEventListener('click', () => {
  const val = document.getElementById('bg-url-input').value.trim();
  if (!val) return;
  state.bgUrl = val; save(); applyBackground();
});
document.getElementById('bg-upload-btn').addEventListener('click', () => document.getElementById('bg-file-input').click());
document.getElementById('bg-file-input').addEventListener('change', e => {
  const file = e.target.files[0]; if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    state.bgUrl = ev.target.result;
    document.getElementById('bg-url-input').value = '';
    save(); applyBackground(); showToast('Background updated');
  };
  reader.readAsDataURL(file);
});
document.getElementById('bg-clear-btn').addEventListener('click', () => {
  state.bgUrl = '';
  state.bgBlur = 0;
  document.getElementById('bg-url-input').value = '';
  save(); applyBackground(); applyBlur();
  syncSettingsUI();
});

/* Export / Import */
document.getElementById('export-btn').addEventListener('click', () => {
  const data = {
    version: 2,
    exportedAt: new Date().toISOString(),
    groups: state.groups.map(g => ({
      id: g.id, name: g.name,
      links: g.links.map(({ id, name, url }) => ({ id, name, url }))
    }))
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url  = URL.createObjectURL(blob);
  const a    = Object.assign(document.createElement('a'), { href: url, download: 'tably-links.json' });
  a.click(); URL.revokeObjectURL(url);
  showToast('Links exported');
});

document.getElementById('import-btn').addEventListener('click', () => document.getElementById('import-file').click());
document.getElementById('import-file').addEventListener('change', e => {
  const file = e.target.files[0]; if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    try {
      const data = JSON.parse(ev.target.result);
      // Support both v2 (groups) and v1 (flat links)
      if (Array.isArray(data.groups)) {
        state.groups = data.groups.map(g => ({
          id: g.id || uid(), name: g.name || 'Links',
          links: (g.links || []).map(l => ({ id: l.id || uid(), name: l.name, url: l.url }))
        }));
      } else if (Array.isArray(data.links)) {
        state.groups = [{ id: uid(), name: 'Imported', links: data.links.map(l => ({ id: l.id || uid(), name: l.name, url: l.url })) }];
      } else throw new Error('unrecognized format');
      save(); renderColumns();
      showToast('Links imported');
    } catch(err) {
      showToast('Import failed — invalid JSON');
    }
    e.target.value = '';
  };
  reader.readAsText(file);
});

function syncSettingsUI() {
  renderColManager();
  document.getElementById('theme-dark').classList.toggle('active',  state.theme === 'dark');
  document.getElementById('theme-light').classList.toggle('active', state.theme === 'light');
  tintSlider.value      = state.tint;
  tintLabel.textContent = state.tint + '%';
  blurSlider.value      = state.bgBlur ?? 0;
  blurLabel.textContent = (state.bgBlur ?? 0) + 'px';
  document.getElementById('bg-url-input').value =
    (state.bgUrl && !state.bgUrl.startsWith('data:')) ? state.bgUrl : '';
}

/* ═══════════════════════════════════════════════════════════════
   TOAST
═══════════════════════════════════════════════════════════════ */
let toastTimer;
const toastEl = document.getElementById('toast');
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2200);
}

/* ═══════════════════════════════════════════════════════════════
   ESC KEY
═══════════════════════════════════════════════════════════════ */
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    settingsOverlay.classList.remove('open');
    closeLinkModal();
  }
});

/* ═══════════════════════════════════════════════════════════════
   INIT
═══════════════════════════════════════════════════════════════ */
load();
applyAll();
