// =====================================================================
// 1. УТИЛИТЫ И КОНСТАНТЫ
// =====================================================================
const API_URL = 'https://functions.yandexcloud.net/d4e1m42j6h2ei9q4c1gj';

function escapeHtml(v) {
    return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function isSlotInArchive(dateStr, timeStr) {
    if (!dateStr || !timeStr) return false;
    const slotDate = new Date(`${dateStr}T${timeStr}:00+03:00`);
    const now = new Date();
    const diffMs = now - slotDate;
    return diffMs >= 0 && diffMs < (2 * 60 * 60 * 1000);
}

// =====================================================================
// 2. СЛОЙ API (Только запросы)
// =====================================================================
const API = {
    call: async (method, action, { params = {}, body = null } = {}) => {
        const url = new URL(API_URL);
        url.searchParams.set('action', action);
        Object.keys(params).forEach(k => url.searchParams.set(k, params[k]));
        
        const headers = { 'Content-Type': 'application/json' };
        const token = localStorage.getItem('makeup_admin_token');
        if (token) headers['X-Auth-Token'] = token;

        const res = await fetch(url.toString(), { 
            method, 
            headers, 
            body: body ? JSON.stringify(body) : undefined 
        });
        
        const data = await res.json().catch(() => ({}));
        if (res.status === 401) {
            UI.showToast('Сессия истекла. Выполните вход заново.', 'error');
            App.logout();
            throw new Error('Unauthorized');
        }
        if (!res.ok) throw new Error(data.error || `Ошибка ${res.status}`);
        return data;
    },

    login: (payload) => API.call('POST', 'login', { body: payload }),
    getBookings: () => API.call('GET', 'bookings'),
    getAdminSchedule: () => API.call('GET', 'adminSchedule'),
    deleteBooking: (id) => API.call('DELETE', 'deleteBooking', { params: { id } }),
    confirmBooking: (id) => API.call('POST', 'confirmBooking', { params: { id } }),
    addSlot: (payload) => API.call('POST', 'addSlot', { body: payload }),
    deleteSlot: (date, time) => API.call('DELETE', 'deleteSlot', { params: { date, time } }),
    addBulkSlots: (payload) => API.call('POST', 'addBulkSlots', { body: payload }),
    deleteSlotsBulk: (payload) => API.call('DELETE', 'deleteSlotsBulk', { body: payload }),
    getAdmins: () => API.call('GET', 'admins'),
    createAdmin: (payload) => API.call('POST', 'createAdmin', { body: payload }),
    deleteAdmin: (login) => API.call('DELETE', 'deleteAdmin', { params: { login } }),
    updatePermissions: (payload) => API.call('POST', 'updatePermissions', { body: payload }),
    getGroups: () => API.call('GET', 'groups'),
    addGroup: (payload) => API.call('POST', 'addGroup', { body: payload }),
    deleteGroup: (name) => API.call('DELETE', 'deleteGroup', { params: { name } }),
    getHeader: () => API.call('GET', 'header'),
    saveHeader: (payload) => API.call('POST', 'saveHeader', { body: payload })
};

// =====================================================================
// 3. СЛОЙ UI (Только отрисовка и DOM)
// =====================================================================
const UI = {
    showToast: (msg, type = 'success') => {
        const t = document.getElementById('toast');
        t.textContent = msg;
        t.className = `toast show ${type}`;
        setTimeout(() => t.classList.remove('show'), 3500);
    },

    showModal: ({ title = 'Информация', message, buttons = [{ text: 'ОК', type: 'primary', value: true }] }) => {
        return new Promise((resolve) => {
            const overlay = document.getElementById('modal-overlay');
            document.getElementById('modal-title').textContent = title;
            document.getElementById('modal-message').textContent = message;
            const btnsEl = document.getElementById('modal-buttons');
            btnsEl.innerHTML = '';
            buttons.forEach(btn => {
                const button = document.createElement('button');
                button.className = `btn btn-${btn.type || 'primary'}`;
                button.textContent = btn.text;
                button.addEventListener('click', () => {
                    overlay.classList.add('hidden');
                    resolve(btn.value);
                });
                btnsEl.appendChild(button);
            });
            overlay.classList.remove('hidden');
        });
    },

    showAlert: (message) => UI.showModal({ title: 'Ошибка', message, buttons: [{ text: 'Понятно', type: 'primary', value: true }] }),
    
    showConfirm: (message) => UI.showModal({
        title: 'Подтверждение действия', message,
        buttons: [{ text: 'Отмена', type: 'secondary', value: false }, { text: 'Подтвердить', type: 'danger', value: true }]
    }),

    renderBookings: (scheduleData, bookingsData, userRole) => {
        const container = document.getElementById('bookings-container');
        container.innerHTML = '';
        if (!bookingsData || bookingsData.length === 0) {
            container.innerHTML = '<p style="text-align:center; color: var(--text-muted); padding: 40px; background: var(--bg); border-radius: 12px;">Записей пока нет</p>';
            return;
        }

        const maxMap = {};
        scheduleData.forEach(s => { maxMap[`${s.date}|${s.time}`] = s.max; });

        const slotsMap = {};
        bookingsData.forEach(b => {
            const key = `${b.date}|${b.time}`;
            if (!slotsMap[key]) slotsMap[key] = { date: b.date, time: b.time, display: b.display, max: maxMap[key] || 7, bookings: [] };
            slotsMap[key].bookings.push(b);
        });

        const slotsArray = Object.values(slotsMap).sort((a, b) => new Date(`${a.date}T${a.time}`) - new Date(`${b.date}T${b.time}`));
        const monthNames = ["января","февраля","марта","апреля","мая","июня","июля","августа","сентября","октября","ноября","декабря"];
        const days = ['ВС','ПН','ВТ','СР','ЧТ','ПТ','СБ'];

        slotsArray.forEach(slot => {
            const slotDiv = document.createElement('div');
            slotDiv.className = 'slot-group';
            slotDiv.dataset.slotKey = `${slot.date}|${slot.time}`;
            
            const isFull = slot.bookings.length >= slot.max;
            const dateObj = new Date(slot.date + 'T00:00:00');
            const formattedDate = `${dateObj.getDate()} ${monthNames[dateObj.getMonth()]} (${days[dateObj.getDay()]})`;
            const slotName = (slot.display && slot.display !== "Отработка") ? slot.display : "Отработка";
            const unconfirmedCount = slot.bookings.filter(b => b.confirmed !== true).length;
            const inArchive = isSlotInArchive(slot.date, slot.time);
            const headerClass = inArchive ? 'slot-header-expired' : '';

            const rows = slot.bookings.map(b => {
                const dt = new Date(b.createdAt + '+03:00');
                const createdAt = isNaN(dt) ? '—' : dt.toLocaleString('ru-RU', { timeZone: 'Europe/Moscow', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
                const isConfirmed = b.confirmed === true;
                const rowClass = isConfirmed ? '' : 'booking-unconfirmed';
                
                const confirmButton = userRole === 'teacher'
                    ? `<span style="color: ${isConfirmed ? 'var(--primary)' : 'var(--text-muted)'}; font-size: 1.2rem;">${isConfirmed ? '✓' : '○'}</span>`
                    : (isConfirmed ? '<span style="color: var(--text-muted); font-size: 1.2rem;">✓</span>' : `<button class="btn btn-confirm btn-sm" data-action="confirm-booking" data-id="${escapeHtml(b.id)}" title="Подтвердить запись">✓</button>`);
                
                const actionsCell = userRole === 'teacher'
                    ? `<td data-label="Действия" style="color: var(--text-muted);">${confirmButton}</td>`
                    : `<td data-label="Действия" style="display: flex; gap: 8px; align-items: center;">${confirmButton}<button class="btn btn-danger btn-sm" data-action="delete-booking" data-id="${escapeHtml(b.id)}">Отменить</button></td>`;

                return `<tr class="${rowClass}">
                    <td data-label="Ребёнок" style="font-weight:600;">${escapeHtml(b.childName)}</td>
                    <td data-label="Родитель">${escapeHtml(b.parentName)}</td>
                    <td data-label="Телефон"><a href="https://web.max.ru/" target="_blank" rel="noopener noreferrer" style="color: var(--primary); text-decoration: none; font-weight: 600;">${escapeHtml(b.phone)}</a></td>
                    <td data-label="Записан" style="color: var(--text-muted); font-size: 0.85rem;">${escapeHtml(createdAt)}</td>
                    ${actionsCell}
                </tr>`;
            }).join('');

            slotDiv.innerHTML = `
                <div class="slot-header ${headerClass}" data-action="toggle-slot">
                    <div class="slot-info">
                        <div class="slot-title">${escapeHtml(slotName)}</div>
                        <div class="slot-meta">${escapeHtml(formattedDate)}, ${escapeHtml(slot.time)}</div>
                    </div>
                    <div class="slot-actions">
                        ${unconfirmedCount > 0 ? `<span class="slot-badge slot-badge-unconfirmed" title="Неподтверждённых записей: ${unconfirmedCount}">+${unconfirmedCount}</span>` : ''}
                        <span class="slot-badge ${isFull ? 'full' : 'free'}">${slot.bookings.length} из ${slot.max}</span>
                        <span class="expand-icon">▶</span>
                    </div>
                </div>
                <div class="slot-content">
                    <div class="table-container">
                        <table>
                            <thead><tr><th>Ребёнок</th><th>Родитель</th><th>Телефон</th><th>Время записи</th>${userRole === 'teacher' ? '<th>Действия</th>' : '<th style="width:100px;">Действия</th>'}</tr></thead>
                            <tbody>${rows}</tbody>
                        </table>
                    </div>
                </div>`;
            container.appendChild(slotDiv);
        });

        // Восстанавливаем раскрытые состояния
        container.querySelectorAll('.slot-group').forEach(group => {
            const key = group.dataset.slotKey;
            if (App.expandedSlots.has(key)) {
                const header = group.querySelector('.slot-header');
                const content = group.querySelector('.slot-content');
                const icon = group.querySelector('.expand-icon');
                if (header && content && icon) {
                    header.classList.add('expanded');
                    content.classList.add('expanded');
                    icon.classList.add('rotated');
                }
            }
        });
    },

    renderSchedule: (data, userRole) => {
        const tbody = document.getElementById('schedule-tbody');
        const thead = document.getElementById('schedule-thead');
        const isTeacher = userRole === 'teacher';
        const selectAllContainer = document.querySelector('#view-schedule .table-container > div');
        
        if (selectAllContainer) selectAllContainer.style.display = isTeacher ? 'none' : 'flex';
        
        thead.innerHTML = `<tr>
            ${isTeacher ? '' : '<th style="width: 40px;"></th>'}
            <th>Дата</th><th>Время</th><th>Текст</th><th>Записано</th><th style="width: 120px;">Действия</th>
        </tr>`;
        
        tbody.innerHTML = data.map(s => {
            const isFull = s.booked >= s.max;
            const isDefault = !s.display || s.display === 'Отработка';
            const displayHtml = isDefault ? '<span style="color:var(--text-muted)">Отработка</span>' : escapeHtml(s.display);
            const expired = isSlotInArchive(s.date, s.time);
            const rowClass = expired ? 'slot-expired' : '';
            
            const checkboxCell = isTeacher ? '' : `<td><input type="checkbox" class="slot-checkbox" data-date="${escapeHtml(s.date)}" data-time="${escapeHtml(s.time)}" style="width: 18px; height: 18px; accent-color: var(--primary); cursor: pointer;"></td>`;
            const actionsCell = isTeacher ? '<td data-label="Действия" style="color: var(--text-muted);">—</td>' : `<td data-label="Действия"><button class="btn btn-danger btn-sm" data-action="delete-slot" data-date="${escapeHtml(s.date)}" data-time="${escapeHtml(s.time)}" data-booked="${Number(s.booked)}">Удалить</button></td>`;
            
            return `<tr class="${rowClass}">
                ${checkboxCell}
                <td data-label="Дата" style="font-weight:600;">${escapeHtml(s.date)}</td>
                <td data-label="Время">${escapeHtml(s.time || '—')}</td>
                <td data-label="Текст">${displayHtml}</td>
                <td data-label="Записано"><span class="slot-badge ${isFull ? 'full' : 'free'}">${Number(s.booked)} / ${Number(s.max)}</span></td>
                ${actionsCell}
            </tr>`;
        }).join('');

        if (!isTeacher) {
            document.querySelectorAll('.slot-checkbox').forEach(cb => {
                cb.addEventListener('change', (e) => App.toggleSlotSelection(e.target.dataset.date, e.target.dataset.time, e.target));
            });
        }
    },

    renderAdmins: (data) => {
        const tbody = document.getElementById('admins-tbody');
        tbody.innerHTML = data.map(a => {
            const role = a.role || 'admin';
            const roleName = role === 'teacher' ? 'Преподаватель' : 'МУП';
            const roleBadge = role === 'teacher' 
                ? '<span style="background: #dbeafe; color: #1e40af; padding: 4px 10px; border-radius: 12px; font-size: 0.8rem; font-weight: 600;">Преподаватель</span>'
                : '<span style="background: var(--primary-light); color: var(--primary); padding: 4px 10px; border-radius: 12px; font-size: 0.8rem; font-weight: 600;">МУП</span>';
            return `<tr>
                <td data-label="Логин" style="font-weight:600;">${escapeHtml(a.login)}</td>
                <td data-label="Роль">${roleBadge}</td>
                <td data-label="Действия"><button class="btn btn-danger btn-sm" data-action="delete-admin" data-login="${escapeHtml(a.login)}">Удалить</button></td>
            </tr>`;
        }).join('');
    },

    renderGroups: (data) => {
        const tbody = document.getElementById('groups-tbody');
        if (!tbody) return;
        tbody.innerHTML = data.length === 0
            ? '<tr><td colspan="2" style="text-align:center; color: var(--text-muted); padding: 24px;">Список групп пуст. Добавьте первую группу.</td></tr>'
            : data.map(g => `<tr>
                <td data-label="Группа" style="font-weight:600;">${escapeHtml(g)}</td>
                <td data-label="Действия"><button class="btn btn-danger btn-sm" data-action="delete-group" data-name="${escapeHtml(g)}">Удалить</button></td>
            </tr>`).join('');
        App.refreshGroupsSelectors();
    },

    renderPermissions: (data) => {
        const tbody = document.getElementById('permissions-tbody');
        if (!tbody) return;
        const admins = data.filter(a => a.role !== 'teacher');
        if (admins.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color: var(--text-muted); padding: 24px;">МУПов не найдено.</td></tr>';
            return;
        }
        tbody.innerHTML = admins.map(a => {
            const perms = a.permissions || {can_manage_groups: false, can_manage_admins: false};
            const roleBadge = '<span style="background: var(--primary-light); color: var(--primary); padding: 4px 10px; border-radius: 12px; font-size: 0.8rem; font-weight: 600;">МУП</span>';
            return `<tr data-login="${escapeHtml(a.login)}">
                <td data-label="Логин" style="font-weight:600;">${escapeHtml(a.login)}</td>
                <td data-label="Роль">${roleBadge}</td>
                <td data-label="Группы" style="text-align: center;"><input type="checkbox" class="perm-checkbox" data-perm="can_manage_groups" ${perms.can_manage_groups ? 'checked' : ''} style="width: 18px; height: 18px; accent-color: var(--primary); cursor: pointer;"></td>
                <td data-label="Админы" style="text-align: center;"><input type="checkbox" class="perm-checkbox" data-perm="can_manage_admins" ${perms.can_manage_admins ? 'checked' : ''} style="width: 18px; height: 18px; accent-color: var(--primary); cursor: pointer;"></td>
                <td data-label="Действия"><button class="btn btn-primary btn-sm btn-save-perms">Сохранить</button></td>
            </tr>`;
        }).join('');

        tbody.querySelectorAll('.btn-save-perms').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const row = e.target.closest('tr');
                const login = row.dataset.login;
                const can_manage_groups = row.querySelector('[data-perm="can_manage_groups"]').checked;
                const can_manage_admins = row.querySelector('[data-perm="can_manage_admins"]').checked;
                try {
                    await API.updatePermissions({ login, can_manage_groups, can_manage_admins });
                    UI.showToast(`Права для "${login}" обновлены`, 'success');
                } catch (err) {
                    await UI.showAlert(err.message);
                }
            });
        });
    },

    renderHeaderEditor: (data) => {
        document.getElementById('header-branch-title').value = data.branchTitle || '';
        document.getElementById('header-accent-color').value = data.accentColor || '#ff6b00';
        document.getElementById('header-address').value = data.address || '';
        App.contactsData = data.contacts || [];
        App.socialsData = data.socials || [];
        App.renderContacts();
        App.renderSocials();
    },

    renderContacts: () => {
        const container = document.getElementById('contacts-container');
        if (!container) return;
        container.innerHTML = App.contactsData.map((c, idx) => `
            <div class="contact-block-editor" style="padding: 16px; background: var(--bg); border-radius: 10px; border: 1px solid var(--border); margin-bottom: 12px;">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
                    <span style="font-weight: 600; color: var(--heading);">Блок #${idx + 1}</span>
                    ${App.contactsData.length > 1 ? `<button type="button" class="btn btn-danger btn-sm" data-action="remove-contact" data-idx="${idx}" style="width: auto;">Удалить</button>` : ''}
                </div>
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px;">
                    <div class="form-group"><label>Название</label><input type="text" class="contact-field" data-idx="${idx}" data-field="title" value="${escapeHtml(c.title || '')}" maxlength="50"></div>
                    <div class="form-group"><label>Часы работы</label><input type="text" class="contact-field" data-idx="${idx}" data-field="hours" value="${escapeHtml(c.hours || '')}" maxlength="100"></div>
                    <div class="form-group"><label>Телефон (текст)</label><input type="text" class="contact-field" data-idx="${idx}" data-field="phone" value="${escapeHtml(c.phone || '')}" maxlength="30"></div>
                    <div class="form-group"><label>Ссылка телефона (tel:+7...)</label><input type="text" class="contact-field" data-idx="${idx}" data-field="phoneLink" value="${escapeHtml(c.phoneLink || '')}" placeholder="tel:+74953201101"></div>
                    <div class="form-group"><label>Email</label><input type="text" class="contact-field" data-idx="${idx}" data-field="email" value="${escapeHtml(c.email || '')}" maxlength="100"></div>
                    <div class="form-group"><label>Ссылка email (mailto:...)</label><input type="text" class="contact-field" data-idx="${idx}" data-field="emailLink" value="${escapeHtml(c.emailLink || '')}" placeholder="mailto:uz@top-academy.ru"></div>
                </div>
            </div>`).join('');
    },

    renderSocials: () => {
        const container = document.getElementById('socials-container');
        if (!container) return;
        container.innerHTML = App.socialsData.map((s, idx) => `
            <div class="social-block-editor" style="padding: 16px; background: var(--bg); border-radius: 10px; border: 1px solid var(--border); margin-bottom: 12px;">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
                    <span style="font-weight: 600; color: var(--heading);">Кнопка #${idx + 1}</span>
                    <button type="button" class="btn btn-danger btn-sm" data-action="remove-social" data-idx="${idx}" style="width: auto;">Удалить</button>
                </div>
                <div style="display: grid; grid-template-columns: 1fr 2fr 150px; gap: 12px;">
                    <div class="form-group"><label>Текст кнопки</label><input type="text" class="social-field" data-idx="${idx}" data-field="text" value="${escapeHtml(s.text || '')}" maxlength="30"></div>
                    <div class="form-group"><label>URL ссылки</label><input type="text" class="social-field" data-idx="${idx}" data-field="url" value="${escapeHtml(s.url || '')}" placeholder="https://..."></div>
                    <div class="form-group"><label>Цвет фона</label><input type="color" class="social-field" data-idx="${idx}" data-field="color" value="${s.color || '#0077FF'}" style="width: 100%; height: 48px; padding: 4px; border: 1.5px solid var(--border); border-radius: 10px; cursor: pointer;"></div>
                </div>
            </div>`).join('');
    }
};

