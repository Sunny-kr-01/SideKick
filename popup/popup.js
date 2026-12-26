const views = [...document.querySelectorAll('.view')];
const mainContent = document.getElementById('mainContent');
const selectToggle = document.getElementById('selectToggle');
const globalStatus = document.getElementById('globalStatus');
const apiKeyInput = document.getElementById('apiKeyInput');
const modelSelect = document.getElementById('modelSelect');
const popupModelPicker = document.getElementById('popupModelPicker');
const popupModelTrigger = document.getElementById('popupModelTrigger');
const popupModelTriggerName = document.getElementById('popupModelTriggerName');
const popupModelTriggerBadge = document.getElementById('popupModelTriggerBadge');
const popupModelPopover = document.getElementById('popupModelPopover');
let popupShowMoreModels = false;
const customModelInput = document.getElementById('customModelInput');
const customModelField = document.getElementById('customModelField');
const customInstructions = document.getElementById('customInstructions');
const searchProviderSelect = document.getElementById('searchProviderSelect');
const searchApiKeyInput = document.getElementById('searchApiKeyInput');
const getSearchKeyButton = document.getElementById('getSearchKeyButton');
const searchKeyStatusBadge = document.getElementById('searchKeyStatusBadge');
const blockedSitesCountBadge = document.getElementById('blockedSitesCountBadge');
const webSearchAccordion = document.getElementById('webSearchAccordion');
const webSearchAccordionToggle = document.getElementById('webSearchAccordionToggle');
const webSearchAccordionBody = document.getElementById('webSearchAccordionBody');
const blockedSitesAccordion = document.getElementById('blockedSitesAccordion');
const blockedSitesAccordionToggle = document.getElementById('blockedSitesAccordionToggle');
const blockedSitesAccordionBody = document.getElementById('blockedSitesAccordionBody');
const customInstructionsBadge = document.getElementById('customInstructionsBadge');
const customInstructionsAccordion = document.getElementById('customInstructionsAccordion');
const customInstructionsAccordionToggle = document.getElementById('customInstructionsAccordionToggle');
const customInstructionsAccordionBody = document.getElementById('customInstructionsAccordionBody');
const popupAutoModeToggle = document.getElementById('popupAutoModeToggle');
const autoModelsAccordion = document.getElementById('autoModelsAccordion');
const autoModelsAccordionToggle = document.getElementById('autoModelsAccordionToggle');
const autoModelsAccordionBody = document.getElementById('autoModelsAccordionBody');
const autoModelsCountBadge = document.getElementById('autoModelsCountBadge');
const autoModelsList = document.getElementById('autoModelsList');
let enabledAutoModels = [];

function getDefaultAutoModels() {
    const defaults = [];
    Object.entries(providers).forEach(([prov, cfg]) => {
        cfg.models.forEach((m) => {
            if (m.badge === 'FREE' || m.badge === 'FREE*') {
                defaults.push(`${prov}:${m.id}`);
            }
        });
    });
    return defaults;
}

function renderAutoModelsChecklist() {
    if (!autoModelsList) return;
    autoModelsList.replaceChildren();
    let count = 0;

    Object.entries(providers).forEach(([prov, cfg]) => {
        cfg.models.forEach((m) => {
            const key = `${prov}:${m.id}`;
            const checked = enabledAutoModels.includes(key);
            if (checked) count += 1;

            const row = document.createElement('label');
            row.className = 'auto-model-row';
            const left = document.createElement('span');
            left.className = 'auto-model-row-left';
            const cb = document.createElement('input');
            cb.type = 'checkbox';
            cb.checked = checked;
            cb.addEventListener('change', () => {
                if (cb.checked) {
                    enabledAutoModels = [...new Set([...enabledAutoModels, key])];
                } else {
                    enabledAutoModels = enabledAutoModels.filter((k) => k !== key);
                }
                writeStorage({ sidekickAutoModels: enabledAutoModels });
                if (autoModelsCountBadge) {
                    autoModelsCountBadge.textContent = String(enabledAutoModels.length);
                }
            });
            const name = document.createElement('span');
            name.textContent = `${m.label}`;
            left.append(cb, name);

            const badge = document.createElement('span');
            const badgeCls = (m.badge || 'PAID').toLowerCase().replace(/[^a-z0-9-]/g, '-');
            badge.className = `model-badge ${badgeCls}`;
            setBadgeContent(badge, m.badge || 'PAID');
            row.append(left, badge);
            autoModelsList.appendChild(row);
        });
    });

    if (autoModelsCountBadge) {
        autoModelsCountBadge.textContent = String(count);
    }
}

