importScripts('./ai.js');

chrome.storage.session.setAccessLevel(
    { accessLevel: 'TRUSTED_AND_UNTRUSTED_CONTEXTS' },
    () => {
        if (chrome.runtime.lastError) {
            console.error(
                '[Sidekick] Could not enable content-script access to session settings:',
                chrome.runtime.lastError.message
            );
        }
    }
);

chrome.tabs.onActivated.addListener(() => {
    chrome.storage.session.set(
        { docsenseCheatModeEnabled: false },
        () => {
            if (chrome.runtime.lastError) {
                console.error(
                    '[Sidekick] Could not disable Cheat Mode after tab switch:',
                    chrome.runtime.lastError.message
                );
            }
        }
    );
});

chrome.sidePanel.setPanelBehavior({
    openPanelOnActionClick: false
}).catch((error) => {
    console.error('[Sidekick] Could not restore popup toolbar behavior:', error);
});

chrome.runtime.onConnect.addListener((port) => {
    if (port.name !== 'ASK_AI_STREAM') return;

    const controller = new AbortController();
    let requestStarted = false;

    port.onDisconnect.addListener(() => controller.abort());
    port.onMessage.addListener((message) => {
        if (requestStarted || message?.type !== 'ASK_AI_STREAM') return;
        requestStarted = true;

        const send = (response) => {
            if (controller.signal.aborted) return;
            try {
                port.postMessage(response);
            } catch (error) {
                if (!controller.signal.aborted) {
                    console.error('Could not send AI stream response:', error);
                }
            }
        };

        if (typeof message.prompt !== 'string' || !message.prompt.trim()) {
            send({
                type: 'error',
                error: { message: 'A non-empty prompt is required.' }
            });
            return;
        }

        chrome.storage.local.get(
            [
                'aiProvider',
                'geminiApiKey',
                'geminiModel',
                'openaiApiKey',
                'openaiModel',
                'groqApiKey',
                'groqModel',
                'anthropicApiKey',
                'anthropicModel',
                'sidekickCustomInstructions'
            ],
            async (settings) => {
                if (controller.signal.aborted) return;
                if (chrome.runtime.lastError) {
                    send({
                        type: 'error',
                        error: { message: chrome.runtime.lastError.message }
                    });
                    return;
                }

                const provider = settings.aiProvider || 'gemini';
                if (!['gemini', 'openai', 'groq', 'anthropic'].includes(provider)) {
                    send({
                        type: 'error',
                        error: { message: `Unsupported AI provider: ${provider}` }
                    });
                    return;
                }

                const apiKey = settings[`${provider}ApiKey`];
                const model = settings[`${provider}Model`] ||
                    (provider === 'gemini' ? 'gemini-3.5-flash-lite' : '');

                if (!apiKey) {
                    send({
                        type: 'error',
                        error: {
                            message: `No ${provider} API key found. Add one in Sidekick Settings.`
                        }
                    });
                    return;
                }

                if (!model) {
                    send({
                        type: 'error',
                        error: {
                            message: `No ${provider} model is configured in Sidekick Settings.`
                        }
                    });
                    return;
                }

                const customInstructions =
                    typeof settings.sidekickCustomInstructions === 'string'
                        ? settings.sidekickCustomInstructions.trim().slice(0, 4000)
                        : '';
                const prompt = customInstructions
                    ? `${message.prompt}\n\nAdditional user response preferences:\n${customInstructions}`
                    : message.prompt;

                try {
                    const result = await streamAI(
                        prompt,
                        apiKey,
                        model,
                        provider,
                        (text) => send({ type: 'chunk', text }),
                        controller.signal
                    );

                    if (controller.signal.aborted) return;
                    if (result.error) {
                        send({ type: 'error', error: result.error });
                        return;
                    }

                    send({ type: 'complete' });
                } catch (error) {
                    if (controller.signal.aborted) return;
                    console.error(`Background ${provider} streaming request failed:`, error);
                    send({
                        type: 'error',
                        error: { message: error.message || `${provider} request failed.` }
                    });
                }
            }
        );
    });
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message?.type !== 'ASK_AI') {
        return false;
    }

    if (typeof message.prompt !== 'string' || !message.prompt.trim()) {
        sendResponse({ error: { message: 'A non-empty prompt is required.' } });
        return false;
    }

    chrome.storage.local.get(
        [
            'aiProvider',
            'geminiApiKey',
            'geminiModel',
            'openaiApiKey',
            'openaiModel',
            'groqApiKey',
            'groqModel',
            'anthropicApiKey',
            'anthropicModel',
            'sidekickCustomInstructions'
        ],
        async (settings) => {
            if (chrome.runtime.lastError) {
                sendResponse({
                    error: { message: chrome.runtime.lastError.message }
                });
                return;
            }

            const provider = settings.aiProvider || 'gemini';
            const apiKey = settings[`${provider}ApiKey`];
            const model = settings[`${provider}Model`] ||
                (provider === 'gemini' ? 'gemini-3.5-flash-lite' : '');

            if (!apiKey) {
                sendResponse({
                    error: {
                        message: `No ${provider} API key found. Add one in Sidekick Settings.`
                    }
                });
                return;
            }

            if (!model) {
                sendResponse({
                    error: { message: `No ${provider} model is configured in Sidekick Settings.` }
                });
                return;
            }

            const customInstructions =
                typeof settings.sidekickCustomInstructions === 'string'
                    ? settings.sidekickCustomInstructions.trim().slice(0, 4000)
                    : '';
            const prompt = customInstructions
                ? `${message.prompt}\n\nAdditional user response preferences:\n${customInstructions}`
                : message.prompt;

            try {
                const text = await askAI(
                    prompt,
                    apiKey,
                    model,
                    provider
                );
                if (!text) {
                    throw new Error(`${provider} returned an empty response.`);
                }
                sendResponse({ text });
            } catch (error) {
                console.error(`Background ${provider} request failed:`, error);
                sendResponse({
                    error: { message: error.message || `${provider} request failed.` }
                });
            }
        }
    );

    return true;
});
