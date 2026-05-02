const STORAGE_KEY = 'gcg_groups';

chrome.storage.sync.get([STORAGE_KEY], (result) => {
  const groups = result[STORAGE_KEY] || {};
  const listEl = document.getElementById('group-list');

  const entries = Object.entries(groups);
  if (entries.length === 0) {
    listEl.innerHTML = '<div class="empty">No groups yet.<br>Open Google Calendar to create one.</div>';
  } else {
    entries.forEach(([id, group]) => {
      const count = (group.calendarNames || []).length;
      const item = document.createElement('div');
      item.className = 'group-item';
      item.innerHTML = `
        <div>
          <div class="group-name">${group.name}</div>
          <div class="group-count">${count} calendar${count !== 1 ? 's' : ''}</div>
        </div>
      `;
      listEl.appendChild(item);
    });
  }
});

document.getElementById('open-gcal').addEventListener('click', () => {
  chrome.tabs.create({ url: 'https://calendar.google.com' });
});
