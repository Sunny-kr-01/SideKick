(() => {
    const MAX_TEXT_LENGTH = 50000;

    function limit(items, max) {
        return items.slice(0, max);
    }

    function getCoreData(root) {
        const textData = window.SidekickExtraction.text.extractText(root);
        const structureData = window.SidekickExtraction.structures.extractStructures(root);
        const text = window.SidekickExtraction.dom.getPageText(root)
            .replace(/\n{3,}/g, '\n\n')
            .trim()
            .slice(0, MAX_TEXT_LENGTH);

        return { text, textData, structureData };
    }

    function toSerializableSections(sections) {
        return limit(
            sections.map(({ element, ...section }) => ({
                ...section,
                content: section.content.join('\n').slice(0, 1200)
            })),
            60
        );
    }

    function toSerializableCodeBlocks(codeBlocks) {
        return limit(
            codeBlocks.map(({ element, ...block }) => block),
            100
        );
    }

    function extractMathEquations(root) {
        const equations = [];
        const seen = new Set();
        const addEquation = (raw, format) => {
            const text = String(raw || '').replace(/\s+/g, ' ').trim();
            if (!text || text.length > 500 || seen.has(text)) return;
            seen.add(text);
            equations.push({ format, text });
        };

        if (!root?.querySelectorAll) return equations;

        // KaTeX annotations (exact LaTeX source)
        const katexAnnotations = root.querySelectorAll('annotation[encoding="application/x-tex"]');
        for (let i = 0; i < katexAnnotations.length && equations.length < 40; i += 1) {
            addEquation(katexAnnotations[i].textContent, 'latex');
        }

        // MathJax v2 scripts & explicit data-latex / data-tex attributes
        const texNodes = root.querySelectorAll('script[type^="math/tex"], [data-latex], [data-tex]');
        for (let i = 0; i < texNodes.length && equations.length < 40; i += 1) {
            const node = texNodes[i];
            const raw = node.getAttribute('data-latex') || node.getAttribute('data-tex') || node.textContent;
            addEquation(raw, 'latex');
        }

        // Native MathML / MathJax assistive MathML (skip ones that already contain an extracted KaTeX annotation)
        const mathNodes = root.querySelectorAll('math');
        for (let i = 0; i < mathNodes.length && equations.length < 40; i += 1) {
            const node = mathNodes[i];
            if (node.querySelector('annotation[encoding="application/x-tex"]')) continue;
            const alt = node.getAttribute('alttext');
            if (alt) {
                addEquation(alt, 'latex');
            } else {
                addEquation(node.textContent, 'mathml');
            }
        }

        return equations;
    }

    function extractViewportContext(sections, paragraphs) {
        const vh = window.innerHeight || 0;
        if (!vh) return null;

        const docHeight = Math.max(
            document.documentElement?.scrollHeight || 0,
            document.body?.scrollHeight || 0
        );
        const scrollY = window.scrollY || window.pageYOffset || 0;
        const maxScroll = Math.max(0, docHeight - vh);
        const scrollPercent = maxScroll > 0 ? Math.min(100, Math.round((scrollY / maxScroll) * 100)) : 0;

        let activeHeading = '';
        let nearestAboveTop = -Infinity;
        for (const section of sections || []) {
            const el = section.element;
            if (!el?.getBoundingClientRect) continue;
            const rect = el.getBoundingClientRect();
            if (rect.height === 0 && rect.width === 0) continue;
            if (rect.top >= -20 && rect.top <= vh * 0.6) {
                activeHeading = section.heading;
                break;
            }
            if (rect.top < 0 && rect.top > nearestAboveTop) {
                nearestAboveTop = rect.top;
                activeHeading = section.heading;
            }
        }

        const visibleParts = [];
        let charCount = 0;
        for (const para of paragraphs || []) {
            const el = para.element;
            if (!el?.getBoundingClientRect || charCount >= 2000) continue;
            const rect = el.getBoundingClientRect();
            if (rect.height === 0 && rect.width === 0) continue;
            if (rect.bottom > 0 && rect.top < vh) {
                const chunk = String(para.text || '').trim().slice(0, 2000 - charCount);
                if (chunk) {
                    visibleParts.push(chunk);
                    charCount += chunk.length;
                }
            }
        }

        return {
            scrollPercent,
            activeHeading,
            visibleExcerpt: visibleParts.join('\n')
        };
    }

    function buildPageSnapshot() {
        const root = window.SidekickExtraction.dom.getContentRoot();
        const { text, textData, structureData } = getCoreData(root);
        const interactiveData = window.SidekickExtraction.interactive.extractInteractive(root);
        const mediaData = window.SidekickExtraction.media.extractMedia(root, text);
        const equations = extractMathEquations(root);
        const viewport = extractViewportContext(textData.sections, textData.paragraphs);

        const data = {
            url: location.href,
            title: document.title,
            text,
            sections: toSerializableSections(textData.sections),
            headings: limit(
                textData.headings.map(({ element, ...heading }) => heading),
                150
            ),
            paragraphs: limit(
                textData.paragraphs.map(({ element, ...paragraph }) => paragraph),
                300
            ),
            lists: limit(structureData.lists, 100),
            tables: limit(structureData.tables, 30),
            blockquotes: limit(structureData.blockquotes, 50),
            codeBlocks: toSerializableCodeBlocks(structureData.codeBlocks),
            equations: limit(equations, 40),
            viewport,
            forms: limit(interactiveData.forms, 50),
            inputs: limit(interactiveData.inputs, 200),
            buttons: limit(interactiveData.buttons, 100),
            selects: limit(interactiveData.selects, 50),
            links: limit(mediaData.links, 200),
            images: limit(mediaData.images, 100),
            videos: limit(mediaData.videos, 30),
            audios: limit(mediaData.audios, 30),
            transcripts: limit(mediaData.transcripts, 3),
            metadata: {
                language: document.documentElement.lang || '',
                description: document.querySelector('meta[name="description"]')?.content || '',
                ogTitle: document.querySelector('meta[property="og:title"]')?.content || '',
                ogDescription: document.querySelector('meta[property="og:description"]')?.content || '',
                ogType: document.querySelector('meta[property="og:type"]')?.content || '',
                siteName: document.querySelector('meta[property="og:site_name"]')?.content || '',
                author: document.querySelector('meta[name="author"]')?.content || '',
                hasVideo: Boolean(document.querySelector('video')),
                hasModalOverlay: Boolean(document.fullscreenElement || document.querySelector('[role="dialog"], [aria-modal="true"]')),
                extractedAt: Date.now(),
                version: window.SidekickExtraction.version
            },
            outline: extractSemanticOutline(document.body)
        };

        return {
            data,
            sections: textData.sections,
            codeBlocks: structureData.codeBlocks
        };
    }

    function extractPage() {
        return buildPageSnapshot().data;
    }

    function extractPageForMessage() {
        const snapshot = buildPageSnapshot();
        return {
            data: snapshot.data
        };
    }

    function extractPageForContent() {
        const root = window.SidekickExtraction.dom.getContentRoot();
        const { text, textData, structureData } = getCoreData(root);

        return {
            data: {
                url: location.href,
                title: document.title,
                text,
                sections: toSerializableSections(textData.sections),
                headings: limit(
                    textData.headings.map(({ element, ...heading }) => heading),
                    150
                ),
                paragraphs: limit(
                    textData.paragraphs.map(({ element, ...paragraph }) => paragraph),
                    300
                ),
                lists: limit(structureData.lists, 100),
                tables: limit(structureData.tables, 30),
                blockquotes: limit(structureData.blockquotes, 50),
                codeBlocks: toSerializableCodeBlocks(structureData.codeBlocks)
            },
            sections: textData.sections,
            paragraphs: textData.paragraphs,
            codeBlocks: structureData.codeBlocks
        };
    }

    // Compact, pruned semantic DOM outline for Ask AI (landmarks, headings, links, cards, buttons, dialogs, form field labels).
    // Intentionally skips wrapper divs, scripts/styles, hidden nodes, and input values (privacy).
    function extractSemanticOutline(startRoot, options = {}) {
        const { isVisible, isSidekickUI } = window.SidekickExtraction.dom;
        const maxChars = options.maxChars || 2600;
        const maxItems = options.maxItems || 120;
        const SKIP_TAGS = new Set([
            'SCRIPT', 'STYLE', 'NOSCRIPT', 'SVG', 'PATH', 'TEMPLATE',
            'IFRAME', 'CANVAS', 'META', 'LINK', 'HEAD'
        ]);
        const LANDMARK_TAGS = new Set([
            'HEADER', 'NAV', 'MAIN', 'ARTICLE', 'SECTION', 'ASIDE', 'FOOTER', 'FORM', 'DIALOG'
        ]);
        const LANDMARK_ROLES = new Set([
            'banner', 'navigation', 'main', 'region', 'complementary',
            'contentinfo', 'dialog', 'alertdialog', 'tablist', 'search'
        ]);

        const lines = [];
        const seen = new Set();
        let charCount = 0;

        const cleanLabel = (val, limitLen = 90) => String(val || '')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, limitLen);

        const pushLine = (depth, text) => {
            if (lines.length >= maxItems || charCount >= maxChars) return false;
            const trimmed = cleanLabel(text, 120);
            if (!trimmed) return true;
            const indent = '  '.repeat(Math.min(depth, 4));
            const line = `${indent}${trimmed}`;
            const dedupeKey = `${depth}:${trimmed.toLowerCase()}`;
            if (seen.has(dedupeKey)) return true;
            if (charCount + line.length + 1 > maxChars) return false;
            seen.add(dedupeKey);
            lines.push(line);
            charCount += line.length + 1;
            return true;
        };

        const getImgAlt = (el) => {
            const img = el.tagName === 'IMG' ? el : el.querySelector?.('img[alt]');
            const alt = cleanLabel(img?.getAttribute?.('alt'), 60);
            return alt && !/^data:/i.test(alt) ? alt : '';
        };

        const walk = (node, depth = 0) => {
            if (!node || lines.length >= maxItems || charCount >= maxChars) return;
            if (node.nodeType !== 1) return;
            const el = node;
            const tag = el.tagName;
            if (SKIP_TAGS.has(tag)) return;
            if (typeof isSidekickUI === 'function' && isSidekickUI(el)) return;
            if (typeof isVisible === 'function' && !isVisible(el)) return;

            const role = (el.getAttribute?.('role') || '').toLowerCase();

            // Headings (always informative)
            if (/^H[1-6]$/.test(tag)) {
                const text = cleanLabel(el.innerText || el.textContent, 100);
                if (text) pushLine(depth, `${tag.toLowerCase()}: ${text}`);
                return;
            }

            // Links (capture text or image alt for media/card grids like NetMirror/Netflix)
            if (tag === 'A') {
                const label = cleanLabel(el.getAttribute?.('aria-label') || el.innerText || el.textContent, 70);
                const imgAlt = getImgAlt(el);
                if (label && imgAlt && imgAlt.toLowerCase() !== label.toLowerCase()) {
                    pushLine(depth, `link: ${label} (img: ${imgAlt})`);
                } else if (label || imgAlt) {
                    pushLine(depth, `link: ${label || imgAlt}`);
                }
                return;
            }

            // Buttons
            if (tag === 'BUTTON' || role === 'button') {
                const label = cleanLabel(el.getAttribute?.('aria-label') || el.innerText || el.textContent, 60);
                if (label) pushLine(depth, `button: ${label}`);
                return;
            }

            // Form controls: emit label/placeholder/type only (NEVER live values!)
            if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') {
                const inputType = (el.getAttribute?.('type') || tag.toLowerCase()).toLowerCase();
                if (inputType === 'hidden' || inputType === 'password') return;
                const hint = cleanLabel(
                    el.getAttribute?.('aria-label') ||
                    el.getAttribute?.('placeholder') ||
                    el.getAttribute?.('name') ||
                    '',
                    50
                );
                pushLine(depth, `field(${inputType})${hint ? `: ${hint}` : ''}`);
                return;
            }

            // Standalone labeled images (posters, diagrams, hero images)
            if (tag === 'IMG') {
                const alt = getImgAlt(el);
                if (alt) pushLine(depth, `img: ${alt}`);
                return;
            }

            // Landmarks & dialogs add structural nesting
            const isLandmark = LANDMARK_TAGS.has(tag) || LANDMARK_ROLES.has(role);
            let nextDepth = depth;
            if (isLandmark) {
                const labelName = role && LANDMARK_ROLES.has(role) ? role : tag.toLowerCase();
                const aria = cleanLabel(el.getAttribute?.('aria-label'), 50);
                const headerLine = aria ? `${labelName} (${aria}):` : `${labelName}:`;
                pushLine(depth, headerLine);
                nextDepth = depth + 1;
            }

            const children = el.children || [];
            for (let i = 0; i < children.length; i += 1) {
                if (lines.length >= maxItems || charCount >= maxChars) break;
                walk(children[i], nextDepth);
            }
        };

        if (startRoot) walk(startRoot, 0);
        return lines.join('\n');
    }

    function findHeading(headingText) {
        const { isSidekickUI } = window.SidekickExtraction.dom;
        const normalize = value => String(value || '')
            .replace(/\s+/g, ' ')
            .trim()
            .toLowerCase();

        const target = normalize(headingText);
        const root = window.SidekickExtraction.dom.getContentRoot();
        const headings = root.matches?.('h1,h2,h3,h4,h5,h6')
            ? [root, ...root.querySelectorAll('h1,h2,h3,h4,h5,h6')]
            : root.querySelectorAll('h1,h2,h3,h4,h5,h6');

        return Array.from(headings).find(
            heading =>
                !isSidekickUI(heading) &&
                normalize(heading.innerText) === target
        ) || null;
    }

    window.SidekickExtraction.page = {
        extractPage,
        extractPageForMessage,
        extractPageForContent,
        extractSemanticOutline,
        findHeading
    };
})();