popupAutoModeToggle?.addEventListener('click', async () => {
    const next = popupAutoModeToggle.getAttribute('aria-pressed') !== 'true';
    popupAutoModeToggle.setAttribute('aria-pressed', String(next));
    await writeStorage({ sidekickAutoMode: next, sidekickAutoConfigured: true });
    showStatus(
        next ? 'Automatic mode enabled in Ask AI sidebar.' : 'Automatic mode turned off (using selected model).',
        false,
        document.getElementById('settingsStatus')
    );
});

function setupAccordion(container, toggle, body) {
    toggle?.addEventListener('click', () => {
        const willOpen = Boolean(body?.hidden);
        container?.classList.toggle('open', willOpen);
        if (body) body.hidden = !willOpen;
        toggle.setAttribute('aria-expanded', String(willOpen));
    });
}
setupAccordion(autoModelsAccordion, autoModelsAccordionToggle, autoModelsAccordionBody);
setupAccordion(customInstructionsAccordion, customInstructionsAccordionToggle, customInstructionsAccordionBody);
setupAccordion(webSearchAccordion, webSearchAccordionToggle, webSearchAccordionBody);
setupAccordion(blockedSitesAccordion, blockedSitesAccordionToggle, blockedSitesAccordionBody);

customInstructions?.addEventListener('input', () => {
    if (customInstructionsBadge) {
        customInstructionsBadge.hidden = !customInstructions.value.trim();
    }
});
const searchProviders = {
    tavily: { name: 'Tavily', url: 'https://app.tavily.com/home' },
    serper: { name: 'Serper', url: 'https://serper.dev/api-key' },
    brave: { name: 'Brave Search', url: 'https://api.search.brave.com/app/dashboard' }
};
const cheatModeToggle = document.getElementById('cheatModeToggle');
const providerButtons = [...document.querySelectorAll('.provider-button')];
const providerApiKeyLabel = document.getElementById('providerApiKeyLabel');
const providerModelLabel = document.getElementById('providerModelLabel');
const getApiKeyButton = document.getElementById('getApiKeyButton');
const providers = {
    gemini: {
        name: 'Gemini',
        apiKeyUrl: 'https://aistudio.google.com/app/apikey',
        defaultModel: 'gemini-3.5-flash-lite',
        models: [
            { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite', badge: 'FREE', hint: 'Fastest free default · 1M ctx', group: 'Free tier' },
            { id: 'gemini-3.5-flash', label: 'Gemini 3.5 Flash', badge: 'FREE', hint: 'Balanced free model · 1M ctx', group: 'Free tier' },
            { id: 'gemini-3.6-flash', label: 'Gemini 3.6 Flash', badge: 'FREE', hint: 'Newest free Flash · 1M ctx', group: 'Free tier' },
            { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', badge: 'FREE', hint: 'Legacy free tier · 1M ctx', group: 'Free tier', extra: true },
            { id: 'gemini-3.1-pro-preview', label: 'Gemini 3.1 Pro Preview', badge: 'BEST', hint: 'Strongest reasoning · 1M ctx', group: 'Paid' },
            { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro', badge: 'PAID', hint: 'Strong coding & math · 1M ctx', group: 'Paid', extra: true }
        ]
    },
    openai: {
        name: 'OpenAI',
        apiKeyUrl: 'https://platform.openai.com/api-keys',
        defaultModel: 'gpt-4.1-mini',
        models: [
            { id: 'gpt-6-luna', label: 'GPT-6 Luna', badge: 'FREE*', hint: '*Free w/ data-share · 1M ctx', group: 'Recommended' },
            { id: 'gpt-4.1-mini', label: 'GPT-4.1 mini', badge: 'LOW-COST', hint: 'Best budget all-rounder · 1M ctx', group: 'Recommended' },
            { id: 'gpt-6.2-sol', label: 'GPT-6.2 Sol', badge: 'BEST', hint: 'Top flagship quality · 1M ctx', group: 'Flagship' },
            { id: 'gpt-6.2-astra', label: 'GPT-6.2 Astra', badge: 'PAID', hint: 'High reasoning depth · 1M ctx', group: 'Flagship' },
            { id: 'gpt-4o-mini', label: 'GPT-4o mini', badge: 'LOW-COST', hint: 'Fast vision + text · 128K ctx', group: 'More models', extra: true },
            { id: 'gpt-4.1-nano', label: 'GPT-4.1 nano', badge: 'LOW-COST', hint: 'Ultra-light & fast · 1M ctx', group: 'More models', extra: true },
            { id: 'gpt-6.1-terra', label: 'GPT-6.1 Terra', badge: 'PAID', hint: 'Balanced flagship · 1M ctx', group: 'More models', extra: true },
            { id: 'o4-mini', label: 'o4-mini', badge: 'PAID', hint: 'Reasoning specialist · 200K ctx', group: 'More models', extra: true },
            { id: 'gpt-4.1', label: 'GPT-4.1', badge: 'PAID', hint: '1M context workhorse', group: 'More models', extra: true },
            { id: 'gpt-4o', label: 'GPT-4o', badge: 'PAID', hint: 'Classic multimodal · 128K ctx', group: 'More models', extra: true }
        ]
    },
    groq: {
        name: 'Groq',
        apiKeyUrl: 'https://console.groq.com/keys',
        defaultModel: 'openai/gpt-oss-120b',
        models: [
            { id: 'openai/gpt-oss-120b', label: 'GPT OSS 120B', badge: 'FREE', hint: 'Best free · 10 RPM / 200K TPD', group: 'Free tier' },
            { id: 'openai/gpt-oss-20b', label: 'GPT OSS 20B', badge: 'FREE', hint: 'Fastest free · 10 RPM / 200K TPD', group: 'Free tier' },
            { id: 'qwen/qwen3.8-27b', label: 'Qwen 3.8 27B', badge: 'FREE', hint: 'Instruct free · 10 RPM / 200K TPD', group: 'Free tier' },
            { id: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B', badge: 'PAID', hint: 'Enterprise / paid · 128K ctx', group: 'Paid / Enterprise', extra: true },
            { id: 'llama-3.1-8b-instant', label: 'Llama 3.1 8B Instant', badge: 'PAID', hint: 'Enterprise / paid · 128K ctx', group: 'Paid / Enterprise', extra: true }
        ]
    },
    anthropic: {
        name: 'Claude',
        apiKeyUrl: 'https://console.anthropic.com/settings/keys',
        defaultModel: 'claude-sonnet-4-5-20250929',
        models: [
            { id: 'claude-haiku-4-5-20251001', label: 'Claude Haiku 4.5', badge: 'LOW-COST', hint: 'Fast & cheapest · 200K ctx', group: 'Recommended' },
            { id: 'claude-sonnet-4-5-20250929', label: 'Claude Sonnet 4.5', badge: 'BEST', hint: 'Best coding & writing · 200K ctx', group: 'Flagship' },
            { id: 'claude-opus-4-1-20250805', label: 'Claude Opus 4.1', badge: 'PAID', hint: 'Maximum depth · 200K ctx', group: 'Flagship', extra: true }
        ]
    }
};
const providerDrafts = {};
let activeProvider = 'gemini';
let providerInitialized = false;
const settingsTabs = [
    document.getElementById('generalSettingsTab'),
    document.getElementById('profileSettingsTab')
];
const settingsPanels = [
    document.getElementById('generalSettingsPanel'),
    document.getElementById('profileSettingsPanel')
];
let activeTab;
let activeSettingsTab = 'general';
let currentSiteHost = '';
let blockedHosts = [];
let pausedHosts = [];

const restrictToggle = document.getElementById('restrictToggle');
const restrictIcon = document.getElementById('restrictIcon');
const restrictLabel = document.getElementById('restrictLabel');
const restrictMenu = document.getElementById('restrictMenu');
let siteAccessMenuOpen = false;
const pauseSiteButton = document.getElementById('pauseSiteButton');
const blockSiteButton = document.getElementById('blockSiteButton');
const blockedSitesEmpty = document.getElementById('blockedSitesEmpty');
const blockedSitesList = document.getElementById('blockedSitesList');

const RESTRICT_ICON_SVG = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.8"/><path d="M6 18 18 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';

function normalizeHost(urlString) {
    if (!urlString) return '';
    try {
        const parsed = new URL(urlString);
        if (!['http:', 'https:'].includes(parsed.protocol)) return '';
        return parsed.hostname.toLowerCase().replace(/^www\./, '');
    } catch {
        return '';
    }
}

function renderSiteAccessUI() {
    if (!currentSiteHost) {
        siteAccessMenuOpen = false;
        restrictMenu.classList.remove('open');
        restrictMenu.setAttribute('aria-hidden', 'true');
        restrictToggle.disabled = true;
        restrictToggle.setAttribute('aria-pressed', 'false');
        restrictToggle.setAttribute('aria-expanded', 'false');
        restrictIcon.innerHTML = RESTRICT_ICON_SVG;
        restrictLabel.textContent = 'Restrict';
        restrictToggle.title = 'Unavailable on this page';
    } else {
        restrictToggle.disabled = false;
        const isPermanent = blockedHosts.includes(currentSiteHost);
        const isPaused = pausedHosts.includes(currentSiteHost);
        const isRestricted = isPermanent || isPaused;

        restrictToggle.setAttribute('aria-pressed', String(isRestricted));
        if (isRestricted) {
            siteAccessMenuOpen = false;
            restrictIcon.innerHTML = RESTRICT_ICON_SVG;
            restrictLabel.textContent = 'Re-enable';
            restrictToggle.setAttribute('aria-expanded', 'false');
            restrictToggle.title = isPermanent
                ? `Re-enable Sidekick on ${currentSiteHost} (currently blocked)`
                : `Re-enable Sidekick on ${currentSiteHost} (currently paused)`;
        } else {
            restrictIcon.innerHTML = RESTRICT_ICON_SVG;
            restrictLabel.textContent = 'Restrict';
            restrictToggle.setAttribute('aria-expanded', String(siteAccessMenuOpen));
            restrictToggle.title = `Restrict Sidekick on ${currentSiteHost}`;
        }

        restrictMenu.classList.toggle('open', !isRestricted && siteAccessMenuOpen);
        restrictMenu.setAttribute('aria-hidden', String(!(!isRestricted && siteAccessMenuOpen)));
    }

    blockedSitesList.replaceChildren();
    blockedSitesEmpty.hidden = blockedHosts.length > 0;
    if (blockedSitesCountBadge) {
        blockedSitesCountBadge.hidden = blockedHosts.length === 0;
        blockedSitesCountBadge.textContent = String(blockedHosts.length);
    }
    blockedHosts.forEach((host) => {
        const item = document.createElement('div');
        item.className = 'blocked-site-item';
        const name = document.createElement('span');
        name.textContent = host;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'blocked-site-remove';
        btn.textContent = 'Remove';
        btn.addEventListener('click', async () => {
            const next = blockedHosts.filter((h) => h !== host);
            await writeStorage({ sidekickBlockedHosts: next }, chrome.storage.local);
            blockedHosts = next;
            renderSiteAccessUI();
            showStatus(`Re-enabled Sidekick on ${host}.`, false, document.getElementById('settingsStatus'));
        });
        item.append(name, btn);
        blockedSitesList.appendChild(item);
    });
}

function showStatus(message, isError = false, target = globalStatus) {
    target.textContent = message;
    target.classList.toggle('error', isError);
}

function showView(name) {
    mainContent.hidden = !name;
    views.forEach((view) => {
        view.hidden = view.id !== `${name}View`;
    });

    if (name === 'settings') {
        setSettingsTab(activeSettingsTab);
    }
}

function setSettingsTab(name) {
    activeSettingsTab = name;
    const profileSelected = name === 'profile';
    settingsTabs[0].setAttribute('aria-selected', String(!profileSelected));
    settingsTabs[1].setAttribute('aria-selected', String(profileSelected));
    settingsPanels[0].hidden = profileSelected;
    settingsPanels[1].hidden = !profileSelected;
}

function readStorage(keys, storage = chrome.storage.local) {
    return new Promise((resolve, reject) => {
        storage.get(keys, (result) => {
            if (chrome.runtime.lastError) {
                reject(new Error(chrome.runtime.lastError.message));
                return;
            }

            resolve(result);
        });
    });
}

function writeStorage(values, storage = chrome.storage.local) {
    return new Promise((resolve, reject) => {
        storage.set(values, () => {
            if (chrome.runtime.lastError) {
                reject(new Error(chrome.runtime.lastError.message));
                return;
            }

            resolve();
        });
    });
}

function setSelectionButton(enabled) {
    selectToggle.setAttribute('aria-pressed', String(enabled));
    selectToggle.title = enabled
        ? 'Disable selection capture'
        : 'Enable selection capture';
}

function setCheatModeButton(enabled) {
    cheatModeToggle.setAttribute('aria-pressed', String(enabled));
    cheatModeToggle.title = enabled
        ? 'Disable Cheat Mode'
        : 'Enable Cheat Mode';
}

function getProviderSettingKey(provider, suffix) {
    return `${provider}${suffix}`;
}

function getSelectedModel() {
    return modelSelect.value === 'custom'
        ? customModelInput.value.trim()
        : modelSelect.value;
}

function updateProviderDraft() {
    providerDrafts[activeProvider] = {
        apiKey: apiKeyInput.value,
        model: getSelectedModel()
    };
}

function closePopupModelPopover() {
    if (popupModelPopover) popupModelPopover.hidden = true;
    popupModelTrigger?.setAttribute('aria-expanded', 'false');
}

function setBadgeContent(el, text) {
    el.replaceChildren();
    const s = String(text || '');
    const starIdx = s.indexOf('*');
    if (starIdx === -1) {
        el.textContent = s;
        return;
    }
    el.appendChild(document.createTextNode(s.slice(0, starIdx)));
    const star = document.createElement('span');
    star.className = 'badge-star';
    star.textContent = '*';
    el.appendChild(star);
    if (starIdx + 1 < s.length) {
        el.appendChild(document.createTextNode(s.slice(starIdx + 1)));
    }
}

function renderPopupModelPicker(provider) {
    const config = providers[provider];
    if (!config || !popupModelPopover || !popupModelTriggerName) return;

    const currentValue = getSelectedModel();
    const isCustom = modelSelect.value === 'custom';
    const activeEntry = !isCustom ? config.models.find(m => m.id === currentValue) : null;

    if (activeEntry?.extra) popupShowMoreModels = true;

    popupModelTriggerName.textContent = isCustom
        ? (currentValue || 'Custom model...')
        : (activeEntry?.label || currentValue);

    if (popupModelTriggerBadge) {
        if (activeEntry?.badge) {
            popupModelTriggerBadge.hidden = false;
            const cls = activeEntry.badge.toLowerCase().replace(/[^a-z0-9-]/g, '-');
            popupModelTriggerBadge.className = `model-badge ${cls}`;
            setBadgeContent(popupModelTriggerBadge, activeEntry.badge);
        } else if (isCustom) {
            popupModelTriggerBadge.hidden = false;
            popupModelTriggerBadge.className = 'model-badge paid';
            popupModelTriggerBadge.textContent = 'CUSTOM';
        } else {
            popupModelTriggerBadge.hidden = true;
        }
    }

    const visible = popupShowMoreModels ? config.models : config.models.filter(m => !m.extra);
    const extrasCount = config.models.filter(m => m.extra).length;
    popupModelPopover.replaceChildren();

    let lastGroup = '';
    visible.forEach((m) => {
        if (m.group && m.group !== lastGroup) {
            const gl = document.createElement('div');
            gl.className = 'model-group-label';
            gl.textContent = m.group;
            popupModelPopover.appendChild(gl);
            lastGroup = m.group;
        }
        const btn = document.createElement('button');
        btn.type = 'button';
        const isActive = !isCustom && m.id === currentValue;
        btn.className = 'model-option' + (isActive ? ' active' : '');
        const top = document.createElement('div');
        top.className = 'model-option-top';
        const name = document.createElement('span');
        name.className = 'model-option-name';
        name.textContent = isActive ? `✓ ${m.label}` : m.label;
        top.appendChild(name);
        if (m.badge) {
            const b = document.createElement('span');
            b.className = `model-badge ${m.badge.toLowerCase().replace(/[^a-z0-9-]/g, '-')}`;
            setBadgeContent(b, m.badge);
            top.appendChild(b);
        }
        btn.appendChild(top);
        if (m.hint) {
            const h = document.createElement('span');
            h.className = 'model-option-hint';
            setBadgeContent(h, m.hint);
            btn.appendChild(h);
        }
        btn.addEventListener('click', () => {
            modelSelect.value = m.id;
            customModelField.hidden = true;
            customModelInput.value = '';
            updateProviderDraft();
            renderPopupModelPicker(provider);
            closePopupModelPopover();
        });
        popupModelPopover.appendChild(btn);
    });

    if (extrasCount > 0) {
        const moreBtn = document.createElement('button');
        moreBtn.type = 'button';
        moreBtn.className = 'model-more-toggle';
        moreBtn.textContent = popupShowMoreModels ? 'Hide extra models' : `Show ${extrasCount} more models...`;
        moreBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            popupShowMoreModels = !popupShowMoreModels;
            renderPopupModelPicker(provider);
        });
        popupModelPopover.appendChild(moreBtn);
    }

    const customBtn = document.createElement('button');
    customBtn.type = 'button';
    customBtn.className = 'model-more-toggle';
    customBtn.textContent = isCustom ? '✓ Custom model...' : 'Custom model...';
    customBtn.addEventListener('click', () => {
        modelSelect.value = 'custom';
        customModelField.hidden = false;
        customModelInput.focus();
        updateProviderDraft();
        renderPopupModelPicker(provider);
        closePopupModelPopover();
    });
    popupModelPopover.appendChild(customBtn);
}

popupModelTrigger?.addEventListener('click', (e) => {
    e.stopPropagation();
    const willOpen = Boolean(popupModelPopover?.hidden);
    if (willOpen) {
        popupModelPopover.hidden = false;
        popupModelTrigger.setAttribute('aria-expanded', 'true');
    } else {
        closePopupModelPopover();
    }
});

document.addEventListener('click', (e) => {
    if (popupModelPopover && !popupModelPopover.hidden && !popupModelPicker?.contains(e.target)) {
        closePopupModelPopover();
    }
});

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && popupModelPopover && !popupModelPopover.hidden) {
        closePopupModelPopover();
    }
});

