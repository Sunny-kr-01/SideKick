(() => {
    const YOUTUBE_CACHE_PREFIX = 'ytTranscript:';
    const YOUTUBE_POSITIVE_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

    function isYouTubePage(url = location.href) {
        try {
            const hostname = new URL(url).hostname.toLowerCase();
            return hostname === 'youtube.com' ||
                hostname.endsWith('.youtube.com') ||
                hostname === 'youtu.be';
        } catch {
            return false;
        }
    }

    function extractVideoId(urlString = location.href) {
        try {
            const url = new URL(urlString);
            const host = url.hostname.toLowerCase();
            if (!isYouTubePage(urlString)) return '';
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

    function readCachedTranscript(videoId = extractVideoId()) {
        if (!videoId || !chrome.storage?.session) return Promise.resolve(null);
        const key = `${YOUTUBE_CACHE_PREFIX}${videoId}`;
        return new Promise(resolve => {
            chrome.storage.session.get([key], result => {
                if (chrome.runtime.lastError) {
                    resolve(null);
                    return;
                }
                const entry = result?.[key];
                if (!entry || entry.videoId !== videoId || !entry.segments?.length) {
                    resolve(null);
                    return;
                }
                if (Date.now() - (entry.fetchedAt || 0) > YOUTUBE_POSITIVE_CACHE_TTL_MS) {
                    resolve(null);
                    return;
                }
                resolve(entry);
            });
        });
    }

    function prefetchTranscript(videoId = extractVideoId()) {
        if (!videoId) return;
        try {
            chrome.runtime.sendMessage(
                { type: 'PREFETCH_YOUTUBE_TRANSCRIPT', videoId },
                () => {
                    // Intentionally fire-and-forget; ignore channel closure.
                    void chrome.runtime.lastError;
                }
            );
        } catch {}
    }

    function discoverCaptionTracks() {
        return new Promise(resolve => {
            chrome.runtime.sendMessage(
                { type: 'GET_YOUTUBE_CAPTION_TRACKS' },
                response => {
                    const runtimeError = chrome.runtime.lastError?.message;
                    if (runtimeError) {
                        resolve({ tracks: [], error: runtimeError });
                        return;
                    }
                    if (response?.error) {
                        resolve({
                            tracks: [],
                            error: response.error.message || 'Caption-track lookup failed.'
                        });
                        return;
                    }
                    resolve({
                        tracks: Array.isArray(response?.tracks) ? response.tracks : [],
                        error: null
                    });
                }
            );
        });
    }

    window.SidekickExtraction.youtube = {
        isYouTubePage,
        extractVideoId,
        readCachedTranscript,
        prefetchTranscript,
        discoverCaptionTracks
    };
})();
