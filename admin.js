// admin.js
function escapeHtml(v) {
    return String(v ?? '').replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[c]);
}

    function isSlotInArchive(dateStr, timeStr) {
        if (!dateStr || !timeStr) return false;
        // Создаем дату с учетом московского времени (+03:00)
        const slotDate = new Date(`${dateStr}T${timeStr}:00+03:00`);
        const now = new Date();
        const diffMs = now - slotDate; // Разница в миллисекундах
        
        // Слот в "архивной зоне", если:
        // 1. Он уже начался (diffMs >= 0)
        // 2. Но ещё не прошло 2 часа (diffMs < 7 200 000 мс)
        return diffMs >= 0 && diffMs < (2 * 60 * 60 * 1000);
    }

// Глобальный делегированный обработчик для динамических кнопок (удаление и т.д.)
document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    switch (el.dataset.action) {
        case 'toggle-slot':    toggleSlot(el.closest('.slot-header')); break;
        case 'delete-booking': deleteBooking(el.dataset.id); break;
        case 'confirm-booking': confirmBooking(el.dataset.id); break;
        case 'delete-slot':    deleteSlot(el.dataset.date, el.dataset.time, Number(el.dataset.booked)); break;
        case 'delete-admin':   deleteAdmin(el.dataset.login); break;
        case 'delete-group':   deleteGroup(el.dataset.name); break;
        case 'remove-contact':    removeContact(parseInt(el.dataset.idx)); break;
        case 'remove-social':     removeSocial(parseInt(el.dataset.idx)); break;
    }
});

const API_URL = 'https://functions.yandexcloud.net/d4e1m42j6h2ei9q4c1gj';
let authToken = localStorage.getItem('makeup_admin_token');
let userRole = localStorage.getItem('makeup_admin_role');
let userPermissions = JSON.parse(localStorage.getItem('makeup_admin_permissions') || '{"can_manage_groups":false,"can_manage_admins":false}');
let headerData = null;
let contactsData = [];
let socialsData = [];
const expandedSlots = new Set();


document.addEventListener('DOMContentLoaded', () => {
    if (typeof window.CaptchaManager !== 'undefined') {
        window.CaptchaManager.render('captcha-wrapper');
    }

    if (authToken && userRole) showDashboard();
    else showLogin();

    //ОБРАБОТЧИКИ ОСНОВНЫХ КНОПОК
    const btnLogout = document.getElementById('btn-logout');
    if (btnLogout) btnLogout.addEventListener('click', logout);

    document.querySelectorAll('.tab[data-tab]').forEach(tab => {
        tab.addEventListener('click', () => switchTab(tab.dataset.tab, tab));
    });

    const btnRefresh = document.getElementById('btn-refresh-bookings');
    if (btnRefresh) btnRefresh.addEventListener('click', loadBookings);

    const toggleRecurring = document.getElementById('toggle-recurring');
    if (toggleRecurring) toggleRecurring.addEventListener('change', toggleRecurringMode);

    const btnAddSlot = document.getElementById('btn-add-slot');
    if (btnAddSlot) btnAddSlot.addEventListener('click', addSlot);

    const btnAddBulk = document.getElementById('btn-add-bulk-slots');
    if (btnAddBulk) btnAddBulk.addEventListener('click', addBulkSlots);

    const btnCreateAdmin = document.getElementById('btn-create-admin');
    if (btnCreateAdmin) btnCreateAdmin.addEventListener('click', createAdmin);

    const btnAddGroup = document.getElementById('btn-add-group');
    if (btnAddGroup) btnAddGroup.addEventListener('click', addGroup);

    const selectAllCheckbox = document.getElementById('select-all-slots');
    if (selectAllCheckbox) selectAllCheckbox.addEventListener('change', (e) => toggleSelectAll(e.target));

    const btnDeleteSelected = document.getElementById('btn-delete-selected');
    if (btnDeleteSelected) btnDeleteSelected.addEventListener('click', deleteSelectedSlots);

    const btnAddContact = document.getElementById('btn-add-contact');
    if (btnAddContact) btnAddContact.addEventListener('click', addContact);

    const btnAddSocial = document.getElementById('btn-add-social');
    if (btnAddSocial) btnAddSocial.addEventListener('click', addSocial);

    const headerForm = document.getElementById('header-form');
    if (headerForm) headerForm.addEventListener('submit', saveHeader);

    const headerToggle = document.getElementById('header-editor-toggle');
    const headerContent = document.getElementById('header-editor-content');
    const headerIcon = document.getElementById('header-editor-icon');

    if (headerToggle && headerContent && headerIcon) {
        headerToggle.addEventListener('click', () => {
            headerContent.classList.toggle('collapsed');
            headerIcon.classList.toggle('rotated');
        });
    }
});


