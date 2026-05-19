// ============================================================================
// ALMO — Suivi de chantier · Levée de réserves
// Until it's done.
// ============================================================================

let state = {
  projects: [],
  currentProjectId: null,
  currentTab: 0,
  editingProjectId: null,
  viewingReserveId: null,
  viewingPlanId: null,
  sortAsc: true,
  crSections: { cover: true, summary: true, reserves: true, controles: true, photos: true, plans: false }
};

let resPhotoData = null;
let projPhotoData = null;
let planFileData = null;
let planFileType = null;
let coverPhotoData = null;  // photo de couverture en cours d'édition
let lastPdfBlob = null;

// Helper : choisit la photo de couverture si elle existe, sinon la couleur
function projectBg(p) {
  if (p && p.coverPhoto) return `background-image:url("${p.coverPhoto}");background-size:cover;background-position:center;`;
  if (p && p.coverColor) return `background:${p.coverColor};`;
  return 'background:#1a1a1a;';
}

// Redimensionne une image dataURL pour ne pas saturer le localStorage
function resizeImage(dataUrl, maxW, maxH, quality, cb) {
  const img = new Image();
  img.onload = function () {
    let w = img.width, h = img.height;
    const ratio = Math.min(maxW / w, maxH / h, 1);
    w = Math.round(w * ratio);
    h = Math.round(h * ratio);
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);
    cb(canvas.toDataURL('image/jpeg', quality));
  };
  img.onerror = () => cb(dataUrl);
  img.src = dataUrl;
}

// ============================================================================
// PERSISTANCE
// ============================================================================
function saveState() {
  try { localStorage.setItem('almo_v4', JSON.stringify(state)); } catch (e) { console.warn('Save failed', e); }
}

function loadState() {
  try {
    const s = localStorage.getItem('almo_v4');
    if (s) state = { ...state, ...JSON.parse(s) };
  } catch (e) { console.warn('Load failed', e); }
}

