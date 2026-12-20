(() => {
    const SKIP_TAGS = new Set([
        'SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE',
        'SVG', 'CANVAS'
    ]);

    const SIDEKICK_UI_SELECTOR = [
        '.docsense-popup',
        '.docsense-selection-actions',
        '.docsense-heading-button',
        '.docsense-content-explain-button',
        '.docsense-code-explain-button',
        '#docsense-answer-dot',
        '#docsense-inline-answer'
    ].join(',');

    function isVisible(element) {
        if (!(element instanceof Element) || !element.isConnected) return false;
        if (element.hidden || element.getAttribute('aria-hidden') === 'true') return false;

        const style = getComputedStyle(element);

        return style.display !== 'none' &&
            style.visibility !== 'hidden' &&
            (style.display === 'contents' || element.getClientRects().length > 0);
    }

    function getText(element) {
        return (element?.innerText || element?.textContent || '')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function getPageText(root) {
        let text = root?.innerText || '';
        if (!root?.querySelectorAll) return text;

        const uiElements = root.querySelectorAll(SIDEKICK_UI_SELECTOR);
        for (let index = uiElements.length - 1; index >= 0; index -= 1) {
            const uiText = (uiElements[index].innerText || '').trim();
            if (!uiText) continue;

            const trimmedText = text.trimEnd();
            const uiTextIndex = trimmedText.lastIndexOf(uiText);
            if (
                uiTextIndex < 0 ||
                trimmedText.slice(uiTextIndex + uiText.length).trim()
            ) {
                continue;
            }

            text = trimmedText.slice(0, uiTextIndex).trimEnd();
        }

        return text;
    }

    function isSidekickUI(element) {
        return element instanceof Element &&
            Boolean(element.closest(SIDEKICK_UI_SELECTOR));
    }

    function getContentRoot() {
        return document.body || document.documentElement;
    }

    function walk(root, visitor) {
        if (!root || typeof visitor !== 'function') return;

        const walker = document.createTreeWalker(
            root,
            NodeFilter.SHOW_ELEMENT,
            {
                acceptNode(node) {
                    if (SKIP_TAGS.has(node.tagName)) return NodeFilter.FILTER_REJECT;
                    if (isSidekickUI(node)) return NodeFilter.FILTER_REJECT;
                    if (!isVisible(node)) return NodeFilter.FILTER_REJECT;
                    return NodeFilter.FILTER_ACCEPT;
                }
            }
        );

        if (
            isVisible(root) &&
            !isSidekickUI(root)
        ) {
            visitor(root);
        }

        let node;
        while ((node = walker.nextNode())) visitor(node);
    }

    window.SidekickExtraction.dom = {
        getContentRoot,
        isVisible,
        isSidekickUI,
        getText,
        getPageText,
        walk
    };
})();
