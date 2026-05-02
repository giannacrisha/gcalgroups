// Google Calendar Groups - content.js v5

const STORAGE_KEY = 'gcg_groups';
let groups = {};
let isTogglingVisibility = false;

// Persists every calendar seen in the DOM across GCal re-renders and scroll positions.
// Maps calendar name -> { name, color } so the modal always shows the full list.
const calendarRegistry = new Map();

function updateRegistryFromDOM() {
  getCalendarListItems().forEach(li => {
    const name = getCalendarName(li);
    if (!name || calendarRegistry.has(name)) return;
    calendarRegistry.set(name, { name, color: getCalendarColor(li) });
  });
}

// ── Safety wrapper ────────────────────────────────────────────────────────────
function chromeStorageGet(cb) {
  try {
    if (!chrome?.storage?.sync) return cb({});
    chrome.storage.sync.get([STORAGE_KEY], (result) => {
      if (chrome.runtime.lastError) return cb({});
      cb(result);
    });
  } catch (e) { cb({}); }
}

function chromeStorageSet(data) {
  try {
    if (!chrome?.storage?.sync) return;
    chrome.storage.sync.set(data);
  } catch (e) {}
}

function loadGroups(cb) {
  chromeStorageGet((result) => {
    groups = result[STORAGE_KEY] || {};
    cb();
  });
}

function saveGroups() {
  chromeStorageSet({ [STORAGE_KEY]: groups });
}

// ── Calendar detection ────────────────────────────────────────────────────────
function getCalendarListItems() {
  // Scan all [data-text] elements and walk up to their li parent.
  // This covers all calendar sections regardless of GCal's internal class names.
  const seen = new Set();
  const items = [];
  document.querySelectorAll('li[role="listitem"] [data-text]').forEach(el => {
    const li = el.closest('li[role="listitem"]');
    if (li && !seen.has(li)) {
      seen.add(li);
      items.push(li);
    }
  });
  return items;
}

function getCalendarName(li) {
  const nameEl = li.querySelector('[data-text]');
  if (nameEl) return nameEl.getAttribute('data-text');
  return null;
}

function getCalendarColor(li) {
  const checkboxDiv = li.querySelector('[style*="--checkbox-color"]');
  if (checkboxDiv) {
    const match = checkboxDiv.getAttribute('style').match(/--checkbox-color:\s*([^;]+)/);
    if (match) return match[1].trim();
  }
  return '#888';
}

function getAvailableCalendars() {
  return Array.from(calendarRegistry.values());
}

function findCalendarElement(calName) {
  for (const li of getCalendarListItems()) {
    if (getCalendarName(li) === calName) return li;
  }
  return null;
}

function findSidebarScrollContainer() {
  const items = getCalendarListItems();
  if (items.length === 0) return null;
  let el = items[0].parentElement;
  while (el && el !== document.body) {
    const overflow = getComputedStyle(el).overflowY;
    if ((overflow === 'auto' || overflow === 'scroll') && el.scrollHeight > el.clientHeight) {
      return el;
    }
    el = el.parentElement;
  }
  return null;
}

async function scrollToLoadAllCalendars() {
  const container = findSidebarScrollContainer();
  if (!container) return;
  const originalScrollTop = container.scrollTop;
  const step = Math.max(container.clientHeight, 100);
  while (container.scrollTop + container.clientHeight < container.scrollHeight - 10) {
    container.scrollTop += step;
    await new Promise(r => setTimeout(r, 200));
    updateRegistryFromDOM();
  }
  container.scrollTop = originalScrollTop;
}



// ── Sidebar insertion point ───────────────────────────────────────────────────
function getSidebarInsertionPoint() {
  // Returns the element our content should be inserted BEFORE
  return document.querySelector('[jsaction*="Reetyd"][jsaction*="bggUpb"]') || null;
}

// ── Render groups ─────────────────────────────────────────────────────────────
function showLoadingPlaceholder() {
  if (document.getElementById('gcg-loading')) return;

  const insertPoint = getSidebarInsertionPoint();
  if (!insertPoint?.parentElement) return;

  // Only clear existing sections once we know we can insert the placeholder.
  document.querySelectorAll('.gcg-section').forEach(el => el.remove());
  document.getElementById('gcg-add-btn')?.remove();

  const loading = document.createElement('div');
  loading.id = 'gcg-loading';
  loading.style.cssText = [
    'padding:6px 16px',
    'font-size:12px',
    'color:#80868b',
    "font-family:'Google Sans',Roboto,Arial,sans-serif",
  ].join(';');
  loading.textContent = 'Calendar groups loading…';
  insertPoint.parentElement.insertBefore(loading, insertPoint);
}