function selectProvider(provider) {
    const config = providers[provider];
    if (!config) return;

    if (providerInitialized) {
        updateProviderDraft();
    }
    activeProvider = provider;
    popupShowMoreModels = false;
    providerInitialized = true;
    providerButtons.forEach((button) => {
        button.setAttribute('aria-pressed', String(button.dataset.provider === provider));
    });
    providerApiKeyLabel.textContent = `${config.name} API key`;
    providerModelLabel.textContent = `${config.name} model`;
    apiKeyInput.placeholder = `Enter ${config.name} API key`;
    customModelInput.placeholder = `Enter ${config.name} model name`;
    getApiKeyButton.textContent = 'Get key ↗';
    getApiKeyButton.title = `Get ${config.name} API key`;

    modelSelect.replaceChildren();
    config.models.forEach((m) => {
        const option = document.createElement('option');
        option.value = m.id;
        option.textContent = m.label;
        modelSelect.appendChild(option);
    });
    const customOption = document.createElement('option');
    customOption.value = 'custom';
    customOption.textContent = 'Custom model...';
    modelSelect.appendChild(customOption);

    const draft = providerDrafts[provider] || {};
    apiKeyInput.value = draft.apiKey || '';
    const model = draft.model || config.defaultModel;
    const hasModel = config.models.some((m) => m.id === model);
    modelSelect.value = hasModel ? model : 'custom';
    customModelInput.value = hasModel ? '' : model;
    customModelField.hidden = hasModel;
    renderPopupModelPicker(provider);
}