document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const login = document.getElementById('login-input').value;
    const password = document.getElementById('password-input').value;
    const btn = e.target.querySelector('button');
    
    const captchaToken = window.CaptchaManager ? window.CaptchaManager.getToken() : null;
    if (!captchaToken) {
        document.getElementById('login-error').textContent = 'Пожалуйста, пройдите проверку "Я не робот"';
        return;
    }

    btn.disabled = true;
    btn.textContent = 'Вход...';
    document.getElementById('login-error').textContent = '';

    try {
        const data = await apiCall('POST', 'login', { 
            body: { login, password, 'smart-token': captchaToken } 
        });

        if (data.token) {
            authToken = data.token;
            userRole = data.role;
            userPermissions = data.permissions || {can_manage_groups: false, can_manage_admins: false};  // <-- НОВОЕ
            localStorage.setItem('makeup_admin_token', authToken);
            localStorage.setItem('makeup_admin_role', userRole);
            localStorage.setItem('makeup_admin_permissions', JSON.stringify(userPermissions));  // <-- НОВОЕ
            showDashboard();
        }

    } catch (err) {
        document.getElementById('login-error').textContent = err.message || 'Ошибка входа';
        if (window.CaptchaManager) window.CaptchaManager.reset('captcha-wrapper');
    } finally {
        btn.disabled = false;
        btn.textContent = 'Войти в систему';
    }
});

function showLogin() {
    document.getElementById('login-screen').classList.remove('hidden');
    document.getElementById('dashboard-screen').classList.add('hidden');
}

function showDashboard() {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    const bookingsTab = document.querySelector('.tab[data-tab="bookings"]');
    if (bookingsTab) bookingsTab.classList.add('active');
    
    document.querySelectorAll('[id^="view-"]').forEach(v => v.classList.add('hidden'));
    document.getElementById('view-bookings').classList.remove('hidden');

    document.getElementById('login-screen').classList.add('hidden');
    document.getElementById('dashboard-screen').classList.remove('hidden');
    
    const roleText = userRole === 'master' ? 'Директор' : (userRole === 'teacher' ? 'Преподаватель' : 'МУП');
    document.getElementById('user-role-display').textContent = `Роль: ${roleText}`;
    
    const tabAdmins = document.getElementById('tab-admins');
    const tabGroups = document.getElementById('tab-groups');
    const tabPermissions = document.getElementById('tab-permissions');

    if (userRole === 'master') {
        tabAdmins.classList.remove('hidden');
        tabGroups.classList.remove('hidden');
        tabPermissions.classList.remove('hidden');
        
        const headerWrapper = document.getElementById('header-editor-wrapper');
        if (headerWrapper) headerWrapper.style.display = 'block';
    } else if (userRole === 'teacher') {
        tabAdmins.classList.add('hidden');
        tabGroups.classList.add('hidden');
        tabPermissions.classList.add('hidden');
    } else {
        const headerWrapper = document.getElementById('header-editor-wrapper');
        if (headerWrapper) headerWrapper.style.display = 'none';
        
        if (userPermissions.can_manage_admins) {
            tabAdmins.classList.remove('hidden');
        } else {
            tabAdmins.classList.add('hidden');
        }
        
        if (userPermissions.can_manage_groups) {
            tabGroups.classList.remove('hidden');
        } else {
            tabGroups.classList.add('hidden');
        }
        
        tabPermissions.classList.add('hidden');
    }

    applyTeacherRestrictions();

    if (userRole !== 'teacher') {
        initGroupsSelector('groups-selector-single', 'single');
        initGroupsSelector('groups-selector-bulk', 'bulk');
    }

    loadBookings();
}

function logout() {
    localStorage.removeItem('makeup_admin_token');
    localStorage.removeItem('makeup_admin_role');
    localStorage.removeItem('makeup_admin_permissions');
    authToken = null;
    userRole = null;
    userPermissions = {can_manage_groups: false, can_manage_admins: false};
    if (window.CaptchaManager) window.CaptchaManager.reset('captcha-wrapper');
    
    const headerContent = document.getElementById('header-editor-content');
    if (headerContent) headerContent.classList.add('collapsed');
    const headerIcon = document.getElementById('header-editor-icon');
    if (headerIcon) headerIcon.classList.remove('rotated');
    
    showLogin();
    document.getElementById('login-input').value = '';
    document.getElementById('password-input').value = '';
    document.getElementById('login-error').textContent = '';
    // Сброс селекторов групп
    if (typeof resetGroupsSelector === 'function') {
        resetGroupsSelector('groups-selector-single');
        resetGroupsSelector('groups-selector-bulk');
    }

    expandedSlots.clear();
}

function switchTab(tabName, tabElement = null) {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('[id^="view-"]').forEach(v => v.classList.add('hidden'));
    
    if (tabElement) {
        tabElement.classList.add('active');
    } else {
        const targetTab = document.querySelector(`.tab[data-tab="${tabName}"]`);
        if (targetTab) targetTab.classList.add('active');
    }
    
    document.getElementById(`view-${tabName}`).classList.remove('hidden');
    if (tabName === 'bookings') loadBookings();
    if (tabName === 'schedule') loadSchedule();
    if (tabName === 'admins') loadAdmins();
    if (tabName === 'groups'){
        loadGroups();
        loadHeader();
    }
    if (tabName === 'permissions') loadPermissions();
}

function showModal({ title = 'Информация', message, buttons = [{ text: 'ОК', type: 'primary', value: true }] }) {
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
            // Используем addEventListener вместо onclick для строгого CSP
            button.addEventListener('click', () => { 
                overlay.classList.add('hidden'); 
                resolve(btn.value); 
            });
            btnsEl.appendChild(button);
        });
        overlay.classList.remove('hidden');
    });
}

function showAlert(message) {
    return showModal({ title: 'Ошибка', message, buttons: [{ text: 'Понятно', type: 'primary', value: true }] });
}

