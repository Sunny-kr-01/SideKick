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

    function buildPageSnapshot() {
        const root = window.SidekickExtraction.dom.getContentRoot();
        const { text, textData, structureData } = getCoreData(root);
        const interactiveData = window.SidekickExtraction.interactive.extractInteractive(root);
        const mediaData = window.SidekickExtraction.media.extractMedia(root, text);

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