// =====================================================================
// 4. СЛОЙ APP (Контроллер: состояние, события, бизнес-логика)
// =====================================================================
const App = {
    authToken: localStorage.getItem('makeup_admin_token'),
    userRole: localStorage.getItem('makeup_admin_role'),
    userPermissions: JSON.parse(localStorage.getItem('makeup_admin_permissions') || '{"can_manage_groups":false,"can_manage_admins":false}'),
    expandedSlots: new Set(),
    selectedSlots: new Set(),
    contactsData: [],
    socialsData: [],
    groupsSelectorsState: {},
    availableGroupsCache: [],

    init: () => {
        if (typeof window.CaptchaManager !== 'undefined') {
            window.CaptchaManager.render('captcha-wrapper');
        }
        if (App.authToken && App.userRole) App.showDashboard();
        else App.showLogin();

        App.setupEventListeners();
        if (App.userRole !== 'teacher') {
            App.initGroupsSelector('groups-selector-single', 'single');
            App.initGroupsSelector('groups-selector-bulk', 'bulk');
        }
    },

    setupEventListeners: () => {
        // Глобальная делегация событий (твоя оригинальная логика)
        document.addEventListener('click', (e) => {
            const el = e.target.closest('[data-action]');
            if (!el) return;
            switch (el.dataset.action) {
                case 'toggle-slot': App.toggleSlot(el.closest('.slot-header')); break;
                case 'delete-booking': App.deleteBooking(el.dataset.id); break;
                case 'confirm-booking': App.confirmBooking(el.dataset.id); break;
                case 'delete-slot': App.deleteSlot(el.dataset.date, el.dataset.time, Number(el.dataset.booked)); break;
                case 'delete-admin': App.deleteAdmin(el.dataset.login); break;
                case 'delete-group': App.deleteGroup(el.dataset.name); break;
                case 'remove-contact': App.removeContact(parseInt(el.dataset.idx)); break;
                case 'remove-social': App.removeSocial(parseInt(el.dataset.idx)); break;
            }
        });

        document.getElementById('login-form').addEventListener('submit', App.handleLogin);
        document.getElementById('btn-logout')?.addEventListener('click', App.logout);
        document.querySelectorAll('.tab[data-tab]').forEach(tab => {
            tab.addEventListener('click', () => App.switchTab(tab.dataset.tab, tab));
        });
        document.getElementById('btn-refresh-bookings')?.addEventListener('click', App.loadBookings);
        document.getElementById('toggle-recurring')?.addEventListener('change', App.toggleRecurringMode);
        document.getElementById('btn-add-slot')?.addEventListener('click', App.addSlot);
        document.getElementById('btn-add-bulk-slots')?.addEventListener('click', App.addBulkSlots);
        document.getElementById('btn-create-admin')?.addEventListener('click', App.createAdmin);
        document.getElementById('btn-add-group')?.addEventListener('click', App.addGroup);
        document.getElementById('select-all-slots')?.addEventListener('change', (e) => App.toggleSelectAll(e.target));
        document.getElementById('btn-delete-selected')?.addEventListener('click', App.deleteSelectedSlots);
        document.getElementById('btn-add-contact')?.addEventListener('click', App.addContact);
        document.getElementById('btn-add-social')?.addEventListener('click', App.addSocial);
        
        const headerForm = document.getElementById('header-form');
        if (headerForm) headerForm.addEventListener('submit', App.saveHeader);
        
        const headerToggle = document.getElementById('header-editor-toggle');
        const headerContent = document.getElementById('header-editor-content');
        const headerIcon = document.getElementById('header-editor-icon');
        if (headerToggle && headerContent && headerIcon) {
            headerToggle.addEventListener('click', () => {
                headerContent.classList.toggle('collapsed');
                headerIcon.classList.toggle('rotated');
            });
        }
    },

    showLogin: () => {
        document.getElementById('login-screen').classList.remove('hidden');
        document.getElementById('dashboard-screen').classList.add('hidden');
    },

    showDashboard: () => {
        document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
        const bookingsTab = document.querySelector('.tab[data-tab="bookings"]');
        if (bookingsTab) bookingsTab.classList.add('active');
        document.querySelectorAll('[id^="view-"]').forEach(v => v.classList.add('hidden'));
        document.getElementById('view-bookings').classList.remove('hidden');
        document.getElementById('login-screen').classList.add('hidden');
        document.getElementById('dashboard-screen').classList.remove('hidden');
        
        const roleText = App.userRole === 'master' ? 'Директор' : (App.userRole === 'teacher' ? 'Преподаватель' : 'МУП');
        document.getElementById('user-role-display').textContent = `Роль: ${roleText}`;
        
        const tabAdmins = document.getElementById('tab-admins');
        const tabGroups = document.getElementById('tab-groups');
        const tabPermissions = document.getElementById('tab-permissions');
        
        if (App.userRole === 'master') {
            tabAdmins.classList.remove('hidden'); tabGroups.classList.remove('hidden'); tabPermissions.classList.remove('hidden');
            const headerWrapper = document.getElementById('header-editor-wrapper');
            if (headerWrapper) headerWrapper.style.display = 'block';
        } else if (App.userRole === 'teacher') {
            tabAdmins.classList.add('hidden'); tabGroups.classList.add('hidden'); tabPermissions.classList.add('hidden');
        } else {
            const headerWrapper = document.getElementById('header-editor-wrapper');
            if (headerWrapper) headerWrapper.style.display = 'none';
            tabAdmins.classList.toggle('hidden', !App.userPermissions.can_manage_admins);
            tabGroups.classList.toggle('hidden', !App.userPermissions.can_manage_groups);
            tabPermissions.classList.add('hidden');
        }
        App.applyTeacherRestrictions();
        App.loadBookings();
    },

    logout: () => {
        localStorage.removeItem('makeup_admin_token');
        localStorage.removeItem('makeup_admin_role');
        localStorage.removeItem('makeup_admin_permissions');
        App.authToken = null; App.userRole = null;
        App.userPermissions = {can_manage_groups: false, can_manage_admins: false};
        if (window.CaptchaManager) window.CaptchaManager.reset('captcha-wrapper');
        const headerContent = document.getElementById('header-editor-content');
        if (headerContent) headerContent.classList.add('collapsed');
        const headerIcon = document.getElementById('header-editor-icon');
        if (headerIcon) headerIcon.classList.remove('rotated');
        App.showLogin();
        document.getElementById('login-input').value = '';
        document.getElementById('password-input').value = '';
        document.getElementById('login-error').textContent = '';
        if (typeof App.resetGroupsSelector === 'function') {
            App.resetGroupsSelector('groups-selector-single');
            App.resetGroupsSelector('groups-selector-bulk');
        }
        App.expandedSlots.clear();
    },

    handleLogin: async (e) => {
        e.preventDefault();
        const login = document.getElementById('login-input').value;
        const password = document.getElementById('password-input').value;
        const btn = e.target.querySelector('button');
        const captchaToken = window.CaptchaManager ? window.CaptchaManager.getToken() : null;
        
        if (!captchaToken) {
            document.getElementById('login-error').textContent = 'Пожалуйста, пройдите проверку "Я не робот"';
            return;
        }
        
        btn.disabled = true; btn.textContent = 'Вход...';
        document.getElementById('login-error').textContent = '';
        
        try {
            const data = await API.login({ login, password, 'smart-token': captchaToken });
            if (data.token) {
                App.authToken = data.token;
                App.userRole = data.role;
                App.userPermissions = data.permissions || {can_manage_groups: false, can_manage_admins: false};
                localStorage.setItem('makeup_admin_token', App.authToken);
                localStorage.setItem('makeup_admin_role', App.userRole);
                localStorage.setItem('makeup_admin_permissions', JSON.stringify(App.userPermissions));
                App.showDashboard();
            }
        } catch (err) {
            document.getElementById('login-error').textContent = err.message || 'Ошибка входа';
            if (window.CaptchaManager) window.CaptchaManager.reset('captcha-wrapper');
        } finally {
            btn.disabled = false; btn.textContent = 'Войти в систему';
        }
    },

    switchTab: (tabName, tabElement = null) => {
        document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
        document.querySelectorAll('[id^="view-"]').forEach(v => v.classList.add('hidden'));
        if (tabElement) tabElement.classList.add('active');
        else {
            const targetTab = document.querySelector(`.tab[data-tab="${tabName}"]`);
            if (targetTab) targetTab.classList.add('active');
        }
        document.getElementById(`view-${tabName}`).classList.remove('hidden');
        if (tabName === 'bookings') App.loadBookings();
        if (tabName === 'schedule') App.loadSchedule();
        if (tabName === 'admins') App.loadAdmins();
        if (tabName === 'groups') { App.loadGroups(); App.loadHeader(); }
        if (tabName === 'permissions') App.loadPermissions();
    },

    loadBookings: async () => {
        try {
            const scheduleData = await API.getAdminSchedule();
            const bookingsData = await API.getBookings();
            UI.renderBookings(scheduleData, bookingsData, App.userRole);
        } catch (e) { 
            if (e.message !== 'Unauthorized') UI.showToast(e.message, 'error'); 
        }
    },

    toggleSlot: (headerElement) => {
        const content = headerElement.nextElementSibling;
        const icon = headerElement.querySelector('.expand-icon');
        const slotGroup = headerElement.closest('.slot-group');
        const slotKey = slotGroup ? slotGroup.dataset.slotKey : null;
        
        headerElement.classList.toggle('expanded');
        content.classList.toggle('expanded');
        icon.classList.toggle('rotated');
        
        if (slotKey) {
            if (content.classList.contains('expanded')) App.expandedSlots.add(slotKey);
            else App.expandedSlots.delete(slotKey);
        }
    },

    deleteBooking: async (bookingId) => {
        const confirmed = await UI.showConfirm('Вы уверены, что хотите отменить эту запись ребёнка? Это действие нельзя отменить.');
        if (!confirmed) return;
        try {
            await API.deleteBooking(bookingId);
            UI.showToast('Запись успешно отменена', 'success');
            App.loadBookings();
        } catch (e) { await UI.showAlert(e.message); }
    },

    confirmBooking: async (bookingId) => {
        try {
            await API.confirmBooking(bookingId);
            UI.showToast('Запись подтверждена', 'success');
            App.loadBookings();
        } catch (e) { await UI.showAlert(e.message); }
    },

    toggleRecurringMode: () => {
        const isRecurring = document.getElementById('toggle-recurring').checked;
        const singleSlotForm = document.getElementById('single-slot-form');
        const recForm = document.getElementById('recurring-slot-form');
        const dayCheckboxes = document.querySelectorAll('.day-checkbox');
        
        if (isRecurring) {
            singleSlotForm.classList.add('teacher-hidden');
            recForm.classList.add('active');
            dayCheckboxes.forEach(cb => cb.disabled = false);
            if (!document.getElementById('recur-start-date').value) {
                document.getElementById('recur-start-date').value = new Date().toISOString().split('T')[0];
            }
        } else {
            if (App.userRole !== 'teacher') singleSlotForm.classList.remove('teacher-hidden');
            recForm.classList.remove('active');
            dayCheckboxes.forEach(cb => { cb.disabled = true; cb.checked = false; });
        }
    },

    addSlot: async () => {
        const date = document.getElementById('new-slot-date').value;
        const time = document.getElementById('new-slot-time').value;
        const display = document.getElementById('new-slot-display').value.trim();
        const max = parseInt(document.getElementById('new-slot-max').value);
        const description = document.getElementById('new-slot-description').value.trim();
        const groups = App.getSelectedGroups('groups-selector-single');
        
        if (!date || !time || !max) return UI.showToast('Заполните дату, время и места', 'error');
        if (date < new Date().toISOString().split('T')[0]) return UI.showToast('Дата не может быть в прошлом', 'error');
        
        try {
            await API.addSlot({ date, time, display, max, description, groups });
            UI.showToast('Слот успешно добавлен', 'success');
            document.getElementById('new-slot-date').value = '';
            document.getElementById('new-slot-time').value = '';
            document.getElementById('new-slot-display').value = '';
            document.getElementById('new-slot-description').value = '';
            App.resetGroupsSelector('groups-selector-single');
            App.loadSchedule();
        } catch (e) { UI.showToast(e.message, 'error'); }
    },

    deleteSlot: async (date, time, bookedCount) => {
        let msg = `Удалить слот на ${date} в ${time}?`;
        if (bookedCount > 0) msg = `ВНИМАНИЕ!\nНа этот слот уже записано детей: ${bookedCount}.\nПри удалении все эти записи будут аннулированы.\nВы уверены, что уведомили родителей?`;
        
        const confirmed = await UI.showConfirm(msg);
        if (!confirmed) return;
        try {
            await API.deleteSlot(date, time);
            UI.showToast('Слот удалён', 'success');
            App.loadSchedule();
        } catch (e) { await UI.showAlert(e.message); }
    },

    addBulkSlots: async () => {
        const startDate = document.getElementById('recur-start-date').value;
        const weeks = parseInt(document.getElementById('recur-weeks').value);
        const time = document.getElementById('recur-time').value;
        const display = document.getElementById('recur-display').value.trim();
        const max = parseInt(document.getElementById('recur-max').value);
        const description = document.getElementById('recur-description').value.trim();
        const groups = App.getSelectedGroups('groups-selector-bulk');
        const selectedDays = [];
        document.querySelectorAll('.day-checkbox:checked').forEach(cb => selectedDays.push(parseInt(cb.value)));
        
        if (!startDate || selectedDays.length === 0 || !time || !weeks || !max) {
            return UI.showToast('Заполните дату начала, выберите дни недели, время и места', 'error');
        }
        
        try {
            const res = await API.addBulkSlots({ start_date: startDate, days_of_week: selectedDays, time, display, max, weeks_count: weeks, description, groups });
            UI.showToast(res.message || 'Расписание успешно создано', 'success');
            document.querySelectorAll('.day-checkbox:checked').forEach(cb => cb.checked = false);
            document.getElementById('recur-time').value = '';
            document.getElementById('recur-display').value = '';
            document.getElementById('recur-description').value = '';
            App.resetGroupsSelector('groups-selector-bulk');
            App.loadSchedule();
        } catch (e) { UI.showToast(e.message, 'error'); }
    },

    loadSchedule: async () => {
        try {
            const data = await API.getAdminSchedule();
            UI.renderSchedule(data, App.userRole);
        } catch (e) { UI.showToast('Ошибка загрузки расписания', 'error'); }
    },

    toggleSlotSelection: (date, time, checkbox) => {
        const key = `${date}|${time}`;
        if (checkbox.checked) App.selectedSlots.add(key);
        else App.selectedSlots.delete(key);
        App.updateBulkDeleteUI();
    },

    toggleSelectAll: (checkbox) => {
        document.querySelectorAll('.slot-checkbox').forEach(cb => {
            cb.checked = checkbox.checked;
            App.toggleSlotSelection(cb.dataset.date, cb.dataset.time, cb);
        });
    },

    updateBulkDeleteUI: () => {
        const btn = document.getElementById('btn-delete-selected');
        const count = document.getElementById('selected-count');
        if (btn && count) {
            count.textContent = App.selectedSlots.size;
            btn.style.display = App.selectedSlots.size > 0 ? 'inline-block' : 'none';
        }
    },

    deleteSelectedSlots: async () => {
        if (App.selectedSlots.size === 0) return;
        const confirmed = await UI.showConfirm(`Удалить выбранные слоты (${App.selectedSlots.size} шт.)?\nВсе записи на эти слоты будут аннулированы.`);
        if (!confirmed) return;
        
        const slots = Array.from(App.selectedSlots).map(key => {
            const [date, time] = key.split('|');
            return { date, time };
        });
        
        try {
            const res = await API.deleteSlotsBulk({ slots });
            UI.showToast(`Удалено слотов: ${res.deleted}`, 'success');
            App.selectedSlots.clear();
            document.getElementById('select-all-slots').checked = false;
            App.updateBulkDeleteUI();
            App.loadSchedule();
        } catch (e) { await UI.showAlert(e.message); }
    },

    loadAdmins: async () => {
        try {
            const data = await API.getAdmins();
            UI.renderAdmins(data);
        } catch (e) { if (e.message !== 'Не авторизован') UI.showToast(e.message, 'error'); }
    },

    createAdmin: async () => {
        const login = document.getElementById('new-admin-login').value.trim();
        const password = document.getElementById('new-admin-pass').value;
        const role = document.getElementById('new-admin-role').value;
        if (!login || password.length < 8) return UI.showToast('Логин и пароль (мин. 8 символов) обязательны', 'error');
        
        try {
            await API.createAdmin({ login, password, role });
            const roleName = role === 'teacher' ? 'Преподаватель' : 'МУП';
            UI.showToast(`${roleName} "${login}" успешно создан`, 'success');
            document.getElementById('new-admin-login').value = '';
            document.getElementById('new-admin-pass').value = '';
            document.getElementById('new-admin-role').value = 'admin';
            App.loadAdmins();
        } catch (e) { UI.showToast(e.message, 'error'); }
    },

    deleteAdmin: async (login) => {
        const confirmed = await UI.showConfirm(`Удалить администратора "${login}"?`);
        if (!confirmed) return;
        try {
            await API.deleteAdmin(login);
            UI.showToast('Администратор удалён', 'success');
            App.loadAdmins();
        } catch (e) { await UI.showAlert(e.message); }
    },

    loadGroups: async () => {
        try {
            const data = await API.getGroups();
            UI.renderGroups(data);
        } catch (e) { if (e.message !== 'Unauthorized') UI.showToast(e.message, 'error'); }
    },

    addGroup: async () => {
        const input = document.getElementById('new-group-name');
        const name = input.value.trim().toUpperCase();
        if (!name) return UI.showToast('Введите название группы', 'error');
        try {
            await API.addGroup({ name });
            UI.showToast(`Группа "${name}" успешно добавлена`, 'success');
            input.value = '';
            App.loadGroups();
        } catch (e) { UI.showToast(e.message, 'error'); }
    },

    deleteGroup: async (groupName) => {
        const confirmed = await UI.showConfirm(`Удалить группу "${groupName}"?\nПримечание: старые слоты, к которым была привязана эта группа, сохранят её в своём описании. Новые слоты нельзя будет привязать к удалённой группе.`);
        if (!confirmed) return;
        try {
            await API.deleteGroup(groupName);
            UI.showToast(`Группа "${groupName}" удалена`, 'success');
            App.loadGroups();
        } catch (e) { await UI.showAlert(e.message); }
    },

    loadPermissions: async () => {
        try {
            const data = await API.getAdmins();
            UI.renderPermissions(data);
        } catch (e) { if (e.message !== 'Не авторизован') UI.showToast(e.message, 'error'); }
    },

    loadHeader: async () => {
        try {
            const data = await API.getHeader();
            UI.renderHeaderEditor(data);
        } catch (e) { if (e.message !== 'Не авторизован') UI.showToast(e.message, 'error'); }
    },

    addContact: () => {
        if (App.contactsData.length >= 3) return UI.showToast('Максимум 3 блока контактов', 'error');
        App.contactsData.push({ title: '', hours: '', phone: '', phoneLink: '', email: '', emailLink: '' });
        UI.renderContacts();
    },

    removeContact: (idx) => {
        App.contactsData.splice(idx, 1);
        UI.renderContacts();
    },

    addSocial: () => {
        if (App.socialsData.length >= 5) return UI.showToast('Максимум 5 кнопок соцсетей', 'error');
        App.socialsData.push({ text: '', url: '', color: '#0077FF' });
        UI.renderSocials();
    },

    removeSocial: (idx) => {
        App.socialsData.splice(idx, 1);
        UI.renderSocials();
    },

    collectFormData: () => {
        document.querySelectorAll('.contact-field').forEach(input => {
            const idx = parseInt(input.dataset.idx);
            const field = input.dataset.field;
            if (!App.contactsData[idx]) App.contactsData[idx] = {};
            App.contactsData[idx][field] = input.value;
        });
        document.querySelectorAll('.social-field').forEach(input => {
            const idx = parseInt(input.dataset.idx);
            const field = input.dataset.field;
            if (!App.socialsData[idx]) App.socialsData[idx] = {};
            App.socialsData[idx][field] = input.value;
        });
    },

    saveHeader: async (e) => {
        e.preventDefault();
        App.collectFormData();
        const payload = {
            branchTitle: document.getElementById('header-branch-title').value.trim(),
            accentColor: document.getElementById('header-accent-color').value,
            address: document.getElementById('header-address').value.trim(),
            contacts: App.contactsData,
            socials: App.socialsData
        };
        try {
            await API.saveHeader(payload);
            UI.showToast('Шапка успешно сохранена', 'success');
        } catch (err) { await UI.showAlert(err.message); }
    },

    applyTeacherRestrictions: () => {
        const isTeacher = App.userRole === 'teacher';
        const singleSlotForm = document.getElementById('single-slot-form');
        if (singleSlotForm) isTeacher ? singleSlotForm.classList.add('teacher-hidden') : singleSlotForm.classList.remove('teacher-hidden');
        
        const toggleRecurring = document.getElementById('toggle-recurring');
        const recurringForm = document.getElementById('recurring-slot-form');
        if (toggleRecurring) isTeacher ? toggleRecurring.parentElement.classList.add('teacher-hidden') : toggleRecurring.parentElement.classList.remove('teacher-hidden');
        if (recurringForm) isTeacher ? recurringForm.classList.add('teacher-hidden') : recurringForm.classList.remove('teacher-hidden');
        
        const btnRefresh = document.getElementById('btn-refresh-bookings');
        if (btnRefresh) btnRefresh.classList.remove('teacher-hidden');
    },

    // --- Логика селектора групп (без изменений) ---
    refreshGroupsSelectors: async () => {
        try {
            const data = await API.getGroups();
            App.availableGroupsCache = data || [];
            Object.keys(App.groupsSelectorsState).forEach(id => App.renderGroupsSelector(id));
        } catch (e) { console.warn('Не удалось загрузить список групп:', e.message); }
    },

    initGroupsSelector: (selectorId, mode) => {
        App.groupsSelectorsState[selectorId] = { mode, selected: ['ВСЕ'], isOpen: false };
        App.renderGroupsSelector(selectorId);
        if (App.availableGroupsCache.length === 0) App.refreshGroupsSelectors();
    },

    renderGroupsSelector: (selectorId) => {
        const container = document.getElementById(selectorId);
        if (!container) return;
        const state = App.groupsSelectorsState[selectorId];
        if (!state) return;
        const isAllSelected = state.selected.includes('ВСЕ');
        container.innerHTML = '';

        const display = document.createElement('div');
        display.className = 'groups-selector-display' + (state.isOpen ? ' open' : '');
        if (state.selected.length === 0) {
            const placeholder = document.createElement('span');
            placeholder.className = 'groups-selector-placeholder';
            placeholder.textContent = 'Выберите группы...';
            display.appendChild(placeholder);
        } else {
            state.selected.forEach(groupName => {
                const tag = document.createElement('span');
                tag.className = 'group-tag' + (groupName === 'ВСЕ' ? ' group-tag-all' : '');
                tag.textContent = groupName;
                const removeBtn = document.createElement('button');
                removeBtn.type = 'button'; removeBtn.className = 'group-tag-remove'; removeBtn.innerHTML = '×';
                removeBtn.addEventListener('click', (e) => { e.stopPropagation(); App.toggleGroupSelection(selectorId, groupName); });
                tag.appendChild(removeBtn);
                display.appendChild(tag);
            });
        }
        display.addEventListener('click', () => { state.isOpen = !state.isOpen; App.renderGroupsSelector(selectorId); });
        container.appendChild(display);

        if (state.isOpen) {
            const dropdown = document.createElement('div');
            dropdown.className = 'groups-selector-dropdown open';
            const allOption = document.createElement('label');
            allOption.className = 'groups-selector-option is-all';
            const allCheckbox = document.createElement('input');
            allCheckbox.type = 'checkbox'; allCheckbox.checked = isAllSelected;
            allCheckbox.addEventListener('change', () => App.toggleGroupSelection(selectorId, 'ВСЕ'));
            allOption.appendChild(allCheckbox);
            allOption.appendChild(document.createTextNode('Все группы'));
            dropdown.appendChild(allOption);

            if (App.availableGroupsCache.length === 0) {
                const empty = document.createElement('div');
                empty.className = 'groups-selector-empty';
                empty.textContent = 'Группы не созданы. Создайте их во вкладке "Филиал".';
                dropdown.appendChild(empty);
            } else {
                App.availableGroupsCache.forEach(groupName => {
                    const option = document.createElement('label');
                    option.className = 'groups-selector-option';
                    const checkbox = document.createElement('input');
                    checkbox.type = 'checkbox'; checkbox.checked = state.selected.includes(groupName);
                    checkbox.addEventListener('change', () => App.toggleGroupSelection(selectorId, groupName));
                    option.appendChild(checkbox);
                    option.appendChild(document.createTextNode(groupName));
                    dropdown.appendChild(option);
                });
            }
            container.appendChild(dropdown);
            setTimeout(() => {
                const closeHandler = (e) => {
                    if (!container.contains(e.target)) {
                        state.isOpen = false;
                        App.renderGroupsSelector(selectorId);
                        document.removeEventListener('click', closeHandler);
                    }
                };
                document.addEventListener('click', closeHandler);
            }, 0);
        }
    },

    toggleGroupSelection: (selectorId, groupName) => {
        const state = App.groupsSelectorsState[selectorId];
        if (!state) return;
        if (groupName === 'ВСЕ') {
            state.selected = ['ВСЕ'];
        } else {
            state.selected = state.selected.filter(g => g !== 'ВСЕ');
            if (state.selected.includes(groupName)) state.selected = state.selected.filter(g => g !== groupName);
            else state.selected.push(groupName);
            if (state.selected.length === 0) state.selected = ['ВСЕ'];
        }
        App.renderGroupsSelector(selectorId);
    },

    getSelectedGroups: (selectorId) => {
        const state = App.groupsSelectorsState[selectorId];
        if (!state) return ['ВСЕ'];
        return state.selected.length === 0 ? ['ВСЕ'] : state.selected;
    },

    resetGroupsSelector: (selectorId) => {
        if (App.groupsSelectorsState[selectorId]) {
            App.groupsSelectorsState[selectorId].selected = ['ВСЕ'];
            App.groupsSelectorsState[selectorId].isOpen = false;
            App.renderGroupsSelector(selectorId);
        }
    }
};

// Запуск приложения
document.addEventListener('DOMContentLoaded', App.init);