async function selectProviderWithSavedKey(provider) {
    const config = providers[provider];
    if (!config) return;

    selectProvider(provider);

    const apiKeySetting = getProviderSettingKey(provider, 'ApiKey');
    const settingsStatus = document.getElementById('settingsStatus');
    try {
        const settings = await readStorage([apiKeySetting]);
        if (typeof settings[apiKeySetting] !== 'string' || !settings[apiKeySetting].trim()) {
            return;
        }

        await writeStorage({ aiProvider: provider });
        showStatus(`${config.name} selected.`, false, settingsStatus);
    } catch (error) {
        showStatus(`Could not select ${config.name}: ${error.message}`, true, settingsStatus);
    }
}

document.getElementById('headerSettings').addEventListener('click', () => {
    showView(document.getElementById('settingsView').hidden ? 'settings' : null);
});

document.getElementById('openAskAi').addEventListener('click', () => {
    if (!activeTab?.id) {
        showStatus('Could not identify the current tab. Try again.', true);
        return;
    }

    chrome.sidePanel.open({ tabId: activeTab.id }).catch((error) => {
        showStatus(`Could not open Ask AI: ${error.message}`, true);
    });
});

settingsTabs[0].addEventListener('click', () => setSettingsTab('general'));
settingsTabs[1].addEventListener('click', () => setSettingsTab('profile'));
providerButtons.forEach((button) => {
    button.addEventListener('click', () => {
        selectProviderWithSavedKey(button.dataset.provider);
    });
});