function showConfirm(message) {
    return showModal({
        title: 'Подтверждение действия', 
        message,
        buttons: [
            { text: 'Отмена', type: 'secondary', value: false },
            { text: 'Подтвердить', type: 'danger', value: true }
        ]
    });
}

async function apiCall(method, action, { params = {}, body = null } = {}) {
    const url = new URL(API_URL);
    url.searchParams.set('action', action);
    Object.keys(params).forEach(k => url.searchParams.set(k, params[k]));

    const headers = { 'Content-Type': 'application/json' };
    if (authToken) headers['X-Auth-Token'] = authToken;

    const res = await fetch(url.toString(), { method, headers, body: body ? JSON.stringify(body) : undefined });
    const data = await res.json().catch(() => ({}));
    
    if (res.status === 401) {
        showToast('Сессия истекла. Выполните вход заново.', 'error');
        logout();
        throw new Error('Unauthorized');
    }
    if (!res.ok) throw new Error(data.error || `Ошибка ${res.status}`);
    return data;
}

async function loadBookings() {
    try {
        const scheduleData = await apiCall('GET', 'adminSchedule');
        const maxMap = {};
        scheduleData.forEach(s => { maxMap[`${s.date}|${s.time}`] = s.max; });

        const data = await apiCall('GET', 'bookings');
        const container = document.getElementById('bookings-container');
        container.innerHTML = '';

        if (!data || data.length === 0) {
            container.innerHTML = '<p style="text-align:center; color: var(--text-muted); padding: 40px; background: var(--bg); border-radius: 12px;">Записей пока нет</p>';
            return;
        }

        const slotsMap = {};
        data.forEach(b => {
            const key = `${b.date}|${b.time}`;
            if (!slotsMap[key]) {
                slotsMap[key] = { date: b.date, time: b.time, display: b.display, max: maxMap[key] || 7, bookings: [] };
            }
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
                const createdAt = isNaN(dt) ? '—' : dt.toLocaleString('ru-RU', {
                    timeZone: 'Europe/Moscow', day: '2-digit', month: '2-digit',
                    year: 'numeric', hour: '2-digit', minute: '2-digit'
                });
                
                const isConfirmed = b.confirmed === true;
                const rowClass = isConfirmed ? '' : 'booking-unconfirmed';
                
                const confirmButton = userRole === 'teacher'
                    ? `<span style="color: ${isConfirmed ? 'var(--primary)' : 'var(--text-muted)'}; font-size: 1.2rem;">${isConfirmed ? '✓' : '○'}</span>`
                    : (isConfirmed 
                        ? '<span style="color: var(--text-muted); font-size: 1.2rem;">✓</span>'
                        : `<button class="btn btn-confirm btn-sm" data-action="confirm-booking" data-id="${escapeHtml(b.id)}" title="Подтвердить запись">✓</button>`);
                
                const actionsCell = userRole === 'teacher' 
                    ? `<td data-label="Действия" style="color: var(--text-muted);">${confirmButton}</td>`
                    : `<td data-label="Действия" style="display: flex; gap: 8px; align-items: center;">
                        ${confirmButton}
                        <button class="btn btn-danger btn-sm" data-action="delete-booking" data-id="${escapeHtml(b.id)}">Отменить</button>
                       </td>`;
                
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
                        ${unconfirmedCount > 0 
                            ? `<span class="slot-badge slot-badge-unconfirmed" title="Неподтверждённых записей: ${unconfirmedCount}">+${unconfirmedCount}</span>` 
                            : ''}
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
                </div>
            `;
            container.appendChild(slotDiv);
        });

        container.querySelectorAll('.slot-group').forEach(group => {
            const key = group.dataset.slotKey;
            if (expandedSlots.has(key)) {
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

    } catch (e) { if (e.message !== 'Unauthorized') showToast(e.message, 'error'); }
}

function toggleSlot(headerElement) {
    const content = headerElement.nextElementSibling;
    const icon = headerElement.querySelector('.expand-icon');
    const slotGroup = headerElement.closest('.slot-group');
    const slotKey = slotGroup ? slotGroup.dataset.slotKey : null;
    
    headerElement.classList.toggle('expanded');
    content.classList.toggle('expanded');
    icon.classList.toggle('rotated');
    
    // Запомнить состояние
    if (slotKey) {
        if (content.classList.contains('expanded')) {
            expandedSlots.add(slotKey);
        } else {
            expandedSlots.delete(slotKey);
        }
    }
}

async function deleteBooking(bookingId) {
    const confirmed = await showConfirm('Вы уверены, что хотите отменить эту запись ребёнка? Это действие нельзя отменить.');
    if (!confirmed) return;
    try {
        await apiCall('DELETE', 'deleteBooking', { params: { id: bookingId } });
        showToast('Запись успешно отменена', 'success');
        loadBookings();
    } catch (e) { await showAlert(e.message); }
}

function toggleRecurringMode() {
    const isRecurring = document.getElementById('toggle-recurring').checked;
    const singleSlotForm = document.getElementById('single-slot-form');
    const recForm = document.getElementById('recurring-slot-form');
    const dayCheckboxes = document.querySelectorAll('.day-checkbox');

    // Управляем видимостью через класс active (CSS), а не инлайновые стили
    if (isRecurring) {
        singleSlotForm.classList.add('teacher-hidden'); // Скрываем одиночную форму
        recForm.classList.add('active'); // Показываем пакетную форму
        dayCheckboxes.forEach(cb => cb.disabled = false);
        if (!document.getElementById('recur-start-date').value) {
            document.getElementById('recur-start-date').value = new Date().toISOString().split('T')[0];
        }
    } else {
        // Возвращаем одиночную форму (если не преподаватель)
        if (userRole !== 'teacher') {
            singleSlotForm.classList.remove('teacher-hidden');
        }
        recForm.classList.remove('active'); // Скрываем пакетную форму
        dayCheckboxes.forEach(cb => { cb.disabled = true; cb.checked = false; });
    }
}

async function addBulkSlots() {
    const startDate = document.getElementById('recur-start-date').value;
    const weeks = parseInt(document.getElementById('recur-weeks').value);
    const time = document.getElementById('recur-time').value;
    const display = document.getElementById('recur-display').value.trim();
    const max = parseInt(document.getElementById('recur-max').value);
    const description = document.getElementById('recur-description').value.trim();
    const groups = getSelectedGroups('groups-selector-bulk');
    
    const selectedDays = [];
    document.querySelectorAll('.day-checkbox:checked').forEach(cb => selectedDays.push(parseInt(cb.value)));

    if (!startDate || selectedDays.length === 0 || !time || !weeks || !max) {
        return showToast('Заполните дату начала, выберите дни недели, время и места', 'error');
    }

    try {
        const res = await apiCall('POST', 'addBulkSlots', { 
            body: { 
                start_date: startDate, 
                days_of_week: selectedDays, 
                time, display, max, 
                weeks_count: weeks,
                description,
                groups
            } 
        });
        showToast(res.message || 'Расписание успешно создано', 'success');
        document.querySelectorAll('.day-checkbox:checked').forEach(cb => cb.checked = false);
        document.getElementById('recur-time').value = '';
        document.getElementById('recur-display').value = '';
        document.getElementById('recur-description').value = '';
        resetGroupsSelector('groups-selector-bulk');
        loadSchedule();
    } catch (e) { showToast(e.message, 'error'); }
}

async function loadSchedule() {
    try {
        const data = await apiCall('GET', 'adminSchedule');
        const tbody = document.getElementById('schedule-tbody');
        const thead = document.getElementById('schedule-thead');

        const isTeacher = userRole === 'teacher';
        
        const selectAllContainer = document.querySelector('#view-schedule .table-container > div');
        if (selectAllContainer) {
            selectAllContainer.style.display = isTeacher ? 'none' : 'flex';
        }

        thead.innerHTML = `<tr>
            ${isTeacher ? '' : '<th style="width: 40px;"></th>'}
            <th>Дата</th>
            <th>Время</th>
            <th>Текст</th>
            <th>Записано</th>
            <th style="width: 120px;">Действия</th>
        </tr>`;

        tbody.innerHTML = data.map(s => {
            const isFull = s.booked >= s.max;
            const isDefault = !s.display || s.display === 'Отработка';
            const displayHtml = isDefault
                ? '<span style="color:var(--text-muted)">Отработка</span>'
                : escapeHtml(s.display);

            const expired = isSlotInArchive(s.date, s.time);
            const rowClass = expired ? 'slot-expired' : '';
            
            // Чекбокс только для не-преподавателей
            const checkboxCell = isTeacher 
                ? ''
                : `<td><input type="checkbox" class="slot-checkbox" data-date="${escapeHtml(s.date)}" data-time="${escapeHtml(s.time)}" style="width: 18px; height: 18px; accent-color: var(--primary); cursor: pointer;"></td>`;
            
            // Кнопка удаления только для не-преподавателей
            const actionsCell = isTeacher
                ? '<td data-label="Действия" style="color: var(--text-muted);">—</td>'
                : `<td data-label="Действия"><button class="btn btn-danger btn-sm" data-action="delete-slot" data-date="${escapeHtml(s.date)}" data-time="${escapeHtml(s.time)}" data-booked="${Number(s.booked)}">Удалить</button></td>`;

            return `<tr class="${rowClass}">
                ${checkboxCell}
                <td data-label="Дата" style="font-weight:600;">${escapeHtml(s.date)}</td>
                <td data-label="Время">${escapeHtml(s.time || '—')}</td>
                <td data-label="Текст">${displayHtml}</td>
                <td data-label="Записано"><span class="slot-badge ${isFull ? 'full' : 'free'}">${Number(s.booked)} / ${Number(s.max)}</span></td>
                ${actionsCell}
            </tr>`;
        }).join('');
        
        // Добавляем обработчики для чекбоксов (только если они есть)
        if (!isTeacher) {
            document.querySelectorAll('.slot-checkbox').forEach(cb => {
                cb.addEventListener('change', (e) => {
                    toggleSlotSelection(e.target.dataset.date, e.target.dataset.time, e.target);
                });
            });
        }
    } catch (e) { showToast('Ошибка загрузки расписания', 'error'); }
}

async function addSlot() {
    const date = document.getElementById('new-slot-date').value;
    const time = document.getElementById('new-slot-time').value;
    const display = document.getElementById('new-slot-display').value.trim();
    const max = parseInt(document.getElementById('new-slot-max').value);
    const description = document.getElementById('new-slot-description').value.trim();
    const groups = getSelectedGroups('groups-selector-single');
    
    if (!date || !time || !max) return showToast('Заполните дату, время и места', 'error');
    if (date < new Date().toISOString().split('T')[0]) return showToast('Дата не может быть в прошлом', 'error');

    try {
        await apiCall('POST', 'addSlot', { 
            body: { date, time, display, max, description, groups } 
        });
        showToast('Слот успешно добавлен', 'success');
        document.getElementById('new-slot-date').value = '';
        document.getElementById('new-slot-time').value = '';
        document.getElementById('new-slot-display').value = '';
        document.getElementById('new-slot-description').value = '';
        resetGroupsSelector('groups-selector-single');
        loadSchedule();
    } catch (e) { showToast(e.message, 'error'); }
}

async function deleteSlot(date, time, bookedCount) {
    let msg = `Удалить слот на ${date} в ${time}?`;
    if (bookedCount > 0) {
        msg = `ВНИМАНИЕ!\n\nНа этот слот уже записано детей: ${bookedCount}.\n\nПри удалении все эти записи будут аннулированы.\n\nВы уверены, что уведомили родителей?`;
    }
    
    const confirmed = await showConfirm(msg);
    if (!confirmed) return;
    
    try {
        await apiCall('DELETE', 'deleteSlot', { params: { date, time } });
        showToast('Слот удалён', 'success');
        loadSchedule();
    } catch (e) { await showAlert(e.message); }
}

  async function loadAdmins() {
    try {
        const data = await apiCall('GET', 'admins');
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
    } catch (e) { if (e.message !== 'Не авторизован') showToast(e.message, 'error'); }
}

async function createAdmin() {
    const login = document.getElementById('new-admin-login').value.trim();
    const password = document.getElementById('new-admin-pass').value;
    const role = document.getElementById('new-admin-role').value;
    
    if (!login || password.length < 8) return showToast('Логин и пароль (мин. 8 символов) обязательны', 'error');
    
    try {
        await apiCall('POST', 'createAdmin', { body: { login, password, role } });
        const roleName = role === 'teacher' ? 'Преподаватель' : 'МУП';
        showToast(`${roleName} "${login}" успешно создан`, 'success');
        document.getElementById('new-admin-login').value = '';
        document.getElementById('new-admin-pass').value = '';
        document.getElementById('new-admin-role').value = 'admin';
        loadAdmins();
    } catch (e) { showToast(e.message, 'error'); }
}

async function deleteAdmin(login) {
    const confirmed = await showConfirm(`Удалить администратора "${login}"?`);
    if (!confirmed) return;
    try {
        await apiCall('DELETE', 'deleteAdmin', { params: { login } });
        showToast('Администратор удалён', 'success');
        loadAdmins();
    } catch (e) { await showAlert(e.message); }
}   

function showToast(msg, type = 'success') {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.className = `toast show ${type}`;
    setTimeout(() => t.classList.remove('show'), 3500);
}

//ФУНКЦИИ УПРАВЛЕНИЯ ГРУППАМИ

async function loadGroups() {
    try {
        const data = await apiCall('GET', 'groups');
        const tbody = document.getElementById('groups-tbody');
        if (!tbody) return;
        
        tbody.innerHTML = data.length === 0 
            ? '<tr><td colspan="2" style="text-align:center; color: var(--text-muted); padding: 24px;">Список групп пуст. Добавьте первую группу.</td></tr>'
            : data.map(g => `<tr>
                <td data-label="Группа" style="font-weight:600;">${escapeHtml(g)}</td>
                <td data-label="Действия"><button class="btn btn-danger btn-sm" data-action="delete-group" data-name="${escapeHtml(g)}">Удалить</button></td>
            </tr>`).join('');
        
        // Обновляем селекторы групп в формах создания слотов
        refreshGroupsSelectors();
    } catch (e) { 
        if (e.message !== 'Unauthorized') showToast(e.message, 'error'); 
    }
}

async function addGroup() {
    const input = document.getElementById('new-group-name');
    const name = input.value.trim().toUpperCase();
    
    if (!name) return showToast('Введите название группы', 'error');
    
    try {
        await apiCall('POST', 'addGroup', { body: { name } });
        showToast(`Группа "${name}" успешно добавлена`, 'success');
        input.value = '';
        loadGroups();
    } catch (e) { showToast(e.message, 'error'); }
}

async function deleteGroup(groupName) {
    const confirmed = await showConfirm(
        `Удалить группу "${groupName}"?\n\n` +
        `Примечание: старые слоты, к которым была привязана эта группа, сохранят её в своём описании. ` +
        `Новые слоты нельзя будет привязать к удалённой группе.`
    );
    if (!confirmed) return;
    
    try {
        await apiCall('DELETE', 'deleteGroup', { params: { name: groupName } });
        showToast(`Группа "${groupName}" удалена`, 'success');
        loadGroups();
    } catch (e) { await showAlert(e.message); }
}

// === СЕЛЕКТОР ГРУПП (MULTISELECT DROPDOWN) ===

// Хранилище состояния селекторов (по их ID)
const groupsSelectorsState = {};
// Кэш списка групп с сервера
let availableGroupsCache = [];

async function refreshGroupsSelectors() {
    try {
        const data = await apiCall('GET', 'groups');
        availableGroupsCache = data || [];
        
        // Перерисовываем оба селектора
        Object.keys(groupsSelectorsState).forEach(id => {
            renderGroupsSelector(id);
        });
    } catch (e) {
        // Тихо игнорируем ошибку, чтобы не ломать UI
        console.warn('Не удалось загрузить список групп:', e.message);
    }
}

function initGroupsSelector(selectorId, mode) {
    // Инициализируем состояние: по умолчанию выбрано "ВСЕ"
    groupsSelectorsState[selectorId] = {
        mode: mode,
        selected: ['ВСЕ'],
        isOpen: false
    };
    
    const container = document.getElementById(selectorId);
    if (!container) return;
    
    // Рендерим начальное состояние
    renderGroupsSelector(selectorId);
    
    // Загружаем список групп при первой инициализации (если кэш пуст)
    if (availableGroupsCache.length === 0) {
        refreshGroupsSelectors();
    }
}

function renderGroupsSelector(selectorId) {
    const container = document.getElementById(selectorId);
    if (!container) return;
    
    const state = groupsSelectorsState[selectorId];
    if (!state) return;
    
    const isAllSelected = state.selected.includes('ВСЕ');
    
    // Очищаем контейнер
    container.innerHTML = '';
    
    // 1. Область отображения (теги + клик для открытия)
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
            
            // Крестик для удаления (не для "ВСЕ" — его убираем кликом)
            const removeBtn = document.createElement('button');
            removeBtn.type = 'button';
            removeBtn.className = 'group-tag-remove';
            removeBtn.innerHTML = '×';
            removeBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                toggleGroupSelection(selectorId, groupName);
            });
            tag.appendChild(removeBtn);
            
            display.appendChild(tag);
        });
    }
    
    display.addEventListener('click', () => {
        state.isOpen = !state.isOpen;
        renderGroupsSelector(selectorId);
    });
    
    container.appendChild(display);
    
    // 2. Выпадающий список (если открыт)
    if (state.isOpen) {
        const dropdown = document.createElement('div');
        dropdown.className = 'groups-selector-dropdown open';
        
        // Опция "Все группы"
        const allOption = document.createElement('label');
        allOption.className = 'groups-selector-option is-all';
        const allCheckbox = document.createElement('input');
        allCheckbox.type = 'checkbox';
        allCheckbox.checked = isAllSelected;
        allCheckbox.addEventListener('change', () => {
            toggleGroupSelection(selectorId, 'ВСЕ');
        });
        allOption.appendChild(allCheckbox);
        allOption.appendChild(document.createTextNode('Все группы'));
        dropdown.appendChild(allOption);
        
        // Список конкретных групп
        if (availableGroupsCache.length === 0) {
            const empty = document.createElement('div');
            empty.className = 'groups-selector-empty';
            empty.textContent = 'Группы не созданы. Создайте их во вкладке "Филиал".';
            dropdown.appendChild(empty);
        } else {
            availableGroupsCache.forEach(groupName => {
                const option = document.createElement('label');
                option.className = 'groups-selector-option';
                const checkbox = document.createElement('input');
                checkbox.type = 'checkbox';
                checkbox.checked = state.selected.includes(groupName);
                checkbox.addEventListener('change', () => {
                    toggleGroupSelection(selectorId, groupName);
                });
                option.appendChild(checkbox);
                option.appendChild(document.createTextNode(groupName));
                dropdown.appendChild(option);
            });
        }
        
        container.appendChild(dropdown);
        
        // Закрытие при клике вне селектора
        setTimeout(() => {
            const closeHandler = (e) => {
                if (!container.contains(e.target)) {
                    state.isOpen = false;
                    renderGroupsSelector(selectorId);
                    document.removeEventListener('click', closeHandler);
                }
            };
            document.addEventListener('click', closeHandler);
        }, 0);
    }
}

function toggleGroupSelection(selectorId, groupName) {
    const state = groupsSelectorsState[selectorId];
    if (!state) return;
    
    if (groupName === 'ВСЕ') {
        // Если выбрали "ВСЕ" — сбрасываем всё остальное
        state.selected = ['ВСЕ'];
    } else {
        // Убираем "ВСЕ", если выбираем конкретную группу
        state.selected = state.selected.filter(g => g !== 'ВСЕ');
        
        // Переключаем выбранную группу
        if (state.selected.includes(groupName)) {
            state.selected = state.selected.filter(g => g !== groupName);
        } else {
            state.selected.push(groupName);
        }
        
        // Если ничего не осталось — возвращаем "ВСЕ"
        if (state.selected.length === 0) {
            state.selected = ['ВСЕ'];
        }
    }
    
    renderGroupsSelector(selectorId);
}

function getSelectedGroups(selectorId) {
    const state = groupsSelectorsState[selectorId];
    if (!state) return ['ВСЕ'];
    return state.selected.length === 0 ? ['ВСЕ'] : state.selected;
}

function resetGroupsSelector(selectorId) {
    if (groupsSelectorsState[selectorId]) {
        groupsSelectorsState[selectorId].selected = ['ВСЕ'];
        groupsSelectorsState[selectorId].isOpen = false;
        renderGroupsSelector(selectorId);
    }
}

// === МАССОВОЕ УДАЛЕНИЕ СЛОТОВ ===

const selectedSlots = new Set();

function updateBulkDeleteUI() {
    const btn = document.getElementById('btn-delete-selected');
    const count = document.getElementById('selected-count');
    if (btn && count) {
        count.textContent = selectedSlots.size;
        btn.style.display = selectedSlots.size > 0 ? 'inline-block' : 'none';
    }
}

function toggleSlotSelection(date, time, checkbox) {
    const key = `${date}|${time}`;
    if (checkbox.checked) {
        selectedSlots.add(key);
    } else {
        selectedSlots.delete(key);
    }
    updateBulkDeleteUI();
}

function toggleSelectAll(checkbox) {
    const checkboxes = document.querySelectorAll('.slot-checkbox');
    checkboxes.forEach(cb => {
        cb.checked = checkbox.checked;
        const date = cb.dataset.date;
        const time = cb.dataset.time;
        toggleSlotSelection(date, time, cb);
    });
}

async function deleteSelectedSlots() {
    if (selectedSlots.size === 0) return;
    
    const confirmed = await showConfirm(
        `Удалить выбранные слоты (${selectedSlots.size} шт.)?\n\n` +
        `Все записи на эти слоты будут аннулированы.`
    );
    if (!confirmed) return;
    
    const slots = Array.from(selectedSlots).map(key => {
        const [date, time] = key.split('|');
        return { date, time };
    });
    
    try {
        const res = await apiCall('DELETE', 'deleteSlotsBulk', { body: { slots } });
        showToast(`Удалено слотов: ${res.deleted}`, 'success');
        selectedSlots.clear();
        document.getElementById('select-all-slots').checked = false;
        updateBulkDeleteUI();
        loadSchedule();
    } catch (e) { await showAlert(e.message); }
}

async function confirmBooking(bookingId) {
    try {
        await apiCall('POST', 'confirmBooking', { params: { id: bookingId } });
        showToast('Запись подтверждена', 'success');
        loadBookings();
    } catch (e) { await showAlert(e.message); }
}

async function loadPermissions() {
    try {
        const data = await apiCall('GET', 'admins');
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
                <td data-label="Группы" style="text-align: center;">
                    <input type="checkbox" class="perm-checkbox" data-perm="can_manage_groups" ${perms.can_manage_groups ? 'checked' : ''} style="width: 18px; height: 18px; accent-color: var(--primary); cursor: pointer;">
                </td>
                <td data-label="Админы" style="text-align: center;">
                    <input type="checkbox" class="perm-checkbox" data-perm="can_manage_admins" ${perms.can_manage_admins ? 'checked' : ''} style="width: 18px; height: 18px; accent-color: var(--primary); cursor: pointer;">
                </td>
                <td data-label="Действия">
                    <button class="btn btn-primary btn-sm btn-save-perms">Сохранить</button>
                </td>
            </tr>`;
        }).join('');
        
        tbody.querySelectorAll('.btn-save-perms').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const row = e.target.closest('tr');
                const login = row.dataset.login;
                const can_manage_groups = row.querySelector('[data-perm="can_manage_groups"]').checked;
                const can_manage_admins = row.querySelector('[data-perm="can_manage_admins"]').checked;
                
                try {
                    await apiCall('POST', 'updatePermissions', {
                        body: { login, can_manage_groups, can_manage_admins }
                    });
                    showToast(`Права для "${login}" обновлены`, 'success');
                } catch (err) {
                    await showAlert(err.message);
                }
            });
        });
        
    } catch (e) { 
        if (e.message !== 'Не авторизован') showToast(e.message, 'error'); 
    }
}

