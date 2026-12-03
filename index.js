const API_URL = 'https://functions.yandexcloud.net/d4e1m42j6h2ei9q4c1gj';
let selectedSlot = null;

const els = {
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

document.getElementById('phone').addEventListener('input', function(e) {
    e.target.value = formatPhone(e.target.value);
});

['child-name', 'parent-name'].forEach(id => {
    document.getElementById(id).addEventListener('input', function(e) {
        e.target.value = capitalizeWords(e.target.value);
    });
});

document.addEventListener('DOMContentLoaded', loadSchedule);

els.pdnAgree.addEventListener('change', () => {
    if (els.pdnAgree.checked) {
        window.CaptchaManager.render('captcha-wrapper', () => {
            updateSubmitButtonState();
        });
    } else {
        window.CaptchaManager.destroy('captcha-wrapper');
        updateSubmitButtonState();
    }
});

els.backToDates.addEventListener('click', () => {
    els.form.reset();
    window.CaptchaManager.destroy('captcha-wrapper');
    els.submitBtn.disabled = true;
    selectedSlot = null;
    showStep('dates');
});

els.newBooking.addEventListener('click', () => {
    els.form.reset();
    window.CaptchaManager.destroy('captcha-wrapper');
    els.submitBtn.disabled = true;
    selectedSlot = null;
    loadSchedule();
    showStep('dates');
});

function updateSubmitButtonState() {
    const pdnChecked = els.pdnAgree.checked;
    const hasToken = !!window.CaptchaManager.getToken();
    els.submitBtn.disabled = !(pdnChecked && hasToken);
}

els.form.addEventListener('submit', handleSubmit);

async function loadSchedule() {
    els.submitBtn.textContent = 'Записаться';
    showStep('dates');
    els.loading.classList.remove('hidden');
    els.datesGrid.classList.add('hidden');
    els.loadError.classList.add('hidden');

    try {
        const res = await fetch(API_URL);
        if (!res.ok) throw new Error(`Ошибка сервера: ${res.status}`);
        const slots = await res.json();
        renderSlots(slots);
    } catch (err) {
        els.loading.classList.add('hidden');
        els.loadError.textContent = `Не удалось загрузить расписание: ${err.message}`;
        els.loadError.classList.remove('hidden');
    }
}

function getDayOfWeekUTC(dateStr) {
        const days = ['ВС', 'ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ', 'СБ'];
        const date = parseDateUTC(dateStr);
        return days[date.getUTCDay()];
}

function parseDateUTC(dateStr) {
        const [year, month, day] = dateStr.split('-').map(Number);
        return new Date(Date.UTC(year, month - 1, day));
}

function getWeekMondayUTC(dateStr) {
        const date = parseDateUTC(dateStr);
        const dayOfWeek = date.getUTCDay(); // 0=Вс, 1=Пн, ..., 6=Сб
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

function renderSlots(slots) {
    els.loading.classList.add('hidden');
    els.datesGrid.innerHTML = '';

    if (!slots || slots.length === 0) {
        els.datesGrid.innerHTML = '<div class="empty-calendar">Нет доступных дат для записи</div>';
        els.datesGrid.classList.remove('hidden');
        return;
    }

    const monthNames = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
    const dayNamesShort = ["ПН", "ВТ", "СР", "ЧТ", "ПТ", "СБ", "ВС"];

    const weeksMap = {};
        slots.forEach(slot => {
            const monday = getWeekMondayUTC(slot.date);
            const weekKey = formatDateUTC(monday); // Уникальный ключ: "2027-01-04"
            
            if (!weeksMap[weekKey]) {
                weeksMap[weekKey] = { monday: monday, slots: [] };
            }
            weeksMap[weekKey].slots.push(slot);
        });
        
    const sortedWeeks = Object.values(weeksMap).sort((a, b) => a.monday - b.monday);

    sortedWeeks.forEach(week => {
        const wrapper = document.createElement('div');
        wrapper.className = 'calendar-wrapper';

        const monday = week.monday;
        const sunday = new Date(monday);
        sunday.setUTCDate(monday.getUTCDate() + 6);
        
        // Заголовок недели: "Неделя: 7.12 — 13.12 (2026)"
        const weekTitle = document.createElement('div');
        weekTitle.className = 'week-header';
        weekTitle.textContent = `Неделя: ${formatDateShortUTC(monday)} — ${formatDateShortUTC(sunday)} (${monday.getUTCFullYear()})`;
        wrapper.appendChild(weekTitle);

        const grid = document.createElement('div');
        grid.className = 'dates-grid';

        // Создаем массив дат для текущей недели (ПН-ВС)
        const weekDates = [];
        for (let i = 0; i < 7; i++) {
            const date = new Date(monday);
            date.setUTCDate(monday.getUTCDate() + i);
            weekDates.push(date);
        }

        // Заголовки дней недели с датами: "ПН(7.12)"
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
            const jsDayIdx = dayOfWeek === 0 ? 6 : dayOfWeek - 1; // 0=Пн, 6=Вс
            
            if (!slotsByDay[jsDayIdx]) slotsByDay[jsDayIdx] = [];
            slotsByDay[jsDayIdx].push(slot);
        });

        for (let i = 0; i < 7; i++) {
            if (slotsByDay[i]) {
                slotsByDay[i].sort((a, b) => a.time.localeCompare(b.time));
            }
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

                    const nameEl = document.createElement('div');
                    nameEl.className = 'slot-name';
                    nameEl.textContent = slotName;

                    const timeEl = document.createElement('div');
                    timeEl.className = 'slot-datetime';
                    timeEl.textContent = slot.time;

                    const statusEl = document.createElement('div');
                    statusEl.className = 'slot-status' + (isFull ? ' full' : '');
                    statusEl.textContent = isFull ? 'Мест нет' : `${slot.booked}/${slot.max}`;

                    btn.append(nameEl, timeEl, statusEl);

                    if (!isFull) {
                        btn.addEventListener('click', () => {
                            const dateObj = parseDateUTC(slot.date);
                            const dayName = getDayOfWeekUTC(slot.date);
                            const datetimeStr = `${dateObj.getUTCDate()} ${monthNames[dateObj.getUTCMonth()]} (${dayName}), ${slot.time}`;
                            selectSlot(slot, btn, datetimeStr, slotName);
                        });
                    }
                    cell.appendChild(btn);
                });
            }
            grid.appendChild(cell);
        }
        wrapper.appendChild(grid);
        els.datesGrid.appendChild(wrapper);
    });

    els.datesGrid.classList.remove('hidden');
}

    function selectSlot(slot, btnElement, datetimeStr, slotName) {
        document.querySelectorAll('.date-btn').forEach(b => b.classList.remove('active'));
        btnElement.classList.add('active');
        selectedSlot = slot;
        
        els.selectedDateText.innerHTML = '';

        const titleEl = document.createElement('div');
        titleEl.style.cssText = 'font-size: 1.15rem; font-weight: 700; margin-bottom: 4px; color: var(--heading);';
        titleEl.textContent = slotName;

        const dateEl = document.createElement('div');
        dateEl.style.cssText = 'font-size: 1rem; font-weight: 600; color: var(--primary); margin-bottom: 12px;';
        dateEl.textContent = datetimeStr;

        els.selectedDateText.append(titleEl, dateEl);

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
                tag.textContent = groupName === 'ВСЕ' ? 'Для всех групп' : groupName;
                tagsWrapper.appendChild(tag);
            });

            groupsContainer.appendChild(tagsWrapper);
            els.selectedDateText.appendChild(groupsContainer);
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

            els.selectedDateText.appendChild(descContainer);
        }
        
        els.form.reset();
        els.submitBtn.disabled = true;
        hideMessage();
        showStep('form');
    }