selectToggle.addEventListener('click', async () => {
    const enabled = selectToggle.getAttribute('aria-pressed') !== 'true';
    try {
        await writeStorage({ sidekickSelectionModeEnabled: enabled });
        setSelectionButton(enabled);
        showStatus(enabled
            ? 'Selection capture is on. Highlight text on the webpage.'
            : 'Selection capture is off.');
    } catch (error) {
        showStatus(`Could not update selection mode: ${error.message}`, true);
    }
});

modelSelect.addEventListener('change', () => {
    customModelField.hidden = modelSelect.value !== 'custom';
    if (!customModelField.hidden) {
        customModelInput.focus();
    } else {
        customModelInput.value = '';
    }
    updateProviderDraft();
});

apiKeyInput.addEventListener('input', updateProviderDraft);
customModelInput.addEventListener('input', updateProviderDraft);

getApiKeyButton.addEventListener('click', () => {
    chrome.tabs.create({ url: providers[activeProvider].apiKeyUrl });
});

function updateSearchKeyButton() {
    const cfg = searchProviders[searchProviderSelect.value] || searchProviders.tavily;
    getSearchKeyButton.textContent = 'Get key ↗';
    getSearchKeyButton.title = `Get ${cfg.name} API key`;
    if (searchKeyStatusBadge) {
        searchKeyStatusBadge.hidden = !searchApiKeyInput.value.trim();
    }
}