//РЕДАКТОР ШАПКИ 
async function loadHeader() {
    try {
        const data = await apiCall('GET', 'header');
        headerData = data;
        
        document.getElementById('header-branch-title').value = data.branchTitle || '';
        document.getElementById('header-accent-color').value = data.accentColor || '#ff6b00';
        document.getElementById('header-address').value = data.address || '';
        
        contactsData = data.contacts || [];
        socialsData = data.socials || [];
        
        renderContacts();
        renderSocials();
    } catch (e) {
        if (e.message !== 'Не авторизован') showToast(e.message, 'error');
    }
}


function updateContact(idx, field, value) {
    if (!contactsData[idx]) contactsData[idx] = {};
    contactsData[idx][field] = value;
}

function addContact() {
    if (contactsData.length >= 3) {
        return showToast('Максимум 3 блока контактов', 'error');
    }
    contactsData.push({
        title: '',
        hours: '',
        phone: '',
        phoneLink: '',
        email: '',
        emailLink: ''
    });
    renderContacts();
}

function removeContact(idx) {
    contactsData.splice(idx, 1);
    renderContacts();
}

function updateSocial(idx, field, value) {
    if (!socialsData[idx]) socialsData[idx] = {};
    socialsData[idx][field] = value;
}

function addSocial() {
    if (socialsData.length >= 5) {
        return showToast('Максимум 5 кнопок соцсетей', 'error');
    }
    socialsData.push({
        text: '',
        url: '',
        color: '#0077FF'
    });
    renderSocials();
}

