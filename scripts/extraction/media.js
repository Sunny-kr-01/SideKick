(() => {
    const {
        getText,
        getPageText,
        isVisible,
        walk
    } = window.SidekickExtraction.dom;
    const MAX_TRANSCRIPT_SEGMENTS = 1500;
    const MAX_TRANSCRIPT_CHARACTERS = 20000;

    function absoluteUrl(value) {
        if (!value) return null;
        try {
            return new URL(value, document.baseURI).href;
        } catch {
            return null;
        }
    }

    const TRANSCRIPT_SEGMENT_SELECTOR =
        'ytd-transcript-segment-renderer, yt-transcript-segment-renderer, yt-transcript-segment-view-model';
    const TRANSCRIPT_PANEL_SELECTOR =
        '[target-id="engagement-panel-searchable-transcript"], ytd-transcript-renderer, yt-transcript-renderer';

    function collectTranscriptSegments(
        scope,
        segments,
        transcriptRows,
        visitedScopes
    ) {
        if (!scope?.querySelectorAll || visitedScopes.has(scope)) return;
        visitedScopes.add(scope);

        for (const el of scope.querySelectorAll(TRANSCRIPT_SEGMENT_SELECTOR)) {
            segments.add(el);
        }

        // Only traverse nested elements inside transcript panels instead of scanning the entire page DOM.
        const panels = scope.querySelectorAll(TRANSCRIPT_PANEL_SELECTOR);
        for (const panel of panels) {
            if (panel.shadowRoot) {
                collectTranscriptSegments(panel.shadowRoot, segments, transcriptRows, visitedScopes);
            }
            for (const element of panel.querySelectorAll('[class*="segment" i], [id*="segment" i]')) {
                if (!isVisible(element)) continue;
                const elementText = getText(element.shadowRoot || element);
                const match = /^(\d{1,2}:\d{2}(?::\d{2})?)\s+(.+)$/.exec(elementText);
                if (match && elementText.length <= 1200) {
                    transcriptRows.set(`${match[1]}\n${match[2]}`, {
                        timestamp: match[1],
                        text: match[2]
                    });
                }
                if (element.shadowRoot) {
                    collectTranscriptSegments(element.shadowRoot, segments, transcriptRows, visitedScopes);
                }
            }
        }
    }

    function getTranscriptPart(segment, selector) {
        return segment.querySelector(selector) ||
            segment.shadowRoot?.querySelector(selector) ||
            null;
    }

    function extractTranscriptFromPageText(root, precomputedText) {
        const pageText = typeof precomputedText === 'string'
            ? precomputedText
            : getPageText(root);
        if (!/search transcript/i.test(pageText)) return [];

        const lines = pageText
            .split(/\r?\n/)
            .map(line => line.trim())
            .filter(Boolean);
        const segments = [];
        let characterCount = 0;

        for (let index = 0; index < lines.length; index += 1) {
            const match = /^(\d{1,2}:\d{2}(?::\d{2})?)(?:\s+(.+))?$/.exec(lines[index]);
            if (!match) continue;

            const text = (match[2] || lines[index + 1] || '').trim();
            if (!text || /^\d{1,2}:\d{2}(?::\d{2})?$/.test(text)) continue;

            const remaining = MAX_TRANSCRIPT_CHARACTERS - characterCount;
            if (remaining <= 0) break;

            segments.push({
                timestamp: match[1],
                text: text.slice(0, remaining)
            });
            characterCount += Math.min(text.length, remaining);
            if (!match[2]) index += 1;
            if (segments.length >= MAX_TRANSCRIPT_SEGMENTS) break;
        }

        return segments;
    }

    function extractYouTubeTranscripts(root, precomputedText) {
        const hostname = location.hostname?.toLowerCase() || '';
        if (hostname !== 'youtube.com' &&
            !hostname.endsWith('.youtube.com') &&
            hostname !== 'youtu.be') {
            return [];
        }

        const segmentElements = new Set();
        const transcriptRows = new Map();
        const visitedScopes = new Set();
        collectTranscriptSegments(
            document,
            segmentElements,
            transcriptRows,
            visitedScopes
        );
        if (root !== document) {
            collectTranscriptSegments(
                root,
                segmentElements,
                transcriptRows,
                visitedScopes
            );
        }

        const segments = [];
        let characterCount = 0;

        for (const element of segmentElements) {
            if (!isVisible(element)) continue;

            const timestamp = getText(getTranscriptPart(element, '#segment-timestamp'));
            const textElement = getTranscriptPart(element, '#segment-text');
            const fullText = getText(element);
            const text = getText(textElement) ||
                (timestamp ? fullText.replace(timestamp, '').trim() : fullText);
            if (!text) continue;

            const remainingCharacters =
                MAX_TRANSCRIPT_CHARACTERS - characterCount;
            if (remainingCharacters <= 0) break;

            const segmentText = text.slice(0, remainingCharacters);
            segments.push({
                timestamp,
                text: segmentText
            });
            characterCount += segmentText.length;

            if (segments.length >= MAX_TRANSCRIPT_SEGMENTS) break;
        }

        const rowSegments = [...transcriptRows.values()];
        const rowCharacterCount = rowSegments.reduce(
            (total, segment) => total + segment.text.length,
            0
        );
        if (rowCharacterCount > characterCount) {
            const boundedRows = [];
            let remainingCharacters = MAX_TRANSCRIPT_CHARACTERS;
            for (const segment of rowSegments) {
                if (remainingCharacters <= 0) break;
                const text = segment.text.slice(0, remainingCharacters);
                boundedRows.push({ ...segment, text });
                remainingCharacters -= text.length;
            }
            return [{
                id: 'youtube-transcript-visible-rows',
                title: document.title || '',
                source: 'visible-transcript-panel',
                segments: boundedRows.slice(0, MAX_TRANSCRIPT_SEGMENTS)
            }];
        }

        const pageTextSegments = extractTranscriptFromPageText(root, precomputedText);
        const domCharacterCount = segments.reduce(
            (total, segment) => total + segment.text.length,
            0
        );
        const pageTextCharacterCount = pageTextSegments.reduce(
            (total, segment) => total + segment.text.length,
            0
        );
        if (pageTextCharacterCount > domCharacterCount) {
            return [{
                id: 'youtube-transcript-visible-text',
                title: document.title || '',
                source: 'visible-transcript-panel',
                segments: pageTextSegments
            }];
        }

        if (!segments.length) return [];

        return [{
            id: 'youtube-transcript-1',
            title: document.title || '',
            source: 'visible-transcript-panel',
            segments
        }];
    }

    function extractMedia(root, precomputedText) {
        const links = [];
        const images = [];
        const videos = [];
        const audios = [];

        walk(root, element => {
            const tag = element.tagName;

            if (tag === 'A') {
                const href = absoluteUrl(element.getAttribute('href'));
                const linkText = getText(element);
                const title = element.title || '';
                if (href && (linkText || title)) {
                    links.push({
                        id: `link-${links.length + 1}`,
                        text: linkText,
                        url: href,
                        title,
                        isExternal: new URL(href).origin !== location.origin
                    });
                }
            }

            if (tag === 'IMG') {
                const src = absoluteUrl(element.currentSrc || element.getAttribute('src'));
                const alt = element.alt || '';
                const title = element.title || '';
                const caption = getText(element.closest('figure')?.querySelector('figcaption'));
                if (src && !src.startsWith('data:') && (alt || title || caption)) {
                    images.push({
                        id: `image-${images.length + 1}`,
                        src,
                        alt,
                        title,
                        caption
                    });
                }
            }

            if (tag === 'VIDEO' || tag === 'AUDIO') {
                const item = {
                    id: `${tag.toLowerCase()}-${tag === 'VIDEO' ? videos.length + 1 : audios.length + 1}`,
                    src: absoluteUrl(element.currentSrc || element.getAttribute('src')),
                    title: element.getAttribute('title') || '',
                    poster: tag === 'VIDEO' ? absoluteUrl(element.getAttribute('poster')) : null,
                    tracks: Array.from(element.querySelectorAll('track')).map(track => ({
                        kind: track.kind,
                        label: track.label,
                        language: track.srclang,
                        src: absoluteUrl(track.getAttribute('src'))
                    }))
                };

                if (tag === 'VIDEO') videos.push(item);
                else audios.push(item);
            }
        });

        return {
            links,
            images,
            videos,
            audios,
            transcripts: extractYouTubeTranscripts(root, precomputedText)
        };
    }

    window.SidekickExtraction.media = { extractMedia };
})();
