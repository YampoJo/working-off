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

function getDayOfWeek(dateStr) {
    const days = ['ВС', 'ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ', 'СБ'];
    const date = new Date(dateStr + 'T00:00:00');
    return days[date.getDay()];
}

function getWeekKey(dateStr) {
    const date = new Date(dateStr + 'T00:00:00');
    const janFirst = new Date(date.getFullYear(), 0, 1);
    const daysSinceJanFirst = Math.floor((date - janFirst) / 86400000);
    const weekNumber = Math.ceil((daysSinceJanFirst + janFirst.getDay() + 1) / 7);
    return `${date.getFullYear()}-W${weekNumber.toString().padStart(2, '0')}`;
}

function getWeekMonday(dateStr) {
    const date = new Date(dateStr + 'T00:00:00');
    const day = date.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    const monday = new Date(date);
    monday.setDate(date.getDate() + diff);
    return monday;
}

function formatDateShort(date) {
    return `${date.getDate()}.${(date.getMonth() + 1).toString().padStart(2, '0')}`;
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
        const weekKey = getWeekKey(slot.date);
        if (!weeksMap[weekKey]) {
            weeksMap[weekKey] = { monday: getWeekMonday(slot.date), slots: [] };
        }
        weeksMap[weekKey].slots.push(slot);
    });

    const sortedWeeks = Object.values(weeksMap).sort((a, b) => a.monday - b.monday);

    sortedWeeks.forEach(week => {
        const wrapper = document.createElement('div');
        wrapper.className = 'calendar-wrapper';

        const monday = week.monday;
        const sunday = new Date(monday);
        sunday.setDate(monday.getDate() + 6);
        
        const weekTitle = document.createElement('div');
        weekTitle.className = 'week-header';
        weekTitle.textContent = `${formatDateShort(monday)} — ${formatDateShort(sunday)} ${monday.getFullYear()}`;
        wrapper.appendChild(weekTitle);

        const grid = document.createElement('div');
        grid.className = 'dates-grid';

        dayNamesShort.forEach((name, idx) => {
            const dayHeader = document.createElement('div');
            dayHeader.className = 'day-name' + (idx >= 5 ? ' weekend' : '');
            dayHeader.textContent = name;
            grid.appendChild(dayHeader);
        });

        const slotsByDay = {};
        week.slots.forEach(slot => {
            const slotDate = new Date(slot.date + 'T00:00:00');
            const dayOfWeek = slotDate.getDay();
            const jsDayIdx = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
            if (!slotsByDay[jsDayIdx]) slotsByDay[jsDayIdx] = [];
            slotsByDay[jsDayIdx].push(slot);
        });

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
                            const dateObj = new Date(slot.date + 'T00:00:00');
                            const dayName = getDayOfWeek(slot.date);
                            const datetimeStr = `${dateObj.getDate()} ${monthNames[dateObj.getMonth()]} (${dayName}), ${slot.time}`;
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
    dateEl.style.cssText = 'font-size: 1rem; font-weight: 600; color: var(--primary);';
    dateEl.textContent = datetimeStr;

    els.selectedDateText.append(titleEl, dateEl);
    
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
    
    if (childWords.length !== 3) {
        showMessage('ФИО ребёнка должно состоять ровно из 3 слов (Фамилия Имя Отчество)', 'error');
        return;
    }
    if (parentWords.length !== 3) {
        showMessage('ФИО родителя должно состоять ровно из 3 слов', 'error');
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