function removeSocial(idx) {
    socialsData.splice(idx, 1);
    renderSocials();
}

function renderContacts() {
    const container = document.getElementById('contacts-container');
    if (!container) return;
    
    container.innerHTML = contactsData.map((c, idx) => `
        <div class="contact-block-editor" style="padding: 16px; background: var(--bg); border-radius: 10px; border: 1px solid var(--border); margin-bottom: 12px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
                <span style="font-weight: 600; color: var(--heading);">Блок #${idx + 1}</span>
                ${contactsData.length > 1 ? `<button type="button" class="btn btn-danger btn-sm" data-action="remove-contact" data-idx="${idx}" style="width: auto;">Удалить</button>` : ''}
            </div>
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px;">
                <div class="form-group">
                    <label>Название</label>
                    <input type="text" class="contact-field" data-idx="${idx}" data-field="title" value="${escapeHtml(c.title || '')}" maxlength="50">
                </div>
                <div class="form-group">
                    <label>Часы работы</label>
                    <input type="text" class="contact-field" data-idx="${idx}" data-field="hours" value="${escapeHtml(c.hours || '')}" maxlength="100">
                </div>
                <div class="form-group">
                    <label>Телефон (текст)</label>
                    <input type="text" class="contact-field" data-idx="${idx}" data-field="phone" value="${escapeHtml(c.phone || '')}" maxlength="30">
                </div>
                <div class="form-group">
                    <label>Ссылка телефона (tel:+7...)</label>
                    <input type="text" class="contact-field" data-idx="${idx}" data-field="phoneLink" value="${escapeHtml(c.phoneLink || '')}" placeholder="tel:+74953201101">
                </div>
                <div class="form-group">
                    <label>Email</label>
                    <input type="text" class="contact-field" data-idx="${idx}" data-field="email" value="${escapeHtml(c.email || '')}" maxlength="100">
                </div>
                <div class="form-group">
                    <label>Ссылка email (mailto:...)</label>
                    <input type="text" class="contact-field" data-idx="${idx}" data-field="emailLink" value="${escapeHtml(c.emailLink || '')}" placeholder="mailto:uz@top-academy.ru">
                </div>
            </div>
        </div>
    `).join('');
}

