
const CAPTCHA_SITEKEY = 'ysc1_8R2t7fd08S27W3YYJ3sTjpSExthCunG1aIBwRITZ13e68d69'; 

window.CaptchaManager = {
    /**
     * Рендерит капчу в указанный контейнер
     * @param {string} wrapperId - ID контейнера (например, 'captcha-wrapper')
     * @param {function} onSuccessCallback - функция, которая сработает при успешном прохождении
     */

    render: function(wrapperId, onSuccessCallback) {
        const wrapper = document.getElementById(wrapperId);
        if (!wrapper) return;
        
        if (wrapper.querySelector('.smart-captcha')) return;

        const captchaDiv = document.createElement('div');
        captchaDiv.className = 'smart-captcha';
        captchaDiv.setAttribute('data-sitekey', CAPTCHA_SITEKEY);
        wrapper.appendChild(captchaDiv);

        if (typeof window.smartCaptcha !== 'undefined') {
            window.smartCaptcha.render(captchaDiv, {
                sitekey: CAPTCHA_SITEKEY,
                callback: function(token) {
                    if (onSuccessCallback) onSuccessCallback(token);
                },
                'expired-callback': function() {
                    if (onSuccessCallback) onSuccessCallback(null); // Сброс при истечении
                },
                'error-callback': function() {
                    if (onSuccessCallback) onSuccessCallback(null); // Сброс при ошибке
                }
            });
        } else {
            console.warn('SmartCaptcha API ещё не загружен. Попробуйте обновить страницу.');
        }
    },

    destroy: function(wrapperId) {
        const wrapper = document.getElementById(wrapperId);
        if (!wrapper) return;

        const captchaDiv = wrapper.querySelector('.smart-captcha');
        if (captchaDiv && typeof window.smartCaptcha !== 'undefined' && captchaDiv.smartCaptchaInstanceId) {
            try {
                window.smartCaptcha.destroy(captchaDiv.smartCaptchaInstanceId);
            } catch (e) {
            }
        }
        wrapper.innerHTML = '';
    },

    reset: function(wrapperId, onSuccessCallback) {
        this.destroy(wrapperId);
        this.render(wrapperId, onSuccessCallback);
    },

    getToken: function() {
        const captchaInput = document.querySelector('input[name="smart-token"]');
        return captchaInput ? captchaInput.value : null;
    }
};