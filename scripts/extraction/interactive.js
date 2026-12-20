(() => {
    const { getText, walk } = window.SidekickExtraction.dom;

    function getLabel(element) {
        const labels = Array.from(element.labels || []);
        const text = labels.map(getText).filter(Boolean).join(' ');
        return text || element.getAttribute('aria-label') ||
            element.getAttribute('placeholder') || '';
    }

    const SKIPPED_INPUT_TYPES = new Set(['password', 'hidden', 'file', 'email', 'tel']);
    const SENSITIVE_FIELD_PATTERN = /\b(pass(word|code|phrase)?|pwd|secret|token|api[-_\s]?key|auth|bearer|otp|2fa|mfa|one[-_\s]?time|pin|cvv|cvc|ccv|card[-_\s]?(num|number|no)|credit|debit|expir(y|ation)|ssn|social[-_\s]?sec|aadhaar|pan[-_\s]?num|routing|iban|account[-_\s]?(num|no)|email|phone|mobile|address)\b/i;
    const SENSITIVE_VALUE_PATTERN = /^(?:sk-[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,}|gsk_[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9_]{16,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{10,}|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.)/;

    function isSafeInputForValue(element, type, label) {
        if (SKIPPED_INPUT_TYPES.has(type)) return false;
        const autocomplete = (element.getAttribute('autocomplete') || '').toLowerCase();
        if (/(password|cc-|one-time-code|webauthn|email|tel|street-address|postal-code)/.test(autocomplete)) {
            return false;
        }
        const descriptor = [
            element.name || '',
            element.id || '',
            label || '',
            element.placeholder || '',
            element.getAttribute('aria-label') || ''
        ].join(' ');
        if (SENSITIVE_FIELD_PATTERN.test(descriptor)) return false;
        return true;
    }

    function readSafeValue(element, tag, type, label) {
        if (!isSafeInputForValue(element, type, label)) return undefined;
        const raw = typeof element.value === 'string' ? element.value.trim() : '';
        if (!raw) return undefined;
        if (SENSITIVE_VALUE_PATTERN.test(raw)) return undefined;
        const digitsOnly = raw.replace(/[\s-]/g, '');
        if (/^\d{13,19}$/.test(digitsOnly)) return undefined;
        if (raw.length >= 32 && !/\s/.test(raw)) return undefined;
        const maxLen = tag === 'TEXTAREA' ? 1000 : 300;
        return raw.slice(0, maxLen);
    }

    function extractInteractive(root) {
        const forms = [];
        const inputs = [];
        const buttons = [];
        const selects = [];
        const formIds = new Map();

        walk(root, element => {
            const tag = element.tagName;

            if (tag === 'FORM') {
                const id = `form-${forms.length + 1}`;
                formIds.set(element, id);
                forms.push({
                    id,
                    name: element.getAttribute('name') || '',
                    action: element.getAttribute('action') || '',
                    method: element.getAttribute('method') || 'get',
                    fields: []
                });
            }

            if (tag === 'INPUT' || tag === 'TEXTAREA') {
                const type = tag === 'TEXTAREA'
                    ? 'textarea'
                    : (element.type || 'text').toLowerCase();
                const formId = formIds.get(element.form) || null;
                const label = getLabel(element);
                const safeValue = !['checkbox', 'radio', 'button', 'submit', 'reset'].includes(type)
                    ? readSafeValue(element, tag, type, label)
                    : undefined;
                const item = {
                    id: `input-${inputs.length + 1}`,
                    tag: tag.toLowerCase(),
                    type,
                    name: element.name || '',
                    label,
                    placeholder: element.placeholder || '',
                    required: element.required === true,
                    disabled: element.disabled === true,
                    ...(['checkbox', 'radio'].includes(type)
                        ? { checked: element.checked }
                        : {}),
                    ...(safeValue !== undefined ? { value: safeValue } : {}),
                    formId
                };

                inputs.push(item);

                const form = forms.find(candidate => candidate.id === formId);
                if (form) form.fields.push(item.id);
            }

            if (tag === 'SELECT') {
                const formId = formIds.get(element.form) || null;
                const item = {
                    id: `select-${selects.length + 1}`,
                    name: element.name || '',
                    label: getLabel(element),
                    required: element.required === true,
                    multiple: element.multiple === true,
                    formId,
                    options: Array.from(element.options).map(option => ({
                        text: getText(option),
                        value: option.value,
                        selected: option.selected,
                        disabled: option.disabled
                    }))
                };
                selects.push(item);

                const form = forms.find(candidate => candidate.id === formId);
                if (form) form.fields.push(item.id);
            }

            if (
                tag === 'BUTTON' ||
                (tag === 'INPUT' && ['button', 'submit', 'reset'].includes(element.type))
            ) {
                buttons.push({
                    id: `button-${buttons.length + 1}`,
                    text: getText(element) || element.value || '',
                    type: element.type || 'button',
                    disabled: element.disabled === true,
                    ariaLabel: element.getAttribute('aria-label') || ''
                });
            }
        });

        return { forms, inputs, buttons, selects };
    }

    window.SidekickExtraction.interactive = { extractInteractive };
})();
