(() => {
    const {
        getText,
        isSidekickUI,
        isVisible,
        walk
    } = window.SidekickExtraction.dom;

    function readList(list) {
        return {
            type: list.tagName.toLowerCase(),
            items: Array.from(list.children)
                .filter(item => item.tagName === 'LI')
                .map(item => {
                    const clone = item.cloneNode(true);
                    clone.querySelectorAll('ul,ol').forEach(nested => nested.remove());

                    return {
                        text: getText(clone),
                        nested: Array.from(item.children)
                            .filter(child => ['UL', 'OL'].includes(child.tagName))
                            .map(readList)
                    };
                })
        };
    }

    function extractStructures(root) {
        const lists = [];
        const tables = [];
        const blockquotes = [];
        const codeBlocks = [];
        const seenCode = new Set();

        const preElements = root.matches?.('pre')
            ? [root, ...root.querySelectorAll('pre')]
            : root.querySelectorAll('pre');
        preElements.forEach(element => {
            if (!isVisible(element) || isSidekickUI(element)) return;

            const text = element.innerText.trim();
            if (!text || seenCode.has(text)) return;
            seenCode.add(text);

            const code = element.querySelector('code');
            const className = code?.className || element.className || '';
            const language = className.match(/(?:language-|lang-)([\w+-]+)/)?.[1] || null;

            codeBlocks.push({
                id: `code-${codeBlocks.length + 1}`,
                text,
                language,
                lineCount: text.split('\n').length,
                charCount: text.length,
                element
            });
        });

        walk(root, element => {
            const tag = element.tagName;

            if (
                (tag === 'UL' || tag === 'OL') &&
                !element.parentElement?.closest('ul,ol')
            ) {
                lists.push({
                    id: `list-${lists.length + 1}`,
                    ...readList(element)
                });
            }

            if (tag === 'TABLE') {
                const rows = Array.from(element.rows).map(row =>
                    Array.from(row.cells).map(cell => ({
                        text: getText(cell),
                        header: cell.tagName === 'TH'
                    }))
                );

                if (rows.length) {
                    tables.push({
                        id: `table-${tables.length + 1}`,
                        caption: getText(element.querySelector('caption')),
                        rows
                    });
                }
            }

            if (tag === 'BLOCKQUOTE') {
                const text = getText(element);
                if (text) {
                    blockquotes.push({
                        id: `quote-${blockquotes.length + 1}`,
                        text
                    });
                }
            }
        });

        document.querySelectorAll('mdn-code-example').forEach(example => {
            if (!example.shadowRoot || !root.contains(example)) return;
            const text = (example.shadowRoot.textContent || '').trim();
            if (!text || seenCode.has(text)) return;
            seenCode.add(text);

            codeBlocks.push({
                id: `code-${codeBlocks.length + 1}`,
                text,
                language: null,
                lineCount: text.split('\n').length,
                charCount: text.length,
                source: 'open-shadow-dom',
                element: example
            });
        });

        return { lists, tables, blockquotes, codeBlocks };
    }

    window.SidekickExtraction.structures = { extractStructures };
})();
