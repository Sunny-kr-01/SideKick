(() => {
    const ALLOWED_TAGS = new Set([
        'P', 'BR', 'HR',
        'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
        'STRONG', 'B', 'EM', 'I', 'DEL', 'SUP', 'SUB',
        'UL', 'OL', 'LI',
        'BLOCKQUOTE', 'PRE', 'CODE',
        'A', 'TABLE', 'THEAD', 'TBODY',
        'TR', 'TH', 'TD',
        'DIV', 'SPAN'
    ]);

    const BLOCKED_TAGS = new Set([
        'SCRIPT', 'STYLE', 'IFRAME', 'OBJECT',
        'EMBED', 'FORM', 'SVG', 'VIDEO', 'AUDIO'
    ]);

    const ALLOWED_ATTRIBUTES = new Set(['href', 'title', 'class']);

    const MATH_ENV_NAMES = [
        'equation', 'equation\\*',
        'align', 'align\\*', 'aligned',
        'alignat', 'alignat\\*',
        'flalign', 'flalign\\*',
        'gather', 'gather\\*', 'gathered',
        'multline', 'multline\\*',
        'split', 'subequations',
        'cases', 'dcases', 'rcases',
        'matrix', 'pmatrix', 'bmatrix', 'Bmatrix', 'vmatrix', 'Vmatrix',
        'smallmatrix', 'array', 'CD'
    ].join('|');

    const MATH_ENV_REGEX = new RegExp(
        `^\\\\begin\\{(${MATH_ENV_NAMES})\\}([\\s\\S]*?)\\\\end\\{\\1\\}`
    );

    function escapeHtml(value) {
        return String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function isEscaped(source, index) {
        let backslashes = 0;
        for (let i = index - 1; i >= 0 && source[i] === '\\'; i -= 1) {
            backslashes += 1;
        }
        return backslashes % 2 === 1;
    }

    function extractMathExpressions(markdown) {
        const source = String(markdown ?? '');
        const tokenPrefix = `SIDEKICKMATH${Math.random().toString(36).slice(2, 8)}`;
        const items = [];
        let output = '';
        let i = 0;
        let activeFence = null;
        let atLineStart = true;

        const pushMath = (tex, displayMode, raw) => {
            const token = `@@${tokenPrefix}_${items.length}@@`;
            items.push({ token, tex: tex.trim(), displayMode, raw });
            return token;
        };

        while (i < source.length) {
            // Track fenced code blocks (``` or ~~~) so code is never parsed as math.
            if (atLineStart) {
                const rest = source.slice(i);
                const fenceMatch = rest.match(/^[ \t]*(`{3,}|~{3,})/);
                if (fenceMatch) {
                    const marker = fenceMatch[1];
                    if (!activeFence) {
                        activeFence = { char: marker[0], len: marker.length };
                    } else if (marker[0] === activeFence.char && marker.length >= activeFence.len) {
                        activeFence = null;
                    }
                    const lineEnd = source.indexOf('\n', i);
                    if (lineEnd === -1) {
                        output += source.slice(i);
                        break;
                    }
                    output += source.slice(i, lineEnd + 1);
                    i = lineEnd + 1;
                    atLineStart = true;
                    continue;
                }
            }

            if (activeFence) {
                const ch = source[i];
                output += ch;
                atLineStart = ch === '\n';
                i += 1;
                continue;
            }

            const ch = source[i];

            // Skip inline code spans (`...`, ``...``, etc.).
            if (ch === '`' && !isEscaped(source, i)) {
                let tickCount = 0;
                while (source[i + tickCount] === '`') tickCount += 1;
                const closing = '`'.repeat(tickCount);
                const closeIdx = source.indexOf(closing, i + tickCount);
                if (closeIdx !== -1) {
                    const slice = source.slice(i, closeIdx + tickCount);
                    output += slice;
                    atLineStart = slice.endsWith('\n');
                    i = closeIdx + tickCount;
                    continue;
                }
            }

            // Display math: $$ ... $$
            if (ch === '$' && source[i + 1] === '$' && !isEscaped(source, i)) {
                let closeIdx = i + 2;
                while (closeIdx < source.length) {
                    closeIdx = source.indexOf('$$', closeIdx);
                    if (closeIdx === -1) break;
                    if (!isEscaped(source, closeIdx)) break;
                    closeIdx += 2;
                }
                if (closeIdx !== -1 && closeIdx > i + 2) {
                    const tex = source.slice(i + 2, closeIdx);
                    const raw = source.slice(i, closeIdx + 2);
                    output += pushMath(tex, true, raw);
                    atLineStart = false;
                    i = closeIdx + 2;
                    continue;
                }
            }

            // Display math: \[ ... \]
            if (ch === '\\' && source[i + 1] === '[' && !isEscaped(source, i)) {
                let closeIdx = i + 2;
                while (closeIdx < source.length) {
                    closeIdx = source.indexOf('\\]', closeIdx);
                    if (closeIdx === -1) break;
                    if (!isEscaped(source, closeIdx)) break;
                    closeIdx += 2;
                }
                if (closeIdx !== -1 && closeIdx > i + 2) {
                    const tex = source.slice(i + 2, closeIdx);
                    const raw = source.slice(i, closeIdx + 2);
                    output += pushMath(tex, true, raw);
                    atLineStart = false;
                    i = closeIdx + 2;
                    continue;
                }
            }

            // Inline math: \( ... \)
            if (ch === '\\' && source[i + 1] === '(' && !isEscaped(source, i)) {
                let closeIdx = i + 2;
                while (closeIdx < source.length) {
                    closeIdx = source.indexOf('\\)', closeIdx);
                    if (closeIdx === -1) break;
                    if (!isEscaped(source, closeIdx)) break;
                    closeIdx += 2;
                }
                if (closeIdx !== -1 && closeIdx > i + 2) {
                    const tex = source.slice(i + 2, closeIdx);
                    const raw = source.slice(i, closeIdx + 2);
                    output += pushMath(tex, false, raw);
                    atLineStart = false;
                    i = closeIdx + 2;
                    continue;
                }
            }

            // Bare display LaTeX environments: \begin{align}...\end{align}, etc.
            if (ch === '\\' && source.slice(i, i + 7) === '\\begin{' && !isEscaped(source, i)) {
                const envMatch = source.slice(i).match(MATH_ENV_REGEX);
                if (envMatch) {
                    output += pushMath(envMatch[0], true, envMatch[0]);
                    atLineStart = false;
                    i += envMatch[0].length;
                    continue;
                }
            }

            // Inline math: $ ... $ (with currency guards)
            if (ch === '$' && source[i + 1] !== '$' && !isEscaped(source, i)) {
                const nextChar = source[i + 1] || '';
                if (nextChar && !/\s/.test(nextChar)) {
                    let closeIdx = i + 1;
                    let validClose = -1;
                    while (closeIdx < source.length) {
                        const c = source[closeIdx];
                        if (c === '\n') break;
                        if (c === '$' && !isEscaped(source, closeIdx)) {
                            const prevChar = source[closeIdx - 1] || '';
                            const afterChar = source[closeIdx + 1] || '';
                            if (!/\s/.test(prevChar) && !/\d/.test(afterChar)) {
                                validClose = closeIdx;
                            }
                            break;
                        }
                        closeIdx += 1;
                    }
                    if (validClose > i + 1) {
                        const tex = source.slice(i + 1, validClose);
                        const trimmedTex = tex.trim();
                        // Avoid treating plain currency ranges/prices like "$5 and $10" or "$5–$10" as math.
                        const looksLikeCurrencyOnly = /^\d[\d,.]*$/.test(trimmedTex) &&
                            !/[\\^_{}=+\-*/<>]/.test(trimmedTex);
                        const looksLikeCurrencyProse = /^\d[\d,.]*\s+[a-z]{2,}/i.test(trimmedTex) &&
                            !/[\\^_{}=]/.test(trimmedTex);
                        if (!looksLikeCurrencyOnly && !looksLikeCurrencyProse) {
                            const raw = source.slice(i, validClose + 1);
                            output += pushMath(tex, false, raw);
                            atLineStart = false;
                            i = validClose + 1;
                            continue;
                        }
                    }
                }
            }

            output += ch;
            atLineStart = ch === '\n';
            i += 1;
        }

        return { protectedMarkdown: output, mathItems: items };
    }

    function sanitizeHtml(parsedHtml) {
        const parser = new DOMParser();
        const doc = parser.parseFromString(parsedHtml, 'text/html');

        function cleanNode(node) {
            for (const child of [...node.childNodes]) {
                if (child.nodeType === Node.COMMENT_NODE) {
                    child.remove();
                    continue;
                }

                if (child.nodeType !== Node.ELEMENT_NODE) continue;

                if (!ALLOWED_TAGS.has(child.tagName)) {
                    if (BLOCKED_TAGS.has(child.tagName)) {
                        child.remove();
                    } else {
                        cleanNode(child);
                        child.replaceWith(...child.childNodes);
                    }
                    continue;
                }

                for (const attr of [...child.attributes]) {
                    const name = attr.name.toLowerCase();
                    if (!ALLOWED_ATTRIBUTES.has(name)) {
                        child.removeAttribute(attr.name);
                        continue;
                    }

                    if (name === 'href') {
                        try {
                            const url = new URL(attr.value, window.location.href);
                            if (!['http:', 'https:', 'mailto:'].includes(url.protocol)) {
                                child.removeAttribute('href');
                            }
                        } catch {
                            child.removeAttribute('href');
                        }
                    }
                }

                cleanNode(child);
            }
        }

        cleanNode(doc.body);
        return doc.body.innerHTML;
    }

    function renderMathToken(item) {
        if (window.katex && typeof window.katex.renderToString === 'function') {
            try {
                return window.katex.renderToString(item.tex, {
                    displayMode: item.displayMode,
                    throwOnError: false,
                    strict: 'ignore',
                    trust: false
                });
            } catch {
                // Fall through to safe escaped fallback.
            }
        }
        const safeRaw = escapeHtml(item.raw);
        return item.displayMode
            ? `<div class="sidekick-math-display">${safeRaw}</div>`
            : `<span class="sidekick-math-inline">${safeRaw}</span>`;
    }

    function renderSafeMarkdown(markdown) {
        const { protectedMarkdown, mathItems } = extractMathExpressions(markdown);
        const parsedHtml = marked.parse(protectedMarkdown);
        let safeHtml = sanitizeHtml(parsedHtml);

        for (const item of mathItems) {
            safeHtml = safeHtml.replace(item.token, () => renderMathToken(item));
        }

        return safeHtml;
    }

    window.SidekickMarkdown = {
        extractMathExpressions,
        renderSafeMarkdown,
        renderMathToken,
        escapeHtml
    };
})();