function renderGroups() {
  document.getElementById('gcg-loading')?.remove();
  document.querySelectorAll('.gcg-section').forEach(el => el.remove());
  document.getElementById('gcg-add-btn')?.remove();

  const insertPoint = getSidebarInsertionPoint();
  if (!insertPoint) return;

  const parent = insertPoint.parentElement;
  if (!parent) return;

  // Insert groups + button BEFORE the calendar sections wrapper
  // We collect them and insert in reverse so order is preserved
  const toInsert = [];
  Object.entries(groups).forEach(([groupId, group]) => {
    toInsert.push(buildGroupSection(groupId, group));
  });
  toInsert.push(buildAddButton());

  toInsert.forEach(el => {
    parent.insertBefore(el, insertPoint);
  });
}

function buildGroupSection(groupId, group) {
  const isCollapsed = group.collapsed || false;

  const section = document.createElement('div');
  section.className = 'gcg-section';
  section.dataset.gcgId = groupId;

  // ── Header ──
  const header = document.createElement('div');
  header.className = 'gcg-header';

  const headerLeft = document.createElement('div');
  headerLeft.className = 'gcg-header-left';

  const chevron = document.createElement('div');
  chevron.className = 'gcg-chevron' + (isCollapsed ? ' collapsed' : '');
  chevron.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none">
    <path d="M7 10l5 5 5-5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;

  const title = document.createElement('span');
  title.className = 'gcg-title';
  title.textContent = group.name;

  headerLeft.appendChild(chevron);
  headerLeft.appendChild(title);

  const actions = document.createElement('div');
  actions.className = 'gcg-header-actions';

  // Eye button — always visible
  const eyeBtn = document.createElement('button');
  eyeBtn.className = 'gcg-action-btn gcg-eye-btn';
  eyeBtn.title = 'Show/hide all calendars in group';

  function getGroupVisibility() {
    const names = groups[groupId]?.calendarNames || [];
    if (names.length === 0) return true;
    return names.some(name => {
      const el = findCalendarElement(name);
      if (!el) return false;
      const cb = el.querySelector('input[type="checkbox"]');
      return cb ? cb.checked : false;
    });
  }

  function updateEyeIcon(visible) {
    eyeBtn.innerHTML = visible
      ? `<svg width="16" height="16" viewBox="0 0 24 24" fill="none">
          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" stroke="currentColor" stroke-width="2"/>
          <circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="2"/>
        </svg>`
      : `<svg width="16" height="16" viewBox="0 0 24 24" fill="none">
          <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
          <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
          <line x1="1" y1="1" x2="23" y2="23" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
        </svg>`;
  }

  updateEyeIcon(getGroupVisibility());

  eyeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const names = groups[groupId]?.calendarNames || [];
    const anyVisible = getGroupVisibility();
    isTogglingVisibility = true;

    names.forEach(name => {
      const el = findCalendarElement(name);
      if (!el) return;
      const cb = el.querySelector('input[type="checkbox"]');
      if (!cb) return;
      if (anyVisible && cb.checked) cb.click();
      else if (!anyVisible && !cb.checked) cb.click();
    });

    // Update UI once checkboxes have settled, but keep the guard up
    // past the 1500ms reinject window to prevent a spurious full re-render.
    setTimeout(() => {
      const nowVisible = getGroupVisibility();
      updateEyeIcon(nowVisible);
      section.querySelectorAll('.gcg-row-cb').forEach(cb => {
        const name = cb.closest('.gcg-cal-row')?.dataset.calName;
        if (!name) return;
        const el = findCalendarElement(name);
        if (!el) return;
        const realCb = el.querySelector('input[type="checkbox"]');
        if (realCb) cb.checked = realCb.checked;
      });
    }, 400);

    setTimeout(() => { isTogglingVisibility = false; }, 2000);
  });

  // Edit button
  const editBtn = document.createElement('button');
  editBtn.className = 'gcg-action-btn';
  editBtn.title = 'Edit group';
  editBtn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none">
    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
  </svg>`;
  editBtn.addEventListener('click', (e) => { e.stopPropagation(); openModal(groupId); });

  // Delete button
  const deleteBtn = document.createElement('button');
  deleteBtn.className = 'gcg-action-btn';
  deleteBtn.title = 'Delete group';
  deleteBtn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none">
    <polyline points="3 6 5 6 21 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
    <path d="M10 11v6M14 11v6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
    <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
  </svg>`;
  deleteBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (confirm(`Delete group "${group.name}"?`)) {
      delete groups[groupId];
      saveGroups();
      renderGroups();
    }
  });

  actions.appendChild(eyeBtn);
  actions.appendChild(editBtn);
  actions.appendChild(deleteBtn);
  header.appendChild(headerLeft);
  header.appendChild(actions);

  // ── Calendar list ──
  const calList = document.createElement('div');
  calList.className = 'gcg-calendars' + (isCollapsed ? ' collapsed' : '');
  calList.style.maxHeight = isCollapsed ? '0' : '9999px';

  const calNames = group.calendarNames || [];
  if (calNames.length === 0) {
    const hint = document.createElement('div');
    hint.className = 'gcg-drop-hint';
    hint.textContent = 'No calendars yet — click edit to add some';
    calList.appendChild(hint);
  } else {
    calNames.forEach(calName => {
      calList.appendChild(buildCalRow(calName, groupId));
    });
  }

  // Toggle collapse on header click
  header.addEventListener('click', () => {
    const nowCollapsed = !groups[groupId].collapsed;
    groups[groupId].collapsed = nowCollapsed;
    saveGroups();
    chevron.classList.toggle('collapsed', nowCollapsed);
    calList.classList.toggle('collapsed', nowCollapsed);
    calList.style.maxHeight = nowCollapsed ? '0' : '9999px';
  });

  section.appendChild(header);
  section.appendChild(calList);
  return section;
}

