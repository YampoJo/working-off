// =====================================================================
// 1. КОНСТАНТЫ И УТИЛИТЫ (Логика без изменений)
// =====================================================================
const API_URL = 'https://functions.yandexcloud.net/d4e1m42j6h2ei9q4c1gj';

const DEFAULT_HEADER = {
    branchTitle: 'Академия ТОП Юго-Западная',
    address: 'г. Москва, ул. Покрышкина, д. 8, корп. 1 (офис 7, 2 этаж; рядом с м. «Юго-Западная» и «Озёрная»)',
    accentColor: '#ff6b00',
    contacts: [
        { title: 'Учебная часть', hours: 'Ежедневно с 10:00 до 19:00', phone: '+7 495 320-11-01', phoneLink: 'tel:+74953201101', email: 'uz@top-academy.ru', emailLink: 'mailto:uz@top-academy.ru' },
        { title: 'Приемная комиссия', hours: 'Ежедневно с 10:00 до 19:00', phone: '+7 499 229-30-54', phoneLink: 'tel:+74992293054', email: 'uz@top-academy.ru', emailLink: 'mailto:uz@top-academy.ru' }
    ],
    socials: [
        { text: 'MAX', url: 'https://max.ru/u/f9LHodD0cOK1iath7xqzRuKD0rfuIqmfODyrvqlW5S5kcExY1nF_te9qJTg', color: '#0077FF' },
        { text: 'Telegram', url: 'https://t.me/+79891046620', color: '#24A1DE' }
    ]
};

function formatPhone(value) {
    const numbers = value.replace(/\D/g, '');
    if (numbers.length === 0) return '';
    let res = '+7';
    if (numbers.length > 1) res += ' (' + numbers.substring(1, 4);
    if (numbers.length >= 5) res += ') ' + numbers.substring(4, 7);
    if (numbers.length >= 8) res += '-' + numbers.substring(7, 9);
    if (numbers.length >= 10) res += '-' + numbers.substring(9, 11);
    return res;
}

function capitalizeWords(str) {
    return str.replace(/\b\w/g, char => char.toUpperCase());
}

