(() => {
    const { getText, walk } = window.SidekickExtraction.dom;
    const PARAGRAPH_TAGS = new Set(['P', 'FIGCAPTION', 'CAPTION', 'DT', 'DD']);

    function extractText(root) {
        const headings = [];
        const paragraphs = [];
        const sections = [];
        const stack = [];

        walk(root, element => {
            const tag = element.tagName;
            const isHeading = tag.length === 2 && tag[0] === 'H' && tag[1] >= '1' && tag[1] <= '6';
            if (!isHeading && !PARAGRAPH_TAGS.has(tag)) return;

            const text = getText(element);
            if (!text) return;

            if (isHeading) {
                const level = Number(tag[1]);

                while (stack.length && stack[stack.length - 1].level >= level) {
                    stack.pop();
                }

                const parent = stack[stack.length - 1] || null;
                const section = {
                    id: `section-${sections.length + 1}`,
                    heading: text,
                    level,
                    parentId: parent?.id || null,
                    content: [],
                    element
                };

                sections.push(section);
                headings.push({
                    id: section.id,
                    text,
                    level,
                    parentId: section.parentId,
                    element
                });
                stack.push(section);
                return;
            }

            const item = {
                id: `text-${paragraphs.length + 1}`,
                type: tag.toLowerCase(),
                text,
                sectionId: stack[stack.length - 1]?.id || null,
                element
            };

            paragraphs.push(item);
            if (stack.length) stack[stack.length - 1].content.push(text);
        });

        return { headings, paragraphs, sections };
    }

    window.SidekickExtraction.text = { extractText };
})();
