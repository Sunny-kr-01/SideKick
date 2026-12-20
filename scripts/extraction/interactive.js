(() => {
    const { getText, walk } = window.SidekickExtraction.dom;

    function getLabel(element) {
        const labels = Array.from(element.labels || []);
        const text = labels.map(getText).filter(Boolean).join(' ');
        return text || element.getAttribute('aria-label') ||
            element.getAttribute('placeholder') || '';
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
                const item = {
                    id: `input-${inputs.length + 1}`,
                    tag: tag.toLowerCase(),
                    type,
                    name: element.name || '',
                    label: getLabel(element),
                    placeholder: element.placeholder || '',
                    required: element.required === true,
                    disabled: element.disabled === true,
                    ...(['checkbox', 'radio'].includes(type)
                        ? { checked: element.checked }
                        : {}),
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
