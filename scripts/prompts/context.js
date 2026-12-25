(() => {
    window.SidekickPrompts = window.SidekickPrompts || {};

    function getCore() {
        return window.SidekickPrompts.CORE_INSTRUCTIONS || '';
    }

    function getTasks() {
        return window.SidekickPrompts.TASKS || {};
    }

    // Pure-JS context-mode selector (zero extra LLM call).
    // Returns one of: 'independent' | 'light' | 'contextual' | 'grounded' | 'live'
    function classifyContextMode(question, {
        hasHistory = false,
        hasSelection = false,
        hasImage = false,
        hasLiveMedia = false,
        isVideoQuestion = false,
        isYouTube = false
    } = {}) {
        const q = String(question || '').trim().toLowerCase();

        // Explicit opt-out from the current page -> independent
        if (/\b(?:ignore|forget|regardless of|unrelated to|not about)\s+(?:this|the)\s+(?:page|site|video|tab|article)\b/i.test(q) ||
            /\bnew topic\b/i.test(q)) {
            return 'independent';
        }

        // Visual screenshot or live/video/playback/course state -> live
        if (hasImage || isVideoQuestion ||
            /\b(?:episode|season|lesson|lecture|timestamp|currently\s+(?:watching|playing|open|showing)|right now|on\s+(?:the\s+)?screen|this\s+video|what\s+(?:did|does)\s+(?:he|she|they|the\s+(?:speaker|instructor|teacher|host))\s+say|transcript)\b/i.test(q)) {
            return 'live';
        }

        // Grounded full-page / exact extraction requests -> grounded
        if (/\b(?:summari[sz]e\s+(?:this|the)\s+(?:page|article|doc|document|pdf)|all\s+(?:the\s+)?(?:parameters|options|fields|items|requirements)|exact(?:ly)?|according\s+to\s+(?:this|the)\s+page|fill\s+(?:this|the)\s+form|list\s+everything|every\s+section|whole\s+page)\b/i.test(q)) {
            return 'grounded';
        }

        // Strong page-reference cues -> contextual
        if (hasSelection ||
            /\b(?:this\s+(?:page|article|section|code|snippet|error|function|method|class|formula|equation|table|form|button|paragraph|heading|example)|here|above|highlighted|selected|explain\s+this|what\s+is\s+this|what\s+does\s+this|where\s+is|find\s+on|in\s+the\s+doc)\b/i.test(q)) {
            return 'contextual';
        }

        // Generic standalone knowledge question without page cues -> independent
        const looksGeneral = /^(?:what\s+(?:is|are)|how\s+(?:does|do|can\s+i|to)|why\s+(?:does|do|is|are)|define|explain|compare|write|create|generate|give\s+me\s+(?:a|an)\s+|difference\s+between|who\s+(?:is|was|invented)|when\s+(?:did|was))\b/i.test(q);
        if (looksGeneral && !/\b(?:this|here|page|doc|video|it|that|they|these|those|above|previous)\b/i.test(q)) {
            return hasHistory && /\b(?:example|more|simpler|again|elaborate|compare|instead)\b/i.test(q)
                ? 'contextual'
                : 'independent';
        }

        // Follow-ups keep light/contextual continuity
        if (hasHistory) return isYouTube && hasLiveMedia ? 'live' : 'contextual';

        // Default: light context (don't dump 12,000 chars unnecessarily)
        return 'light';
    }

    function detectTopicReset(question) {
        const q = String(question || '').trim().toLowerCase();
        return /\b(?:forget\s+(?:that|previous|this)|new\s+topic|different\s+question|switching\s+topics|now\s+explain|unrelated)\b/i.test(q);
    }

    // For targeted video questions, pick matching transcript segments + neighbors.
    // For broad summaries, preserve wide coverage across the transcript.
    function selectTranscriptExcerpt(transcriptText, question, maxChars = 20000) {
        const text = String(transcriptText || '').trim();
        if (!text || text.length <= maxChars) return text;

        const q = String(question || '').toLowerCase();
        const isBroad = /\b(?:summari[sz]e|overview|key\s+(?:points|takeaways)|everything|full|outline|recap)\b/i.test(q);
        if (isBroad) {
            // Evenly sample across the full transcript so summaries don't miss the ending.
            const lines = text.split('\n');
            const step = Math.max(1, Math.ceil(text.length / maxChars));
            const sampled = [];
            let len = 0;
            for (let i = 0; i < lines.length && len < maxChars; i += step) {
                sampled.push(lines[i]);
                len += lines[i].length + 1;
            }
            return sampled.join('\n').slice(0, maxChars);
        }

        const keywords = [...new Set(
            q.replace(/[^a-z0-9\s]/g, ' ')
                .split(/\s+/)
                .filter(w => w.length >= 4 && !['what', 'when', 'where', 'which', 'about', 'does', 'that', 'this', 'with', 'from', 'have', 'video', 'explain', 'said', 'mention', 'talk'].includes(w))
        )];

        if (!keywords.length) {
            return text.slice(0, maxChars);
        }

        const lines = text.split('\n');
        const matched = new Set();
        lines.forEach((line, idx) => {
            const lower = line.toLowerCase();
            if (keywords.some(kw => lower.includes(kw))) {
                for (let j = Math.max(0, idx - 3); j <= Math.min(lines.length - 1, idx + 4); j += 1) {
                    matched.add(j);
                }
            }
        });

        if (!matched.size) {
            return text.slice(0, maxChars);
        }

        const sorted = [...matched].sort((a, b) => a - b);
        const chunks = [];
        let len = 0;
        let prev = -2;
        for (const idx of sorted) {
            const line = lines[idx];
            if (len + line.length + 6 > maxChars) break;
            if (idx > prev + 1 && chunks.length) chunks.push('...');
            chunks.push(line);
            len += line.length + 1;
            prev = idx;
        }
        return chunks.join('\n');
    }

    function buildHeadingPrompt({ url, title, content }) {
        return `${getCore()}

${getTasks().HEADING_EXPLAIN}

[PAGE_META]
URL: ${url || 'Unknown'}

[SECTION_HEADING]
${title || 'Untitled section'}

[SECTION_CONTENT]
${content || 'No section content was extracted.'}`;
    }

    function buildCodePrompt({ url, code }) {
        return `${getCore()}

${getTasks().CODE_EXPLAIN}

[PAGE_META]
URL: ${url || 'Unknown'}

[CODE_BLOCK]
${code || ''}`;
    }

    function buildSelectionPrompt({ url, text }) {
        return `${getCore()}

${getTasks().SELECTION_EXPLAIN}

[PAGE_META]
URL: ${url || 'Unknown'}

[USER_SELECTION]
${text || ''}`;
    }

    function buildCustomAskPrompt({ url, contextTitle, contextContent, instruction }) {
        return `${getCore()}

${getTasks().CUSTOM_ASK}

[PAGE_META]
URL: ${url || 'Unknown'}

[CONTEXT_TITLE]
${contextTitle || 'Selected context'}

[CONTEXT_CONTENT]
${contextContent || 'No context text was supplied.'}

[USER_REQUEST]
${instruction || ''}`;
    }

    function buildCheatModePrompt({ text }) {
        return `${getTasks().CHEAT_MODE}

[QUESTION]
${text || ''}`;
    }

    function buildPagePrompt({
        question,
        history = [],
        pageContext = {},
        relevantSections = [],
        structuredContext = '',
        liveContextText = '',
        videoContext = '',
        hasImage = false,
        isVideoQuestion = false,
        isYouTube = false
    }) {
        const isTopicReset = detectTopicReset(question);
        const usableHistory = isTopicReset ? [] : history;
        const selectionText = pageContext.selection?.url === pageContext.url && pageContext.selection?.text
            ? pageContext.selection.text
            : '';

        const mode = classifyContextMode(question, {
            hasHistory: usableHistory.length > 0,
            hasSelection: Boolean(selectionText),
            hasImage,
            hasLiveMedia: Boolean(liveContextText),
            isVideoQuestion,
            isYouTube
        });

        const blocks = [
            getCore(),
            getTasks().ASK_AI
        ];

        // Independent mode: don't attach bulky webpage content unnecessarily.
        if (mode !== 'independent') {
            blocks.push(`[PAGE_META]\nTitle: ${pageContext.title || 'Untitled page'}\nURL: ${pageContext.url || 'Unknown'}`);
        }

        if (mode === 'live' || (mode === 'grounded' && liveContextText)) {
            if (liveContextText) {
                blocks.push(`[LIVE_STATE]\n${liveContextText}`);
            }
        }

        if (mode !== 'independent' && pageContext.viewport) {
            const vp = pageContext.viewport;
            if ((vp.activeHeading || vp.visibleExcerpt) && (mode === 'contextual' || mode === 'grounded' || mode === 'live')) {
                blocks.push(`[VIEWPORT] (${vp.scrollPercent ?? 0}% scrolled)${vp.activeHeading ? `\nActive section: ${vp.activeHeading}` : ''}${vp.visibleExcerpt ? `\nVisible text:\n${vp.visibleExcerpt}` : ''}`);
            }
        }

        if (mode !== 'independent' && pageContext.equations?.length && (mode === 'contextual' || mode === 'grounded' || mode === 'light')) {
            const eqLines = pageContext.equations.map(eq => eq.format === 'latex' ? `\\(${eq.text}\\)` : eq.text).join('\n');
            blocks.push(`[EQUATIONS]\n${eqLines}`);
        }

        if (mode !== 'independent' && selectionText) {
            const label = pageContext.selection.source === 'live-selection'
                ? 'Currently highlighted text'
                : 'Recently captured text';
            blocks.push(`[USER_SELECTION] (${label})\n${selectionText}`);
        }

        if (mode === 'contextual' || mode === 'grounded' || mode === 'live') {
            if (relevantSections.length) {
                blocks.push(`[PAGE_SECTIONS]\n${relevantSections.map(s => `Heading: ${s.heading}\n${s.content}`).join('\n\n')}`);
            }
        }

        if ((mode === 'contextual' || mode === 'grounded' || mode === 'live') && pageContext.outline) {
            blocks.push(`[PAGE_OUTLINE]\n${pageContext.outline}`);
        }

        if (mode === 'grounded' || (mode === 'contextual' && structuredContext)) {
            if (structuredContext) {
                blocks.push(`[STRUCTURED_DATA]\n${structuredContext}`);
            }
        }

        if (mode === 'grounded') {
            const fullText = pageContext.text?.trim()
                ? pageContext.text.slice(0, 14000)
                : 'No visible page text was extracted.';
            blocks.push(`[PAGE_TEXT]\n${fullText}`);
        } else if (mode === 'contextual') {
            const excerpt = pageContext.text?.trim() ? pageContext.text.slice(0, 6000) : '';
            if (excerpt) blocks.push(`[PAGE_TEXT_EXCERPT]\n${excerpt}`);
        } else if (mode === 'light') {
            const brief = pageContext.text?.trim() ? pageContext.text.slice(0, 1800) : '';
            if (brief) blocks.push(`[PAGE_TEXT_BRIEF]\n${brief}`);
        }

        if (videoContext) {
            blocks.push(`[TRANSCRIPT]\n${videoContext}`);
        }

        if (usableHistory.length) {
            const historyLines = usableHistory
                .slice(-6)
                .map(entry => `${entry.role === 'user' ? 'User' : 'Sidekick'}: ${entry.text}`)
                .join('\n\n');
            blocks.push(`[CONVERSATION_HISTORY]\n${historyLines}`);
        }

        blocks.push(`[USER_REQUEST]\n${question}`);

        return blocks.join('\n\n');
    }

    window.SidekickPrompts.classifyContextMode = classifyContextMode;
    window.SidekickPrompts.selectTranscriptExcerpt = selectTranscriptExcerpt;
    window.SidekickPrompts.buildHeadingPrompt = buildHeadingPrompt;
    window.SidekickPrompts.buildCodePrompt = buildCodePrompt;
    window.SidekickPrompts.buildSelectionPrompt = buildSelectionPrompt;
    window.SidekickPrompts.buildCustomAskPrompt = buildCustomAskPrompt;
    window.SidekickPrompts.buildCheatModePrompt = buildCheatModePrompt;
    window.SidekickPrompts.buildPagePrompt = buildPagePrompt;
})();
