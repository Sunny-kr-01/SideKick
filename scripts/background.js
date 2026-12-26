importScripts('./ai.js');

function sendAIErrorResponse(sendResponse, errorMessage, provider) {
    sendResponse({
        error: {
            message: formatAIErrorMessage(errorMessage, provider)
        }
    });
}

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

const AUTO_MODEL_CATALOG = [
    // Free / economy models (enabled by default in Automatic mode)
    { provider: 'gemini', model: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite', tier: 'light', vision: true, largeCtx: true, defaultEnabled: true },
    { provider: 'gemini', model: 'gemini-3.5-flash', label: 'Gemini 3.5 Flash', tier: 'balanced', vision: true, largeCtx: true, defaultEnabled: true },
    { provider: 'gemini', model: 'gemini-3.6-flash', label: 'Gemini 3.6 Flash', tier: 'balanced', vision: true, largeCtx: true, defaultEnabled: true },
    { provider: 'groq', model: 'openai/gpt-oss-120b', label: 'GPT OSS 120B', tier: 'balanced', vision: false, largeCtx: false, defaultEnabled: true },
    { provider: 'groq', model: 'openai/gpt-oss-20b', label: 'GPT OSS 20B', tier: 'light', vision: false, largeCtx: false, defaultEnabled: true },
    { provider: 'groq', model: 'qwen/qwen3.8-27b', label: 'Qwen 3.8 27B', tier: 'light', vision: false, largeCtx: false, defaultEnabled: true },
    { provider: 'openai', model: 'gpt-6-luna', label: 'GPT-6 Luna', tier: 'light', vision: true, largeCtx: true, defaultEnabled: true },
    // Paid / flagship models (user opts in under Settings -> More options -> Automatic models)
    { provider: 'gemini', model: 'gemini-3.1-pro-preview', label: 'Gemini 3.1 Pro Preview', tier: 'heavy', vision: true, largeCtx: true, defaultEnabled: false },
    { provider: 'gemini', model: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro', tier: 'heavy', vision: true, largeCtx: true, defaultEnabled: false },
    { provider: 'openai', model: 'gpt-4.1-mini', label: 'GPT-4.1 mini', tier: 'balanced', vision: true, largeCtx: true, defaultEnabled: false },
    { provider: 'openai', model: 'gpt-4o-mini', label: 'GPT-4o mini', tier: 'light', vision: true, largeCtx: true, defaultEnabled: false },
    { provider: 'openai', model: 'gpt-6.2-sol', label: 'GPT-6.2 Sol', tier: 'heavy', vision: true, largeCtx: true, defaultEnabled: false },
    { provider: 'openai', model: 'gpt-6.2-astra', label: 'GPT-6.2 Astra', tier: 'heavy', vision: true, largeCtx: true, defaultEnabled: false },
    { provider: 'openai', model: 'gpt-4o', label: 'GPT-4o', tier: 'heavy', vision: true, largeCtx: true, defaultEnabled: false },
    { provider: 'anthropic', model: 'claude-haiku-4-5-20251001', label: 'Claude Haiku 4.5', tier: 'light', vision: true, largeCtx: true, defaultEnabled: false },
    { provider: 'anthropic', model: 'claude-sonnet-4-5-20250929', label: 'Claude Sonnet 4.5', tier: 'heavy', vision: true, largeCtx: true, defaultEnabled: false },
    { provider: 'anthropic', model: 'claude-opus-4-1-20250805', label: 'Claude Opus 4.1', tier: 'heavy', vision: true, largeCtx: true, defaultEnabled: false }
];

const autoModelCooldowns = new Map(); // key -> expiresAt timestamp (session memory only)

function markModelCooldown(provider, model, ms = 5 * 60 * 1000) {
    if (!provider || !model) return;
    autoModelCooldowns.set(`${provider}:${model}`, Date.now() + ms);
}

function isModelInCooldown(provider, model) {
    const key = `${provider}:${model}`;
    const until = autoModelCooldowns.get(key);
    if (!until) return false;
    if (Date.now() >= until) {
        autoModelCooldowns.delete(key);
        return false;
    }
    return true;
}

function getEnabledAutoModelSet(settings) {
    if (Array.isArray(settings?.sidekickAutoModels)) {
        return new Set(settings.sidekickAutoModels);
    }
    return new Set(
        AUTO_MODEL_CATALOG
            .filter(m => m.defaultEnabled)
            .map(m => `${m.provider}:${m.model}`)
    );
}

function classifyPromptComplexity(promptText = '') {
    const len = promptText.length;
    if (len > 18000) return 'heavy';
    // Check explicit user request complexity cues
    const reqIdx = promptText.lastIndexOf('[USER_REQUEST]');
    const userReq = (reqIdx !== -1 ? promptText.slice(reqIdx) : promptText).toLowerCase();
    if (/\b(?:debug|refactor|architecture|prove|derive|step[- ]by[- ]step|algorithm|complex|deep\s+dive|compare\s+in\s+detail|full\s+code|implement|write\s+a\s+complete|math|integral|laplace|differential)\b/.test(userReq)) {
        return 'heavy';
    }
    if (len < 6000 && userReq.length < 180) {
        return 'light';
    }
    return 'balanced';
}

function buildAutoCandidateChain(settings, { hasImage = false, promptLength = 0, promptText = '' } = {}) {
    const isLarge = promptLength > 18000;
    const complexity = classifyPromptComplexity(promptText || 'x'.repeat(Math.min(promptLength, 20000)));
    const enabledSet = getEnabledAutoModelSet(settings);

    const tierOrder = complexity === 'heavy'
        ? { heavy: 0, balanced: 1, light: 2 }
        : complexity === 'light'
            ? { light: 0, balanced: 1, heavy: 2 }
            : { balanced: 0, light: 1, heavy: 2 };

    const eligible = AUTO_MODEL_CATALOG.filter((m) => {
        const key = settings[`${m.provider}ApiKey`];
        if (!key || !String(key).trim()) return false;
        if (!enabledSet.has(`${m.provider}:${m.model}`)) return false;
        if (hasImage && !m.vision) return false;
        if (isLarge && !m.largeCtx) return false;
        return true;
    });

    // Prefer non-cooled-down models, sorted by task-complexity tier.
    const sorted = [...eligible].sort((a, b) => {
        const aCool = isModelInCooldown(a.provider, a.model) ? 1 : 0;
        const bCool = isModelInCooldown(b.provider, b.model) ? 1 : 0;
        if (aCool !== bCool) return aCool - bCool;
        return (tierOrder[a.tier] ?? 2) - (tierOrder[b.tier] ?? 2);
    });

    // Safety net: if user unchecked everything for a vision/large task, fall back to any keyed vision/largeCtx model.
    if (!sorted.length) {
        for (const m of AUTO_MODEL_CATALOG) {
            const key = settings[`${m.provider}ApiKey`];
            if (!key || !String(key).trim()) continue;
            if (hasImage && !m.vision) continue;
            if (isLarge && !m.largeCtx) continue;
            sorted.push(m);
        }
    }

    return sorted.slice(0, 5).map((m) => ({
        provider: m.provider,
        model: m.model,
        apiKey: String(settings[`${m.provider}ApiKey`]).trim(),
        label: m.label
    }));
}

function shouldAutoFallbackError(errorMessage) {
    const msg = String(errorMessage || '').toLowerCase();
    return /rate limit|too many requests|too large|exceeding|does not exist|not found|unavailable|overloaded|busy|quota|billing|vision|image|cannot read|empty response|503|429|413|404/.test(msg);
}

chrome.runtime.onConnect.addListener((port) => {
    if (port.name !== 'ASK_AI_STREAM') return;

    const controller = new AbortController();
    let requestStarted = false;
    let selectedProvider = '';

    port.onDisconnect.addListener(() => controller.abort());
    port.onMessage.addListener((message) => {
        if (requestStarted || message?.type !== 'ASK_AI_STREAM') return;
        requestStarted = true;

        const send = (response) => {
            if (controller.signal.aborted) return;
            if (response?.type === 'error') {
                response = {
                    ...response,
                    error: {
                        ...response.error,
                        message: formatAIErrorMessage(
                            response.error?.message,
                            selectedProvider
                        )
                    }
                };
            }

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
                selectedProvider = provider;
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
                    ? `${message.prompt}\n\n[USER_PREFERENCES]\nApply these personal preferences only where they do not override factual accuracy, safety, or the active task format:\n${customInstructions}`
                    : message.prompt;
                const imageDataUrl = typeof message.imageDataUrl === 'string' ? message.imageDataUrl : null;

                if (message.autoMode === true) {
                    const candidates = buildAutoCandidateChain(settings, {
                        hasImage: Boolean(imageDataUrl),
                        promptLength: prompt.length,
                        promptText: prompt
                    });
                    if (!candidates.length) {
                        send({
                            type: 'error',
                            error: { message: 'No API keys configured. Add at least one provider API key in Sidekick Settings.' }
                        });
                        return;
                    }

                    let lastError = null;
                    for (let i = 0; i < candidates.length; i += 1) {
                        if (controller.signal.aborted) return;
                        const candidate = candidates[i];
                        if (i > 0) {
                            send({ type: 'status', text: `Switching to ${candidate.label}...` });
                        }
                        let emittedAny = false;
                        try {
                            const result = await streamAI(
                                prompt,
                                candidate.apiKey,
                                candidate.model,
                                candidate.provider,
                                (text) => {
                                    emittedAny = true;
                                    send({ type: 'chunk', text });
                                },
                                controller.signal,
                                0,
                                imageDataUrl
                            );
                            if (controller.signal.aborted) return;
                            if (!result.error) {
                                send({ type: 'complete', provider: candidate.provider, model: candidate.model });
                                return;
                            }
                            lastError = result.error;
                            // Silent session cooldown so Automatic skips rate-limited/dead models next turn.
                            if (/rate limit|quota|billing|429|404|does not exist/i.test(result.error.message || '')) {
                                markModelCooldown(candidate.provider, candidate.model, 5 * 60 * 1000);
                            }
                            if (emittedAny || !shouldAutoFallbackError(result.error.message)) {
                                break;
                            }
                        } catch (error) {
                            if (controller.signal.aborted) return;
                            lastError = { message: error.message || `${candidate.provider} request failed.` };
                            if (emittedAny || !shouldAutoFallbackError(lastError.message)) {
                                break;
                            }
                        }
                    }

                    send({
                        type: 'error',
                        error: lastError || { message: 'All configured models failed. Check your API keys and limits.' }
                    });
                    return;
                }

                try {
                    const result = await streamAI(
                        prompt,
                        apiKey,
                        model,
                        provider,
                        (text) => send({ type: 'chunk', text }),
                        controller.signal,
                        0,
                        imageDataUrl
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

function isYouTubeHost(hostname) {
    const host = String(hostname || '').toLowerCase();
    return host === 'youtube.com' ||
        host.endsWith('.youtube.com') ||
        host === 'youtu.be';
}

function extractYouTubeVideoId(urlString) {
    try {
        const url = new URL(urlString);
        const host = url.hostname.toLowerCase();
        if (!isYouTubeHost(host)) return '';
        if (host === 'youtu.be') {
            return url.pathname.split('/').filter(Boolean)[0] || '';
        }
        return url.searchParams.get('v') ||
            /^\/(?:shorts|live|embed|v)\/([^/?#]+)/.exec(url.pathname)?.[1] ||
            '';
    } catch {
        return '';
    }
}

const YOUTUBE_CACHE_PREFIX = 'ytTranscript:';
const YOUTUBE_CACHE_MAX_ENTRIES = 25;
const YOUTUBE_NEGATIVE_CACHE_TTL_MS = 60 * 1000;
const YOUTUBE_POSITIVE_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const inFlightTranscriptRequests = new Map();

function readCachedYouTubeTranscript(videoId) {
    if (!videoId) return Promise.resolve(null);
    const key = `${YOUTUBE_CACHE_PREFIX}${videoId}`;
    return new Promise(resolve => {
        chrome.storage.session.get([key], result => {
            if (chrome.runtime.lastError) {
                resolve(null);
                return;
            }
            const entry = result?.[key];
            if (!entry || entry.videoId !== videoId) {
                resolve(null);
                return;
            }
            const ttl = entry.unavailable
                ? YOUTUBE_NEGATIVE_CACHE_TTL_MS
                : YOUTUBE_POSITIVE_CACHE_TTL_MS;
            if (Date.now() - (entry.fetchedAt || 0) > ttl) {
                resolve(null);
                return;
            }
            resolve(entry);
        });
    });
}

function writeCachedYouTubeTranscript(videoId, entry) {
    if (!videoId || !entry) return Promise.resolve();
    const key = `${YOUTUBE_CACHE_PREFIX}${videoId}`;
    return new Promise(resolve => {
        chrome.storage.session.get(null, allItems => {
            const payload = { [key]: { ...entry, videoId, fetchedAt: Date.now() } };
            const keysToRemove = [];
            if (!chrome.runtime.lastError && allItems) {
                const ytEntries = Object.entries(allItems)
                    .filter(([k]) => k.startsWith(YOUTUBE_CACHE_PREFIX) && k !== key)
                    .sort((a, b) => (a[1]?.fetchedAt || 0) - (b[1]?.fetchedAt || 0));
                const overflow = ytEntries.length - (YOUTUBE_CACHE_MAX_ENTRIES - 1);
                for (let i = 0; i < overflow; i += 1) {
                    keysToRemove.push(ytEntries[i][0]);
                }
            }
            chrome.storage.session.set(payload, () => {
                if (keysToRemove.length) {
                    chrome.storage.session.remove(keysToRemove, () => resolve());
                } else {
                    resolve();
                }
            });
        });
    });
}

function formatCaptionTimestamp(milliseconds) {
    const totalSeconds = Number.isFinite(milliseconds)
        ? Math.max(0, Math.floor(milliseconds / 1000))
        : 0;
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    return hours
        ? `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
        : `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function decodeNumericCaptionEntity(value, radix) {
    const codePoint = parseInt(value, radix);
    return Number.isInteger(codePoint) && codePoint >= 0 && codePoint <= 0x10ffff
        ? String.fromCodePoint(codePoint)
        : '';
}

function decodeCaptionText(value) {
    return String(value || '')
        .replace(/<[^>]*>/g, '')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&#(\d+);/g, (_match, code) => decodeNumericCaptionEntity(code, 10))
        .replace(/&#x([0-9a-f]+);/gi, (_match, code) => decodeNumericCaptionEntity(code, 16))
        .replace(/\s+/g, ' ')
        .trim();
}

function parseJson3CaptionTrack(payload) {
    const segments = [];
    let characterCount = 0;

    for (const event of payload?.events || []) {
        const eventStart = Number(event.tStartMs) || 0;
        const text = (event.segs || [])
            .map(seg => String(seg.utf8 || ''))
            .join('')
            .replace(/\s+/g, ' ')
            .trim();
        if (!text) continue;

        const remaining = 30000 - characterCount;
        if (remaining <= 0) return segments;

        const clippedText = text.slice(0, remaining);
        segments.push({
            timestamp: formatCaptionTimestamp(eventStart),
            text: clippedText
        });
        characterCount += clippedText.length;

        if (segments.length >= 1500) return segments;
    }

    return segments;
}

function parseXmlCaptionTrack(source) {
    const segments = [];
    const textTag = /<text\b([^>]*)>([\s\S]*?)<\/text>/gi;
    let characterCount = 0;
    let match;

    while ((match = textTag.exec(source))) {
        const start = /\bstart="([^"]+)"/.exec(match[1]);
        const text = decodeCaptionText(match[2]);
        if (!text) continue;

        const remaining = 30000 - characterCount;
        if (remaining <= 0) break;

        const clippedText = text.slice(0, remaining);
        const milliseconds = start ? Number(start[1]) * 1000 : 0;
        segments.push({
            timestamp: formatCaptionTimestamp(milliseconds),
            text: clippedText
        });
        characterCount += clippedText.length;

        if (segments.length >= 1500) break;
    }

    if (segments.length) return segments;

    const paragraphTag = /<p\b([^>]*)>([\s\S]*?)<\/p>/gi;
    while ((match = paragraphTag.exec(source))) {
        const text = decodeCaptionText(match[2]);
        if (!text) continue;

        const timing = /\b(?:t|start|begin)="([^"]+)"/.exec(match[1]);
        const rawTime = timing ? timing[1] : '0';
        const milliseconds = /\bstart=|\bbegin=/.test(match[1])
            ? parseTtmlTimestamp(rawTime) * 1000
            : Number(rawTime) || 0;
        const remaining = 30000 - characterCount;
        if (remaining <= 0) break;

        const clippedText = text.slice(0, remaining);
        segments.push({
            timestamp: formatCaptionTimestamp(milliseconds),
            text: clippedText
        });
        characterCount += clippedText.length;

        if (segments.length >= 1500) break;
    }

    return segments;
}

function parseVttCaptionTrack(source) {
    const segments = [];
    const cuePattern = /(?:^|\n)(\d{2}:\d{2}:\d{2}\.\d{3})\s*-->\s*\d{2}:\d{2}:\d{2}\.\d{3}[^\n]*\n([\s\S]*?)(?=\n{2}|$)/g;
    let characterCount = 0;
    let match;

    while ((match = cuePattern.exec(source))) {
        const text = decodeCaptionText(match[2])
            .replace(/\r?\n/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
        if (!text) continue;

        const remaining = 30000 - characterCount;
        if (remaining <= 0) break;

        const clippedText = text.slice(0, remaining);
        segments.push({
            timestamp: formatCaptionTimestamp(parseVttTimestamp(match[1]) * 1000),
            text: clippedText
        });
        characterCount += clippedText.length;
        if (segments.length >= 1500) break;
    }

    return segments;
}

function parseVttTimestamp(timestamp) {
    const parts = timestamp.split(':');
    if (parts.length !== 3) return 0;
    return (Number(parts[0]) * 3600) +
        (Number(parts[1]) * 60) +
        Number(parts[2].replace(',', '.'));
}

function parseTtmlCaptionTrack(source) {
    const segments = [];
    const paragraphPattern = /<p\b([^>]*)>([\s\S]*?)<\/p>/gi;
    let characterCount = 0;
    let match;

    while ((match = paragraphPattern.exec(source))) {
        const text = decodeCaptionText(match[2].replace(/<br[^>]*>/gi, ' '))
            .replace(/\s+/g, ' ')
            .trim();
        if (!text) continue;

        const begin = /\bbegin="([^"]+)"/.exec(match[1]);
        const timestampSeconds = begin
            ? parseTtmlTimestamp(begin[1])
            : 0;
        const remaining = 30000 - characterCount;
        if (remaining <= 0) break;

        const clippedText = text.slice(0, remaining);
        segments.push({
            timestamp: formatCaptionTimestamp(timestampSeconds * 1000),
            text: clippedText
        });
        characterCount += clippedText.length;
        if (segments.length >= 1500) break;
    }

    return segments;
}

function parseTtmlTimestamp(timestamp) {
    if (timestamp.endsWith('s')) {
        return Number(timestamp.slice(0, -1)) || 0;
    }
    const parts = timestamp.split(':');
    if (parts.length !== 3) return 0;
    return (Number(parts[0]) * 3600) +
        (Number(parts[1]) * 60) +
        Number(parts[2].replace(',', '.'));
}

function looksLikeHtml(body) {
    return /^\s*(?:<!doctype html\b|<html\b|<head\b|<body\b)/i.test(body || '');
}

function parseYouTubeCaptionBody(body, format) {
    if (!body || !body.trim() || looksLikeHtml(body)) return [];
    let segments = [];
    if (format === 'json3' || format === 'original' || body.trimStart().startsWith('{')) {
        try {
            segments = parseJson3CaptionTrack(JSON.parse(body));
        } catch {}
    }
    if (!segments.length && /-->/.test(body)) segments = parseVttCaptionTrack(body);
    if (!segments.length && format === 'ttml') segments = parseTtmlCaptionTrack(body);
    if (!segments.length && /<(?:text|p)\b/i.test(body)) segments = parseXmlCaptionTrack(body);
    return segments;
}

function parseInnerTubeTranscriptResponse(payload) {
    if (!payload || typeof payload !== 'object') return [];
    const collected = [];
    const visited = new WeakSet();

    function extractTextFromNode(node) {
        if (!node) return '';
        if (typeof node === 'string') return node;
        if (typeof node.simpleText === 'string') return node.simpleText;
        if (typeof node.content === 'string') return node.content;
        if (Array.isArray(node.runs)) {
            return node.runs.map(run => run?.text || '').join('');
        }
        return '';
    }

    function walk(node, depth = 0) {
        if (!node || typeof node !== 'object' || depth > 24 || visited.has(node)) return;
        visited.add(node);

        if (node.transcriptSegmentRenderer) {
            const seg = node.transcriptSegmentRenderer;
            const text = extractTextFromNode(seg.snippet).replace(/\s+/g, ' ').trim();
            if (text) {
                const startMs = parseInt(seg.startMs, 10);
                const timestamp = Number.isFinite(startMs)
                    ? formatCaptionTimestamp(startMs)
                    : extractTextFromNode(seg.startTimeText).trim();
                collected.push({ timestamp, text });
            }
            return;
        }

        if (node.transcriptSegmentViewModel) {
            const vm = node.transcriptSegmentViewModel;
            const text = (
                extractTextFromNode(vm.primaryText) ||
                extractTextFromNode(vm.snippet) ||
                extractTextFromNode(vm.text)
            ).replace(/\s+/g, ' ').trim();
            if (text) {
                const startMs = parseInt(vm.startMs, 10);
                const timestamp = Number.isFinite(startMs)
                    ? formatCaptionTimestamp(startMs)
                    : (extractTextFromNode(vm.startTimeText) ||
                        extractTextFromNode(vm.timestamp) || '').trim();
                collected.push({ timestamp, text });
            }
            return;
        }

        if (Array.isArray(node)) {
            for (const item of node) walk(item, depth + 1);
            return;
        }

        for (const key of Object.keys(node)) {
            walk(node[key], depth + 1);
        }
    }

    walk(payload);

    const bounded = [];
    let characterCount = 0;
    for (const seg of collected) {
        const remaining = 30000 - characterCount;
        if (remaining <= 0) break;
        const text = seg.text.slice(0, remaining);
        bounded.push({ timestamp: seg.timestamp || '', text });
        characterCount += text.length;
        if (bounded.length >= 1500) break;
    }
    return bounded;
}

function encodeTranscriptParams(videoId, lang = '', kind = '') {
    const encoder = new TextEncoder();
    const field = (num, value) => {
        const bytes = encoder.encode(value);
        return Uint8Array.from([(num << 3) | 2, bytes.length, ...bytes]);
    };
    const innerParts = [];
    if (kind) innerParts.push(field(1, kind));
    if (lang) innerParts.push(field(2, lang));
    const innerBytes = innerParts.flatMap(part => [...part]);
    const outerParts = [...field(1, videoId)];
    if (innerBytes.length) {
        const innerEncoded = new Uint8Array(innerBytes);
        let binary = '';
        for (const byte of innerEncoded) binary += String.fromCharCode(byte);
        outerParts.push(...field(2, btoa(binary)));
    }
    const outer = new Uint8Array(outerParts);
    let binary = '';
    for (const byte of outer) binary += String.fromCharCode(byte);
    return btoa(binary);
}

function scoreAndFilterCaptionTracks(tracks, videoId, preferredLanguage = 'en') {
    if (!Array.isArray(tracks)) return [];
    const pref = String(preferredLanguage || 'en').split('-')[0].toLowerCase();

    return tracks
        .map(track => ({
            url: track.url || track.baseUrl || '',
            baseUrl: track.baseUrl || track.url || '',
            languageCode: track.languageCode || '',
            language: track.language ||
                track.name?.simpleText ||
                track.name?.runs?.map(run => run.text || '').join('') || '',
            isAutomatic: Boolean(track.isAutomatic || track.kind === 'asr'),
            isTranslatable: Boolean(track.isTranslatable),
            kind: track.kind || ''
        }))
        .filter(track => {
            try {
                const trackUrl = new URL(track.url);
                return trackUrl.protocol === 'https:' &&
                    isYouTubeHost(trackUrl.hostname) &&
                    trackUrl.pathname === '/api/timedtext' &&
                    (!videoId || !trackUrl.searchParams.get('v') ||
                        trackUrl.searchParams.get('v') === videoId);
            } catch {
                return false;
            }
        })
        .sort((left, right) => {
            const score = track => {
                const code = (track.languageCode || '').toLowerCase();
                let s = 0;
                if (pref && code.startsWith(pref)) s += 4;
                else if (code.startsWith('en')) s += 2;
                if (!track.isAutomatic) s += 1;
                return s;
            };
            return score(right) - score(left);
        });
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 4500) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(url, { ...options, signal: controller.signal });
    } finally {
        clearTimeout(timeout);
    }
}

async function inspectYouTubePageContext(tabId, videoId) {
    const results = await chrome.scripting.executeScript({
        target: { tabId },
        world: 'MAIN',
        func: (targetVideoId) => {
            const safeGet = fn => {
                try { return fn(); } catch { return null; }
            };

            const apiKey = safeGet(() => window.ytcfg?.get?.('INNERTUBE_API_KEY')) || '';
            const rawContext = safeGet(() => window.ytcfg?.get?.('INNERTUBE_CONTEXT')) || null;
            const clientContext = rawContext?.client ? {
                clientName: rawContext.client.clientName || 'WEB',
                clientVersion: rawContext.client.clientVersion || '2.20250101.00.00',
                hl: rawContext.client.hl || document.documentElement.lang || 'en',
                gl: rawContext.client.gl || 'US',
                ...(rawContext.client.visitorData
                    ? { visitorData: rawContext.client.visitorData }
                    : {})
            } : {
                clientName: 'WEB',
                clientVersion: '2.20250101.00.00',
                hl: (document.documentElement.lang || 'en').split('-')[0],
                gl: 'US'
            };

            const player = document.querySelector('#movie_player');
            const candidates = [];
            const livePlayerResponse = safeGet(() => player?.getPlayerResponse?.());
            if (livePlayerResponse) candidates.push(livePlayerResponse);
            if (player?.playerResponse) candidates.push(player.playerResponse);
            if (window.ytInitialPlayerResponse) candidates.push(window.ytInitialPlayerResponse);
            const rawPlayerStr = window.ytplayer?.config?.args?.player_response ||
                safeGet(() => window.ytcfg?.get?.('PLAYER_CONFIG')?.args?.player_response);
            if (typeof rawPlayerStr === 'string') {
                const parsed = safeGet(() => JSON.parse(rawPlayerStr));
                if (parsed) candidates.push(parsed);
            }

            // CRITICAL: Match videoId so SPA navigation never reuses a previous video's tracks.
            const matchedResponse = candidates.find(resp => {
                const respId = resp?.videoDetails?.videoId || '';
                return (!targetVideoId || !respId || respId === targetVideoId) &&
                    resp?.captions?.playerCaptionsTracklistRenderer?.captionTracks?.length;
            }) || candidates.find(resp => {
                const respId = resp?.videoDetails?.videoId || '';
                return targetVideoId && respId === targetVideoId;
            });

            const rawTracks = matchedResponse?.captions
                ?.playerCaptionsTracklistRenderer?.captionTracks || [];
            const tracks = rawTracks.map(track => ({
                url: track.baseUrl || '',
                baseUrl: track.baseUrl || '',
                languageCode: track.languageCode || '',
                language: track.name?.simpleText ||
                    track.name?.runs?.map(run => run.text || '').join('') || '',
                isAutomatic: track.kind === 'asr',
                isTranslatable: Boolean(track.isTranslatable),
                kind: track.kind || ''
            }));
            const title = matchedResponse?.videoDetails?.title || document.title || '';

            const findTranscriptParams = (obj) => {
                const seen = new WeakSet();
                const stack = [obj];
                let steps = 0;
                while (stack.length && steps < 4000) {
                    steps += 1;
                    const curr = stack.pop();
                    if (!curr || typeof curr !== 'object' || seen.has(curr)) continue;
                    seen.add(curr);
                    if (curr.getTranscriptEndpoint?.params) {
                        return String(curr.getTranscriptEndpoint.params);
                    }
                    if (Array.isArray(curr)) {
                        for (let i = 0; i < curr.length; i += 1) stack.push(curr[i]);
                    } else {
                        for (const key of Object.keys(curr)) {
                            if (key === 'playerResponse' || key === 'microformat') continue;
                            stack.push(curr[key]);
                        }
                    }
                }
                return '';
            };

            let transcriptParams = '';
            const initialData = window.ytInitialData;
            const initialVideoId =
                initialData?.currentVideoEndpoint?.watchEndpoint?.videoId ||
                initialData?.contents?.twoColumnWatchNextResults?.results?.results?.contents
                    ?.find(item => item?.videoPrimaryInfoRenderer)?.videoPrimaryInfoRenderer
                    ?.videoActions?.menuRenderer?.topLevelButtons?.[0]?.buttonRenderer?.navigationEndpoint
                    ?.watchEndpoint?.videoId || '';
            const initialMatches = !targetVideoId || !initialVideoId || initialVideoId === targetVideoId;
            if (initialData && initialMatches) {
                transcriptParams = findTranscriptParams(initialData);
            }

            if (!transcriptParams) {
                const watchFlexy = document.querySelector('ytd-watch-flexy');
                const liveData = watchFlexy?.data || watchFlexy?.__data?.data;
                if (liveData) {
                    const liveId = liveData?.currentVideoEndpoint?.watchEndpoint?.videoId || '';
                    if (!targetVideoId || !liveId || liveId === targetVideoId) {
                        transcriptParams = findTranscriptParams(liveData);
                    }
                }
            }

            // Capture any live timedtext resource URL already fetched by YouTube's own player (has real &pot=!).
            const resources = safeGet(() => performance.getEntriesByType('resource')) || [];
            let capturedTimedTextUrl = '';
            let capturedPot = '';
            for (let i = resources.length - 1; i >= 0; i -= 1) {
                const name = resources[i]?.name || '';
                if (!name.includes('/api/timedtext')) continue;
                try {
                    const u = new URL(name);
                    if (targetVideoId && u.searchParams.get('v') !== targetVideoId) continue;
                    const pot = u.searchParams.get('pot') || '';
                    if (pot && !capturedPot) {
                        capturedPot = pot;
                        capturedTimedTextUrl = name;
                        break;
                    }
                    if (!capturedTimedTextUrl) capturedTimedTextUrl = name;
                } catch {}
            }

            return {
                apiKey,
                clientContext,
                title,
                tracks,
                hasCaptionTracks: tracks.length > 0,
                transcriptParams,
                capturedTimedTextUrl,
                capturedPot,
                preferredLanguage: (document.documentElement.lang || clientContext.hl || 'en')
                    .split('-')[0]
                    .toLowerCase()
            };
        },
        args: [videoId]
    });

    return results[0]?.result || null;
}

async function fetchInnerTubeTranscriptInPage(tabId, { apiKey, clientContext, videoId, transcriptParams, fallbackParams }) {
    const results = await chrome.scripting.executeScript({
        target: { tabId },
        world: 'MAIN',
        func: async ({ apiKey, clientContext, videoId, transcriptParams, fallbackParams }) => {
            const doPost = async (path, body, timeoutMs = 4500) => {
                const controller = new AbortController();
                const timer = setTimeout(() => controller.abort(), timeoutMs);
                try {
                    const qs = apiKey ? `?key=${encodeURIComponent(apiKey)}&prettyPrint=false` : '?prettyPrint=false';
                    const res = await fetch(`https://www.youtube.com${path}${qs}`, {
                        method: 'POST',
                        credentials: 'include',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(body),
                        signal: controller.signal
                    });
                    if (!res.ok) return { ok: false, status: res.status, data: null };
                    return { ok: true, status: res.status, data: await res.json() };
                } catch (err) {
                    return { ok: false, status: 0, error: err?.message || 'fetch failed', data: null };
                } finally {
                    clearTimeout(timer);
                }
            };

            const findParams = (obj) => {
                const seen = new WeakSet();
                const stack = [obj];
                let steps = 0;
                while (stack.length && steps < 4000) {
                    steps += 1;
                    const curr = stack.pop();
                    if (!curr || typeof curr !== 'object' || seen.has(curr)) continue;
                    seen.add(curr);
                    if (curr.getTranscriptEndpoint?.params) {
                        return String(curr.getTranscriptEndpoint.params);
                    }
                    if (Array.isArray(curr)) {
                        for (let i = 0; i < curr.length; i += 1) stack.push(curr[i]);
                    } else {
                        for (const key of Object.keys(curr)) stack.push(curr[key]);
                    }
                }
                return '';
            };

            const context = { client: clientContext };
            const tried = [];
            let params = transcriptParams || '';

            // After SPA navigation, ytInitialData is often stale; fetch fresh /next for exact params.
            if (!params && videoId) {
                const nextRes = await doPost('/youtubei/v1/next', { context, videoId }, 3500);
                if (nextRes.ok && nextRes.data) {
                    params = findParams(nextRes.data);
                } else {
                    tried.push(`next:${nextRes.status || nextRes.error}`);
                }
            }

            const candidates = [];
            if (params) candidates.push({ source: 'engagement-params', params });
            if (fallbackParams && fallbackParams !== params) {
                candidates.push({ source: 'generated-params', params: fallbackParams });
            }

            for (const candidate of candidates) {
                const res = await doPost('/youtubei/v1/get_transcript', {
                    context,
                    params: candidate.params
                }, 4500);
                if (res.ok && res.data) {
                    const serialized = JSON.stringify(res.data);
                    if (serialized.includes('transcriptSegment')) {
                        return { ok: true, source: candidate.source, data: res.data, diagnostics: tried };
                    }
                    tried.push(`${candidate.source}:no-segments`);
                } else {
                    tried.push(`${candidate.source}:${res.status || res.error}`);
                }
            }

            return { ok: false, data: null, diagnostics: tried };
        },
        args: [{ apiKey, clientContext, videoId, transcriptParams, fallbackParams }]
    });

    return results[0]?.result || { ok: false, data: null, diagnostics: ['no result'] };
}

async function fetchTimedTextInPage(tabId, trackUrl) {
    const results = await chrome.scripting.executeScript({
        target: { tabId },
        world: 'MAIN',
        func: async url => {
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 4500);
            try {
                const response = await fetch(url, {
                    credentials: 'include',
                    cache: 'no-store',
                    signal: controller.signal
                });
                const body = await response.text();
                return {
                    ok: response.ok,
                    status: response.status,
                    contentType: response.headers.get('content-type') || 'unknown',
                    body: body.length <= 2000000 ? body : '',
                    tooLarge: body.length > 2000000
                };
            } catch (error) {
                return {
                    ok: false,
                    status: 0,
                    contentType: 'error',
                    body: '',
                    error: error?.name === 'AbortError' ? 'timed out' : (error?.message || 'fetch failed')
                };
            } finally {
                clearTimeout(timeout);
            }
        },
        args: [trackUrl]
    });

    return results[0]?.result || null;
}

async function fetchAndroidPlayerTranscript(videoId, apiKey, preferredLanguage) {
    if (!videoId) return { segments: [], error: 'missing videoId' };
    const endpoint = apiKey
        ? `https://www.youtube.com/youtubei/v1/player?key=${encodeURIComponent(apiKey)}&prettyPrint=false`
        : 'https://www.youtube.com/youtubei/v1/player?prettyPrint=false';

    try {
        const res = await fetchWithTimeout(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                context: {
                    client: {
                        clientName: 'ANDROID',
                        clientVersion: '20.10.38',
                        androidSdkVersion: 30,
                        hl: preferredLanguage || 'en',
                        gl: 'US'
                    }
                },
                videoId
            })
        }, 4500);

        if (!res.ok) {
            return { segments: [], error: `android-player HTTP ${res.status}` };
        }

        const data = await res.json();
        const rawTracks = data?.captions?.playerCaptionsTracklistRenderer?.captionTracks || [];
        const tracks = scoreAndFilterCaptionTracks(rawTracks, videoId, preferredLanguage);
        if (!tracks.length) {
            return { segments: [], error: 'android-player: no caption tracks' };
        }

        const topTracks = tracks.slice(0, 2);
        const errors = [];
        for (const track of topTracks) {
            try {
                const trackUrl = new URL(track.url);
                const trackRes = await fetchWithTimeout(trackUrl.href, { cache: 'no-store' }, 4500);
                if (!trackRes.ok) {
                    errors.push(`android-timedtext HTTP ${trackRes.status}`);
                    continue;
                }
                const body = await trackRes.text();
                if (!body.trim() || looksLikeHtml(body)) {
                    errors.push(`android-timedtext empty/html`);
                    continue;
                }
                const fmt = trackUrl.searchParams.get('fmt') || 'original';
                const segments = parseYouTubeCaptionBody(body, fmt);
                if (segments.length) {
                    return {
                        segments,
                        language: track.language,
                        languageCode: track.languageCode,
                        isAutomatic: track.isAutomatic,
                        title: data?.videoDetails?.title || '',
                        source: 'innertube-android-player'
                    };
                }
                errors.push('android-timedtext: no cues');
            } catch (err) {
                errors.push(`android-timedtext: ${err?.message || 'failed'}`);
            }
        }
        return { segments: [], error: errors.join('; ') || 'android-player: empty' };
    } catch (err) {
        return {
            segments: [],
            error: `android-player: ${err?.name === 'AbortError' ? 'timed out' : (err?.message || 'failed')}`
        };
    }
}

// Last-resort (explicit user ask only): briefly activate captions on YouTube's player
// so BotGuard signs a real &pot= timedtext URL, capture it from PerformanceResourceTiming,
// and immediately restore the user's previous caption state.
async function triggerAndCapturePotTimedTextUrl(tabId, videoId, preferredLanguage, fallbackLanguageCode = '') {
    const results = await chrome.scripting.executeScript({
        target: { tabId },
        world: 'MAIN',
        func: async ({ targetVideoId, prefLang, fallbackLang }) => {
            const player = document.querySelector('#movie_player');
            if (!player || typeof player.getOption !== 'function' || typeof player.setOption !== 'function') {
                return { url: '', reason: 'no player api' };
            }

            const readExistingPotUrl = () => {
                const resources = performance.getEntriesByType('resource') || [];
                for (let i = resources.length - 1; i >= 0; i -= 1) {
                    const name = resources[i]?.name || '';
                    if (!name.includes('/api/timedtext')) continue;
                    try {
                        const u = new URL(name);
                        if (targetVideoId && u.searchParams.get('v') !== targetVideoId) continue;
                        if (u.searchParams.get('pot')) return name;
                    } catch {}
                }
                return '';
            };

            const existing = readExistingPotUrl();
            if (existing) return { url: existing, reason: 'already-present' };

            const readTrackList = () => {
                try {
                    const list = player.getOption('captions', 'tracklist');
                    return Array.isArray(list) ? list : [];
                } catch {
                    return [];
                }
            };

            const ccButton = document.querySelector('.ytp-subtitles-button');
            const prevPressed = ccButton?.getAttribute('aria-pressed') === 'true';
            const prevTrack = (() => {
                try { return player.getOption('captions', 'track'); } catch { return null; }
            })();
            const hadTrack = Boolean(prevTrack && prevTrack.languageCode);
            let toggledViaButtonOrApi = false;

            const pickLanguage = (trackList) => {
                const lowerPref = (prefLang || '').toLowerCase();
                const lowerFallback = (fallbackLang || '').toLowerCase();
                const chosen =
                    (lowerPref && trackList.find(t => (t.languageCode || '').toLowerCase().startsWith(lowerPref))) ||
                    (lowerFallback && trackList.find(t => (t.languageCode || '').toLowerCase() === lowerFallback)) ||
                    trackList.find(t => (t.languageCode || '').toLowerCase().startsWith('en')) ||
                    trackList[0];
                return chosen?.languageCode || fallbackLang || '';
            };

            const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

            try {
                if (typeof player.loadModule === 'function') {
                    player.loadModule('captions');
                }

                // Wait briefly for the captions module to initialize on first use (when CC has never been turned on).
                let trackList = readTrackList();
                if (!trackList.length) {
                    const moduleDeadline = Date.now() + 1500;
                    while (!trackList.length && Date.now() < moduleDeadline) {
                        await sleep(100);
                        trackList = readTrackList();
                    }
                }

                const langCode = pickLanguage(trackList);
                if (langCode) {
                    try {
                        player.setOption('captions', 'track', { languageCode: langCode });
                        player.setOption('captions', 'reload', true);
                    } catch {}
                }

                // Poll resource entries for a BotGuard-signed /api/timedtext?...&pot=... URL.
                const firstDeadline = Date.now() + 1200;
                while (Date.now() < firstDeadline) {
                    await sleep(120);
                    const found = readExistingPotUrl();
                    if (found) return { url: found, reason: 'captured' };
                }

                // If setOption alone did not trigger a signed timedtext fetch on a fresh player,
                // briefly toggle captions via player API or the CC button so YouTube loads & signs the track.
                if (!prevPressed) {
                    if (ccButton && ccButton.getAttribute('aria-pressed') === 'false') {
                        ccButton.click();
                        toggledViaButtonOrApi = true;
                    } else if (typeof player.toggleSubtitles === 'function') {
                        try {
                            player.toggleSubtitles();
                            toggledViaButtonOrApi = true;
                        } catch {}
                    }
                }

                const secondDeadline = Date.now() + 2000;
                while (Date.now() < secondDeadline) {
                    await sleep(150);
                    const found = readExistingPotUrl();
                    if (found) return { url: found, reason: 'captured-after-toggle' };
                }

                return {
                    url: '',
                    reason: trackList.length ? 'timeout waiting for signed timedtext' : 'no tracklist after wait'
                };
            } catch (err) {
                return { url: '', reason: err?.message || 'player trigger failed' };
            } finally {
                // Always restore the user's previous caption state.
                try {
                    if (toggledViaButtonOrApi && !prevPressed) {
                        const btnNow = document.querySelector('.ytp-subtitles-button');
                        if (btnNow && btnNow.getAttribute('aria-pressed') === 'true') {
                            btnNow.click();
                        } else if (typeof player.toggleSubtitles === 'function') {
                            player.toggleSubtitles();
                        }
                    }
                } catch {}
                try {
                    player.setOption('captions', 'track', hadTrack ? prevTrack : {});
                } catch {}
            }
        },
        args: [{ targetVideoId: videoId, prefLang: preferredLanguage || 'en', fallbackLang: fallbackLanguageCode || '' }]
    });

    return results[0]?.result || { url: '', reason: 'no result' };
}

async function resolveYouTubeTranscript({ tabId, pageUrl, videoId: explicitVideoId, allowPlayerTrigger = false, force = false }) {
    const videoId = explicitVideoId || extractYouTubeVideoId(pageUrl);
    if (!videoId) {
        return { transcript: null, error: 'This YouTube page does not have a video ID.', unavailable: true };
    }

    if (!force) {
        const cached = await readCachedYouTubeTranscript(videoId);
        if (cached) {
            if (cached.segments?.length) {
                return { transcript: cached, error: null, fromCache: true };
            }
            if (cached.unavailable && !allowPlayerTrigger) {
                return { transcript: null, error: cached.reason || 'Transcript unavailable.', fromCache: true };
            }
        }
    }

    const inFlightKey = `${videoId}:${allowPlayerTrigger ? 'trigger' : 'silent'}`;
    if (inFlightTranscriptRequests.has(inFlightKey)) {
        return inFlightTranscriptRequests.get(inFlightKey);
    }

    const work = (async () => {
        const diagnostics = [];
        let pageInfo = null;
        if (Number.isInteger(tabId)) {
            try {
                pageInfo = await inspectYouTubePageContext(tabId, videoId);
            } catch (err) {
                diagnostics.push(`inspect: ${err?.message || 'failed'}`);
            }
        }

        const preferredLang = pageInfo?.preferredLanguage || 'en';
        const videoTitle = pageInfo?.title || '';

        const buildTranscript = ({ segments, source, language = '', languageCode = '', isAutomatic = false, title = '' }) => ({
            id: `youtube-transcript-${videoId}`,
            videoId,
            title: title || videoTitle || 'YouTube video',
            source,
            language,
            languageCode,
            isAutomatic,
            segments
        });

        // Layer 1: MAIN-world InnerTube /youtubei/v1/get_transcript (bypasses timedtext PO token!).
        if (Number.isInteger(tabId) && pageInfo) {
            const fallbackParams = encodeTranscriptParams(videoId, preferredLang, 'asr');
            const innerTubeResult = await fetchInnerTubeTranscriptInPage(tabId, {
                apiKey: pageInfo.apiKey,
                clientContext: pageInfo.clientContext,
                videoId,
                transcriptParams: pageInfo.transcriptParams,
                fallbackParams
            });
            if (innerTubeResult.ok && innerTubeResult.data) {
                const segments = parseInnerTubeTranscriptResponse(innerTubeResult.data);
                if (segments.length) {
                    const transcript = buildTranscript({
                        segments,
                        source: `innertube-get-transcript:${innerTubeResult.source}`
                    });
                    console.info(`[Sidekick] YouTube transcript retrieved via Layer 1 (${segments.length} cues).`);
                    await writeCachedYouTubeTranscript(videoId, transcript);
                    return { transcript, error: null };
                }
            }
            if (innerTubeResult.diagnostics?.length) {
                diagnostics.push(`get_transcript(${innerTubeResult.diagnostics.join(',')})`);
            }
        }

        // Layer 2: Already-fetched live /api/timedtext URL with real &pot= token from YouTube's player.
        if (Number.isInteger(tabId) && pageInfo?.capturedTimedTextUrl) {
            const pageRes = await fetchTimedTextInPage(tabId, pageInfo.capturedTimedTextUrl);
            if (pageRes?.ok && pageRes.body) {
                const fmt = (() => {
                    try { return new URL(pageInfo.capturedTimedTextUrl).searchParams.get('fmt') || 'original'; }
                    catch { return 'original'; }
                })();
                const segments = parseYouTubeCaptionBody(pageRes.body, fmt);
                if (segments.length) {
                    const transcript = buildTranscript({
                        segments,
                        source: 'player-captured-timedtext'
                    });
                    console.info(`[Sidekick] YouTube transcript retrieved via Layer 2 (${segments.length} cues).`);
                    await writeCachedYouTubeTranscript(videoId, transcript);
                    return { transcript, error: null };
                }
            }
            diagnostics.push('captured-timedtext:empty');
        }

        // Layer 3: InnerTube ANDROID client /youtubei/v1/player from service worker.
        const androidResult = await fetchAndroidPlayerTranscript(videoId, pageInfo?.apiKey || '', preferredLang);
        if (androidResult.segments?.length) {
            const transcript = buildTranscript({
                segments: androidResult.segments,
                source: androidResult.source,
                language: androidResult.language,
                languageCode: androidResult.languageCode,
                isAutomatic: androidResult.isAutomatic,
                title: androidResult.title
            });
            console.info(`[Sidekick] YouTube transcript retrieved via Layer 3 ANDROID (${androidResult.segments.length} cues).`);
            await writeCachedYouTubeTranscript(videoId, transcript);
            return { transcript, error: null };
        }
        if (androidResult.error) diagnostics.push(androidResult.error);

        // Layer 4: videoId-validated player.getPlayerResponse() tracks in MAIN world (with pot if captured).
        if (Number.isInteger(tabId) && pageInfo?.tracks?.length) {
            const sortedTracks = scoreAndFilterCaptionTracks(pageInfo.tracks, videoId, preferredLang).slice(0, 2);
            for (const track of sortedTracks) {
                let targetUrl = track.url;
                if (pageInfo.capturedPot) {
                    try {
                        const u = new URL(targetUrl);
                        if (!u.searchParams.has('pot')) u.searchParams.set('pot', pageInfo.capturedPot);
                        if (!u.searchParams.has('c')) u.searchParams.set('c', 'WEB');
                        targetUrl = u.href;
                    } catch {}
                }
                const pageRes = await fetchTimedTextInPage(tabId, targetUrl);
                if (pageRes?.ok && pageRes.body && !looksLikeHtml(pageRes.body)) {
                    const fmt = (() => {
                        try { return new URL(targetUrl).searchParams.get('fmt') || 'original'; }
                        catch { return 'original'; }
                    })();
                    const segments = parseYouTubeCaptionBody(pageRes.body, fmt);
                    if (segments.length) {
                        const transcript = buildTranscript({
                            segments,
                            source: 'player-caption-track',
                            language: track.language,
                            languageCode: track.languageCode,
                            isAutomatic: track.isAutomatic
                        });
                        console.info(`[Sidekick] YouTube transcript retrieved via Layer 4 (${segments.length} cues).`);
                        await writeCachedYouTubeTranscript(videoId, transcript);
                        return { transcript, error: null };
                    }
                }
                diagnostics.push(
                    `player-track:${pageRes?.status || pageRes?.error || 'empty'}(${pageRes?.contentType || 'none'})`
                );
                // If YouTube returned an empty 200 HTML response, don't waste time retrying more formats/tracks.
                if (pageRes?.ok && (!pageRes.body.trim() || looksLikeHtml(pageRes.body))) {
                    break;
                }
            }
        }

        // Layer 5: Explicit user ask only — briefly trigger captions so BotGuard signs a real &pot= URL,
        // grab it, immediately restore the user's caption state, and fetch.
        if (allowPlayerTrigger && Number.isInteger(tabId) && pageInfo?.hasCaptionTracks) {
            const fallbackLang = scoreAndFilterCaptionTracks(pageInfo.tracks || [], videoId, preferredLang)[0]?.languageCode || '';
            const triggerResult = await triggerAndCapturePotTimedTextUrl(tabId, videoId, preferredLang, fallbackLang);
            if (triggerResult.url) {
                const pageRes = await fetchTimedTextInPage(tabId, triggerResult.url);
                if (pageRes?.ok && pageRes.body && !looksLikeHtml(pageRes.body)) {
                    const fmt = (() => {
                        try { return new URL(triggerResult.url).searchParams.get('fmt') || 'original'; }
                        catch { return 'original'; }
                    })();
                    const segments = parseYouTubeCaptionBody(pageRes.body, fmt);
                    if (segments.length) {
                        const transcript = buildTranscript({
                            segments,
                            source: 'player-pot-captured'
                        });
                        console.info(`[Sidekick] YouTube transcript retrieved via Layer 5 POT capture (${segments.length} cues, ${triggerResult.reason}).`);
                        await writeCachedYouTubeTranscript(videoId, transcript);
                        return { transcript, error: null };
                    }
                }
                diagnostics.push('pot-trigger:empty-response');
            } else if (triggerResult.reason) {
                diagnostics.push(`pot-trigger:${triggerResult.reason}`);
            }
        }

        const reason = diagnostics.length
            ? `No transcript cues retrieved (${diagnostics.join('; ')}).`
            : 'This video does not expose accessible captions or transcripts.';
        console.warn(`[Sidekick] YouTube transcript unavailable for ${videoId}: ${reason}`);
        await writeCachedYouTubeTranscript(videoId, { unavailable: true, reason });
        return { transcript: null, error: reason };
    })().finally(() => {
        inFlightTranscriptRequests.delete(inFlightKey);
    });

    inFlightTranscriptRequests.set(inFlightKey, work);
    return work;
}

async function getYouTubeCaptionTracksFromPage(tabId, pageUrl) {
    const videoId = extractYouTubeVideoId(pageUrl);
    if (!videoId) return [];
    const pageInfo = await inspectYouTubePageContext(tabId, videoId);
    if (!pageInfo?.tracks?.length) return [];
    return scoreAndFilterCaptionTracks(pageInfo.tracks, videoId, pageInfo.preferredLanguage);
}

async function fetchYouTubeTranscript(trackUrl, pageUrl, tabId) {
    const videoId = extractYouTubeVideoId(pageUrl);
    const result = await resolveYouTubeTranscript({ tabId, pageUrl, videoId, allowPlayerTrigger: true });
    if (result.transcript?.segments?.length) {
        return result.transcript.segments;
    }
    throw new Error(result.error || 'No transcript cues retrieved.');
}

function parseSrtCaptionTrack(source) {
    const segments = [];
    const cuePattern = /(?:^|\n)\d+\s*\r?\n(\d{2}:\d{2}:\d{2}[,.]\d{3})\s*-->\s*\d{2}:\d{2}:\d{2}[,.]\d{3}[^\n]*\r?\n([\s\S]*?)(?=\r?\n\s*\r?\n|$)/g;
    let characterCount = 0;
    let match;

    while ((match = cuePattern.exec(source))) {
        const text = decodeCaptionText(match[2])
            .replace(/\r?\n/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
        if (!text) continue;

        const remaining = 30000 - characterCount;
        if (remaining <= 0) break;

        const clippedText = text.slice(0, remaining);
        segments.push({
            timestamp: formatCaptionTimestamp(parseVttTimestamp(match[1].replace(',', '.')) * 1000),
            text: clippedText
        });
        characterCount += clippedText.length;
        if (segments.length >= 1500) break;
    }

    return segments;
}

async function fetchGenericSubtitleTrack(tabId, trackUrl) {
    let parsedUrl;
    try {
        parsedUrl = new URL(trackUrl);
        if (!['https:', 'http:'].includes(parsedUrl.protocol)) {
            return { segments: [], error: 'Unsupported subtitle URL protocol.' };
        }
    } catch {
        return { segments: [], error: 'Invalid subtitle URL.' };
    }

    let body = '';
    let contentType = '';

    // Try authenticated fetch inside the page first (handles Coursera/Udemy/LMS cookies).
    if (Number.isInteger(tabId)) {
        try {
            const results = await chrome.scripting.executeScript({
                target: { tabId },
                world: 'MAIN',
                func: async (url) => {
                    const controller = new AbortController();
                    const timer = setTimeout(() => controller.abort(), 4500);
                    try {
                        const res = await fetch(url, { credentials: 'include', signal: controller.signal });
                        if (!res.ok) return { ok: false, status: res.status };
                        const text = await res.text();
                        return {
                            ok: true,
                            contentType: res.headers.get('content-type') || '',
                            body: text.length <= 2000000 ? text : ''
                        };
                    } catch (err) {
                        return { ok: false, error: err?.message || 'fetch failed' };
                    } finally {
                        clearTimeout(timer);
                    }
                },
                args: [parsedUrl.href]
            });
            const pageRes = results[0]?.result;
            if (pageRes?.ok && pageRes.body) {
                body = pageRes.body;
                contentType = pageRes.contentType || '';
            }
        } catch {}
    }

    // Fallback: background service worker fetch (handles cross-origin CDN VTT tracks with no CORS headers).
    if (!body) {
        try {
            const res = await fetchWithTimeout(parsedUrl.href, { cache: 'no-store' }, 4500);
            if (!res.ok) return { segments: [], error: `HTTP ${res.status}` };
            contentType = res.headers.get('content-type') || '';
            const text = await res.text();
            body = text.length <= 2000000 ? text : '';
        } catch (err) {
            return { segments: [], error: err?.message || 'Subtitle fetch failed.' };
        }
    }

    if (!body.trim() || looksLikeHtml(body)) {
        return { segments: [], error: `Empty or HTML subtitle response (${contentType || 'unknown'}).` };
    }

    let segments = parseYouTubeCaptionBody(body, parsedUrl.pathname.endsWith('.ttml') ? 'ttml' : 'vtt');
    if (!segments.length && /-->/.test(body)) {
        segments = parseSrtCaptionTrack(body);
    }
    return {
        segments,
        error: segments.length ? null : 'Could not parse subtitle cues.'
    };
}

// Read-only collector injected into ALL accessible frames (top + iframes) WITHOUT adding any UI buttons.
// Captures live player state, auto-hidden controls, ARIA labels/sliders, MediaSession, JSON-LD,
// open Shadow DOM text, HTML5 <track> subtitles, generic LMS transcripts, modals, and code editors.
async function collectAllFramesLiveContext(tabId) {
    if (!Number.isInteger(tabId)) return null;

    let frameResults = [];
    try {
        frameResults = await chrome.scripting.executeScript({
            target: { tabId, allFrames: true },
            world: 'MAIN',
            func: () => {
                const isTop = window === window.top;
                const url = location.href || '';
                if (/^(about:blank|chrome:|edge:|chrome-extension:)/i.test(url)) return null;
                if (/(doubleclick|googlesyndication|googletagmanager|google-analytics|adservice|amazon-adsystem|taboola|outbrain|facebook\.com\/tr)/i.test(url)) {
                    return null;
                }

                const cleanText = (val, max = 300) => String(val || '')
                    .replace(/\s+/g, ' ')
                    .trim()
                    .slice(0, max);

                const formatSec = (seconds) => {
                    if (!Number.isFinite(seconds) || seconds < 0) return '';
                    const total = Math.floor(seconds);
                    const h = Math.floor(total / 3600);
                    const m = Math.floor((total % 3600) / 60);
                    const s = total % 60;
                    return h
                        ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
                        : `${m}:${String(s).padStart(2, '0')}`;
                };

                const absUrl = (val) => {
                    if (!val) return '';
                    try { return new URL(val, document.baseURI).href; } catch { return ''; }
                };

                // Skip tiny hidden tracking iframes.
                if (!isTop && window.innerWidth < 80 && window.innerHeight < 80 && !document.querySelector('video, audio')) {
                    return null;
                }

                const result = {
                    isTop,
                    url,
                    title: cleanText(document.title, 200),
                    meta: {},
                    structuredData: [],
                    mediaSession: null,
                    mediaPlayers: [],
                    playerHints: [],
                    activeOverlays: [],
                    navigationState: [],
                    transcripts: [],
                    codeEditors: [],
                    frameText: ''
                };

                // 1. Meta tags (OpenGraph, Twitter, standard)
                if (isTop || document.head?.querySelector('meta[property^="og:"]')) {
                    const metaSelectors = {
                        description: 'meta[name="description"]',
                        author: 'meta[name="author"]',
                        ogTitle: 'meta[property="og:title"]',
                        ogDescription: 'meta[property="og:description"]',
                        ogType: 'meta[property="og:type"]',
                        ogSiteName: 'meta[property="og:site_name"]',
                        twitterTitle: 'meta[name="twitter:title"]',
                        twitterDescription: 'meta[name="twitter:description"]',
                        publishedTime: 'meta[property="article:published_time"]',
                        videoDuration: 'meta[property="video:duration"]'
                    };
                    for (const [key, sel] of Object.entries(metaSelectors)) {
                        const val = cleanText(document.querySelector(sel)?.getAttribute('content'), 400);
                        if (val) result.meta[key] = val;
                    }
                }

                // 2. JSON-LD structured data (TVEpisode, VideoObject, Course, Article, Quiz, etc.)
                const ldScripts = document.querySelectorAll('script[type="application/ld+json"]');
                for (let i = 0; i < Math.min(ldScripts.length, 6); i += 1) {
                    try {
                        const parsed = JSON.parse(ldScripts[i].textContent || '');
                        const nodes = Array.isArray(parsed)
                            ? parsed
                            : (Array.isArray(parsed?.['@graph']) ? parsed['@graph'] : [parsed]);
                        for (const node of nodes) {
                            if (!node || typeof node !== 'object') continue;
                            const type = Array.isArray(node['@type']) ? node['@type'].join(',') : (node['@type'] || '');
                            if (!/(VideoObject|TVEpisode|TVSeries|Movie|Episode|Course|LearningResource|Article|TechArticle|BlogPosting|NewsArticle|Quiz|Question|PodcastEpisode|AudioObject)/i.test(type)) {
                                continue;
                            }
                            const compact = { type };
                            for (const field of ['name', 'headline', 'description', 'seasonNumber', 'episodeNumber', 'duration', 'datePublished', 'educationalLevel', 'teaches']) {
                                if (node[field] !== undefined && node[field] !== null && node[field] !== '') {
                                    compact[field] = cleanText(String(node[field]), 250);
                                }
                            }
                            if (node.partOfSeries?.name) compact.series = cleanText(node.partOfSeries.name, 150);
                            if (node.partOfSeason?.seasonNumber !== undefined) compact.seasonNumber = String(node.partOfSeason.seasonNumber);
                            if (node.provider?.name) compact.provider = cleanText(node.provider.name, 100);
                            if (node.author?.name) compact.author = cleanText(node.author.name, 100);
                            result.structuredData.push(compact);
                            if (result.structuredData.length >= 6) break;
                        }
                    } catch {}
                }

                // 3. MediaSession metadata (streaming players, podcasts, Coursera, etc.)
                try {
                    const ms = navigator.mediaSession?.metadata;
                    if (ms && (ms.title || ms.artist || ms.album)) {
                        result.mediaSession = {
                            title: cleanText(ms.title, 200),
                            artist: cleanText(ms.artist, 150),
                            album: cleanText(ms.album, 150)
                        };
                    }
                } catch {}

                // Collect open Shadow DOM text inside a given root (bounded for speed).
                const collectShadowAndHiddenText = (root, maxChars = 1500) => {
                    const parts = [];
                    const seen = new Set();
                    let charCount = 0;
                    const pushPart = (raw) => {
                        const t = cleanText(raw, 300);
                        if (!t || seen.has(t) || charCount >= maxChars) return;
                        seen.add(t);
                        parts.push(t);
                        charCount += t.length;
                    };

                    const inspectRoot = (scope, depth = 0) => {
                        if (!scope?.querySelectorAll || depth > 4 || charCount >= maxChars) return;
                        const els = scope.querySelectorAll('[aria-label], [title], [role="slider"], [role="progressbar"], time, h1, h2, h3, [class*="title" i], [class*="episode" i], [class*="season" i], [class*="time" i], [class*="duration" i], [class*="chapter" i], [class*="lecture" i], [class*="lesson" i]');
                        const limit = Math.min(els.length, 160);
                        for (let i = 0; i < limit && charCount < maxChars; i += 1) {
                            const el = els[i];
                            const role = el.getAttribute('role') || '';
                            const aria = el.getAttribute('aria-label') || '';
                            const titleAttr = el.getAttribute('title') || '';
                            if (role === 'slider' || role === 'progressbar') {
                                const vText = el.getAttribute('aria-valuetext') || '';
                                const vNow = el.getAttribute('aria-valuenow') || '';
                                const vMax = el.getAttribute('aria-valuemax') || '';
                                const sliderInfo = [aria, vText || (vNow && vMax ? `${vNow}/${vMax}` : '')].filter(Boolean).join(': ');
                                if (sliderInfo) pushPart(`[${role}] ${sliderInfo}`);
                            } else {
                                if (aria && aria.length >= 3 && !/^(mute|unmute|play|pause|settings|fullscreen|volume|menu|close|next|previous|more)$/i.test(aria.trim())) {
                                    pushPart(aria);
                                }
                                if (titleAttr && titleAttr !== aria && titleAttr.length >= 3) {
                                    pushPart(titleAttr);
                                }
                            }
                            const tc = cleanText(el.textContent, 200);
                            if (tc && tc.length >= 2 && tc.length <= 160 &&
                                (/\b(S\d{1,2}\s*[•·:\-x]?\s*E\d{1,3}|Season\s+\d+|Episode\s+\d+|Ep\.?\s*\d+|Lecture\s+\d+|Module\s+\d+|Lesson\s+\d+|Week\s+\d+|Chapter\s+\d+|\d{1,2}:\d{2})\b/i.test(tc) ||
                                 /(title|episode|season|chapter|lecture|lesson|time|duration)/i.test((el.className || '').toString()))) {
                                pushPart(tc);
                            }
                            if (el.shadowRoot) inspectRoot(el.shadowRoot, depth + 1);
                        }
                        if (depth === 0) {
                            const allWithShadow = scope.querySelectorAll('*');
                            const scanLimit = Math.min(allWithShadow.length, 1500);
                            for (let i = 0; i < scanLimit && charCount < maxChars; i += 1) {
                                if (allWithShadow[i].shadowRoot) {
                                    inspectRoot(allWithShadow[i].shadowRoot, depth + 1);
                                }
                            }
                        }
                    };
                    inspectRoot(root, 0);
                    return parts;
                };

                // 4. Live <video> / <audio> elements + HTML5 <track> captions + in-memory cues
                const mediaEls = document.querySelectorAll('video, audio');
                for (let i = 0; i < Math.min(mediaEls.length, 5); i += 1) {
                    const el = mediaEls[i];
                    const tracks = [];
                    for (const trackEl of el.querySelectorAll('track')) {
                        const kind = (trackEl.kind || '').toLowerCase();
                        if (kind && !['subtitles', 'captions', 'descriptions', 'chapters'].includes(kind)) continue;
                        tracks.push({
                            kind: kind || 'captions',
                            label: cleanText(trackEl.label, 80),
                            language: cleanText(trackEl.srclang, 20),
                            src: absUrl(trackEl.getAttribute('src'))
                        });
                    }

                    // Extract already-loaded textTrack cues (works even for blob:/HLS/DASH WebVTT!).
                    let inlineCueSegments = [];
                    try {
                        const textTracks = el.textTracks || [];
                        for (let t = 0; t < textTracks.length; t += 1) {
                            const tt = textTracks[t];
                            if (!['subtitles', 'captions'].includes((tt.kind || '').toLowerCase())) continue;
                            if (tt.cues && tt.cues.length > 0) {
                                const segs = [];
                                let chars = 0;
                                for (let c = 0; c < Math.min(tt.cues.length, 1200) && chars < 20000; c += 1) {
                                    const cue = tt.cues[c];
                                    const txt = cleanText(cue.text, 400);
                                    if (!txt) continue;
                                    segs.push({ timestamp: formatSec(cue.startTime), text: txt });
                                    chars += txt.length;
                                }
                                if (segs.length > inlineCueSegments.length) {
                                    inlineCueSegments = segs;
                                    if (segs.length >= 20) break;
                                }
                            }
                        }
                    } catch {}

                    // Find the nearest player wrapper to read auto-hidden (opacity:0) control bar text & ARIA!
                    const playerContainer = el.closest('[role="dialog"], [aria-modal="true"], [class*="player" i], [id*="player" i], [data-player], main, article') || el.parentElement;
                    const controlHints = playerContainer ? collectShadowAndHiddenText(playerContainer, 1200) : [];
                    // Also grab compact raw textContent of the player bar/chrome (catches opacity:0 / faded episode titles!)
                    let containerText = '';
                    if (playerContainer) {
                        const barEls = playerContainer.querySelectorAll('[class*="control" i], [class*="bottom" i], [class*="header" i], [class*="title" i], [class*="info" i], [class*="meta" i], [class*="bar" i], [class*="overlay" i], [class*="caption" i], [class*="episode" i]');
                        const snippets = [];
                        const seen = new Set();
                        let len = 0;
                        for (let b = 0; b < Math.min(barEls.length, 40) && len < 900; b += 1) {
                            const txt = cleanText(barEls[b].textContent, 240);
                            if (!txt || txt.length < 2 || seen.has(txt)) continue;
                            seen.add(txt);
                            snippets.push(txt);
                            len += txt.length;
                        }
                        containerText = snippets.join(' | ');
                    }

                    const duration = Number.isFinite(el.duration) ? el.duration : null;
                    const currentTime = Number.isFinite(el.currentTime) ? el.currentTime : null;

                    result.mediaPlayers.push({
                        tag: el.tagName.toLowerCase(),
                        title: cleanText(el.getAttribute('title') || el.getAttribute('aria-label'), 200),
                        currentTime: currentTime !== null ? formatSec(currentTime) : '',
                        duration: duration !== null ? formatSec(duration) : '',
                        currentTimeSec: currentTime !== null ? Math.round(currentTime) : null,
                        durationSec: duration !== null ? Math.round(duration) : null,
                        paused: Boolean(el.paused),
                        ended: Boolean(el.ended),
                        playbackRate: el.playbackRate || 1,
                        tracks,
                        controlHints,
                        containerText
                    });

                    if (inlineCueSegments.length) {
                        result.transcripts.push({
                            id: `html5-track-${i + 1}`,
                            title: cleanText(document.title, 150),
                            source: 'html5-video-texttrack',
                            segments: inlineCueSegments
                        });
                    }
                }

                // 5. Active modal / dialog / fullscreen overlay (like streaming episode pop-ups!)
                const overlays = [];
                if (document.fullscreenElement) overlays.push(document.fullscreenElement);
                document.querySelectorAll('[role="dialog"], [aria-modal="true"]').forEach(el => {
                    if (overlays.length < 3 && !overlays.includes(el)) overlays.push(el);
                });
                for (const overlay of overlays) {
                    const hints = collectShadowAndHiddenText(overlay, 1000);
                    const rawText = cleanText(overlay.textContent, 1000);
                    if (hints.length || rawText) {
                        result.activeOverlays.push({
                            label: cleanText(overlay.getAttribute('aria-label') || overlay.getAttribute('title'), 150),
                            hints,
                            text: rawText
                        });
                    }
                }

                // 6. Player/slider ARIA hints even on pages where <video> is in a nested iframe or custom element
                if (!result.mediaPlayers.length) {
                    const hints = collectShadowAndHiddenText(document.body || document.documentElement, 1000);
                    if (hints.length) result.playerHints = hints.slice(0, 25);
                }

                // 7. Navigation / course / lesson state (breadcrumbs, aria-current, active tabs)
                const navSeen = new Set();
                const navEls = document.querySelectorAll('[aria-current="page"], [aria-current="step"], [aria-current="true"], [aria-selected="true"], nav[aria-label*="breadcrumb" i] a, nav[aria-label*="breadcrumb" i] span, .breadcrumb a, .breadcrumb li');
                for (let i = 0; i < Math.min(navEls.length, 30); i += 1) {
                    const txt = cleanText(navEls[i].innerText || navEls[i].textContent, 140);
                    if (!txt || navSeen.has(txt)) continue;
                    navSeen.add(txt);
                    result.navigationState.push(txt);
                    if (result.navigationState.length >= 15) break;
                }

                // 8. Generic non-YouTube visible transcripts (Coursera, Udemy, edX, Khan, Panopto, Vimeo, Loom, etc.)
                if (!/(^|\.)youtube\.com$|^youtu\.be$/i.test(location.hostname)) {
                    const genericSelectors = [
                        '.rc-Transcript .rc-Paragraph',
                        '[data-testid="transcript-cue"]',
                        '[data-purpose="transcript-cue"]',
                        '.transcript-text .transcript-cue',
                        '[class*="transcript" i] [class*="cue" i]',
                        '[class*="transcript" i] [class*="phrase" i]',
                        '[class*="transcript" i] [class*="segment" i]'
                    ].join(',');
                    const cueEls = document.querySelectorAll(genericSelectors);
                    if (cueEls.length >= 2) {
                        const segs = [];
                        let chars = 0;
                        for (let i = 0; i < Math.min(cueEls.length, 1200) && chars < 20000; i += 1) {
                            const txt = cleanText(cueEls[i].innerText || cueEls[i].textContent, 400);
                            if (!txt) continue;
                            const m = /^(\d{1,2}:\d{2}(?::\d{2})?)\s+(.+)$/.exec(txt);
                            if (m) {
                                segs.push({ timestamp: m[1], text: m[2] });
                                chars += m[2].length;
                            } else {
                                segs.push({ timestamp: '', text: txt });
                                chars += txt.length;
                            }
                        }
                        if (segs.length >= 2) {
                            result.transcripts.push({
                                id: 'generic-dom-transcript',
                                title: cleanText(document.title, 150),
                                source: 'visible-generic-transcript',
                                segments: segs
                            });
                        }
                    }
                }

                // 9. Visible code editors (CodeMirror, Ace, Monaco — LeetCode, Coursera labs, tutorials)
                const editorChecks = [
                    { name: 'monaco', sel: '.monaco-editor .view-lines' },
                    { name: 'codemirror6', sel: '.cm-editor .cm-content' },
                    { name: 'codemirror5', sel: '.CodeMirror-code' },
                    { name: 'ace', sel: '.ace_editor .ace_content' }
                ];
                for (const ec of editorChecks) {
                    const el = document.querySelector(ec.sel);
                    if (!el) continue;
                    const code = String(el.innerText || el.textContent || '').trim().slice(0, 6000);
                    if (code.length >= 10) {
                        result.codeEditors.push({ editor: ec.name, code });
                        if (result.codeEditors.length >= 2) break;
                    }
                }

                // 10. Non-top iframe text (captures embedded video players, slides, LMS lectures, sandboxes!)
                if (!isTop) {
                    const raw = String(document.body?.innerText || document.body?.textContent || '')
                        .replace(/\s+/g, ' ')
                        .trim();
                    result.frameText = raw.slice(0, 4000);
                }

                // Return only if frame actually contributed useful context.
                const hasData = isTop ||
                    result.mediaPlayers.length ||
                    result.activeOverlays.length ||
                    result.transcripts.length ||
                    result.codeEditors.length ||
                    result.mediaSession ||
                    result.structuredData.length ||
                    result.playerHints.length ||
                    result.frameText.length >= 15;
                return hasData ? result : null;
            }
        });
    } catch (error) {
        console.warn('[Sidekick] Could not inspect all frames:', error?.message || error);
        return null;
    }

    const frames = (frameResults || [])
        .map(entry => entry?.result)
        .filter(Boolean);
    if (!frames.length) return null;

    const topFrame = frames.find(f => f.isTop) || frames[0];
    const subFrames = frames.filter(f => !f.isTop);

    const liveContext = {
        meta: topFrame.meta || {},
        structuredData: [],
        mediaSession: topFrame.mediaSession || null,
        mediaPlayers: [],
        playerHints: [],
        activeOverlays: [],
        navigationState: topFrame.navigationState || [],
        codeEditors: [],
        transcripts: [],
        iframeContexts: []
    };

    for (const frame of frames) {
        const frameLabel = frame.isTop ? 'main' : (() => {
            try { return `iframe:${new URL(frame.url).hostname}`; } catch { return 'iframe'; }
        })();

        if (!liveContext.mediaSession && frame.mediaSession) {
            liveContext.mediaSession = { ...frame.mediaSession, source: frameLabel };
        }
        for (const item of frame.structuredData || []) {
            liveContext.structuredData.push({ ...item, source: frameLabel });
        }
        for (const player of frame.mediaPlayers || []) {
            liveContext.mediaPlayers.push({ ...player, source: frameLabel });
        }
        for (const hint of frame.playerHints || []) {
            if (!liveContext.playerHints.includes(hint)) liveContext.playerHints.push(hint);
        }
        for (const overlay of frame.activeOverlays || []) {
            liveContext.activeOverlays.push({ ...overlay, source: frameLabel });
        }
        for (const editor of frame.codeEditors || []) {
            liveContext.codeEditors.push({ ...editor, source: frameLabel });
        }
        for (const tr of frame.transcripts || []) {
            liveContext.transcripts.push({ ...tr, frame: frameLabel });
        }
        if (!frame.isTop && (frame.title || frame.frameText)) {
            liveContext.iframeContexts.push({
                url: frame.url,
                title: frame.title,
                text: frame.frameText.slice(0, 2500)
            });
        }
    }

    // Keep bounds compact so prompts stay crisp and fast.
    liveContext.structuredData = liveContext.structuredData.slice(0, 6);
    liveContext.mediaPlayers = liveContext.mediaPlayers.slice(0, 4);
    liveContext.playerHints = liveContext.playerHints.slice(0, 25);
    liveContext.activeOverlays = liveContext.activeOverlays.slice(0, 3);
    liveContext.navigationState = liveContext.navigationState.slice(0, 15);
    liveContext.codeEditors = liveContext.codeEditors.slice(0, 2);
    liveContext.transcripts = liveContext.transcripts.slice(0, 3);
    liveContext.iframeContexts = liveContext.iframeContexts.slice(0, 4);
    liveContext.subFrameCount = subFrames.length;
    liveContext.capturedAt = Date.now();

    return liveContext;
}

function normalizeSiteHost(urlString) {
    if (!urlString) return '';
    try {
        const parsed = new URL(urlString);
        if (!['http:', 'https:'].includes(parsed.protocol)) return '';
        return parsed.hostname.toLowerCase().replace(/^www\./, '');
    } catch {
        return '';
    }
}

async function isHostBlockedForUrl(urlString) {
    const host = normalizeSiteHost(urlString);
    if (!host) return { blocked: false, reason: null, host: '' };
    const [localData, sessionData] = await Promise.all([
        new Promise((resolve) => chrome.storage.local.get(['sidekickBlockedHosts'], (r) => resolve(r || {}))),
        new Promise((resolve) => chrome.storage.session.get(['sidekickPausedHosts'], (r) => resolve(r || {})))
    ]);
    const blockedHosts = Array.isArray(localData.sidekickBlockedHosts) ? localData.sidekickBlockedHosts : [];
    const pausedHosts = Array.isArray(sessionData.sidekickPausedHosts) ? sessionData.sidekickPausedHosts : [];
    if (blockedHosts.includes(host)) return { blocked: true, reason: 'permanent', host };
    if (pausedHosts.includes(host)) return { blocked: true, reason: 'session', host };
    return { blocked: false, reason: null, host };
}

const webSearchCache = new Map();
const WEB_SEARCH_CACHE_TTL_MS = 5 * 60 * 1000;

async function searchTavily(query, apiKey) {
    const res = await fetchWithTimeout('https://api.tavily.com/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            api_key: apiKey,
            query,
            search_depth: 'basic',
            include_answer: true,
            max_results: 6
        })
    }, 8000);
    if (!res.ok) {
        return { results: [], error: `Tavily search returned HTTP ${res.status}. Check your Search API key.` };
    }
    const data = await res.json();
    const results = (Array.isArray(data?.results) ? data.results : [])
        .map(r => ({
            title: String(r.title || '').trim(),
            url: String(r.url || '').trim(),
            snippet: String(r.content || '').trim().slice(0, 600)
        }))
        .filter(r => r.url && r.title)
        .slice(0, 6);
    return {
        results,
        answer: typeof data?.answer === 'string' ? data.answer.trim() : '',
        provider: 'tavily'
    };
}