function escapeHtml(v) {
    return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

// Твои функции работы с датами (оставлены без изменений)
function parseDateUTC(dateStr) {
    const [year, month, day] = dateStr.split('-').map(Number);
    return new Date(Date.UTC(year, month - 1, day));
}

function getDayOfWeekUTC(dateStr) {
    const days = ['ВС', 'ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ', 'СБ'];
    const date = parseDateUTC(dateStr);
    return days[date.getUTCDay()];
}

function getWeekMondayUTC(dateStr) {
    const date = parseDateUTC(dateStr);
    const dayOfWeek = date.getUTCDay();
    const diff = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    date.setUTCDate(date.getUTCDate() + diff);
    return date;
}

function formatDateUTC(date) {
    const y = date.getUTCFullYear();
    const m = String(date.getUTCMonth() + 1).padStart(2, '0');
    const d = String(date.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function formatDateShortUTC(date) {
    return `${date.getUTCDate()}.${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

// =====================================================================
// 2. СЛОЙ API (Только общение с сервером)
// =====================================================================
const API = {
    getSchedule: async () => {
        const res = await fetch(API_URL);
        if (!res.ok) throw new Error(`Ошибка сервера: ${res.status}`);
        return await res.json();
    },
    
    getPublicHeader: async () => {
        const url = new URL(API_URL);
        url.searchParams.set('action', 'publicHeader');
        const res = await fetch(url.toString());
        return res.ok ? await res.json() : DEFAULT_HEADER;
    },

    bookSlot: async (payload) => {
        const res = await fetch(API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!res.ok) {
            const error = new Error(data.error || 'Ошибка при записи');
            error.status = res.status;
            throw error;
        }
        return data;
    }
};

// =====================================================================
// 3. СЛОЙ UI (Только работа с DOM и отрисовка)
// =====================================================================
const UI = {
    els: {
        stepDates: document.getElementById('step-dates'),
        stepForm: document.getElementById('step-form'),
        stepSuccess: document.getElementById('step-success'),
        loading: document.getElementById('loading'),
        datesGrid: document.getElementById('dates-grid'),
        loadError: document.getElementById('load-error'),
        selectedDateText: document.getElementById('selected-date-text'),
        form: document.getElementById('booking-form'),
        submitBtn: document.getElementById('submit-btn'),
        pdnAgree: document.getElementById('pdn-agree'),
        formMessage: document.getElementById('form-message'),
        backToDates: document.getElementById('back-to-dates'),
        newBooking: document.getElementById('new-booking')
    },

    showStep: (stepName) => {
        UI.els.stepDates.classList.toggle('hidden', stepName !== 'dates');
        UI.els.stepForm.classList.toggle('hidden', stepName !== 'form');
        UI.els.stepSuccess.classList.toggle('hidden', stepName !== 'success');
    },

    showMessage: (text, type) => {
        UI.els.formMessage.textContent = text;
        UI.els.formMessage.className = `message ${type}`;
        UI.els.formMessage.classList.remove('hidden');
    },

    hideMessage: () => {
        UI.els.formMessage.classList.add('hidden');
    },

    updateSubmitButtonState: () => {
        const pdnChecked = UI.els.pdnAgree.checked;
        const hasToken = !!window.CaptchaManager.getToken();
        UI.els.submitBtn.disabled = !(pdnChecked && hasToken);
    },

    renderSlots: (slots) => {
        UI.els.loading.classList.add('hidden');
        UI.els.datesGrid.innerHTML = '';
        if (!slots || slots.length === 0) {
            UI.els.datesGrid.innerHTML = '<div class="empty-calendar">Нет доступных дат для записи</div>';
            UI.els.datesGrid.classList.remove('hidden');
            return;
        }

        const monthNames = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
        const dayNamesShort = ["ПН", "ВТ", "СР", "ЧТ", "ПТ", "СБ", "ВС"];
        const weeksMap = {};

        slots.forEach(slot => {
            const monday = getWeekMondayUTC(slot.date);
            const weekKey = formatDateUTC(monday);
            if (!weeksMap[weekKey]) weeksMap[weekKey] = { monday: monday, slots: [] };
            weeksMap[weekKey].slots.push(slot);
        });

        const sortedWeeks = Object.values(weeksMap).sort((a, b) => a.monday - b.monday);
        sortedWeeks.forEach(week => {
            const section = document.createElement('div');
            section.className = 'calendar-section';
            
            const monday = week.monday;
            const sunday = new Date(monday);
            sunday.setUTCDate(monday.getUTCDate() + 6);

            // 1. Сначала создаём контейнер прокрутки (чтобы кнопка могла на него ссылаться)
            const wrapper = document.createElement('div');
            wrapper.className = 'calendar-wrapper';
            
            // 2. Заголовок недели с кнопкой внутри (идеальное выравнивание по высоте)
            const weekTitle = document.createElement('div');
            weekTitle.className = 'week-header';
            
            const titleText = document.createElement('span');
            titleText.style.flex = '1'; // Текст занимает всё свободное место
            titleText.textContent = `Неделя: ${formatDateShortUTC(monday)} — ${formatDateShortUTC(sunday)} (${monday.getUTCFullYear()})`;
            weekTitle.appendChild(titleText);

            // 3. Кнопка прокрутки теперь является частью заголовка
            const scrollBtn = document.createElement('button');
            scrollBtn.className = 'scroll-right-btn-inline';
            scrollBtn.innerHTML = '›';
            scrollBtn.setAttribute('aria-label', 'Прокрутить расписание вправо');
            scrollBtn.addEventListener('click', () => {
                wrapper.scrollBy({ left: 340, behavior: 'smooth' });
            });
            weekTitle.appendChild(scrollBtn);
            
            section.appendChild(weekTitle);
            
            // 4. Заполняем сетку (остальной код без изменений)
            const grid = document.createElement('div');
            grid.className = 'dates-grid';
            const weekDates = [];
            for (let i = 0; i < 7; i++) {
                const date = new Date(monday);
                date.setUTCDate(monday.getUTCDate() + i);
                weekDates.push(date);
            }

            dayNamesShort.forEach((name, idx) => {
                const dayHeader = document.createElement('div');
                dayHeader.className = 'day-name' + (idx >= 5 ? ' weekend' : '');
                const dateNum = weekDates[idx].getUTCDate();
                const dateMonth = weekDates[idx].getUTCMonth() + 1;
                dayHeader.innerHTML = `${name}<br><span class="day-date">${dateNum}.${dateMonth}</span>`;
                grid.appendChild(dayHeader);
            });

            const slotsByDay = {};
            week.slots.forEach(slot => {
                const slotDate = parseDateUTC(slot.date);
                const dayOfWeek = slotDate.getUTCDay();
                const jsDayIdx = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
                if (!slotsByDay[jsDayIdx]) slotsByDay[jsDayIdx] = [];
                slotsByDay[jsDayIdx].push(slot);
            });

            for (let i = 0; i < 7; i++) {
                if (slotsByDay[i]) slotsByDay[i].sort((a, b) => a.time.localeCompare(b.time));
            }

            for (let i = 0; i < 7; i++) {
                const cell = document.createElement('div');
                cell.className = 'day-cell' + (i >= 5 ? ' weekend' : '');
                const daySlots = slotsByDay[i] || [];
                if (daySlots.length === 0) {
                    cell.classList.add('empty');
                } else {
                    daySlots.forEach(slot => {
                        const isFull = slot.booked >= slot.max;
                        const btn = document.createElement('button');
                        btn.className = 'date-btn';
                        btn.disabled = isFull;
                        
                        const slotName = (slot.display && slot.display !== "Отработка") ? slot.display : "Отработка";
                        const nameEl = document.createElement('div'); nameEl.className = 'slot-name'; nameEl.textContent = slotName;
                        const timeEl = document.createElement('div'); timeEl.className = 'slot-datetime'; timeEl.textContent = slot.time;
                        const statusEl = document.createElement('div'); statusEl.className = 'slot-status' + (isFull ? ' full' : ''); statusEl.textContent = isFull ? 'Мест нет' : `${slot.booked}/${slot.max}`;
                        
                        btn.append(nameEl, timeEl, statusEl);
                        if (!isFull) {
                            btn.addEventListener('click', () => {
                                const dateObj = parseDateUTC(slot.date);
                                const dayName = getDayOfWeekUTC(slot.date);
                                const datetimeStr = `${dateObj.getUTCDate()} ${monthNames[dateObj.getUTCMonth()]} (${dayName}), ${slot.time}`;
                                App.selectSlot(slot, btn, datetimeStr, slotName);
                            });
                        }
                        cell.appendChild(btn);
                    });
                }
                grid.appendChild(cell);
            }
            
            wrapper.appendChild(grid);
            section.appendChild(wrapper);
            UI.els.datesGrid.appendChild(section);
        });
        UI.els.datesGrid.classList.remove('hidden');
    },

    renderHeader: (headerData) => {
        const headerEl = document.getElementById('branch-header');
        if (!headerEl) return;
        document.documentElement.style.setProperty('--accent', headerData.accentColor || '#ff6b00');

        const contactsHtml = (headerData.contacts || []).map(c => `
            <div class="contact-block">
                <h3>${escapeHtml(c.title || '')}</h3>
                <p>${escapeHtml(c.hours || '')}</p>
                ${c.phone ? `<p><a href="${escapeHtml(c.phoneLink || '#')}">${escapeHtml(c.phone)}</a></p>` : ''}
                ${c.email ? `<p><a href="${escapeHtml(c.emailLink || '#')}">${escapeHtml(c.email)}</a></p>` : ''}
            </div>`).join('');

        const socialsHtml = (headerData.socials || []).map(s => `
            <a href="${escapeHtml(s.url || '#')}" target="_blank" rel="noopener noreferrer" class="social-btn" style="background: ${escapeHtml(s.color || '#0077FF')};">${escapeHtml(s.text || '')}</a>`).join('');

        headerEl.innerHTML = `
            <div class="header-brand">
                <a href="#" class="logo">Ю<span class="logo-accent">З</span></a>
                <div class="branch-title">${escapeHtml(headerData.branchTitle || '')}</div>
            </div>
            <p class="header-address">${escapeHtml(headerData.address || '')}</p>
            <div class="header-contacts">${contactsHtml}</div>
            <div class="header-socials">${socialsHtml}</div>`;
    }
};

// =====================================================================
// 4. СЛОЙ APP (Контроллер: состояние, события, связка API и UI)
// =====================================================================
const App = {
    selectedSlot: null,

    init: () => {
        App.setupEventListeners();
        App.loadHeader();
        App.loadSchedule();
    },

    setupEventListeners: () => {
        document.getElementById('phone').addEventListener('input', function(e) {
            e.target.value = formatPhone(e.target.value);
        });
        ['child-name', 'parent-name'].forEach(id => {
            document.getElementById(id).addEventListener('input', function(e) {
                e.target.value = capitalizeWords(e.target.value);
            });
        });

        UI.els.pdnAgree.addEventListener('change', () => {
            if (UI.els.pdnAgree.checked) {
                window.CaptchaManager.render('captcha-wrapper', UI.updateSubmitButtonState);
            } else {
                window.CaptchaManager.destroy('captcha-wrapper');
                UI.updateSubmitButtonState();
            }
        });

        UI.els.backToDates.addEventListener('click', () => {
            UI.els.form.reset();
            window.CaptchaManager.destroy('captcha-wrapper');
            UI.els.submitBtn.disabled = true;
            App.selectedSlot = null;
            UI.showStep('dates');
        });

        UI.els.newBooking.addEventListener('click', () => {
            UI.els.form.reset();
            window.CaptchaManager.destroy('captcha-wrapper');
            UI.els.submitBtn.disabled = true;
            App.selectedSlot = null;
            App.loadSchedule();
            UI.showStep('dates');
        });

        UI.els.form.addEventListener('submit', App.handleSubmit);
    },

    loadHeader: async () => {
        try {
            const headerData = await API.getPublicHeader();
            UI.renderHeader(headerData);
        } catch (err) {
            console.warn('Не удалось загрузить шапку, используем дефолтные значения:', err);
            UI.renderHeader(DEFAULT_HEADER);
        }
    },

    loadSchedule: async () => {
        UI.els.submitBtn.textContent = 'Записаться';
        UI.showStep('dates');
        UI.els.loading.classList.remove('hidden');
        UI.els.datesGrid.classList.add('hidden');
        UI.els.loadError.classList.add('hidden');
        try {
            const slots = await API.getSchedule();
            UI.renderSlots(slots);
        } catch (err) {
            UI.els.loading.classList.add('hidden');
            UI.els.loadError.textContent = `Не удалось загрузить расписание: ${err.message}`;
            UI.els.loadError.classList.remove('hidden');
        }
    },

    selectSlot: (slot, btnElement, datetimeStr, slotName) => {
        document.querySelectorAll('.date-btn').forEach(b => b.classList.remove('active'));
        btnElement.classList.add('active');
        App.selectedSlot = slot;
        UI.els.selectedDateText.innerHTML = '';
        
        const titleEl = document.createElement('div');
        titleEl.style.cssText = 'font-size: 1.15rem; font-weight: 700; margin-bottom: 4px; color: var(--heading);';
        titleEl.textContent = slotName;
        
        const dateEl = document.createElement('div');
        dateEl.style.cssText = 'font-size: 1rem; font-weight: 600; color: var(--primary); margin-bottom: 12px;';
        dateEl.textContent = datetimeStr;
        UI.els.selectedDateText.append(titleEl, dateEl);

        if (slot.groups && slot.groups.length > 0) {
            const groupsContainer = document.createElement('div');
            groupsContainer.className = 'slot-groups';
            const groupsLabel = document.createElement('div');
            groupsLabel.className = 'slot-groups-label';
            groupsLabel.textContent = 'Для каких групп:';
            groupsContainer.appendChild(groupsLabel);
            const tagsWrapper = document.createElement('div');
            tagsWrapper.className = 'slot-groups-tags';
            slot.groups.forEach(groupName => {
                const tag = document.createElement('span');
                tag.className = 'slot-group-tag' + (groupName === 'ВСЕ' ? ' slot-group-tag-all' : '');
                tag.textContent = groupName === 'ВСЕ' ? 'Все группы' : groupName;
                tagsWrapper.appendChild(tag);
            });
            groupsContainer.appendChild(tagsWrapper);
            UI.els.selectedDateText.appendChild(groupsContainer);
        }

        if (slot.description && slot.description.trim() !== '') {
            const descContainer = document.createElement('div');
            descContainer.className = 'slot-description';
            const descLabel = document.createElement('div');
            descLabel.className = 'slot-description-label';
            descLabel.textContent = 'Описание:';
            descContainer.appendChild(descLabel);
            const descText = document.createElement('div');
            descText.className = 'slot-description-text';
            descText.textContent = slot.description;
            descContainer.appendChild(descText);
            UI.els.selectedDateText.appendChild(descContainer);
        }

        UI.els.form.reset();
        UI.els.submitBtn.disabled = true;
        UI.hideMessage();
        UI.showStep('form');

        setTimeout(() => {
            UI.els.stepForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 50);
    },

    handleSubmit: async (e) => {
        e.preventDefault();
        if (!App.selectedSlot) return;

        const captchaToken = window.CaptchaManager.getToken();
        if (!captchaToken) {
            UI.showMessage('Пожалуйста, пройдите проверку "Я не робот"', 'error');
            return;
        }

        const honeypot = document.getElementById('honeypot-field').value;
        if (honeypot) return;

        const childName = document.getElementById('child-name').value.trim();
        const parentName = document.getElementById('parent-name').value.trim();
        const phone = document.getElementById('phone').value.trim();
        const childWords = childName.split(/\s+/).filter(w => w.length > 0);
        const parentWords = parentName.split(/\s+/).filter(w => w.length > 0);

        if (childWords.length !== 2) { UI.showMessage('ФИ должно состоять ровно из 2 слов (Фамилия Имя)', 'error'); return; }
        if (parentWords.length !== 2) { UI.showMessage('ФИ должно состоять ровно из 2 слов (Фамилия Имя)', 'error'); return; }
        if (phone.length < 18) { UI.showMessage('Введите номер телефона полностью в формате +7 (999) 888-77-66', 'error'); return; }

        UI.els.submitBtn.disabled = true;
        UI.els.submitBtn.textContent = 'Отправка...';
        UI.hideMessage();

        const payload = {
            date: App.selectedSlot.date,
            time: App.selectedSlot.time,
            childName: childName,
            parentName: parentName,
            phone: phone,
            pdnAgreement: true,
            'smart-token': captchaToken
        };

        try {
            await API.bookSlot(payload);
            window.CaptchaManager.destroy('captcha-wrapper');
            UI.showStep('success');
        } catch (err) {
            if (err.status === 403) {
                UI.showMessage(err.message || 'Ошибка проверки. Пожалуйста, пройдите капчу заново.', 'error');
                window.CaptchaManager.reset('captcha-wrapper', UI.updateSubmitButtonState);
            } else if (err.status === 409) {
                UI.showMessage(err.message || 'К сожалению, это место только что заняли или вы уже записаны.', 'error');
            } else {
                UI.showMessage(err.message, 'error');
                window.CaptchaManager.reset('captcha-wrapper', UI.updateSubmitButtonState);
            }
            UI.els.submitBtn.disabled = false;
            UI.els.submitBtn.textContent = 'Записаться';
        }
    }
};

// Запуск приложения
document.addEventListener('DOMContentLoaded', App.init);