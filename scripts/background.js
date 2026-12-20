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
async function triggerAndCapturePotTimedTextUrl(tabId, videoId, preferredLanguage) {
    const results = await chrome.scripting.executeScript({
        target: { tabId },
        world: 'MAIN',
        func: async ({ targetVideoId, prefLang }) => {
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

            const prevTrack = (() => {
                try { return player.getOption('captions', 'track'); } catch { return null; }
            })();
            const hadTrack = Boolean(prevTrack && prevTrack.languageCode);

            try {
                if (typeof player.loadModule === 'function') {
                    player.loadModule('captions');
                }
                const trackList = (() => {
                    try { return player.getOption('captions', 'tracklist') || []; } catch { return []; }
                })();
                const chosen = trackList.find(t => (t.languageCode || '').toLowerCase().startsWith(prefLang)) ||
                    trackList.find(t => (t.languageCode || '').toLowerCase().startsWith('en')) ||
                    trackList[0];

                if (!chosen) return { url: '', reason: 'no tracklist' };

                player.setOption('captions', 'track', { languageCode: chosen.languageCode });
                player.setOption('captions', 'reload', true);

                // Poll resource entries briefly (up to 1.8s) for YouTube's signed timedtext request.
                const deadline = Date.now() + 1800;
                while (Date.now() < deadline) {
                    await new Promise(resolve => setTimeout(resolve, 150));
                    const found = readExistingPotUrl();
                    if (found) return { url: found, reason: 'captured' };
                }
                return { url: '', reason: 'timeout waiting for signed timedtext' };
            } catch (err) {
                return { url: '', reason: err?.message || 'player trigger failed' };
            } finally {
                try {
                    player.setOption('captions', 'track', hadTrack ? prevTrack : {});
                } catch {}
            }
        },
        args: [{ targetVideoId: videoId, prefLang: preferredLanguage || 'en' }]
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
            const triggerResult = await triggerAndCapturePotTimedTextUrl(tabId, videoId, preferredLang);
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
                        console.info(`[Sidekick] YouTube transcript retrieved via Layer 5 POT capture (${segments.length} cues).`);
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

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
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
            'sidekickCustomInstructions'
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