async function searchSerper(query, apiKey) {
    const res = await fetchWithTimeout('https://google.serper.dev/search', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'X-API-KEY': apiKey
        },
        body: JSON.stringify({ q: query, num: 6 })
    }, 8000);
    if (!res.ok) {
        return { results: [], error: `Serper search returned HTTP ${res.status}. Check your Search API key.` };
    }
    const data = await res.json();
    const answerBox = data?.answerBox?.answer || data?.answerBox?.snippet || '';
    const results = (Array.isArray(data?.organic) ? data.organic : [])
        .map(r => ({
            title: String(r.title || '').trim(),
            url: String(r.link || '').trim(),
            snippet: String(r.snippet || '').trim().slice(0, 600)
        }))
        .filter(r => r.url && r.title)
        .slice(0, 6);
    return {
        results,
        answer: String(answerBox || '').trim(),
        provider: 'serper'
    };
}

async function searchBrave(query, apiKey) {
    const url = `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=6`;
    const res = await fetchWithTimeout(url, {
        method: 'GET',
        headers: {
            'Accept': 'application/json',
            'X-Subscription-Token': apiKey
        }
    }, 8000);
    if (!res.ok) {
        return { results: [], error: `Brave Search returned HTTP ${res.status}. Check your Search API key.` };
    }
    const data = await res.json();
    const results = (Array.isArray(data?.web?.results) ? data.web.results : [])
        .map(r => ({
            title: String(r.title || '').trim(),
            url: String(r.url || '').trim(),
            snippet: String(r.description || '').trim().slice(0, 600)
        }))
        .filter(r => r.url && r.title)
        .slice(0, 6);
    return { results, answer: '', provider: 'brave' };
}