function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2); }
function pad2(n) { return n < 10 ? '0' + n : '' + n; }
function escapeHtml(s) { return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function formatDate(d) { if (!d) return ''; const [y, m, day] = d.split('-'); return `${day}/${m}/${y}`; }
function todayFr() { const d = new Date(); return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`; }

// ============================================================================
// NAVIGATION
// ============================================================================
function goHome() {
  document.getElementById('screen-home').classList.remove('hidden');
  document.getElementById('screen-project').classList.add('hidden');
  renderHome();
  window.scrollTo(0, 0);
}

function openProject(id) {
  state.currentProjectId = id;
  state.currentTab = 0;
  document.getElementById('screen-home').classList.add('hidden');
  document.getElementById('screen-project').classList.remove('hidden');
  document.querySelectorAll('.tab-btn').forEach((b, idx) => b.classList.toggle('active', idx === 0));
  for (let t = 0; t < 6; t++) document.getElementById('tab-' + t).classList.toggle('hidden', t !== 0);
  updateFabLabel();
  renderProject();
  window.scrollTo(0, 0);
}

function goSearch() {
  const q = prompt('Rechercher un projet :');
  if (!q) return;
  const found = state.projects.find(p => p.name.toLowerCase().includes(q.toLowerCase()));
  if (found) openProject(found.id);
  else alert('Aucun projet trouvé pour : ' + q);
}

function toggleSort() {
  state.sortAsc = !state.sortAsc;
  document.getElementById('sort-link').textContent = state.sortAsc ? 'Tri A-Z ↕' : 'Tri Z-A ↕';
  renderHome();
}

// ============================================================================
// RENDER HOME
// ============================================================================
function renderHome() {
  const list = document.getElementById('projects-list');
  const empty = document.getElementById('home-empty');
  const projs = [...state.projects];
  if (state.sortAsc) projs.sort((a, b) => a.name.localeCompare(b.name));
  else projs.sort((a, b) => b.name.localeCompare(a.name));

  const totalRes = state.projects.reduce((a, p) => a + (p.reserves || []).length, 0);
  const levees = state.projects.reduce((a, p) => a + (p.reserves || []).filter(r => r.levee).length, 0);
  document.getElementById('stat-total').textContent = pad2(state.projects.length);
  document.getElementById('stat-reserves').textContent = pad2(totalRes);
  document.getElementById('stat-levees').textContent = pad2(levees);

  if (!projs.length) { list.innerHTML = ''; empty.classList.remove('hidden'); return; }
  empty.classList.add('hidden');

  const statusLabels = { en_cours: 'En cours', planifie: 'Planifié', reception: 'Réception', clos: 'Clos' };

  list.innerHTML = projs.map((p, i) => {
    const reserves = p.reserves || [];
    const openRes = reserves.filter(r => !r.levee).length;
    const bgStyle = projectBg(p);
    return `<div class="project-card" onclick="openProject('${p.id}')">
      <div class="project-card-cover" style="${bgStyle}">
        <div class="project-card-cover-overlay"></div>
        <div class="project-card-cover-num">N°${pad2(i + 1)}</div>
        <div style="position:absolute;top:14px;right:14px;font-size:28px;">${p.emoji || '🏗️'}</div>
      </div>
      <div class="project-card-inner">
        <div class="project-card-name">${escapeHtml(p.name)}</div>
        <div class="project-card-loc">${escapeHtml(p.addr || '—')}${p.client ? ' · ' + escapeHtml(p.client) : ''}</div>
        <div class="project-card-meta">
          <span class="tag tag-yellow">${statusLabels[p.status] || p.status}</span>
          ${openRes > 0 ? `<span class="tag tag-red">${openRes} Réserve${openRes > 1 ? 's' : ''}</span>` : '<span class="tag tag-green">Zéro Réserve</span>'}
        </div>
        <div class="progress-row">
          <div class="progress-bar"><div class="progress-fill" style="width:${p.avancement || 0}%"></div></div>
          <div class="progress-text">${p.avancement || 0}%</div>
        </div>
      </div>
    </div>`;
  }).join('');
}

// ============================================================================
// RENDER PROJECT
// ============================================================================
function renderProject() {
  const p = state.projects.find(x => x.id === state.currentProjectId);
  if (!p) { goHome(); return; }
  const idx = state.projects.findIndex(x => x.id === p.id);
  document.getElementById('proj-hero-bg').style.cssText = projectBg(p);
  document.getElementById('proj-hero-num').textContent = `PROJECT N°${pad2(idx + 1)} · ${p.emoji || ''}`;
  document.getElementById('proj-hero-title').textContent = p.name;
  document.getElementById('proj-hero-sub').textContent = [p.addr, p.client].filter(Boolean).join(' · ') || '—';
  document.getElementById('av-slider').value = p.avancement || 0;
  document.getElementById('av-pct').textContent = (p.avancement || 0) + '%';
  document.getElementById('av-bar-bottom').style.width = (p.avancement || 0) + '%';

  const cd = document.getElementById('comment-display');
  if (p.comment) { cd.textContent = p.comment; cd.classList.remove('placeholder'); }
  else { cd.textContent = "Appuyer pour ajouter un commentaire d'avancement…"; cd.classList.add('placeholder'); }

  renderReserves(p); renderControles(p); renderProjPhotos(p); renderPlans(p); renderControlesPreview(p);
  refreshCrCounts(p);
}

function refreshCrCounts(p) {
  document.getElementById('cr-count-reserves').textContent = pad2((p.reserves || []).length);
  document.getElementById('cr-count-controles').textContent = pad2((p.controles || []).length);
  document.getElementById('cr-count-photos').textContent = pad2((p.photos || []).length);
  document.getElementById('cr-count-plans').textContent = pad2((p.plans || []).length);
}

function renderReserves(p) {
  const reserves = p.reserves || [];
  const content = document.getElementById('reserves-content');
  const empty = document.getElementById('reserves-empty');
  if (!reserves.length) { content.innerHTML = ''; empty.classList.remove('hidden'); return; }
  empty.classList.add('hidden');
  const prioMap = { haute: { tag: 'tag-red', label: 'Haute', color: '#FF3B30' }, moyenne: { tag: 'tag-yellow', label: 'Moyenne', color: '#FFD60A' }, basse: { tag: 'tag-green', label: 'Basse', color: '#34C759' } };
  let html = '';
  const openRes = reserves.filter(r => !r.levee);
  const leveeRes = reserves.filter(r => r.levee);
  if (openRes.length) {
    html += `<div class="cat-header">À LEVER <span class="cat-header-count">/ ${pad2(openRes.length)}</span></div>`;
    openRes.forEach((r, i) => {
      const pr = prioMap[r.prio] || prioMap.moyenne;
      html += `<div class="reserve-item" onclick="viewReserve('${r.id}')">
        <div class="reserve-prio-strip" style="background:${pr.color}"></div>
        ${r.photo ? `<div class="reserve-photo-wrap"><img src="${r.photo}" alt=""></div>` : ''}
        <div class="reserve-info">
          <div class="reserve-lot">${escapeHtml(r.lot || 'Autre')} · N°${pad2(i + 1)}</div>
          <div class="reserve-loc">${escapeHtml(r.loc)}</div>
          <div class="reserve-desc">${escapeHtml(r.desc)}</div>
          <div class="reserve-meta"><span class="tag ${pr.tag}">${pr.label}</span></div>
        </div>
      </div>`;
    });
  }
  if (leveeRes.length) {
    html += `<div class="cat-header">LEVÉES <span class="cat-header-count">/ ${pad2(leveeRes.length)}</span></div>`;
    leveeRes.forEach((r) => {
      html += `<div class="reserve-item levee" onclick="viewReserve('${r.id}')">
        <div class="reserve-prio-strip" style="background:#34C759"></div>
        <div class="reserve-info">
          <div class="reserve-lot">${escapeHtml(r.lot || 'Autre')}</div>
          <div class="reserve-loc">${escapeHtml(r.loc)}</div>
          <div class="reserve-desc" style="text-decoration:line-through;">${escapeHtml(r.desc)}</div>
          <div class="reserve-meta"><span class="tag tag-green">✓ Levée</span></div>
        </div>
      </div>`;
    });
  }
  content.innerHTML = html;
}

function renderControles(p) {
  const ctrls = p.controles || [];
  const list = document.getElementById('controles-list');
  const empty = document.getElementById('controles-empty');
  if (!ctrls.length) { list.innerHTML = ''; empty.classList.remove('hidden'); return; }
  empty.classList.add('hidden');
  list.innerHTML = ctrls.map((c, i) => `
    <div class="ctrl-item ${c.done ? 'done' : ''}">
      <div class="ctrl-num">${pad2(i + 1)}</div>
      <div class="ctrl-text">
        <div class="ctrl-name">${escapeHtml(c.name)}</div>
        ${(c.date || c.resp) ? `<div class="ctrl-meta">${c.date ? formatDate(c.date) : ''}${c.date && c.resp ? ' · ' : ''}${escapeHtml(c.resp || '')}</div>` : ''}
      </div>
      <button class="ctrl-check ${c.done ? 'done' : ''}" onclick="toggleControle('${c.id}',event)">${c.done ? '✓' : ''}</button>
    </div>`).join('');
}

function renderControlesPreview(p) {
  const ctrls = (p.controles || []).filter(c => !c.done).slice(0, 3);
  const list = document.getElementById('controles-preview');
  list.innerHTML = ctrls.length ? ctrls.map((c, i) => `
    <div class="ctrl-item">
      <div class="ctrl-num">${pad2(i + 1)}</div>
      <div class="ctrl-text">
        <div class="ctrl-name">${escapeHtml(c.name)}</div>
        ${c.date ? `<div class="ctrl-meta">${formatDate(c.date)}</div>` : ''}
      </div>
    </div>`).join('') : '<div style="font-size:13px;color:var(--gray-text);padding:6px 0;font-weight:600;">Aucun contrôle en attente.</div>';
}

function renderProjPhotos(p) {
  const photos = p.photos || [];
  const grid = document.getElementById('proj-photos-grid');
  const empty = document.getElementById('photos-empty');
  if (!photos.length) { grid.innerHTML = ''; empty.classList.remove('hidden'); return; }
  empty.classList.add('hidden');
  grid.innerHTML = photos.map(ph => `
    <div class="photo-thumb">
      <img src="${ph.data}" alt="${escapeHtml(ph.caption || '')}">
      ${ph.caption ? `<div class="photo-thumb-caption">${escapeHtml(ph.caption)}</div>` : ''}
    </div>`).join('');
}

function renderPlans(p) {
  const plans = p.plans || [];
  const list = document.getElementById('plans-list');
  const empty = document.getElementById('plans-empty');
  if (!plans.length) { list.innerHTML = ''; empty.classList.remove('hidden'); return; }
  empty.classList.add('hidden');
  list.innerHTML = plans.map((pl, i) => {
    const isPdf = pl.type === 'pdf';
    return `<div class="plan-item" onclick="viewPlan('${pl.id}')">
      <div class="plan-preview">
        ${isPdf ? `<div style="color:var(--gray-text);font-size:42px;">📄</div>` : `<img src="${pl.data}" alt="">`}
        ${isPdf ? `<div class="plan-icon-overlay">PDF</div>` : ''}
      </div>
      <div class="plan-info">
        <div class="plan-num-tag">P-${pad2(i + 1)}</div>
        <div class="plan-text">
          <div class="plan-name">${escapeHtml(pl.name)}</div>
          <div class="plan-meta">${escapeHtml(pl.cat)}${pl.version ? ' · ' + escapeHtml(pl.version) : ''}</div>
        </div>
      </div>
    </div>`;
  }).join('');
}

// ============================================================================
// TABS & FAB
// ============================================================================
function switchTab(i) {
  state.currentTab = i;
  document.querySelectorAll('.tab-btn').forEach((b, idx) => b.classList.toggle('active', idx === i));
  for (let t = 0; t < 6; t++) document.getElementById('tab-' + t).classList.toggle('hidden', t !== i);
  updateFabLabel();
  if (i === 5) {
    const p = state.projects.find(x => x.id === state.currentProjectId);
    if (p) refreshCrCounts(p);
  }
}

function updateFabLabel() {
  const labels = { 1: 'Réserve', 2: 'Photo', 3: 'Plan', 4: 'Contrôle' };
  const tab = state.currentTab;
  const fab = document.getElementById('proj-fab');
  const lbl = document.getElementById('fab-label');
  if (labels[tab]) { fab.style.display = 'flex'; lbl.textContent = '+ ' + labels[tab]; }
  else { fab.style.display = 'none'; }
}

function fabAction() {
  const tab = state.currentTab;
  if (tab === 1) openNewReserve();
  else if (tab === 2) openAddPhoto();
  else if (tab === 3) openNewPlan();
  else if (tab === 4) openNewControle();
}

// ============================================================================
// PROJECT CRUD
// ============================================================================
function openNewProject() {
  state.editingProjectId = null;
  coverPhotoData = null;
  document.getElementById('modal-proj-num').textContent = 'NOUVEAU';
  document.getElementById('modal-proj-title').textContent = 'Projet';
  document.getElementById('save-proj-btn').textContent = 'Créer ↗';
  document.getElementById('input-proj-name').value = '';
  document.getElementById('input-proj-addr').value = '';
  document.getElementById('input-proj-client').value = '';
  document.getElementById('input-proj-status').value = 'en_cours';
  document.getElementById('delete-project-row').classList.add('hidden');
  resetCoverUI();
  selectEmoji('🏗️'); selectColor('#FFD60A');
  document.getElementById('modal-project').classList.remove('hidden');
}

function openEditProject() {
  const p = state.projects.find(x => x.id === state.currentProjectId);
  if (!p) return;
  state.editingProjectId = p.id;
  coverPhotoData = p.coverPhoto || null;
  document.getElementById('modal-proj-num').textContent = 'ÉDITION';
  document.getElementById('modal-proj-title').textContent = 'Modifier';
  document.getElementById('save-proj-btn').textContent = 'Enregistrer ↗';
  document.getElementById('input-proj-name').value = p.name || '';
  document.getElementById('input-proj-addr').value = p.addr || '';
  document.getElementById('input-proj-client').value = p.client || '';
  document.getElementById('input-proj-status').value = p.status || 'en_cours';
  document.getElementById('delete-project-row').classList.remove('hidden');
  if (coverPhotoData) showCoverPreview(coverPhotoData);
  else resetCoverUI();
  selectEmoji(p.emoji || '🏗️'); selectColor(p.coverColor || '#FFD60A');
  document.getElementById('modal-project').classList.remove('hidden');
}

// Helpers pour la photo de couverture
function showCoverPreview(data) {
  document.getElementById('cover-preview').src = data;
  document.getElementById('cover-preview-wrap').classList.remove('hidden');
  document.getElementById('cover-upload-area').classList.add('hidden');
}

function resetCoverUI() {
  document.getElementById('cover-preview').src = '';
  document.getElementById('cover-preview-wrap').classList.add('hidden');
  document.getElementById('cover-upload-area').classList.remove('hidden');
}

function handleCoverUpload(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function (ev) {
    resizeImage(ev.target.result, 1200, 800, 0.82, (resized) => {
      coverPhotoData = resized;
      showCoverPreview(resized);
    });
  };
  reader.readAsDataURL(file);
}

function removeCover() {
  coverPhotoData = null;
  resetCoverUI();
}

function deleteCurrentProject() {
  const p = state.projects.find(x => x.id === state.editingProjectId);
  if (!p) return;
  if (!confirm(`Supprimer définitivement le projet "${p.name}" ?`)) return;
  state.projects = state.projects.filter(x => x.id !== state.editingProjectId);
  closeModal('modal-project'); saveState(); goHome();
}

function saveProject() {
  const name = document.getElementById('input-proj-name').value.trim();
  if (!name) { alert('Le nom du projet est obligatoire'); return; }
  const data = {
    name,
    addr: document.getElementById('input-proj-addr').value.trim(),
    client: document.getElementById('input-proj-client').value.trim(),
    status: document.getElementById('input-proj-status').value,
    emoji: document.querySelector('.emoji-opt.selected')?.dataset.emoji || '🏗️',
    coverColor: document.querySelector('.color-opt.selected')?.dataset.color || '#FFD60A',
    coverPhoto: coverPhotoData || null,
    updatedAt: Date.now()
  };
  if (state.editingProjectId) {
    const idx = state.projects.findIndex(p => p.id === state.editingProjectId);
    if (idx >= 0) state.projects[idx] = { ...state.projects[idx], ...data };
    closeModal('modal-project'); saveState(); renderProject();
  } else {
    state.projects.push({ id: uid(), createdAt: Date.now(), avancement: 0, reserves: [], controles: [], photos: [], plans: [], comment: '', ...data });
    closeModal('modal-project'); saveState(); renderHome();
  }
  coverPhotoData = null;
}

// ============================================================================
// RESERVE CRUD
// ============================================================================
function openNewReserve() {
  resPhotoData = null;
  document.getElementById('input-res-loc').value = '';
  document.getElementById('input-res-lot').value = 'Gros œuvre';
  document.getElementById('input-res-desc').value = '';
  document.getElementById('input-res-prio').value = 'moyenne';
  document.getElementById('res-photo-preview').style.display = 'none';
  document.getElementById('modal-reserve').classList.remove('hidden');
}

function saveReserve() {
  const loc = document.getElementById('input-res-loc').value.trim();
  const desc = document.getElementById('input-res-desc').value.trim();
  if (!loc || !desc) { alert('Localisation et description obligatoires'); return; }
  const p = state.projects.find(x => x.id === state.currentProjectId);
  if (!p) return;
  if (!p.reserves) p.reserves = [];
  p.reserves.push({
    id: uid(), loc, desc,
    lot: document.getElementById('input-res-lot').value,
    prio: document.getElementById('input-res-prio').value,
    photo: resPhotoData || null, levee: false, createdAt: Date.now()
  });
  closeModal('modal-reserve'); saveState(); renderProject();
}

function viewReserve(id) {
  const p = state.projects.find(x => x.id === state.currentProjectId);
  const r = (p?.reserves || []).find(x => x.id === id);
  if (!r) return;
  state.viewingReserveId = id;
  const prioMap = { haute: { tag: 'tag-red', label: 'Haute' }, moyenne: { tag: 'tag-yellow', label: 'Moyenne' }, basse: { tag: 'tag-green', label: 'Basse' } };
  const pr = prioMap[r.prio] || prioMap.moyenne;
  document.getElementById('view-res-loc').textContent = r.loc;
  document.getElementById('view-res-meta-top').textContent = `RÉSERVE · ${r.lot || ''}`;
  document.getElementById('view-res-desc').textContent = r.desc;
  const ptag = document.getElementById('view-res-prio-tag');
  ptag.textContent = pr.label; ptag.className = 'tag ' + pr.tag;
  document.getElementById('view-res-lot-tag').textContent = r.lot || 'Autre';
  const photo = document.getElementById('view-res-photo');
  if (r.photo) { photo.src = r.photo; photo.style.display = 'block'; } else { photo.style.display = 'none'; }
  const leveeInfo = document.getElementById('view-res-levee-info');
  const leverBtn = document.getElementById('view-lever-btn');
  if (r.levee) { leveeInfo.classList.remove('hidden'); leverBtn.style.display = 'none'; }
  else { leveeInfo.classList.add('hidden'); leverBtn.style.display = ''; }
  document.getElementById('modal-view-reserve').classList.remove('hidden');
}

function leverCurrentReserve() {
  const p = state.projects.find(x => x.id === state.currentProjectId);
  const r = (p?.reserves || []).find(x => x.id === state.viewingReserveId);
  if (!r) return;
  r.levee = true; r.leveeAt = Date.now();
  closeModal('modal-view-reserve'); saveState(); renderProject();
}

function deleteCurrentReserve() {
  if (!confirm('Supprimer cette réserve ?')) return;
  const p = state.projects.find(x => x.id === state.currentProjectId);
  if (!p) return;
  p.reserves = (p.reserves || []).filter(r => r.id !== state.viewingReserveId);
  closeModal('modal-view-reserve'); saveState(); renderProject();
}

// ============================================================================
// CONTROLE CRUD
// ============================================================================
function openNewControle() {
  document.getElementById('input-ctrl-name').value = '';
  document.getElementById('input-ctrl-date').value = '';
  document.getElementById('input-ctrl-resp').value = '';
  document.getElementById('modal-controle').classList.remove('hidden');
}

function saveControle() {
  const name = document.getElementById('input-ctrl-name').value.trim();
  if (!name) { alert("L'intitulé est obligatoire"); return; }
  const p = state.projects.find(x => x.id === state.currentProjectId);
  if (!p) return;
  if (!p.controles) p.controles = [];
  p.controles.push({
    id: uid(), name,
    date: document.getElementById('input-ctrl-date').value,
    resp: document.getElementById('input-ctrl-resp').value.trim(),
    done: false, createdAt: Date.now()
  });
  closeModal('modal-controle'); saveState(); renderProject();
}

function toggleControle(id, e) {
  e.stopPropagation();
  const p = state.projects.find(x => x.id === state.currentProjectId);
  const c = (p?.controles || []).find(x => x.id === id);
  if (!c) return;
  c.done = !c.done;
  saveState(); renderProject();
}

// ============================================================================
// AVANCEMENT & COMMENT
// ============================================================================
function updateAvancement(val) {
  document.getElementById('av-pct').textContent = val + '%';
  document.getElementById('av-bar-bottom').style.width = val + '%';
  const p = state.projects.find(x => x.id === state.currentProjectId);
  if (p) { p.avancement = parseInt(val); saveState(); }
}

function editComment() {
  const p = state.projects.find(x => x.id === state.currentProjectId);
  document.getElementById('comment-edit').value = p?.comment || '';
  document.getElementById('comment-display').classList.add('hidden');
  document.getElementById('comment-edit-link').classList.add('hidden');
  document.getElementById('comment-edit').classList.remove('hidden');
  document.getElementById('comment-actions').classList.remove('hidden');
  document.getElementById('comment-actions').style.display = 'flex';
  setTimeout(() => document.getElementById('comment-edit').focus(), 50);
}

function cancelComment() {
  document.getElementById('comment-display').classList.remove('hidden');
  document.getElementById('comment-edit-link').classList.remove('hidden');
  document.getElementById('comment-edit').classList.add('hidden');
  document.getElementById('comment-actions').classList.add('hidden');
}

function saveComment() {
  const p = state.projects.find(x => x.id === state.currentProjectId);
  if (!p) return;
  p.comment = document.getElementById('comment-edit').value.trim();
  saveState(); renderProject(); cancelComment();
}

// ============================================================================
// PHOTOS
// ============================================================================
function openAddPhoto() {
  projPhotoData = null;
  document.getElementById('proj-photo-preview').style.display = 'none';
  document.getElementById('proj-photo-caption').value = '';
  document.getElementById('modal-photo').classList.remove('hidden');
}

function saveProjPhoto() {
  if (!projPhotoData) { alert('Sélectionnez une photo'); return; }
  const p = state.projects.find(x => x.id === state.currentProjectId);
  if (!p) return;
  if (!p.photos) p.photos = [];
  p.photos.push({ id: uid(), data: projPhotoData, caption: document.getElementById('proj-photo-caption').value.trim(), createdAt: Date.now() });
  closeModal('modal-photo'); saveState(); renderProjPhotos(p); refreshCrCounts(p);
}

// ============================================================================
// PLANS
// ============================================================================
function openNewPlan() {
  planFileData = null; planFileType = null;
  document.getElementById('input-plan-name').value = '';
  document.getElementById('input-plan-cat').value = 'Plan masse';
  document.getElementById('input-plan-version').value = '';
  document.getElementById('plan-file-preview').style.display = 'none';
  document.getElementById('modal-plan').classList.remove('hidden');
}

function handlePlanUpload(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function (ev) {
    planFileData = ev.target.result;
    planFileType = file.type === 'application/pdf' ? 'pdf' : 'image';
    const preview = document.getElementById('plan-file-preview');
    if (planFileType === 'image') { preview.src = planFileData; preview.style.display = 'block'; }
    else { preview.style.display = 'none'; alert('PDF sélectionné : ' + file.name); }
  };
  reader.readAsDataURL(file);
}

function savePlan() {
  const name = document.getElementById('input-plan-name').value.trim();
  if (!name) { alert('Le nom est obligatoire'); return; }
  if (!planFileData) { alert('Sélectionnez un fichier'); return; }
  const p = state.projects.find(x => x.id === state.currentProjectId);
  if (!p) return;
  if (!p.plans) p.plans = [];
  p.plans.push({
    id: uid(), name,
    cat: document.getElementById('input-plan-cat').value,
    version: document.getElementById('input-plan-version').value.trim(),
    data: planFileData, type: planFileType, createdAt: Date.now()
  });
  closeModal('modal-plan'); saveState(); renderPlans(p); refreshCrCounts(p);
}

function viewPlan(id) {
  const p = state.projects.find(x => x.id === state.currentProjectId);
  const pl = (p?.plans || []).find(x => x.id === id);
  if (!pl) return;
  state.viewingPlanId = id;
  document.getElementById('view-plan-cat').textContent = `PLAN · ${pl.cat.toUpperCase()}`;
  document.getElementById('view-plan-name').textContent = pl.name;
  document.getElementById('view-plan-version').textContent = pl.version || 'Sans version';
  const img = document.getElementById('view-plan-img');
  const fb = document.getElementById('view-plan-fallback');
  if (pl.type === 'image') { img.src = pl.data; img.style.display = 'block'; fb.classList.add('hidden'); }
  else { img.style.display = 'none'; fb.classList.remove('hidden'); }
  document.getElementById('modal-view-plan').classList.remove('hidden');
}

function deleteCurrentPlan() {
  if (!confirm('Supprimer ce plan ?')) return;
  const p = state.projects.find(x => x.id === state.currentProjectId);
  if (!p) return;
  p.plans = (p.plans || []).filter(x => x.id !== state.viewingPlanId);
  closeModal('modal-view-plan'); saveState(); renderPlans(p); refreshCrCounts(p);
}

// ============================================================================
// HELPERS UI
// ============================================================================
function triggerPhotoUpload(inputId) { document.getElementById(inputId).click(); }

function handlePhotoUpload(e, previewId, dataKey) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function (ev) {
    const data = ev.target.result;
    const preview = document.getElementById(previewId);
    preview.src = data; preview.style.display = 'block';
    if (dataKey === 'res-photo-data') resPhotoData = data;
    else if (dataKey === 'proj-photo-data') projPhotoData = data;
  };
  reader.readAsDataURL(file);
}

function closeModal(id) { document.getElementById(id).classList.add('hidden'); }

function selectEmoji(em) {
  document.querySelectorAll('.emoji-opt').forEach(el => el.classList.remove('selected'));
  const el = document.querySelector(`.emoji-opt[data-emoji="${em}"]`);
  if (el) el.classList.add('selected');
}

function selectColor(c) {
  document.querySelectorAll('.color-opt').forEach(el => el.classList.remove('selected'));
  const el = document.querySelector(`.color-opt[data-color="${c}"]`);
  if (el) el.classList.add('selected');
}

// ============================================================================
// COMPTE RENDU PDF
// ============================================================================
function toggleCrOpt(el) {
  const section = el.dataset.section;
  el.classList.toggle('checked');
  const checkbox = el.querySelector('.cr-opt-check');
  if (el.classList.contains('checked')) { state.crSections[section] = true; checkbox.textContent = '✓'; }
  else { state.crSections[section] = false; checkbox.textContent = ''; }
  saveState();
}

async function generatePDF() {
  const p = state.projects.find(x => x.id === state.currentProjectId);
  if (!p) return;
  document.getElementById('cr-loading').classList.remove('hidden');
  document.getElementById('cr-success').classList.add('hidden');
  await new Promise(r => setTimeout(r, 400));

  try {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const pw = doc.internal.pageSize.getWidth();
    const ph = doc.internal.pageSize.getHeight();
    const M = 40;
    const YELLOW = [255, 214, 10];
    const BLACK = [10, 10, 10];
    const GRAY = [136, 136, 136];
    const GRAY_DARK = [42, 42, 42];

    let y = 0;
    const idx = state.projects.findIndex(x => x.id === p.id) + 1;
    const sections = state.crSections;

    // COVER PAGE
    if (sections.cover) {
      doc.setFillColor(...YELLOW);
      doc.rect(0, 0, pw, 220, 'F');
      doc.setFillColor(...BLACK);
      doc.triangle(M, 180, M + 30, 100, M + 60, 180, 'F');
      doc.setTextColor(...BLACK);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(28);
      doc.text('ALMO', M + 80, 145);
      doc.setFontSize(8);
      doc.text('SUIVI DE CHANTIER · ZÉRO RÉSERVE.', M + 80, 162);
      doc.setFontSize(8);
      doc.text(`COMPTE RENDU N°${pad2(idx)}`, pw - M, 60, { align: 'right' });
      doc.setFontSize(7);
      doc.text(todayFr().toUpperCase(), pw - M, 75, { align: 'right' });

      // Photo de couverture si elle existe
      if (p.coverPhoto) {
        try { doc.addImage(p.coverPhoto, 'JPEG', M, 240, pw - 2 * M, 200, undefined, 'FAST'); } catch (e) {}
        y = 470;
      } else {
        y = 280;
      }

      doc.setTextColor(...BLACK);
      doc.setFontSize(9);
      doc.text('PROJET', M, y);
      y += 8;
      doc.setLineWidth(1.5);
      doc.line(M, y, M + 40, y);
      y += 30;
      doc.setFontSize(28);
      const titleLines = doc.splitTextToSize(p.name.toUpperCase(), pw - 2 * M);
      titleLines.forEach((line, i) => doc.text(line, M, y + i * 32));
      y += titleLines.length * 32 + 20;

      doc.setFontSize(8);
      doc.setTextColor(...GRAY);
      doc.text('ADRESSE', M, y);
      doc.text("MAÎTRE D'OUVRAGE", M + 270, y);
      y += 14;
      doc.setTextColor(...BLACK);
      doc.setFontSize(11);
      doc.setFont('helvetica', 'normal');
      doc.text(p.addr || '—', M, y);
      doc.text(p.client || '—', M + 270, y);
      y += 30;

      doc.setFontSize(8);
      doc.setTextColor(...GRAY);
      doc.setFont('helvetica', 'bold');
      doc.text('STATUT', M, y);
      doc.text('AVANCEMENT', M + 270, y);
      y += 14;
      doc.setTextColor(...BLACK);
      doc.setFontSize(11);
      doc.setFont('helvetica', 'normal');
      const statusLabels = { en_cours: 'En cours', planifie: 'Planifié', reception: 'Réception', clos: 'Clos' };
      doc.text(statusLabels[p.status] || p.status, M, y);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.text((p.avancement || 0) + '%', M + 270, y);

      doc.setFillColor(...YELLOW);
      doc.rect(0, ph - 50, pw, 50, 'F');
      doc.setTextColor(...BLACK);
      doc.setFontSize(7);
      doc.setFont('helvetica', 'bold');
      doc.text("UNTIL IT'S DONE.", M, ph - 22);
      doc.text(`PAGE 01`, pw - M, ph - 22, { align: 'right' });
    }

    // SUMMARY
    if (sections.summary) {
      doc.addPage();
      addPageHeader(doc, pw, p, 'SYNTHÈSE & AVANCEMENT', '02');
      y = 130;
      doc.setFillColor(...YELLOW);
      doc.rect(M, y, pw - 2 * M, 110, 'F');
      doc.setTextColor(...BLACK);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(56);
      doc.text((p.avancement || 0) + '%', M + 20, y + 70);
      doc.setFontSize(8);
      doc.text('AVANCEMENT GLOBAL', pw - M - 20, y + 50, { align: 'right' });
      const bar_y = y + 90;
      doc.setFillColor(...BLACK);
      doc.setGState(new doc.GState({ opacity: 0.15 }));
      doc.rect(M + 20, bar_y, pw - 2 * M - 40, 4, 'F');
      doc.setGState(new doc.GState({ opacity: 1 }));
      doc.rect(M + 20, bar_y, (pw - 2 * M - 40) * (p.avancement || 0) / 100, 4, 'F');
      y += 140;

      doc.setTextColor(...GRAY);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.text('COMMENTAIRE GÉNÉRAL', M, y);
      y += 14;
      doc.setDrawColor(...GRAY_DARK);
      doc.setLineWidth(0.5);
      doc.line(M, y, pw - M, y);
      y += 16;
      doc.setTextColor(...BLACK);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(11);
      const commentText = p.comment || 'Aucun commentaire pour cette période.';
      const commentLines = doc.splitTextToSize(commentText, pw - 2 * M);
      commentLines.forEach((line, i) => doc.text(line, M, y + i * 16));
      y += commentLines.length * 16 + 30;

      const reserves = p.reserves || [];
      const openR = reserves.filter(r => !r.levee).length;
      const closedR = reserves.filter(r => r.levee).length;
      const ctrls = p.controles || [];
      const doneC = ctrls.filter(c => c.done).length;
      const todoC = ctrls.filter(c => !c.done).length;

      doc.setTextColor(...GRAY);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.text('CHIFFRES CLÉS', M, y);
      y += 14;
      doc.line(M, y, pw - M, y);
      y += 16;
      const statBoxes = [
        { label: 'RÉSERVES À LEVER', val: openR, color: [255, 59, 48] },
        { label: 'RÉSERVES LEVÉES', val: closedR, color: [52, 199, 89] },
        { label: 'CONTRÔLES À VENIR', val: todoC, color: [255, 214, 10] },
        { label: 'CONTRÔLES EFFECTUÉS', val: doneC, color: [136, 136, 136] }
      ];
      const sbw = (pw - 2 * M - 30) / 4;
      statBoxes.forEach((s, i) => {
        const sx = M + i * (sbw + 10);
        doc.setDrawColor(...GRAY_DARK);
        doc.setLineWidth(0.5);
        doc.rect(sx, y, sbw, 80, 'S');
        doc.setFillColor(...s.color);
        doc.rect(sx, y, sbw, 4, 'F');
        doc.setTextColor(...BLACK);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(28);
        doc.text(pad2(s.val), sx + 12, y + 45);
        doc.setFontSize(7);
        doc.setTextColor(...GRAY);
        doc.text(s.label, sx + 12, y + 65);
      });
      addPageFooter(doc, pw, ph, '02');
    }

    // RESERVES
    if (sections.reserves && (p.reserves || []).length) {
      doc.addPage();
      addPageHeader(doc, pw, p, 'RÉSERVES', '03');
      y = 130;
      const prioColors = { haute: [255, 59, 48], moyenne: [255, 214, 10], basse: [52, 199, 89] };
      const prioLabels = { haute: 'HAUTE', moyenne: 'MOYENNE', basse: 'BASSE' };
      const reservesOpen = (p.reserves || []).filter(r => !r.levee);
      const reservesClosed = (p.reserves || []).filter(r => r.levee);

      const drawReserveSection = (title, list) => {
        if (!list.length) return;
        doc.setTextColor(...GRAY);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.text(`${title} / ${pad2(list.length)}`, M, y);
        y += 8;
        doc.setDrawColor(...YELLOW);
        doc.setLineWidth(1);
        doc.line(M, y, M + 30, y);
        y += 18;

        list.forEach((r, i) => {
          if (y > ph - 140) { doc.addPage(); addPageHeader(doc, pw, p, 'RÉSERVES (SUITE)', '03'); y = 130; }
          const hasPhoto = !!r.photo;
          const blockH = hasPhoto ? 110 : 75;
          doc.setDrawColor(...GRAY_DARK);
          doc.setLineWidth(0.5);
          doc.rect(M, y, pw - 2 * M, blockH, 'S');
          const pc = prioColors[r.prio] || prioColors.moyenne;
          doc.setFillColor(...pc);
          doc.rect(M, y, 4, blockH, 'F');
          let textWidth = pw - 2 * M - 24;
          if (hasPhoto) {
            try { doc.addImage(r.photo, 'JPEG', pw - M - 90, y + 10, 80, 90, undefined, 'FAST'); } catch (e) { }
            textWidth = pw - 2 * M - 120;
          }
          doc.setTextColor(...YELLOW);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7);
          doc.text(`${(r.lot || 'AUTRE').toUpperCase()} · N°${pad2(i + 1)}`, M + 14, y + 16);
          doc.setTextColor(...GRAY);
          doc.setFontSize(8);
          doc.text((r.loc || '').toUpperCase(), M + 14, y + 30);
          doc.setTextColor(...BLACK);
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(10);
          const descLines = doc.splitTextToSize(r.desc, textWidth);
          descLines.slice(0, 3).forEach((line, li) => doc.text(line, M + 14, y + 46 + li * 13));
          doc.setFillColor(...pc);
          doc.rect(M + 14, y + blockH - 22, 60, 14, 'F');
          doc.setTextColor(...BLACK);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7);
          doc.text(prioLabels[r.prio] || 'MOYENNE', M + 18, y + blockH - 12);
          if (r.levee) {
            doc.setFillColor(52, 199, 89);
            doc.rect(M + 80, y + blockH - 22, 50, 14, 'F');
            doc.setTextColor(...BLACK);
            doc.text('✓ LEVÉE', M + 84, y + blockH - 12);
          }
          y += blockH + 10;
        });
        y += 10;
      };
      drawReserveSection('À LEVER', reservesOpen);
      drawReserveSection('LEVÉES', reservesClosed);
      addPageFooter(doc, pw, ph, '03');
    }

    // CONTROLES
    if (sections.controles && (p.controles || []).length) {
      doc.addPage();
      addPageHeader(doc, pw, p, 'POINTS DE CONTRÔLE', '04');
      y = 130;
      (p.controles || []).forEach((c, i) => {
        if (y > ph - 100) { doc.addPage(); addPageHeader(doc, pw, p, 'POINTS DE CONTRÔLE (SUITE)', '04'); y = 130; }
        doc.setDrawColor(...GRAY_DARK);
        doc.setLineWidth(0.5);
        doc.rect(M, y, pw - 2 * M, 48, 'S');
        doc.setTextColor(...GRAY);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.text(pad2(i + 1), M + 14, y + 18);
        doc.setTextColor(...BLACK);
        doc.setFontSize(11);
        doc.text(c.name, M + 40, y + 18);
        doc.setTextColor(...GRAY);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        const meta = [c.date ? formatDate(c.date) : '', c.resp || ''].filter(Boolean).join(' · ').toUpperCase();
        if (meta) doc.text(meta, M + 40, y + 33);
        if (c.done) {
          doc.setFillColor(...YELLOW);
          doc.rect(pw - M - 60, y + 12, 50, 24, 'F');
          doc.setTextColor(...BLACK);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8);
          doc.text('✓ FAIT', pw - M - 50, y + 28);
        } else {
          doc.setDrawColor(...GRAY);
          doc.setLineWidth(1);
          doc.rect(pw - M - 60, y + 12, 50, 24, 'S');
          doc.setTextColor(...GRAY);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8);
          doc.text('À FAIRE', pw - M - 53, y + 28);
        }
        y += 56;
      });
      addPageFooter(doc, pw, ph, '04');
    }

    // PHOTOS
    if (sections.photos && (p.photos || []).length) {
      doc.addPage();
      addPageHeader(doc, pw, p, 'PHOTOS DU PROJET', '05');
      y = 130;
      const photos = p.photos || [];
      const photoW = (pw - 2 * M - 10) / 2;
      const photoH = photoW * 0.75;
      photos.forEach((ph_, i) => {
        const col = i % 2;
        const px = M + col * (photoW + 10);
        if (col === 0 && i > 0) y += photoH + 30;
        if (y > ph - photoH - 60) { doc.addPage(); addPageHeader(doc, pw, p, 'PHOTOS (SUITE)', '05'); y = 130; }
        try { doc.addImage(ph_.data, 'JPEG', px, y, photoW, photoH, undefined, 'FAST'); }
        catch (e) { doc.setFillColor(42, 42, 42); doc.rect(px, y, photoW, photoH, 'F'); }
        if (ph_.caption) {
          doc.setTextColor(...GRAY);
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8);
          const captionLines = doc.splitTextToSize(ph_.caption, photoW);
          doc.text(captionLines[0], px, y + photoH + 12);
        }
      });
      addPageFooter(doc, pw, ph, '05');
    }

    // PLANS
    if (sections.plans && (p.plans || []).length) {
      doc.addPage();
      addPageHeader(doc, pw, p, 'PLANS DU CHANTIER', '06');
      y = 130;
      (p.plans || []).forEach((pl, i) => {
        if (pl.type === 'image') {
          if (y > ph - 200) { doc.addPage(); addPageHeader(doc, pw, p, 'PLANS (SUITE)', '06'); y = 130; }
          doc.setTextColor(...YELLOW);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8);
          doc.text(`P-${pad2(i + 1)}`, M, y);
          doc.setTextColor(...BLACK);
          doc.setFontSize(12);
          doc.text(pl.name.toUpperCase(), M + 40, y);
          doc.setTextColor(...GRAY);
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8);
          doc.text(`${pl.cat}${pl.version ? ' · ' + pl.version : ''}`.toUpperCase(), M + 40, y + 12);
          y += 26;
          try {
            const planW = pw - 2 * M;
            const planH = 280;
            doc.setDrawColor(...GRAY_DARK);
            doc.rect(M, y, planW, planH, 'S');
            doc.addImage(pl.data, 'JPEG', M + 2, y + 2, planW - 4, planH - 4, undefined, 'FAST');
            y += planH + 20;
          } catch (e) { y += 20; }
        }
      });
      addPageFooter(doc, pw, ph, '06');
    }

    lastPdfBlob = doc.output('blob');
    document.getElementById('cr-loading').classList.add('hidden');
    document.getElementById('cr-success').classList.remove('hidden');
    const filename = `ALMO_CR_${p.name.replace(/[^a-z0-9]/gi, '_')}_${new Date().toISOString().slice(0, 10)}.pdf`;
    document.getElementById('cr-success-text').textContent = `✓ ${filename}`;
  } catch (err) {
    console.error(err);
    document.getElementById('cr-loading').classList.add('hidden');
    alert('Erreur lors de la génération du PDF : ' + err.message);
  }
}

function addPageHeader(doc, pw, p, sectionTitle, pageNum) {
  const YELLOW = [255, 214, 10], BLACK = [10, 10, 10], GRAY = [136, 136, 136];
  doc.setFillColor(...YELLOW);
  doc.rect(0, 0, pw, 6, 'F');
  doc.setTextColor(...BLACK);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('ALMO', 40, 30);
  doc.setTextColor(...GRAY);
  doc.setFontSize(7);
  doc.text(p.name.toUpperCase(), 40, 44);
  doc.setTextColor(...BLACK);
  doc.setFontSize(7);
  doc.text(`PAGE ${pageNum}`, pw - 40, 30, { align: 'right' });
  doc.setTextColor(...GRAY);
  doc.text(todayFr().toUpperCase(), pw - 40, 44, { align: 'right' });
  doc.setDrawColor(...BLACK);
  doc.setLineWidth(0.5);
  doc.line(40, 60, pw - 40, 60);
  doc.setTextColor(...BLACK);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text(sectionTitle, 40, 90);
}

function addPageFooter(doc, pw, ph, pageNum) {
  const BLACK = [10, 10, 10], GRAY = [136, 136, 136];
  doc.setDrawColor(...BLACK);
  doc.setLineWidth(0.3);
  doc.line(40, ph - 40, pw - 40, ph - 40);
  doc.setTextColor(...GRAY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.text("ALMO · UNTIL IT'S DONE.", 40, ph - 25);
}

function previewPDF() {
  if (!lastPdfBlob) {
    generatePDF().then(() => { if (lastPdfBlob) window.open(URL.createObjectURL(lastPdfBlob), '_blank'); });
  } else { window.open(URL.createObjectURL(lastPdfBlob), '_blank'); }
}

function downloadPDF() {
  if (!lastPdfBlob) return;
  const p = state.projects.find(x => x.id === state.currentProjectId);
  const filename = `ALMO_CR_${(p?.name || 'projet').replace(/[^a-z0-9]/gi, '_')}_${new Date().toISOString().slice(0, 10)}.pdf`;
  const url = URL.createObjectURL(lastPdfBlob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function sendByMail() {
  const p = state.projects.find(x => x.id === state.currentProjectId);
  const email = document.getElementById('cr-email').value.trim();
  const msg = document.getElementById('cr-message').value.trim() || `Bonjour,\n\nVeuillez trouver ci-joint le compte rendu du chantier "${p?.name}".\n\nCordialement.`;
  const subject = `Compte rendu chantier · ${p?.name || ''}`;
  const mailto = `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(msg + '\n\n— Généré avec ALMO')}`;
  downloadPDF();
  setTimeout(() => { window.location.href = mailto; }, 400);
}

// ============================================================================
// INIT
// ============================================================================
// Init direct (scripts en bas de body = DOM déjà prêt)
(function() {
  document.querySelectorAll('.modal-overlay').forEach(function(overlay) {
    overlay.addEventListener('click', function(e) {
      if (e.target === this) this.classList.add('hidden');
    });
  });
  loadState();
  if (!state.crSections) state.crSections = { cover: true, summary: true, reserves: true, controles: true, photos: true, plans: false };
  renderHome();
})();

// Expose to global for inline handlers
window.goHome = goHome;
window.goSearch = goSearch;
window.openProject = openProject;
window.toggleSort = toggleSort;
window.switchTab = switchTab;
window.fabAction = fabAction;
window.openNewProject = openNewProject;
window.openEditProject = openEditProject;
window.deleteCurrentProject = deleteCurrentProject;
window.saveProject = saveProject;
window.openNewReserve = openNewReserve;
window.saveReserve = saveReserve;
window.viewReserve = viewReserve;
window.leverCurrentReserve = leverCurrentReserve;
window.deleteCurrentReserve = deleteCurrentReserve;
window.openNewControle = openNewControle;
window.saveControle = saveControle;
window.toggleControle = toggleControle;
window.updateAvancement = updateAvancement;
window.editComment = editComment;
window.cancelComment = cancelComment;
window.saveComment = saveComment;
window.openAddPhoto = openAddPhoto;
window.saveProjPhoto = saveProjPhoto;
window.openNewPlan = openNewPlan;
window.handlePlanUpload = handlePlanUpload;
window.savePlan = savePlan;
window.viewPlan = viewPlan;
window.deleteCurrentPlan = deleteCurrentPlan;
window.triggerPhotoUpload = triggerPhotoUpload;
window.handlePhotoUpload = handlePhotoUpload;
window.handleCoverUpload = handleCoverUpload;
window.removeCover = removeCover;
window.closeModal = closeModal;
window.selectEmoji = selectEmoji;
window.selectColor = selectColor;
window.toggleCrOpt = toggleCrOpt;
window.generatePDF = generatePDF;
window.previewPDF = previewPDF;
window.downloadPDF = downloadPDF;
window.sendByMail = sendByMail;
