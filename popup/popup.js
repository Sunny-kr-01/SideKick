const views = [...document.querySelectorAll('.view')];
const mainContent = document.getElementById('mainContent');
const selectToggle = document.getElementById('selectToggle');
const globalStatus = document.getElementById('globalStatus');
const apiKeyInput = document.getElementById('apiKeyInput');
const modelSelect = document.getElementById('modelSelect');
const customModelInput = document.getElementById('customModelInput');
const customModelField = document.getElementById('customModelField');
const customInstructions = document.getElementById('customInstructions');
const searchProviderSelect = document.getElementById('searchProviderSelect');
const searchApiKeyInput = document.getElementById('searchApiKeyInput');
const getSearchKeyButton = document.getElementById('getSearchKeyButton');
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
            ['gemini-3.5-flash-lite', 'Gemini 3.5 Flash-Lite', 'Free tier'],
            ['gemini-3.5-flash', 'Gemini 3.5 Flash', 'Free tier'],
            ['gemini-3.6-flash', 'Gemini 3.6 Flash', 'Free tier'],
            ['gemini-2.5-flash', 'Gemini 2.5 Flash', 'Free tier (legacy)'],
            ['gemini-2.5-pro', 'Gemini 2.5 Pro', 'Paid'],
            ['gemini-3.1-pro-preview', 'Gemini 3.1 Pro Preview', 'Paid']
        ]
    },
    openai: {
        name: 'OpenAI',
        apiKeyUrl: 'https://platform.openai.com/api-keys',
        defaultModel: 'gpt-4.1-mini',
        models: [
            ['gpt-6-luna', 'GPT-6 Luna', 'Low-cost (paid API)'],
            ['gpt-4.1-mini', 'GPT-4.1 mini', 'Low-cost (paid API)'],
            ['gpt-4.1-nano', 'GPT-4.1 nano', 'Low-cost (paid API)'],
            ['gpt-4o-mini', 'GPT-4o mini', 'Low-cost (paid API)'],
            ['gpt-6.2-sol', 'GPT-6.2 Sol', 'Flagship (paid)'],
            ['gpt-6.2-astra', 'GPT-6.2 Astra', 'Flagship (paid)'],
            ['gpt-6.1-terra', 'GPT-6.1 Terra', 'Flagship (paid)'],
            ['gpt-4.1', 'GPT-4.1', 'Flagship (paid)'],
            ['gpt-4o', 'GPT-4o', 'Flagship (paid)'],
            ['o4-mini', 'o4-mini', 'Flagship (paid)']
        ]
    },
    groq: {
        name: 'Groq',
        apiKeyUrl: 'https://console.groq.com/keys',
        defaultModel: 'openai/gpt-oss-120b',
        models: [
            ['openai/gpt-oss-120b', 'GPT OSS 120B', 'Free tier'],
            ['openai/gpt-oss-20b', 'GPT OSS 20B', 'Free tier'],
            ['llama-3.3-70b-versatile', 'Llama 3.3 70B', 'Paid / Enterprise'],
            ['llama-3.1-8b-instant', 'Llama 3.1 8B Instant', 'Paid / Enterprise'],
            ['qwen/qwen3-32b', 'Qwen3 32B', 'Paid / Deprecated']
        ]
    },
    anthropic: {
        name: 'Claude',
        apiKeyUrl: 'https://console.anthropic.com/settings/keys',
        defaultModel: 'claude-sonnet-4-5-20250929',
        models: [
            ['claude-haiku-4-5-20251001', 'Claude Haiku 4.5', 'Lower-cost (paid)'],
            ['claude-sonnet-4-5-20250929', 'Claude Sonnet 4.5', 'Flagship (paid)'],
            ['claude-opus-4-1-20250805', 'Claude Opus 4.1', 'Flagship (paid)']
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

function selectProvider(provider) {
    const config = providers[provider];
    if (!config) return;

    if (providerInitialized) {
        updateProviderDraft();
    }
    activeProvider = provider;
    providerInitialized = true;
    providerButtons.forEach((button) => {
        button.setAttribute('aria-pressed', String(button.dataset.provider === provider));
    });
    providerApiKeyLabel.textContent = `${config.name} API key`;
    providerModelLabel.textContent = `${config.name} model`;
    apiKeyInput.placeholder = `Enter ${config.name} API key`;
    customModelInput.placeholder = `Enter ${config.name} model name`;
    getApiKeyButton.textContent = `Get ${config.name} API key`;

    modelSelect.replaceChildren();
    const groups = new Map();
    config.models.forEach(([value, label, tier]) => {
        const groupName = tier || 'Models';
        if (!groups.has(groupName)) {
            const optgroup = document.createElement('optgroup');
            optgroup.label = groupName;
            groups.set(groupName, optgroup);
            modelSelect.appendChild(optgroup);
        }
        const option = document.createElement('option');
        option.value = value;
        option.textContent = label;
        groups.get(groupName).appendChild(option);
    });
    const customOption = document.createElement('option');
    customOption.value = 'custom';
    customOption.textContent = 'Custom model...';
    modelSelect.appendChild(customOption);

    const draft = providerDrafts[provider] || {};
    apiKeyInput.value = draft.apiKey || '';
    const model = draft.model || config.defaultModel;
    const hasModel = config.models.some(([value]) => value === model);
    modelSelect.value = hasModel ? model : 'custom';
    customModelInput.value = hasModel ? '' : model;
    customModelField.hidden = hasModel;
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
    getSearchKeyButton.textContent = `Get ${cfg.name} API key`;
}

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
                'searchApiKey'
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
        selectProvider(
            Object.prototype.hasOwnProperty.call(providers, settings.aiProvider)
                ? settings.aiProvider
                : 'gemini'
        );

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