function renderSocials() {
    const container = document.getElementById('socials-container');
    if (!container) return;
    
    container.innerHTML = socialsData.map((s, idx) => `
        <div class="social-block-editor" style="padding: 16px; background: var(--bg); border-radius: 10px; border: 1px solid var(--border); margin-bottom: 12px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
                <span style="font-weight: 600; color: var(--heading);">Кнопка #${idx + 1}</span>
                <button type="button" class="btn btn-danger btn-sm" data-action="remove-social" data-idx="${idx}" style="width: auto;">Удалить</button>
            </div>
            <div style="display: grid; grid-template-columns: 1fr 2fr 150px; gap: 12px;">
                <div class="form-group">
                    <label>Текст кнопки</label>
                    <input type="text" class="social-field" data-idx="${idx}" data-field="text" value="${escapeHtml(s.text || '')}" maxlength="30">
                </div>
                <div class="form-group">
                    <label>URL ссылки</label>
                    <input type="text" class="social-field" data-idx="${idx}" data-field="url" value="${escapeHtml(s.url || '')}" placeholder="https://...">
                </div>
                <div class="form-group">
                    <label>Цвет фона</label>
                    <input type="color" class="social-field" data-idx="${idx}" data-field="color" value="${s.color || '#0077FF'}" style="width: 100%; height: 48px; padding: 4px; border: 1.5px solid var(--border); border-radius: 10px; cursor: pointer;">
                </div>
            </div>
        </div>
    `).join('');
}
// Собирает значения из DOM в массивы перед отправкой
function collectFormData() {
    // Собираем контакты
    document.querySelectorAll('.contact-field').forEach(input => {
        const idx = parseInt(input.dataset.idx);
        const field = input.dataset.field;
        if (!contactsData[idx]) contactsData[idx] = {};
        contactsData[idx][field] = input.value;
    });
    
    // Собираем соцсети
    document.querySelectorAll('.social-field').forEach(input => {
        const idx = parseInt(input.dataset.idx);
        const field = input.dataset.field;
        if (!socialsData[idx]) socialsData[idx] = {};
        socialsData[idx][field] = input.value;
    });
}