searchApiKeyInput.addEventListener('input', () => {
    if (searchKeyStatusBadge) {
        searchKeyStatusBadge.hidden = !searchApiKeyInput.value.trim();
    }
});

searchProviderSelect.addEventListener('change', updateSearchKeyButton);
getSearchKeyButton.addEventListener('click', () => {
    const cfg = searchProviders[searchProviderSelect.value] || searchProviders.tavily;
    chrome.tabs.create({ url: cfg.url });
});

document.getElementById('saveSettingsButton').addEventListener('click', async () => {
    const apiKey = apiKeyInput.value.trim();
    const model = getSelectedModel();
    const providerName = providers[activeProvider].name;

    if (!apiKey) {
        showStatus(`Enter your ${providerName} API key.`, true, document.getElementById('settingsStatus'));
        return;
    }

    if (!model) {
        showStatus(`Enter a custom ${providerName} model name.`, true, document.getElementById('settingsStatus'));
        return;
    }

    try {
        await writeStorage({
            aiProvider: activeProvider,
            [getProviderSettingKey(activeProvider, 'ApiKey')]: apiKey,
            [getProviderSettingKey(activeProvider, 'Model')]: model,
            sidekickCustomInstructions: customInstructions.value.trim(),
            searchProvider: searchProviderSelect.value || 'tavily',
            searchApiKey: searchApiKeyInput.value.trim()
        });
        updateProviderDraft();
        showStatus('Settings saved.', false, document.getElementById('settingsStatus'));
    } catch (error) {
        showStatus(`Could not save settings: ${error.message}`, true, document.getElementById('settingsStatus'));
    }
});