async function performWebSearch(rawQuery) {
    const query = String(rawQuery || '').trim().slice(0, 300);
    if (!query) return { results: [], error: 'Empty search query.' };

    const settings = await new Promise((resolve) => {
        chrome.storage.local.get(['searchProvider', 'searchApiKey'], (res) => resolve(res || {}));
    });
    const provider = ['tavily', 'serper', 'brave'].includes(settings.searchProvider)
        ? settings.searchProvider
        : 'tavily';
    const apiKey = typeof settings.searchApiKey === 'string' ? settings.searchApiKey.trim() : '';

    if (!apiKey) {
        return {
            results: [],
            error: 'No Web Search API key configured. Add a Tavily, Serper, or Brave key in Sidekick Settings → General.'
        };
    }

    const cacheKey = `${provider}:${query.toLowerCase()}`;
    const cached = webSearchCache.get(cacheKey);
    if (cached && (Date.now() - cached.ts) < WEB_SEARCH_CACHE_TTL_MS) {
        return { ...cached.payload, fromCache: true };
    }

    try {
        let payload;
        if (provider === 'serper') {
            payload = await searchSerper(query, apiKey);
        } else if (provider === 'brave') {
            payload = await searchBrave(query, apiKey);
        } else {
            payload = await searchTavily(query, apiKey);
        }

        if (payload.error) return payload;
        if (!payload.results.length && !payload.answer) {
            return { results: [], error: 'No web search results found for this query.' };
        }

        if (webSearchCache.size >= 20) {
            webSearchCache.delete(webSearchCache.keys().next().value);
        }
        webSearchCache.set(cacheKey, { ts: Date.now(), payload });
        return payload;
    } catch (err) {
        return {
            results: [],
            error: err?.name === 'AbortError' ? 'Web search timed out.' : (err?.message || 'Web search failed.')
        };
    }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message?.type === 'WEB_SEARCH') {
        const isExtensionSender = !sender.tab && sender.id === chrome.runtime.id;
        if (!isExtensionSender) {
            sendResponse({ results: [], error: 'Web search is only allowed from the Sidekick panel.' });
            return false;
        }
        performWebSearch(message.query)
            .then((result) => sendResponse(result))
            .catch((error) => sendResponse({ results: [], error: error?.message || 'Web search failed.' }));
        return true;
    }

    if (message?.type === 'REINJECT_CONTENT_SCRIPTS') {
        const isExtensionSender = !sender.tab && sender.id === chrome.runtime.id;
        if (!isExtensionSender) {
            sendResponse({ ok: false, error: 'Not allowed.' });
            return false;
        }
        const tabId = message.tabId;
        if (!Number.isInteger(tabId)) {
            sendResponse({ ok: false, error: 'Invalid tab ID.' });
            return false;
        }
        chrome.tabs.get(tabId, async (tab) => {
            if (chrome.runtime.lastError || !tab?.url || !/^https?:/i.test(tab.url)) {
                sendResponse({ ok: false, error: 'Tab cannot accept content scripts.' });
                return;
            }
            const status = await isHostBlockedForUrl(tab.url);
            if (status.blocked) {
                sendResponse({ ok: false, error: 'Sidekick is blocked on this site.' });
                return;
            }
            const files = chrome.runtime.getManifest().content_scripts?.[0]?.js || [];
            if (!files.length) {
                sendResponse({ ok: false, error: 'No content scripts configured.' });
                return;
            }
            chrome.scripting.executeScript({ target: { tabId }, files })
                .then(() => sendResponse({ ok: true }))
                .catch((error) => sendResponse({ ok: false, error: error?.message || 'Re-injection failed.' }));
        });
        return true;
    }

    if (message?.type === 'CAPTURE_VISIBLE_SCREEN') {
        // Security: only accept requests from trusted extension pages (never content scripts).
        const isExtensionSender = !sender.tab && sender.id === chrome.runtime.id;
        if (!isExtensionSender) {
            sendResponse({ error: 'Screen capture is only allowed from the Sidekick panel.' });
            return false;
        }
        const windowId = Number.isInteger(message.windowId) ? message.windowId : undefined;
        const tabUrl = typeof message.tabUrl === 'string' ? message.tabUrl : '';
        if (/^(?:chrome|chrome-extension|edge|brave|about|devtools|view-source):/i.test(tabUrl)) {
            sendResponse({ error: 'Cannot capture protected browser pages.' });
            return false;
        }

        chrome.tabs.captureVisibleTab(
            windowId,
            { format: 'jpeg', quality: 65 },
            (dataUrl) => {
                if (chrome.runtime.lastError || !dataUrl) {
                    sendResponse({
                        error: chrome.runtime.lastError?.message || 'Could not capture the visible tab.'
                    });
                    return;
                }
                if (dataUrl.length > 5500000) {
                    sendResponse({ error: 'Captured screenshot is too large to send safely.' });
                    return;
                }
                sendResponse({ imageDataUrl: dataUrl });
            }
        );
        return true;
    }

    if (message?.type === 'GET_LIVE_PAGE_CONTEXT') {
        const isExtensionSender = !sender.tab && sender.id === chrome.runtime.id;
        const tabId = Number.isInteger(sender.tab?.id)
            ? sender.tab.id
            : (isExtensionSender && Number.isInteger(message.tabId) ? message.tabId : null);

        if (!Number.isInteger(tabId)) {
            sendResponse({ liveContext: null, error: 'No active tab ID.' });
            return false;
        }

        chrome.tabs.get(tabId, async (tab) => {
            const status = await isHostBlockedForUrl(tab?.url || sender.url || '');
            if (status.blocked) {
                sendResponse({ liveContext: null, error: 'Sidekick is blocked on this site.' });
                return;
            }
            collectAllFramesLiveContext(tabId)
                .then(liveContext => sendResponse({ liveContext }))
                .catch(error => {
                    console.warn('[Sidekick] Live context extraction failed:', error);
                    sendResponse({ liveContext: null, error: error?.message || 'Live context extraction failed.' });
                });
        });
        return true;
    }

    if (message?.type === 'FETCH_GENERIC_SUBTITLE_TRACK') {
        const isExtensionSender = !sender.tab && sender.id === chrome.runtime.id;
        const tabId = Number.isInteger(sender.tab?.id)
            ? sender.tab.id
            : (isExtensionSender && Number.isInteger(message.tabId) ? message.tabId : null);
        if (typeof message.trackUrl !== 'string' || !message.trackUrl.trim()) {
            sendResponse({ segments: [], error: 'Missing subtitle track URL.' });
            return false;
        }

        fetchGenericSubtitleTrack(tabId, message.trackUrl)
            .then(result => sendResponse(result))
            .catch(error => sendResponse({ segments: [], error: error?.message || 'Subtitle fetch failed.' }));
        return true;
    }

    if (message?.type === 'PREFETCH_YOUTUBE_TRANSCRIPT') {
        const senderUrl = sender.url || sender.tab?.url || '';
        const tabId = sender.tab?.id;
        const videoId = message.videoId || extractYouTubeVideoId(senderUrl);
        if (!videoId || !Number.isInteger(tabId)) {
            sendResponse({ ok: false });
            return false;
        }
        resolveYouTubeTranscript({ tabId, pageUrl: senderUrl, videoId, allowPlayerTrigger: false })
            .then(result => sendResponse({
                ok: Boolean(result.transcript?.segments?.length),
                fromCache: Boolean(result.fromCache),
                error: result.error || null
            }))
            .catch(error => sendResponse({ ok: false, error: error?.message || 'prefetch failed' }));
        return true;
    }

    if (message?.type === 'GET_YOUTUBE_TRANSCRIPT') {
        const isExtensionSender = !sender.tab && sender.id === chrome.runtime.id;
        const tabId = Number.isInteger(sender.tab?.id)
            ? sender.tab.id
            : (isExtensionSender && Number.isInteger(message.tabId) ? message.tabId : null);
        const pageUrl = message.pageUrl || sender.url || sender.tab?.url || '';
        const videoId = message.videoId || extractYouTubeVideoId(pageUrl);

        if (!videoId) {
            sendResponse({ transcript: null, error: 'No YouTube video ID found.' });
            return false;
        }

        resolveYouTubeTranscript({
            tabId,
            pageUrl,
            videoId,
            allowPlayerTrigger: Boolean(message.allowPlayerTrigger),
            force: Boolean(message.force)
        })
            .then(result => sendResponse(result))
            .catch(error => {
                console.error('[Sidekick] YouTube transcript retrieval failed:', error);
                sendResponse({
                    transcript: null,
                    error: error?.message || 'Could not retrieve the YouTube transcript.'
                });
            });
        return true;
    }

    if (message?.type === 'GET_YOUTUBE_CAPTION_TRACKS') {
        const senderUrl = sender.url || sender.tab?.url || '';
        let senderHost = '';

        try {
            senderHost = new URL(senderUrl).hostname;
        } catch {
            sendResponse({ error: { message: 'Caption tracks must be read from a YouTube page.' } });
            return false;
        }

        if (!isYouTubeHost(senderHost) || !Number.isInteger(sender.tab?.id)) {
            sendResponse({ error: { message: 'Caption tracks must be read from an open YouTube tab.' } });
            return false;
        }

        getYouTubeCaptionTracksFromPage(sender.tab.id, senderUrl)
            .then(tracks => sendResponse({ tracks }))
            .catch(error => {
                console.error('[Sidekick] Could not read YouTube player caption tracks:', error);
                sendResponse({
                    error: {
                        message: error.message || 'Could not read YouTube player caption tracks.'
                    }
                });
            });
        return true;
    }

    if (message?.type === 'FETCH_YOUTUBE_TRANSCRIPT') {
        const senderUrl = sender.url || sender.tab?.url || '';
        let senderHost = '';

        try {
            senderHost = new URL(senderUrl).hostname;
        } catch {
            sendResponse({ error: { message: 'Transcript requests must come from a YouTube page.' } });
            return false;
        }

        if (!isYouTubeHost(senderHost) || typeof message.trackUrl !== 'string') {
            sendResponse({ error: { message: 'Transcript requests must come from a YouTube page.' } });
            return false;
        }

        fetchYouTubeTranscript(message.trackUrl, senderUrl, sender.tab?.id)
            .then((segments) => sendResponse({ segments }))
            .catch((error) => {
                console.error('[Sidekick] YouTube transcript retrieval failed:', error);
                sendResponse({
                    error: {
                        message: error.message || 'Could not retrieve the YouTube transcript.'
                    }
                });
            });
        return true;
    }

    if (message?.type !== 'ASK_AI') {
        return false;
    }

    if (typeof message.prompt !== 'string' || !message.prompt.trim()) {
        sendAIErrorResponse(sendResponse, 'A non-empty prompt is required.');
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
            'sidekickCustomInstructions',
            'sidekickAutoModels'
        ],
        async (settings) => {
            if (chrome.runtime.lastError) {
                sendAIErrorResponse(sendResponse, chrome.runtime.lastError.message);
                return;
            }

            const provider = settings.aiProvider || 'gemini';
            if (!['gemini', 'openai', 'groq', 'anthropic'].includes(provider)) {
                sendAIErrorResponse(
                    sendResponse,
                    `Unsupported AI provider: ${provider}`,
                    provider
                );
                return;
            }

            const apiKey = settings[`${provider}ApiKey`];
            const model = settings[`${provider}Model`] ||
                (provider === 'gemini' ? 'gemini-3.5-flash-lite' : '');

            if (!apiKey) {
                sendAIErrorResponse(
                    sendResponse,
                    `No ${provider} API key found.`,
                    provider
                );
                return;
            }

            if (!model) {
                sendAIErrorResponse(
                    sendResponse,
                    `No ${provider} model is configured in Sidekick Settings.`,
                    provider
                );
                return;
            }

            const customInstructions =
                typeof settings.sidekickCustomInstructions === 'string'
                    ? settings.sidekickCustomInstructions.trim().slice(0, 4000)
                    : '';
            const prompt = customInstructions
                ? `${message.prompt}\n\n[USER_PREFERENCES]\nApply these personal preferences only where they do not override factual accuracy, safety, or the active task format:\n${customInstructions}`
                : message.prompt;

            try {
                const text = await askAI(
                    prompt,
                    apiKey,
                    model,
                    provider,
                    typeof message.imageDataUrl === 'string' ? message.imageDataUrl : null
                );
                if (!text) {
                    throw new Error(`${provider} returned an empty response.`);
                }
                sendResponse({ text });
            } catch (error) {
                console.error(`Background ${provider} request failed:`, error);
                sendAIErrorResponse(
                    sendResponse,
                    error.message || `${provider} request failed.`,
                    provider
                );
            }
        }
    );

    return true;
});