function buildCalRow(calName, groupId) {
  const calEl = findCalendarElement(calName);

  const row = document.createElement('div');
  row.className = 'gcg-cal-row';
  row.dataset.calName = calName;

  const color = calEl ? getCalendarColor(calEl) : (calendarRegistry.get(calName)?.color ?? '#888');

  const dot = document.createElement('span');
  dot.className = 'gcg-row-dot';
  dot.style.background = color;

  const nameSpan = document.createElement('span');
  nameSpan.className = 'gcg-row-name';
  nameSpan.textContent = calName;

  // Checkbox mirroring the real calendar state
  const cb = document.createElement('input');
  cb.type = 'checkbox';
  cb.className = 'gcg-row-cb';
  if (calEl) {
    const realCb = calEl.querySelector('input[type="checkbox"]');
    cb.checked = realCb ? realCb.checked : true;
  } else {
    cb.checked = true;
  }
  cb.addEventListener('change', (e) => {
    e.stopPropagation();
    isTogglingVisibility = true;
    const realCb = calEl?.querySelector('input[type="checkbox"]');
    if (realCb) realCb.click();
    setTimeout(() => { isTogglingVisibility = false; }, 2000);
  });

  // Remove from group button
  const removeBtn = document.createElement('button');
  removeBtn.className = 'gcg-row-remove';
  removeBtn.title = 'Remove from group';
  removeBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none">
    <path d="M18 6L6 18M6 6l12 12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
  </svg>`;
  removeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    groups[groupId].calendarNames = groups[groupId].calendarNames.filter(n => n !== calName);
    saveGroups();
    renderGroups();
  });

  row.appendChild(cb);
  row.appendChild(dot);
  row.appendChild(nameSpan);
  row.appendChild(removeBtn);
  return row;
}

// ── Add Group button ──────────────────────────────────────────────────────────
function buildAddButton() {
  const btn = document.createElement('button');
  btn.id = 'gcg-add-btn';
  btn.style.cssText = `
    display:flex;align-items:center;gap:6px;
    padding:0 16px;margin:2px 0;
    background:none;border:none;cursor:pointer;
    font-family:'Google Sans',Roboto,Arial,sans-serif;
    font-size:13px;color:#1a73e8;font-weight:500;
    border-radius:0 20px 20px 0;width:calc(100% - 8px);
    height:32px;transition:background 0.15s;
  `;
  btn.innerHTML = `
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="9" stroke="#1a73e8" stroke-width="2"/>
      <path d="M12 8v8M8 12h8" stroke="#1a73e8" stroke-width="2" stroke-linecap="round"/>
    </svg>
    Add calendar group
  `;
  btn.addEventListener('mouseenter', () => btn.style.background = 'rgba(26,115,232,0.08)');
  btn.addEventListener('mouseleave', () => btn.style.background = 'none');
  btn.addEventListener('click', () => openModal(null));
  return btn;
}

// ── Modal ─────────────────────────────────────────────────────────────────────
function openModal(groupId) {
  document.getElementById('gcg-modal-overlay')?.remove();

  const isEdit = groupId !== null;
  const group = isEdit ? groups[groupId] : { name: '', calendarNames: [] };
  const availableCals = getAvailableCalendars();

  const overlay = document.createElement('div');
  overlay.className = 'gcg-modal-overlay';
  overlay.id = 'gcg-modal-overlay';

  const modal = document.createElement('div');
  modal.className = 'gcg-modal';
  modal.addEventListener('click', e => e.stopPropagation());

  modal.innerHTML = `
    <h2>${isEdit ? 'Edit Group' : 'Create Calendar Group'}</h2>
    <label>Group name</label>
    <input type="text" id="gcg-group-name" placeholder="e.g. BDI Calendars" value="${group.name || ''}">
    <label>Calendars in this group</label>
    <div class="gcg-cal-list" id="gcg-cal-list"></div>
    <div class="gcg-modal-actions">
      ${isEdit ? '<button class="gcg-btn gcg-delete-btn" id="gcg-delete-group">Delete group</button>' : ''}
      <button class="gcg-btn gcg-btn-ghost" id="gcg-modal-cancel">Cancel</button>
      <button class="gcg-btn gcg-btn-primary" id="gcg-modal-save">${isEdit ? 'Save' : 'Create'}</button>
    </div>
  `;

  const calListEl = modal.querySelector('#gcg-cal-list');
  if (availableCals.length === 0) {
    calListEl.innerHTML = '<div class="gcg-empty" style="padding:12px 14px">No calendars detected. Make sure the sidebar is open.</div>';
  } else {
    availableCals.forEach(cal => {
      // In modal, show ALL calendars (including hidden ones) so you can reassign
      const isChecked = (group.calendarNames || []).includes(cal.name);
      const item = document.createElement('label');
      item.className = 'gcg-cal-item';
      item.innerHTML = `
        <input type="checkbox" ${isChecked ? 'checked' : ''}>
        <span class="gcg-cal-dot" style="background:${cal.color}"></span>
        <span class="gcg-cal-name">${cal.name}</span>
      `;
      item.querySelector('input').dataset.calName = cal.name;
      calListEl.appendChild(item);
    });
  }

  modal.querySelector('#gcg-modal-cancel').addEventListener('click', () => overlay.remove());

  modal.querySelector('#gcg-modal-save').addEventListener('click', () => {
    const name = modal.querySelector('#gcg-group-name').value.trim();
    if (!name) { modal.querySelector('#gcg-group-name').focus(); return; }

    const selected = Array.from(modal.querySelectorAll('#gcg-cal-list input:checked'))
      .map(cb => cb.dataset.calName);

    if (isEdit) {
      groups[groupId].name = name;
      groups[groupId].calendarNames = selected;
    } else {
      groups['gcg_' + Date.now()] = { name, calendarNames: selected, collapsed: false };
    }
    saveGroups();
    renderGroups();
    overlay.remove();
  });

  if (isEdit) {
    modal.querySelector('#gcg-delete-group').addEventListener('click', () => {
      if (confirm(`Delete group "${group.name}"?`)) {
        delete groups[groupId];
        saveGroups();
        renderGroups();
        overlay.remove();
      }
    });
  }

  overlay.addEventListener('click', () => overlay.remove());
  overlay.appendChild(modal);
  document.body.appendChild(overlay);
  modal.querySelector('#gcg-group-name').focus();
}

// ── Init & observer ───────────────────────────────────────────────────────────
function init() {
  loadGroups(() => {
    updateRegistryFromDOM();
    renderGroups();
    scrollToLoadAllCalendars();
  });
}

let reinjectTimeout;
const observer = new MutationObserver((mutations) => {
  if (isTogglingVisibility) return;

  // If Google Calendar just removed our sections, show the placeholder immediately
  // so there's no blank gap while we wait for the reinject timeout.
  const ourSectionsRemoved = mutations.some(m =>
    m.type === 'childList' &&
    [...m.removedNodes].some(n =>
      n.nodeType === 1 && (n.classList?.contains('gcg-section') || n.id === 'gcg-add-btn')
    )
  );
  if (ourSectionsRemoved) showLoadingPlaceholder();

  const hasStructuralChange = mutations.some(m => {
    if (m.type !== 'childList') return false;
    return [...m.addedNodes, ...m.removedNodes].some(n =>
      n.nodeType === 1 &&
      !n.classList?.contains('gcg-section') &&
      n.id !== 'gcg-add-btn' &&
      n.id !== 'gcg-loading' &&
      n.id !== 'gcg-modal-overlay'
    );
  });

  if (!hasStructuralChange) return;

  updateRegistryFromDOM();
  clearTimeout(reinjectTimeout);
  reinjectTimeout = setTimeout(() => {
    const btn = document.getElementById('gcg-add-btn');
    const sectionCount = document.querySelectorAll('.gcg-section').length;
    const expectedCount = Object.keys(groups).length;
    if (!btn || !btn.isConnected || sectionCount !== expectedCount) {
      showLoadingPlaceholder();
      loadGroups(() => renderGroups());
    }
  }, 1500);
});

observer.observe(document.body, { childList: true, subtree: true });

if (document.readyState === 'complete') {
  setTimeout(init, 2000);
} else {
  window.addEventListener('load', () => setTimeout(init, 2000));
}