restrictToggle.addEventListener('click', async () => {
    if (!currentSiteHost) return;
    const isRestricted = blockedHosts.includes(currentSiteHost) || pausedHosts.includes(currentSiteHost);
    if (isRestricted) {
        try {
            const nextBlocked = blockedHosts.filter((h) => h !== currentSiteHost);
            const nextPaused = pausedHosts.filter((h) => h !== currentSiteHost);
            await writeStorage({ sidekickBlockedHosts: nextBlocked }, chrome.storage.local);
            await writeStorage({ sidekickPausedHosts: nextPaused }, chrome.storage.session);
            blockedHosts = nextBlocked;
            pausedHosts = nextPaused;
            siteAccessMenuOpen = false;
            renderSiteAccessUI();
            showStatus(`Sidekick re-enabled on ${currentSiteHost}.`);
        } catch (error) {
            showStatus(`Could not re-enable site: ${error.message}`, true);
        }
        return;
    }

    siteAccessMenuOpen = !siteAccessMenuOpen;
    renderSiteAccessUI();
});

pauseSiteButton.addEventListener('click', async () => {
    if (!currentSiteHost) return;
    try {
        const next = [...new Set([...pausedHosts, currentSiteHost])];
        await writeStorage({ sidekickPausedHosts: next }, chrome.storage.session);
        pausedHosts = next;
        siteAccessMenuOpen = false;
        renderSiteAccessUI();
        showStatus(`Sidekick restricted on ${currentSiteHost} for this session.`);
    } catch (error) {
        showStatus(`Could not pause site: ${error.message}`, true);
    }
});

blockSiteButton.addEventListener('click', async () => {
    if (!currentSiteHost) return;
    try {
        const nextBlocked = [...new Set([...blockedHosts, currentSiteHost])];
        const nextPaused = pausedHosts.filter((h) => h !== currentSiteHost);
        await writeStorage({ sidekickBlockedHosts: nextBlocked }, chrome.storage.local);
        await writeStorage({ sidekickPausedHosts: nextPaused }, chrome.storage.session);
        blockedHosts = nextBlocked;
        pausedHosts = nextPaused;
        siteAccessMenuOpen = false;
        renderSiteAccessUI();
        showStatus(`Sidekick permanently blocked on ${currentSiteHost}.`);
    } catch (error) {
        showStatus(`Could not block site: ${error.message}`, true);
    }
});

cheatModeToggle.addEventListener('click', async () => {
    const enabled = cheatModeToggle.getAttribute('aria-pressed') !== 'true';
    cheatModeToggle.disabled = true;
    try {
        await writeStorage(
            { docsenseCheatModeEnabled: enabled },
            chrome.storage.session
        );
        setCheatModeButton(enabled);
        showStatus(enabled ? 'Cheat Mode enabled.' : 'Cheat Mode disabled.');
    } catch (error) {
        showStatus(`Could not update Cheat Mode: ${error.message}`, true);
    } finally {
        cheatModeToggle.disabled = false;
    }
});