async function saveHeader(e) {
    e.preventDefault();
    
    // Сначала собираем все значения из полей
    collectFormData();
    
    const payload = {
        branchTitle: document.getElementById('header-branch-title').value.trim(),
        accentColor: document.getElementById('header-accent-color').value,
        address: document.getElementById('header-address').value.trim(),
        contacts: contactsData,
        socials: socialsData
    };
    
    try {
        await apiCall('POST', 'saveHeader', { body: payload });
        showToast('Шапка успешно сохранена', 'success');
    } catch (err) {
        await showAlert(err.message);
    }
}


function applyTeacherRestrictions() {
    const isTeacher = userRole === 'teacher';
    
    const singleSlotForm = document.getElementById('single-slot-form');
    if (singleSlotForm) {
        if (isTeacher) {
            singleSlotForm.classList.add('teacher-hidden');
        } else {
            singleSlotForm.classList.remove('teacher-hidden');
        }
    }
    
    const toggleRecurring = document.getElementById('toggle-recurring');
    const recurringForm = document.getElementById('recurring-slot-form');
    
    if (toggleRecurring) {
        if (isTeacher) {
            toggleRecurring.parentElement.classList.add('teacher-hidden');
        } else {
            toggleRecurring.parentElement.classList.remove('teacher-hidden');
        }
    }
    
    if (recurringForm) {
        if (isTeacher) {
            recurringForm.classList.add('teacher-hidden');
        } else {
            recurringForm.classList.remove('teacher-hidden');
        }
    }
    
     const btnRefresh = document.getElementById('btn-refresh-bookings');
    if (btnRefresh) {
        btnRefresh.classList.remove('teacher-hidden');
    }
}