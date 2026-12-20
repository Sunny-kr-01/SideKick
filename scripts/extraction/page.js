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
            }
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
        findHeading
    };
})();