async function initializePopup() {
    try {
        const [tabs, settings, sessionSettings] = await Promise.all([
            new Promise((resolve, reject) => {
                chrome.tabs.query({ active: true, currentWindow: true }, (result) => {
                    if (chrome.runtime.lastError) {
                        reject(new Error(chrome.runtime.lastError.message));
                        return;
                    }
                    resolve(result);
                });
            }),
            readStorage([
                'aiProvider',
                'geminiApiKey',
                'geminiModel',
                'openaiApiKey',
                'openaiModel',
                'groqApiKey',
                'groqModel',
                'anthropicApiKey',
                'anthropicModel',
                'sidekickCustomInstructions',
                'sidekickSelectionModeEnabled',
                'sidekickBlockedHosts',
                'searchProvider',
                'searchApiKey',
                'sidekickAutoMode',
                'sidekickAutoModels'
            ]),
            readStorage(['docsenseCheatModeEnabled', 'sidekickPausedHosts'], chrome.storage.session)
        ]);

        activeTab = tabs[0];
        currentSiteHost = normalizeHost(activeTab?.url || '');
        blockedHosts = Array.isArray(settings.sidekickBlockedHosts) ? settings.sidekickBlockedHosts : [];
        pausedHosts = Array.isArray(sessionSettings.sidekickPausedHosts) ? sessionSettings.sidekickPausedHosts : [];
        renderSiteAccessUI();
        setSelectionButton(settings.sidekickSelectionModeEnabled === true);
        setCheatModeButton(sessionSettings.docsenseCheatModeEnabled === true);
        customInstructions.value = settings.sidekickCustomInstructions || '';
        popupAutoModeToggle?.setAttribute('aria-pressed', String(settings.sidekickAutoMode === true));
        enabledAutoModels = Array.isArray(settings.sidekickAutoModels)
            ? settings.sidekickAutoModels
            : getDefaultAutoModels();
        renderAutoModelsChecklist();
        if (customInstructionsBadge) {
            customInstructionsBadge.hidden = !customInstructions.value.trim();
        }
        searchProviderSelect.value = searchProviders[settings.searchProvider] ? settings.searchProvider : 'tavily';
        searchApiKeyInput.value = settings.searchApiKey || '';
        updateSearchKeyButton();
        Object.keys(providers).forEach((provider) => {
            providerDrafts[provider] = {
                apiKey: settings[getProviderSettingKey(provider, 'ApiKey')] || '',
                model: settings[getProviderSettingKey(provider, 'Model')] ||
                    (provider === 'gemini' ? settings.geminiModel : '') ||
                    providers[provider].defaultModel
            };
        });
        const params = new URLSearchParams(window.location.search);
        const requestedProvider = params.get('provider');
        const initialProvider = (requestedProvider && Object.prototype.hasOwnProperty.call(providers, requestedProvider))
            ? requestedProvider
            : (Object.prototype.hasOwnProperty.call(providers, settings.aiProvider) ? settings.aiProvider : 'gemini');
        selectProvider(initialProvider);
        if (params.get('view') === 'settings') {
            showView('settings');
        }
        if (params.get('expand') === 'websearch') {
            webSearchAccordion?.classList.add('open');
            if (webSearchAccordionBody) webSearchAccordionBody.hidden = false;
            webSearchAccordionToggle?.setAttribute('aria-expanded', 'true');
            setTimeout(() => {
                webSearchAccordion?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                searchApiKeyInput?.focus();
            }, 50);
        }
        if (params.get('expand') === 'automodels') {
            autoModelsAccordion?.classList.add('open');
            if (autoModelsAccordionBody) autoModelsAccordionBody.hidden = false;
            autoModelsAccordionToggle?.setAttribute('aria-expanded', 'true');
            setTimeout(() => {
                autoModelsAccordion?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }, 50);
        }

    } catch (error) {
        showStatus(`Could not load Sidekick settings: ${error.message}`, true);
    }
}

chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'session') {
        if (changes.docsenseCheatModeEnabled) {
            setCheatModeButton(changes.docsenseCheatModeEnabled.newValue === true);
        }
        if (changes.sidekickPausedHosts) {
            pausedHosts = Array.isArray(changes.sidekickPausedHosts.newValue)
                ? changes.sidekickPausedHosts.newValue
                : [];
            renderSiteAccessUI();
        }
        return;
    }

    if (areaName !== 'local') return;

    if (changes.sidekickSelectionModeEnabled) {
        setSelectionButton(changes.sidekickSelectionModeEnabled.newValue === true);
    }
    if (changes.sidekickBlockedHosts) {
        blockedHosts = Array.isArray(changes.sidekickBlockedHosts.newValue)
            ? changes.sidekickBlockedHosts.newValue
            : [];
        renderSiteAccessUI();
    }
});

initializePopup();