async function handleSubmit(e) {
    e.preventDefault();
    if (!selectedSlot) return;

    const captchaToken = window.CaptchaManager.getToken();

    if (!captchaToken) {
        showMessage('Пожалуйста, пройдите проверку "Я не робот"', 'error');
        return;
    }

    const honeypot = document.getElementById('honeypot-field').value;
    if (honeypot) return; 

    const childName = document.getElementById('child-name').value.trim();
    const parentName = document.getElementById('parent-name').value.trim();
    const phone = document.getElementById('phone').value.trim();

    const childWords = childName.split(/\s+/).filter(w => w.length > 0);
    const parentWords = parentName.split(/\s+/).filter(w => w.length > 0);
    
    if (childWords.length !== 2) {
        showMessage('ФИ должно состоять ровно из 2 слов (Фамилия Имя)', 'error');
        return;
    }
    if (parentWords.length !== 2) {
        showMessage('ФИ должно состоять ровно из 2 слов (Фамилия Имя)', 'error');
        return;
    }

    if (phone.length < 18) {
        showMessage('Введите номер телефона полностью в формате +7 (999) 888-77-66', 'error');
        return;
    }
    
    els.submitBtn.disabled = true;
    els.submitBtn.textContent = 'Отправка...';
    hideMessage();

    const payload = {
        date: selectedSlot.date,
        time: selectedSlot.time,
        childName: childName,
        parentName: parentName,
        phone: phone,
        pdnAgreement: true,
        'smart-token': captchaToken
    };

    try {
        const res = await fetch(API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        const data = await res.json();

        if (!res.ok) {
            if (res.status === 403) {
                showMessage(data.error || 'Ошибка проверки. Пожалуйста, пройдите капчу заново.', 'error');
                window.CaptchaManager.reset('captcha-wrapper', () => {
                    updateSubmitButtonState();
                });
                els.submitBtn.textContent = 'Записаться';
                return;
            }
            if (res.status === 409) {
                showMessage(data.error || 'К сожалению, это место только что заняли или вы уже записаны.', 'error');
                els.submitBtn.disabled = false;
                els.submitBtn.textContent = 'Записаться';
                return;
            }
            throw new Error(data.error || 'Ошибка при записи');
        }

        window.CaptchaManager.destroy('captcha-wrapper');
        showStep('success');

    } catch (err) {
        showMessage(err.message, 'error');
        els.submitBtn.disabled = false;
        els.submitBtn.textContent = 'Записаться';
        window.CaptchaManager.reset('captcha-wrapper', () => {
            updateSubmitButtonState();
        });
    }
}

function showStep(stepName) {
    els.stepDates.classList.toggle('hidden', stepName !== 'dates');
    els.stepForm.classList.toggle('hidden', stepName !== 'form');
    els.stepSuccess.classList.toggle('hidden', stepName !== 'success');
}

function showMessage(text, type) {
    els.formMessage.textContent = text;
    els.formMessage.className = `message ${type}`;
    els.formMessage.classList.remove('hidden');
}

function hideMessage() {
    els.formMessage.classList.add('hidden');
}