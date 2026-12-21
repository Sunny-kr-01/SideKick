
(() => {
    if (window.docsenseInjected) {
        return;
    }

    window.docsenseInjected = true;

    // Keep injected icons independent of extension-origin URL access.
    const injectedLogoUrl = 'data:image/png;base64,' +
        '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';

    const currentSiteHost = (() => {
        try {
            return window.location.hostname.toLowerCase().replace(/^www\./, '');
        } catch {
            return '';
        }
    })();

    let siteBlocked = false;
    let sidekickStarted = false;
    let dynamicObserver = null;
    let dynamicRefreshTimeout = null;

    let selectionMode = false;
    let cheatModeEnabled = false;

    let capturedSelection = null;
    let lastPrefetchedVideoId = '';
    const cachedTranscriptsByVideoId = new Map();

    function isHostInList(list) {
        return Boolean(currentSiteHost && Array.isArray(list) && list.includes(currentSiteHost));
    }

    function teardownSidekickUI() {
        siteBlocked = true;
        clearTimeout(dynamicRefreshTimeout);
        dynamicRefreshTimeout = null;
        if (dynamicObserver) {
            dynamicObserver.disconnect();
            dynamicObserver = null;
        }
        document.querySelectorAll(
            '.docsense-heading-button, .docsense-content-explain-button, ' +
            '.docsense-code-explain-button, .docsense-selection-actions, .docsense-popup, ' +
            '#docsense-answer-dot, #docsense-inline-answer, ' +
            '#docsense-cheat-mode-style, #docsense-response-styles, #docsense-dot-style'
        ).forEach((el) => el.remove());
        // Unwrap any code wrappers injected by Sidekick.
        document.querySelectorAll('.docsense-code-wrapper').forEach((wrapper) => {
            const parent = wrapper.parentNode;
            if (!parent) return;
            while (wrapper.firstChild) {
                parent.insertBefore(wrapper.firstChild, wrapper);
            }
            wrapper.remove();
        });
    }

    function scheduleYouTubeTranscriptPrefetch() {
        if (siteBlocked) return;
        const yt = window.SidekickExtraction?.youtube;
        if (!yt?.isYouTubePage()) return;
        const videoId = yt.extractVideoId();
        if (!videoId || videoId === lastPrefetchedVideoId) return;
        lastPrefetchedVideoId = videoId;
        yt.prefetchTranscript(videoId);
    }

    if (window.SidekickExtraction?.youtube?.isYouTubePage()) {
        // Defer slightly so initial page scripts settle, never blocking UI.
        setTimeout(scheduleYouTubeTranscriptPrefetch, 400);
        document.addEventListener('yt-navigate-finish', () => {
            lastPrefetchedVideoId = '';
            setTimeout(scheduleYouTubeTranscriptPrefetch, 250);
        });
        window.addEventListener('popstate', () => {
            setTimeout(scheduleYouTubeTranscriptPrefetch, 250);
        });
    }

    chrome.storage.session.get(['docsenseCheatModeEnabled'], (result) => {
        if (chrome.runtime.lastError) {
            console.error(
                '[Sidekick] Could not read Cheat Mode session state:',
                chrome.runtime.lastError.message
            );
            return;
        }

        cheatModeEnabled = result.docsenseCheatModeEnabled === true;
        applyCheatMode();
    });

    chrome.storage.local.get(
        ['sidekickSelectionModeEnabled', 'sidekickLastSelection'],
        (result) => {
            if (chrome.runtime.lastError) {
                console.error(
                    '[Sidekick] Could not read local settings:',
                    chrome.runtime.lastError.message
                );
                return;
            }

            selectionMode = result.sidekickSelectionModeEnabled === true;
            capturedSelection = result.sidekickLastSelection || null;
        }
    );

    function checkAndApplyBlockState() {
        chrome.storage.local.get(['sidekickBlockedHosts'], (localRes) => {
            chrome.storage.session.get(['sidekickPausedHosts'], (sessionRes) => {
                const blocked = isHostInList(localRes?.sidekickBlockedHosts) ||
                    isHostInList(sessionRes?.sidekickPausedHosts);
                if (blocked) {
                    teardownSidekickUI();
                } else if (siteBlocked || !sidekickStarted) {
                    siteBlocked = false;
                    if (!sidekickStarted) {
                        sidekickStarted = true;
                        initializeDocsense();
                        scheduleYouTubeTranscriptPrefetch();
                    } else {
                        refreshPageContent();
                        initializeDynamicPageContent();
                        applyCheatMode();
                    }
                }
            });
        });
    }

    chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName === 'session') {
            if (changes.sidekickPausedHosts) {
                checkAndApplyBlockState();
                return;
            }
            if (changes.docsenseCheatModeEnabled) {
                cheatModeEnabled =
                    changes.docsenseCheatModeEnabled.newValue === true;
                if (!siteBlocked) {
                    applyCheatMode();
                }
            }
            return;
        }

        if (areaName !== 'local') return;

        if (changes.sidekickBlockedHosts) {
            checkAndApplyBlockState();
            return;
        }

        if (changes.sidekickSelectionModeEnabled) {
            selectionMode =
                changes.sidekickSelectionModeEnabled.newValue === true;
            if (!selectionMode) {
                document.querySelectorAll('.docsense-selection-actions')
                    .forEach((el) => el.remove());
            }
        }

        if (siteBlocked) return;

        if (changes.sidekickLastSelection) {
            capturedSelection =
                changes.sidekickLastSelection.newValue || null;
        }
    });

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (siteBlocked) {
        sendResponse({ error: 'Sidekick is blocked on this site.' });
        return false;
    }
    if (message?.type === 'GET_PAGE_CONTEXT') {
        try {
            const yt = window.SidekickExtraction.youtube;
            const isYouTubePage = yt.isYouTubePage();
            const videoId = isYouTubePage ? yt.extractVideoId() : '';

            removeTranscriptInjectedButtons();
            const snapshot = window.SidekickExtraction.page.extractPageForMessage();
            // Passive read only: sees currently highlighted text even when Selection Mode is OFF,
            // without showing any popup/buttons or changing Selection Mode behavior.
            const liveSel = window.getSelection();
            const liveSelectedText = liveSel?.toString().trim() || '';
            const selection = liveSelectedText
                ? {
                    text: getSelectionContext(liveSel) || liveSelectedText.slice(0, 6000),
                    selectedText: liveSelectedText.slice(0, 4000),
                    url: window.location.href,
                    source: 'live-selection'
                }
                : (capturedSelection?.url === window.location.href
                    ? capturedSelection
                    : null);

            // Fast path: visible transcript already open, non-YouTube page, or non-video YouTube page.
            if (!isYouTubePage || !videoId || snapshot.data.transcripts?.length) {
                sendResponse({
                    ...snapshot.data,
                    videoId,
                    selection,
                    transcriptError: null
                });
                return false;
            }

            // Fast path: in-memory cache hit for current videoId (0ms).
            const memoryTranscript = cachedTranscriptsByVideoId.get(videoId);
            if (memoryTranscript?.segments?.length) {
                sendResponse({
                    ...snapshot.data,
                    videoId,
                    transcripts: [memoryTranscript],
                    selection,
                    transcriptError: null
                });
                return false;
            }

            // Non-blocking: ensure background prefetch is running for this video.
            scheduleYouTubeTranscriptPrefetch();

            // Check session cache only (local IPC, never waits for network requests!).
            yt.readCachedTranscript(videoId).then((cached) => {
                if (cached?.segments?.length) {
                    cachedTranscriptsByVideoId.set(videoId, cached);
                }
                sendResponse({
                    ...snapshot.data,
                    videoId,
                    transcripts: cached?.segments?.length ? [cached] : [],
                    selection,
                    transcriptError: null
                });
            }).catch(() => {
                sendResponse({
                    ...snapshot.data,
                    videoId,
                    selection,
                    transcriptError: null
                });
            });
            return true;
        } catch (error) {
            console.error('[Sidekick] Page extraction failed:', error);
            sendResponse({
                url: window.location.href,
                title: document.title,
                text: '',
                sections: [],
                selection: null,
                error: 'Could not extract this page.'
            });
        }

        return false;
    }

    if (
        message?.type === 'NAVIGATE_TO_SECTION' ||
        message?.type === 'GO_TO_SECTION'
    ) {
        const heading = window.SidekickExtraction.page.findHeading(message.heading);

        if (!heading) {
            sendResponse({
                error: 'Could not find that section on the current page.'
            });
            return false;
        }

        heading.scrollIntoView({
            behavior: 'smooth',
            block: 'center'
        });

        sendResponse({ ok: true });
        return false;
    }

    return false;
});

function styleInjectedButton(button) {

    button.src = injectedLogoUrl;

    button.alt = 'Sidekick';

    button.style.width = '36px';
    button.style.height = '36px';

    button.style.minWidth = '36px';
    button.style.minHeight = '36px';

    button.style.boxSizing = 'border-box';
    button.style.padding = '10px';

    button.style.display = 'inline-block';

    button.style.objectFit = 'contain';

    button.style.marginLeft = '8px';

    button.style.verticalAlign = 'middle';

    button.style.cursor = 'pointer';

    button.style.transition = 'opacity 0.16s ease';

    button.style.position = 'relative';

    button.style.top = '-1px';

    button.style.flexShrink = '0';

    button.style.zIndex = '9999';

    button.style.background =
        'transparent';

    button.style.border =
        'none';

    button.style.borderRadius =
        '0';

    button.style.margin =
        '0';

    button.style.display =
        'inline-block';

    return true;
}

function addDocsenseMaximizeButton(popup) {

    let previousStyles = null;
    let isMaximized = false;

    const button = document.createElement('button');

    button.type = 'button';
    button.className = 'docsense-maximize-btn';
    button.textContent = '⛶';
    button.title = 'Maximize';
    button.setAttribute('aria-label', 'Maximize popup');

    button.style.cssText = `
        position:absolute;
        top:10px;
        right:42px;
        width:28px;
        height:28px;
        display:flex;
        align-items:center;
        justify-content:center;
        border:1px solid rgba(255,255,255,0.18);
        border-radius:7px;
        background:rgba(255,255,255,0.08);
        color:white;
        font-size:19px;
        line-height:1;
        cursor:pointer;
        z-index:10;
        padding:0;
    `;

    button.addEventListener('mousedown', (event) => {
        event.stopPropagation();
    });

    button.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();

        if (!isMaximized) {

            // Save the popup's exact current inline styles.
            previousStyles = popup.style.cssText;

            const expandButton = popup.querySelector(
                '.docsense-expand-btn, .docsense-custom-expand'
            );

            const responseElement = popup.querySelector(
                '.docsense-response, .docsense-custom-response'
            );

            // Save the button's original display value and response area's styles.
            if (expandButton) {
                button.dataset.expandDisplay = expandButton.style.display;
                expandButton.style.display = 'none';
            }

            if (responseElement) {
                responseElement.dataset.previousMaxHeight =
                    responseElement.style.maxHeight;

                responseElement.dataset.previousMarginBottom =
                    responseElement.style.marginBottom;

                responseElement.style.setProperty('max-height', 'none', 'important');
                responseElement.style.setProperty('flex', '1', 'important');
                responseElement.style.setProperty('min-height', '0', 'important');
                responseElement.style.setProperty('margin-bottom', '0', 'important');
            }

            // Use the viewport as the reference while maximized.
            popup.style.setProperty('position', 'fixed', 'important');
            popup.style.setProperty('top', '7.5vh', 'important');
            popup.style.setProperty('left', '7.5vw', 'important');
            popup.style.setProperty('right', 'auto', 'important');
            popup.style.setProperty('bottom', 'auto', 'important');
            popup.style.setProperty('width', '85vw', 'important');
            popup.style.setProperty('height', '85vh', 'important');
            popup.style.setProperty('max-width', '85vw', 'important');
            popup.style.setProperty('max-height', '85vh', 'important');
            popup.style.setProperty('box-sizing', 'border-box', 'important');
            popup.style.setProperty('overflow-y', 'auto', 'important');
            popup.style.setProperty('overflow-x', 'hidden', 'important');
            popup.style.setProperty('z-index', '2147483647', 'important');

            isMaximized = true;

            button.innerHTML = `
                <svg width="20" height="20" viewBox="0 0 24 24"
                     fill="none" stroke="currentColor" stroke-width="2.5"
                     stroke-linecap="round" stroke-linejoin="round">
                    <rect x="2.5" y="2.5" width="19" height="19" rx="3"/>
                    <path d="M7 7L13 13"/>
                    <path d="M7 13H13V7"/>
                </svg>
            `;
            button.title = 'Restore previous size';
            button.setAttribute('aria-label', 'Restore previous size');

        } else {

            // Restore the exact styles from before maximizing.
            popup.style.cssText = previousStyles;

            const expandButton = popup.querySelector(
                '.docsense-expand-btn, .docsense-custom-expand'
            );

            const responseElement = popup.querySelector(
                '.docsense-response, .docsense-custom-response'
            );

            if (expandButton) {
                expandButton.style.display =
                    button.dataset.expandDisplay || '';
            }

            if (responseElement) {
                responseElement.style.maxHeight =
                    responseElement.dataset.previousMaxHeight || '';

                responseElement.style.flex = '';
                responseElement.style.minHeight = '';

                responseElement.style.marginBottom =
                    responseElement.dataset.previousMarginBottom || '';
            }

            isMaximized = false;

            button.textContent = '⛶';
            button.title = 'Maximize';
            button.setAttribute('aria-label', 'Maximize popup');
        }
    });

    // Ensure the button is positioned relative to the popup.
    if (getComputedStyle(popup).position === 'static') {
        popup.style.position = 'relative';
    }

    // Pin button: prevents outside clicks from closing the popup.
    const pinButton = document.createElement('button');

    pinButton.type = 'button';
    pinButton.className = 'docsense-pin-btn';
    pinButton.innerHTML = `
        <svg width="17" height="17" viewBox="0 0 24 24"
             fill="none" stroke="currentColor"
             stroke-width="1.8" stroke-linecap="round"
             stroke-linejoin="round" aria-hidden="true">
            <path d="m16 3 5 5-4 1-4 4-1 4-3-3-3-3 4-1z"/>
            <path d="m10 14-7 7"/>
        </svg>
    `;
    pinButton.title = 'Pin popup';
    pinButton.setAttribute('aria-label', 'Pin popup');

    pinButton.style.cssText = `
        position:absolute;
        top:10px;
        right:76px;
        width:28px;
        height:28px;
        display:flex;
        align-items:center;
        justify-content:center;
        border:1px solid rgba(255,255,255,0.18);
        border-radius:7px;
        background:rgba(255,255,255,0.08);
        color:white;
        font-size:20px;
        line-height:1;
        cursor:pointer;
        z-index:10;
        padding:0;
    `;

    pinButton.addEventListener('mousedown', (event) => {
        event.stopPropagation();
    });

    pinButton.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();

        const isPinned = popup.dataset.pinned === 'true';
        const nextPinned = !isPinned;

        popup.dataset.pinned = String(nextPinned);

        pinButton.innerHTML = nextPinned
            ? `<svg width="17" height="17" viewBox="0 0 24 24"
                   fill="none" stroke="currentColor"
                   stroke-width="1.8" stroke-linecap="round"
                   stroke-linejoin="round" aria-hidden="true">
                   <path d="m16 3 5 5-4 1-4 4-1 4-3-3-3-3 4-1z"/>
                   <path d="m10 14-7 7"/>
                   <path d="m4 4 16 16"/>
               </svg>`
            : `<svg width="17" height="17" viewBox="0 0 24 24"
                   fill="none" stroke="currentColor"
                   stroke-width="1.8" stroke-linecap="round"
                   stroke-linejoin="round" aria-hidden="true">
                   <path d="m16 3 5 5-4 1-4 4-1 4-3-3-3-3 4-1z"/>
                   <path d="m10 14-7 7"/>
               </svg>`;
        pinButton.title = nextPinned ? 'Unpin popup' : 'Pin popup';
        pinButton.setAttribute(
            'aria-label',
            nextPinned ? 'Unpin popup' : 'Pin popup'
        );

        pinButton.style.background = nextPinned
            ? 'rgba(139,92,246,0.25)'
            : 'rgba(255,255,255,0.08)';

        pinButton.style.borderColor = nextPinned
            ? 'rgba(139,92,246,0.9)'
            : 'rgba(255,255,255,0.18)';

        pinButton.style.color = nextPinned ? '#c4b5fd' : 'white';

        pinButton.style.boxShadow = nextPinned
            ? '0 0 12px rgba(139,92,246,0.35)'
            : 'none';
    });

    popup.appendChild(pinButton);
    popup.appendChild(button);
}

function removeExistingPopup() {

    document
        .querySelectorAll('.docsense-popup')
        .forEach((popup) => popup.remove());

}

function enablePopupDragging(popup, ignoreSelector = '') {
    let isDragging = false;
    let offsetX = 0;
    let offsetY = 0;

    function onMouseDown(event) {
        if (event.button !== 0 || !(event.target instanceof Element)) {
            return;
        }

        if (
            event.target.closest(
                '.docsense-response, .docsense-custom-response, ' +
                '.docsense-custom-input, button, textarea, input, a'
            )
        ) {
            return;
        }

        if (
            ignoreSelector &&
            event.target.closest(ignoreSelector)
        ) {
            return;
        }

        if (window.getSelection()?.toString()) return;

        const rect = popup.getBoundingClientRect();
        isDragging = true;
        offsetX = event.clientX - rect.left;
        offsetY = event.clientY - rect.top;

        popup.style.position = 'fixed';
        popup.style.left = `${rect.left}px`;
        popup.style.top = `${rect.top}px`;
        popup.style.right = 'auto';
        popup.style.bottom = 'auto';

        event.preventDefault();
    }

    function onMouseMove(event) {
        if (!isDragging || !popup.isConnected) return;

        const maxLeft = Math.max(0, window.innerWidth - popup.offsetWidth);
        const maxTop = Math.max(0, window.innerHeight - popup.offsetHeight);

        popup.style.left =
            `${Math.max(0, Math.min(event.clientX - offsetX, maxLeft))}px`;

        popup.style.top =
            `${Math.max(0, Math.min(event.clientY - offsetY, maxTop))}px`;
    }

    function onMouseUp() {
        isDragging = false;
    }

    popup.addEventListener('mousedown', onMouseDown);
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);

    const observer = new MutationObserver(() => {
        if (!popup.isConnected) {
            popup.removeEventListener('mousedown', onMouseDown);
            document.removeEventListener('mousemove', onMouseMove);
            document.removeEventListener('mouseup', onMouseUp);
            observer.disconnect();
        }
    });

    observer.observe(document.documentElement, {
        childList: true,
        subtree: true
    });
}

function createAssistantPopup(x, y, headingText) {

    removeExistingPopup();

    const popup =
        document.createElement('div');

    popup.classList.add(
        'docsense-popup'
    );

    const popupWidth = 420;

    let left =
        x + window.scrollX;

    if (
        left + popupWidth >
        window.innerWidth
    ) {
        left =
            window.innerWidth -
            popupWidth -
            20;
    }

    popup.style.position = 'absolute';

    popup.style.top =
        `${y + window.scrollY}px`;

    popup.style.left =
        `${left}px`;

    popup.style.width = '420px';

    popup.style.maxWidth = '90vw';

    popup.style.maxHeight = '420px';

    popup.style.overflowY = 'auto';

    popup.style.padding = '16px';

    popup.style.borderRadius = '16px';

    popup.style.background =
        'rgba(20,20,20,0.92)';

    popup.style.backdropFilter =
        'blur(12px)';

    popup.style.color = 'white';

    popup.style.fontSize = '14px';

    popup.style.lineHeight = '1.6';

    popup.style.zIndex = '999999';

    popup.style.boxShadow =
        '0 8px 24px rgba(0,0,0,0.35)';

    popup.style.border =
        '1px solid rgba(255,255,255,0.08)';

    popup.style.fontFamily =
        'sans-serif';

    popup.innerHTML = `
        <div style="
            display:flex;
            justify-content:space-between;
            align-items:center;
            margin-bottom:12px;
        ">

            <div style="
                font-weight:700;
                font-size:18px;
            ">
                Sidekick
            </div>

            <div class="docsense-close-btn" style="
                position:absolute;
                top:10px;
                right:10px;
                width:28px;
                height:28px;
                min-width:28px;
                min-height:28px;
                display:flex;
                align-items:center;
                justify-content:center;
                box-sizing:border-box;
                flex-shrink:0;
                padding:0;
                margin:0;
                border:none;
                border-radius:0;
                background:transparent;
                color:white;
                cursor:pointer;
                opacity:0.7;
                font-size:22px;
                line-height:1;
            ">
                ×
            </div>

        </div>

        <div style="
            font-size:16px;
            font-weight:600;
            margin-bottom:10px;
        ">
            ${escapeCustomHTML(headingText)}
        </div>

        <div
            class="docsense-response"
            style="
                opacity:0.9;
                margin-bottom:16px;
                max-height:240px;
                overflow-y:auto;
                padding-right:4px;
            "
        >
            Thinking...
        </div>

        <button class="docsense-expand-btn" style="
            width:100%;
            padding:12px;
            border:none;
            border-radius:12px;
            cursor:pointer;
            background:#8b5cf6;
            color:white;
            font-weight:600;
            font-size:14px;
        ">
            Expand
        </button>
    `;

    popup
        .querySelector(
            '.docsense-close-btn'
        )
        .addEventListener(
            'click',
            () => {
                popup.remove();
            }
        );

    popup
        .querySelector(
            '.docsense-expand-btn'
        )
        .addEventListener(
            'click',
            (event) => {

                event.stopPropagation();

                const expandButton = popup.querySelector('.docsense-expand-btn');

                expandButton.style.display = 'none';

                popup.style.height = '75vh';

                popup.style.width = '620px';

                popup.style.maxWidth = '95vw';

                popup.style.maxHeight = '80vh';

                popup
                    .querySelector(
                        '.docsense-response'
                    )
                    .style.maxHeight = '60vh';

                const currentLeft =
                    parseInt(popup.style.left);

                if (
                    currentLeft + 620 >
                    window.innerWidth
                ) {
                    popup.style.left =
                        `${window.innerWidth - 640}px`;
                }

            }
        );

    document.body.appendChild(popup);
    addDocsenseMaximizeButton(popup);

    enablePopupDragging(popup, '.docsense-close-btn');

}


function openCustomPromptDialog(x, y, contextTitle, contextContent) {

    removeExistingPopup();

    const popup = document.createElement('div');
    popup.className = 'docsense-popup docsense-custom-dialog';

    popup.style.cssText = `
        position:fixed;
        top:${Math.max(12, Math.min(y, window.innerHeight - 340))}px;
        left:${Math.max(12, Math.min(x, window.innerWidth - 440))}px;
        width:420px;
        max-width:calc(100vw - 24px);
        max-height:80vh;
        overflow-y:auto;
        box-sizing:border-box;
        padding:16px;
        border-radius:16px;
        background:rgba(20,20,20,0.97);
        color:white;
        font:14px/1.6 sans-serif;
        z-index:999999;
        box-shadow:0 8px 24px rgba(0,0,0,0.35);
        border:1px solid rgba(255,255,255,0.12);
    `;

    popup.innerHTML = `
        <div class="docsense-custom-header"
             style="display:flex;
                    justify-content:space-between;
                    align-items:center;
                    margin-bottom:12px">
            <div style="font-weight:700;font-size:18px">Sidekick</div>
            <button type="button" class="docsense-custom-close"
                aria-label="Close"
                style="
                    position:absolute;
                    top:10px;
                    right:10px;
                    width:28px;
                    height:28px;
                    min-width:28px;
                    min-height:28px;
                    display:flex;
                    align-items:center;
                    justify-content:center;
                    box-sizing:border-box;
                    padding:0;
                    margin:0;
                    border:none;
                    border-radius:0;
                    background:transparent;
                    color:white;
                    font-size:22px;
                    font-weight:400;
                    line-height:1;
                    cursor:pointer;
                    opacity:0.85;
                ">×</button>
        </div>

        <div style="margin-bottom:10px;color:#c4b5fd">
            Custom Prompt
        </div>

        <div style="font-size:12px;opacity:.7;margin-bottom:8px">
            Context: ${escapeCustomHTML(contextTitle)}
        </div>

        <div class="docsense-prompt-row"
             style="display:flex;align-items:flex-end;gap:10px;margin-top:4px">

            <textarea class="docsense-custom-input"
                placeholder="Ask a follow-up question..."
                rows="1"
                style="flex:1;width:0;min-width:0;height:44px;min-height:44px;
                       max-height:140px;box-sizing:border-box;padding:11px 12px;
                       border:1px solid #444;border-radius:12px;
                       background:#111;color:white;resize:none;
                       overflow-y:hidden;font:inherit;line-height:1.5"></textarea>

            <button type="button" class="docsense-custom-ask"
                style="flex-shrink:0;height:44px;padding:0 16px;
                       border:0;border-radius:12px;background:#8b5cf6;
                       color:white;font-weight:600;font-size:14px;
                       cursor:pointer;white-space:nowrap">
                Ask Sidekick
            </button>

        </div>

        <div class="docsense-custom-response"
             style="margin-top:14px;max-height:300px;overflow-y:auto;
                    overflow-wrap:anywhere"></div>

        <button type="button" class="docsense-custom-expand"
            style="width:100%;margin-top:12px;padding:12px;border:0;
                   border-radius:10px;background:#8b5cf6;color:white;
                   font-weight:600;font-size:14px;cursor:pointer">
            Expand
        </button>
    `;

    document.body.appendChild(popup);
    addDocsenseMaximizeButton(popup);

    enablePopupDragging(
        popup,
        '.docsense-custom-close, .docsense-custom-ask, .docsense-custom-expand'
    );

    const input = popup.querySelector('.docsense-custom-input');

    function resizeCustomInput() {
        input.style.height = '44px';

        const maxHeight = 140;
        const nextHeight = Math.min(input.scrollHeight, maxHeight);

        input.style.height = `${nextHeight}px`;

        input.style.overflowY =
            input.scrollHeight > maxHeight ? 'auto' : 'hidden';
    }

    input.addEventListener('input', resizeCustomInput);

    const askButton = popup.querySelector('.docsense-custom-ask');
    const responseElement =
        popup.querySelector('.docsense-custom-response');
    const expandButton =
        popup.querySelector('.docsense-custom-expand');

    expandButton.addEventListener('click', (event) => {
        event.stopPropagation();

        popup.style.width = '620px';
        popup.style.maxWidth = '95vw';
        popup.style.height = '75vh';
        popup.style.maxHeight = '80vh';

        responseElement.style.maxHeight = '60vh';

        expandButton.style.display = 'none';

        // Keep the enlarged popup inside the viewport.
        const rect = popup.getBoundingClientRect();

        if (rect.right > window.innerWidth) {
            popup.style.left = `${Math.max(12, window.innerWidth - rect.width - 12)}px`;
        }

        if (rect.bottom > window.innerHeight) {
            popup.style.top = `${Math.max(12, window.innerHeight - rect.height - 12)}px`;
        }
    });

    popup.querySelector('.docsense-custom-close')
        .addEventListener('click', (event) => {
            event.stopPropagation();
            popup.remove();
        });

    // Interactions inside this popup must not trigger page-level handlers.
    popup.addEventListener('click', (event) => {
        event.stopPropagation();
    });

    askButton.addEventListener('click', async (event) => {

        event.stopPropagation();

        const instruction = input.value.trim();

        if (!instruction) {
            responseElement.innerText =
                'Please enter an instruction first.';
            input.focus();
            return;
        }

        askButton.disabled = true;
        askButton.innerText = 'Thinking...';
        responseElement.innerText = 'Thinking...';

        const prompt = window.SidekickPrompts.buildCustomAskPrompt({
            url: window.location.href,
            contextTitle,
            contextContent,
            instruction
        });

        try {

            const answer = await askAI(
                prompt,
                (partial) => renderStreamingResponse(responseElement, partial)
            );

            if (!popup.isConnected) return;

            await displayDocsenseResponse(
                responseElement,
                String(answer)
            );

        } catch (error) {

            console.error('Docsense custom prompt error:', error);

            responseElement.innerText =
                'Could not get a response. Please try again.';

        } finally {

            askButton.disabled = false;
            askButton.innerText = 'Ask Sidekick';

        }
    });

    input.focus();
}

function escapeCustomHTML(value) {

    const element = document.createElement('span');
    element.textContent = String(value ?? '');

    return element.innerHTML;
}

function renderSafeMarkdown(markdown) {
    if (window.SidekickMarkdown?.renderSafeMarkdown) {
        return window.SidekickMarkdown.renderSafeMarkdown(markdown);
    }
    const element = document.createElement('div');
    element.textContent = String(markdown ?? '');
    return element.innerHTML;
}

let katexStylesheetPromise;

function loadKaTeX() {
    if (!window.katex || !window.renderMathInElement) {
        return Promise.reject(
            new Error('KaTeX scripts are not loaded in the extension context.')
        );
    }

    if (katexStylesheetPromise) {
        return katexStylesheetPromise;
    }

    const existingStylesheet =
        document.querySelector('#docsense-katex-css');

    if (existingStylesheet?.sheet) {
        katexStylesheetPromise = Promise.resolve();
        return katexStylesheetPromise;
    }

    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = chrome.runtime.getURL('libs/katex/katex.min.css');
    css.id = 'docsense-katex-css';

    katexStylesheetPromise = new Promise((resolve, reject) => {
        css.onload = resolve;
        css.onerror = () => {
            css.remove();
            katexStylesheetPromise = undefined;
            reject(new Error('Could not load the KaTeX stylesheet.'));
        };

        if (existingStylesheet) {
            existingStylesheet.remove();
        }

        document.head.appendChild(css);
    });

    return katexStylesheetPromise;
}

async function renderDocsenseMath(element) {
    try {
        await loadKaTeX();
    } catch (error) {
        console.error('[Sidekick] KaTeX loading error:', error);
    }
}

const streamingRenderState = new WeakMap();

async function displayDocsenseResponse(element, response) {
    const renderState = streamingRenderState.get(element);
    if (renderState) {
        renderState.version += 1;
        renderState.scheduled = false;
    }

    await renderDocsenseMath(element);
    if (!element.isConnected) return;
    element.innerHTML = renderSafeMarkdown(String(response ?? ''));
}

function renderStreamingResponse(element, markdown) {
    if (!element.isConnected) return;

    // Load KaTeX stylesheet lazily once so streamed math renders cleanly in real time.
    loadKaTeX().catch(() => {});

    let renderState = streamingRenderState.get(element);
    if (!renderState) {
        renderState = {
            version: 0,
            scheduled: false,
            markdown: ''
        };
        streamingRenderState.set(element, renderState);
    }

    renderState.markdown = markdown;
    if (renderState.scheduled) return;

    renderState.scheduled = true;
    const version = renderState.version;
    requestAnimationFrame(() => {
        if (renderState.version !== version) return;
        renderState.scheduled = false;
        if (element.isConnected) {
            element.innerHTML = renderSafeMarkdown(renderState.markdown);
        }
    });
}

function buildHeadingPrompt(title, content) {
    return window.SidekickPrompts.buildHeadingPrompt({
        url: window.location.href,
        title,
        content
    });
}

function buildCodePrompt(code) {
    return window.SidekickPrompts.buildCodePrompt({
        url: window.location.href,
        code
    });
}

function buildSelectionPrompt(text) {
    return window.SidekickPrompts.buildSelectionPrompt({
        url: window.location.href,
        text
    });
}

function askAI(prompt, onChunk) {
    return new Promise((resolve) => {
        let streamPort;
        let streamedText = '';
        let settled = false;

        const resolveError = (errorMessage) => {
            resolve(errorMessage);
        };

        try {
            streamPort = chrome.runtime.connect({ name: 'ASK_AI_STREAM' });
            streamPort.onMessage.addListener((message) => {
                if (settled) return;

                if (message.type === 'chunk') {
                    streamedText += message.text;
                    if (typeof onChunk === 'function') {
                        onChunk(streamedText);
                    }
                    return;
                }

                settled = true;
                if (message.type === 'error') {
                    resolveError(
                        message.error?.message ||
                        'Sidekick received an unspecified error from the AI provider. Check your provider settings and try again.'
                    );
                } else if (message.type === 'complete') {
                    resolve(
                        streamedText ||
                        'The AI provider completed the request without returning a response. Try again or choose another model.'
                    );
                } else {
                    resolve('The AI response stream ended unexpectedly. Try again.');
                }
                streamPort.disconnect();
            });

            streamPort.onDisconnect.addListener(() => {
                if (settled) return;
                settled = true;
                const runtimeError = chrome.runtime.lastError;
                if (runtimeError) console.error(runtimeError);
                resolve(
                    'Sidekick could not contact its background service. Reload the extension and refresh this page, then try again.'
                );
            });

            streamPort.postMessage({
                type: 'ASK_AI_STREAM',
                prompt
            });
        } catch (error) {
            console.error('Could not start AI response stream:', error);
            resolve(
                'Sidekick could not start the AI request. Reload the extension and try again.'
            );
        }
    });
}

function isYouTubePage() {
    try {
        const hostname = new URL(location.href).hostname.toLowerCase();
        return hostname === 'youtube.com' ||
            hostname.endsWith('.youtube.com') ||
            hostname === 'youtu.be';
    } catch {
        return false;
    }
}

function isYouTubeTranscriptContent(element) {
    if (!isYouTubePage() || !(element instanceof Element)) return false;

    const isTranscriptHeadingText = candidate => {
        const text = (candidate?.innerText || candidate?.textContent || '')
            .replace(/\s+/g, ' ')
            .trim();
        return /^transcript$/i.test(text) || /^chapter\s+\d+\b/i.test(text);
    };
    if (isTranscriptHeadingText(element) ||
        isTranscriptHeadingText(element.parentElement)) {
        return true;
    }

    const heading = element.matches('h1,h2,h3,h4,h5,h6')
        ? element
        : element.closest('h1,h2,h3,h4,h5,h6');
    const headingText = (heading?.innerText || heading?.textContent || '')
        .replace(/\s+/g, ' ')
        .trim();
    if (/^(transcript|chapter\s+\d+\b)/i.test(headingText)) return true;

    const selector =
        'ytd-transcript-renderer, yt-transcript-renderer, ' +
        'ytd-transcript-segment-list-renderer, ' +
        'ytd-transcript-segment-renderer, yt-transcript-segment-renderer, ' +
        'yt-transcript-segment-view-model, ' +
        '[target-id="engagement-panel-searchable-transcript"], ' +
        '[id*="transcript" i], [class*="transcript" i]';
    return Boolean(element.closest(selector));
}

function removeTranscriptInjectedButtons() {
    if (!isYouTubePage()) return;

    document.querySelectorAll(
        '.docsense-heading-button, .docsense-content-explain-button, ' +
        '.docsense-code-explain-button'
    ).forEach(button => {
        if (isYouTubeTranscriptContent(button)) button.remove();
    });

    document.querySelectorAll('.docsense-code-wrapper').forEach(wrapper => {
        if (!isYouTubeTranscriptContent(wrapper)) return;

        const code = wrapper.querySelector('pre');
        if (code) wrapper.replaceWith(code);
    });
}

function injectHeadingButtons(sections) {
    sections.forEach((sectionData) => {
        const headingElement = sectionData.element;
        if (!['H1', 'H2'].includes(headingElement?.tagName)) return;
        if (isYouTubeTranscriptContent(headingElement)) return;

        if (
            headingElement.querySelector(
                '.docsense-heading-button'
            )
        ) {
            return;
        }

        const button =
            document.createElement('img');

        button.classList.add(
            'docsense-heading-button'
        );

        if (!styleInjectedButton(button)) {
            return;
        }

        button.addEventListener(
            'click',
            async (event) => {

                event.stopPropagation();

                const rect =
                    button.getBoundingClientRect();

                createAssistantPopup(
                    rect.right + 12,
                    rect.top + 4,
                    sectionData.heading
                );

                const popup =
                    document.querySelector(
                        '.docsense-popup'
                    );

                const responseElement =
                    popup.querySelector(
                        '.docsense-response'
                    );

                const combinedContent =
                    sectionData.heading +
                    '\n\n' +
                    sectionData.content.join('\n\n');



                const prompt =
                    buildHeadingPrompt(
                        sectionData.heading,
                        combinedContent
                    );

                const aiResponse =
                    await askAI(
                        prompt,
                        (partial) => renderStreamingResponse(
                            responseElement,
                            partial
                        )
                    );



                await displayDocsenseResponse(
                    responseElement,
                    typeof aiResponse === 'string'
                        ? aiResponse
                        : JSON.stringify(
                            aiResponse,
                            null,
                            2
                        )
                );

            }
        );


        button.addEventListener('contextmenu', (event) => {

            event.preventDefault();
            event.stopPropagation();

            const rect = button.getBoundingClientRect();

            const combinedContent =
                sectionData.heading +
                '\n\n' +
                sectionData.content.join('\n\n');

            openCustomPromptDialog(
                rect.right + 8,
                rect.top,
                sectionData.heading,
                combinedContent
            );

        });

        headingElement.appendChild(button);

    });

}

function injectTestExplainButton(element, contentType, content) {
    if (isYouTubeTranscriptContent(element)) return;

    if (Array.from(element.children).some(child =>
        child.classList.contains('docsense-content-explain-button')
    )) {
        return;
    }

    const button = document.createElement('img');
    button.classList.add('docsense-content-explain-button');
    if (!styleInjectedButton(button)) return;

    const typeLabel =
        contentType.charAt(0).toUpperCase() + contentType.slice(1);
    const label = `${typeLabel} Explanation`;
    button.alt = `Explain ${typeLabel}`;
    button.title = `Explain ${typeLabel}`;
    button.style.width = '28px';
    button.style.height = '28px';
    button.style.minWidth = '28px';
    button.style.minHeight = '28px';
    button.style.padding = '4px';
    button.style.marginLeft = '4px';
    button.style.verticalAlign = 'middle';

    button.addEventListener('click', async (event) => {
        event.stopPropagation();

        const rect = button.getBoundingClientRect();
        createAssistantPopup(
            rect.right + 12,
            rect.top + 4,
            label
        );

        const popup = document.querySelector('.docsense-popup');
        const responseElement = popup.querySelector('.docsense-response');
        const aiResponse = await askAI(
            buildHeadingPrompt(label, content),
            partial => renderStreamingResponse(responseElement, partial)
        );

        await displayDocsenseResponse(
            responseElement,
            typeof aiResponse === 'string'
                ? aiResponse
                : JSON.stringify(aiResponse, null, 2)
        );
    });

    button.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        event.stopPropagation();

        const rect = button.getBoundingClientRect();
        openCustomPromptDialog(
            rect.right + 8,
            rect.top,
            label,
            content
        );
    });

    element.appendChild(button);
}

function injectParagraphButtons(paragraphs) {
    paragraphs.forEach((paragraph) => {
        if (!paragraph.element?.isConnected) return;
        injectTestExplainButton(
            paragraph.element,
            paragraph.type,
            paragraph.text
        );
    });
}

function injectListButtons() {
    document.querySelectorAll('ul,ol').forEach((list) => {
        if (
            !window.SidekickExtraction.dom.isVisible(list) ||
            window.SidekickExtraction.dom.isSidekickUI(list)
        ) {
            return;
        }

        const items = Array.from(list.children)
            .filter(item => item.tagName === 'LI');
        const lastItem = items[items.length - 1];
        if (!lastItem) return;

        injectTestExplainButton(
            lastItem,
            'List',
            window.SidekickExtraction.dom.getText(list)
        );
    });
}

function injectCodeButtons(codeBlocks) {

    codeBlocks.forEach((codeData) => {

        const codeElement = codeData.element;
        if (!codeElement?.parentElement || !codeElement.parentNode) return;
        if (isYouTubeTranscriptContent(codeElement)) return;

        let wrapper = codeElement.parentElement;

        if (!wrapper?.classList.contains('docsense-code-wrapper')) {
            wrapper = document.createElement('div');
            wrapper.className = 'docsense-code-wrapper';
            wrapper.style.position = 'relative';
            wrapper.style.display = 'block';

            codeElement.parentNode.insertBefore(wrapper, codeElement);
            wrapper.appendChild(codeElement);
        }

        if (wrapper.querySelector('.docsense-code-explain-button')) return;

        const button =
            document.createElement('img');

        button.classList.add('docsense-code-explain-button');
        if (!styleInjectedButton(button)) {
            return;
        }

        button.style.position = 'absolute';
        button.style.top = '10px';
        button.style.right = '10px';
        button.style.zIndex = '99999';

        button.addEventListener(
            'click',
            async (event) => {

                event.stopPropagation();

                const rect =
                    button.getBoundingClientRect();

                createAssistantPopup(
                    rect.right + 12,
                    rect.top + 4,
                    'Code Explanation'
                );

                const popup =
                    document.querySelector(
                        '.docsense-popup'
                    );

                const responseElement =
                    popup.querySelector(
                        '.docsense-response'
                    );



                const prompt =
                    buildCodePrompt(
                        codeData.text
                    );

                const aiResponse =
                    await askAI(
                        prompt,
                        (partial) => renderStreamingResponse(
                            responseElement,
                            partial
                        )
                    );



                await displayDocsenseResponse(
                    responseElement,
                    typeof aiResponse === 'string'
                        ? aiResponse
                        : JSON.stringify(
                            aiResponse,
                            null,
                            2
                        )
                );

            }
        );


        button.addEventListener('contextmenu', (event) => {

            event.preventDefault();
            event.stopPropagation();

            const rect = button.getBoundingClientRect();

            openCustomPromptDialog(
                rect.right + 8,
                rect.top,
                'Code Explanation',
                codeData.text
            );

        });


        wrapper.appendChild(button);

    });

}

function extractRichTextFromNode(root) {
    if (!root) return '';
    const clone = root.cloneNode(true);
    const wrap = document.createElement('div');
    wrap.appendChild(clone);

    wrap.querySelectorAll('.katex-display, .katex').forEach((node) => {
        const isDisplay = node.classList.contains('katex-display');
        const annotation = node.querySelector('annotation[encoding="application/x-tex"]');
        const tex = annotation?.textContent?.trim();
        if (tex) {
            node.replaceWith(document.createTextNode(isDisplay ? ' $$' + tex + '$$ ' : ' $' + tex + '$ '));
        }
    });

    wrap.querySelectorAll('mjx-container').forEach((node) => {
        const isDisplay = node.getAttribute('display') === 'true';
        const tex = node.getAttribute('data-tex') ||
            node.querySelector('annotation[encoding="application/x-tex"]')?.textContent?.trim() ||
            node.getAttribute('aria-label')?.trim();
        if (tex) {
            node.replaceWith(document.createTextNode(isDisplay ? ' $$' + tex + '$$ ' : ' $' + tex + '$ '));
        }
    });

    wrap.querySelectorAll('math').forEach((node) => {
        const tex = node.querySelector('annotation[encoding="application/x-tex"]')?.textContent?.trim();
        if (tex) {
            const isDisplay = node.getAttribute('display') === 'block';
            node.replaceWith(document.createTextNode(isDisplay ? ' $$' + tex + '$$ ' : ' $' + tex + '$ '));
        }
    });

    wrap.querySelectorAll('sup').forEach((node) => {
        const text = node.textContent?.trim();
        if (text && text.length <= 24) {
            node.replaceWith(document.createTextNode(`^{${text}}`));
        }
    });
    wrap.querySelectorAll('sub').forEach((node) => {
        const text = node.textContent?.trim();
        if (text && text.length <= 24) {
            node.replaceWith(document.createTextNode(`_{${text}}`));
        }
    });

    wrap.querySelectorAll('img[alt]').forEach((img) => {
        const alt = img.getAttribute('alt')?.trim();
        if (alt) {
            img.replaceWith(document.createTextNode(` ${alt} `));
        }
    });

    wrap.querySelectorAll(
        '.docsense-heading-button, .docsense-content-explain-button, ' +
        '.docsense-code-explain-button, .docsense-selection-actions, ' +
        '#docsense-answer-dot, #docsense-inline-answer'
    ).forEach((el) => el.remove());

    return (wrap.textContent || '')
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .replace(/[ \t]{2,}/g, ' ')
        .trim();
}

function getActiveInputSelection() {
    const active = document.activeElement;
    if (!(active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement)) {
        return '';
    }
    if (active instanceof HTMLInputElement) {
        const type = (active.type || 'text').toLowerCase();
        if (['password', 'hidden', 'email', 'tel'].includes(type)) return '';
    }
    const start = active.selectionStart;
    const end = active.selectionEnd;
    if (typeof start !== 'number' || typeof end !== 'number' || start === end) {
        return '';
    }
    return active.value.slice(start, end).trim();
}

function getSelectionContext(selection) {
    let selectedText = '';

    if (selection && selection.rangeCount > 0) {
        const parts = [];
        for (let i = 0; i < selection.rangeCount; i += 1) {
            const range = selection.getRangeAt(i);
            const rich = extractRichTextFromNode(range.cloneContents());
            const plain = range.toString().trim();
            const part = rich || plain;
            if (part) parts.push(part);
        }
        selectedText = parts.join('\n').trim();
    }

    if (!selectedText) {
        selectedText = getActiveInputSelection();
    }

    if (!selectedText) return '';

    if (!selection || !selection.rangeCount) {
        return `Selected text:\n${selectedText}`;
    }

    const range = selection.getRangeAt(0);
    let element = range.commonAncestorContainer;

    if (element.nodeType === Node.TEXT_NODE) {
        element = element.parentElement;
    }

    if (!(element instanceof Element)) {
        return selectedText;
    }

    // If the user already selected a complete MCQ (e.g. has options A and B),
    // do not append surrounding article text that might contain unrelated questions.
    const looksLikeCompleteMcq = /(?:^|\s)(?:\(?[Aa][).:]\s)/.test(selectedText) &&
        /(?:^|\s)(?:\(?[Bb][).:]\s)/.test(selectedText);
    if (looksLikeCompleteMcq || selectedText.length >= 600) {
        return `Selected text:\n${selectedText}`;
    }

    const container = element.closest([
        '[role="listitem"]',
        '[role="group"]',
        '.question',
        '.quiz-question',
        '.question-container',
        'li',
        'td',
        'p'
    ].join(','));

    let contextElement = container || element;

    while (
        contextElement.parentElement &&
        (contextElement.innerText || '').length < 250 &&
        contextElement.parentElement !== document.body &&
        !['ARTICLE', 'MAIN', 'SECTION'].includes(contextElement.parentElement.tagName)
    ) {
        contextElement = contextElement.parentElement;
    }

    const richContext = extractRichTextFromNode(contextElement);
    const surroundingText = (richContext || contextElement.innerText || '')
        .replace(/\n{3,}/g, '\n\n')
        .trim();

    const maxLength = 2000;
    const context = surroundingText.slice(0, maxLength);

    if (!context || context === selectedText) {
        return `Selected text:\n${selectedText}`;
    }

    return `Selected text:
${selectedText}

Nearby context (use only if Selected text is incomplete):
${context}`;
}

function initializeSelectionMode() {
    if (window.sidekickSelectionCaptureInitialized) {
        return;
    }

    window.sidekickSelectionCaptureInitialized = true;

    document.addEventListener('mouseup', (event) => {
        if (siteBlocked || !selectionMode) {
            return;
        }

        if (
            event.composedPath().some(
                (target) =>
                    target instanceof Element &&
                    target.matches('.docsense-popup, .docsense-selection-actions')
            )
        ) {
            return;
        }

        const selection = window.getSelection();
        const text = getSelectionContext(selection);
        const selectedText = selection?.toString().trim();

        if (!text.trim() || !selectedText) {
            return;
        }

        capturedSelection = {
            text,
            selectedText,
            url: window.location.href,
            title: document.title,
            capturedAt: new Date().toISOString()
        };

        chrome.storage.local.set(
            { sidekickLastSelection: capturedSelection },
            () => {
                if (chrome.runtime.lastError) {
                    console.error(
                        'Sidekick could not save the selected text:',
                        chrome.runtime.lastError.message
                    );
                }
            }
        );

        showSelectionExplainButton(text);
    });
}


function showSelectionExplainButton(selectionText) {

    const oldActions =
        document.querySelector('.docsense-selection-actions');

    if (oldActions) {
        oldActions.remove();
    }

    const selection = window.getSelection();
    const textToUse = selectionText;

    if (!textToUse.trim() || !selection?.rangeCount) {
        return;
    }

    const rect =
        selection.getRangeAt(0).getBoundingClientRect();

    const actions = document.createElement('div');

    actions.className = 'docsense-selection-actions';
    actions.addEventListener('mousedown', (event) => {
        event.stopPropagation();
    });
    actions.addEventListener('mouseup', (event) => {
        event.stopPropagation();
    });

    actions.style.cssText = `
        position:fixed;
        left:${Math.max(8, Math.min(
        rect.right + 10,
        window.innerWidth - 220
    ))}px;
        top:${Math.max(8, rect.top - 10)}px;
        z-index:2147483647;
        display:flex;
        align-items:center;
        gap:6px;
        padding:5px;
        border-radius:999px;
        background:#171717;
        border:1px solid #444;
        box-shadow:0 4px 16px rgba(0,0,0,.3);
    `;
    actions.style.setProperty('pointer-events', 'auto', 'important');

    function createActionButton(label, custom = false) {

        const button = document.createElement('button');

        button.type = 'button';
        button.textContent = label;

        button.style.cssText = `
            border:0;
            border-radius:999px;
            padding:9px 13px;
            background:${custom ? '#303030' : '#8b5cf6'};
            color:white;
            font:600 13px sans-serif;
            cursor:pointer;
            white-space:nowrap;
        `;
        button.style.setProperty('pointer-events', 'auto', 'important');

        return button;
    }

    const explainButton = createActionButton('Explain');
    const customButton = createActionButton('Ask', true);
    customButton.title = 'Ask anything about your selected text';

    actions.append(explainButton, customButton);
    document.body.appendChild(actions);

    explainButton.addEventListener('click', async (event) => {

        event.stopPropagation();

        actions.remove();

        createAssistantPopup(
            window.innerWidth - 450,
            120,
            'Selected Text'
        );

        const popup =
            document.querySelector('.docsense-popup');

        const responseElement =
            popup.querySelector('.docsense-response');

        responseElement.innerText = 'Thinking...';

        try {

            const prompt = buildSelectionPrompt(textToUse);
            const aiResponse = await askAI(
                prompt,
                (partial) => renderStreamingResponse(responseElement, partial)
            );

            if (!popup.isConnected) return;

            await displayDocsenseResponse(
                responseElement,
                String(aiResponse)
            );

        } catch (error) {

            console.error('Docsense selection explanation error:', error);

            if (popup.isConnected) {
                responseElement.innerText =
                    'Could not explain the selected text. Please try again.';
            }
        }
    });

    customButton.addEventListener('click', (event) => {

        event.stopPropagation();

        const rect = customButton.getBoundingClientRect();

        actions.remove();

        openCustomPromptDialog(
            rect.left,
            rect.bottom + 8,
            'Selected Text',
            textToUse
        );
    });
}


document.addEventListener(
    'mousedown',
    (event) => {

        const cameFromSelectionActions =
            event.composedPath().some(
                (target) =>
                    target instanceof Element &&
                    target.matches('.docsense-selection-actions')
            );

        if (cameFromSelectionActions) {
            return;
        }

        const actions =
            document.querySelector('.docsense-selection-actions');

        if (actions) {
            actions.remove();
        }

    }
);

document.addEventListener(
    'click',
    (event) => {

        const popup =
            document.querySelector(
                '.docsense-popup'
            );

        if (!popup) {
            return;
        }

        const cameFromSelectionActions =
            event.composedPath().some(
                (target) =>
                    target instanceof Element &&
                    target.matches('.docsense-selection-actions')
            );

        if (cameFromSelectionActions) {
            return;
        }

        if (
            !popup.contains(
                event.target
            ) &&
            popup.dataset.pinned !== 'true'
        ) {
            popup.remove();
        }

    }
);

function addDocsenseResponseStyles() {

    if (document.getElementById('docsense-response-styles')) {
        return;
    }

    const style = document.createElement('style');
    style.id = 'docsense-response-styles';

    style.textContent = `
        .docsense-heading-button,
        .docsense-code-explain-button {
            opacity: 0 !important;
            display: inline-block !important;
            visibility: visible !important;
            pointer-events: none !important;
            transition: opacity 0.16s ease !important;
        }

        h1:hover > .docsense-heading-button,
        h2:hover > .docsense-heading-button,
        h1:focus-within > .docsense-heading-button,
        h2:focus-within > .docsense-heading-button,
        .docsense-heading-button:hover,
        .docsense-code-wrapper:hover > .docsense-code-explain-button,
        .docsense-code-wrapper:focus-within > .docsense-code-explain-button,
        .docsense-code-explain-button:hover {
            opacity: 1 !important;
            pointer-events: auto !important;
        }

        .docsense-response,
        .docsense-custom-response {
            font-family: -apple-system, BlinkMacSystemFont,
                "Segoe UI", sans-serif;
            font-size: 14px;
            line-height: 1.7;
            color: #e5e7eb;
            overflow-wrap: anywhere;
        }

        .docsense-response h1,
        .docsense-response h2,
        .docsense-response h3,
        .docsense-custom-response h1,
        .docsense-custom-response h2,
        .docsense-custom-response h3 {
            color: #ffffff;
            line-height: 1.35;
            font-weight: 650;
            margin: 20px 0 10px;
        }

        .docsense-response h1,
        .docsense-custom-response h1 {
            font-size: 21px;
        }

        .docsense-response h2,
        .docsense-custom-response h2 {
            font-size: 18px;
        }

        .docsense-response h3,
        .docsense-custom-response h3 {
            font-size: 15px;
        }

        .docsense-response h1:first-child,
        .docsense-response h2:first-child,
        .docsense-response h3:first-child,
        .docsense-custom-response h1:first-child,
        .docsense-custom-response h2:first-child,
        .docsense-custom-response h3:first-child {
            margin-top: 0;
        }

        .docsense-response p,
        .docsense-custom-response p {
            margin: 0 0 12px;
        }

        .docsense-response ul,
        .docsense-response ol,
        .docsense-custom-response ul,
        .docsense-custom-response ol {
            padding-left: 24px;
            margin: 8px 0 16px;
        }

        .docsense-response li,
        .docsense-custom-response li {
            margin-bottom: 6px;
        }

        .docsense-response strong,
        .docsense-custom-response strong {
            color: #ffffff;
            font-weight: 650;
        }

        .docsense-response pre,
        .docsense-custom-response pre {
            overflow-x: auto;
            max-width: 100%;
            box-sizing: border-box;
            padding: 14px;
            margin: 12px 0 16px;
            border: 1px solid #374151;
            border-radius: 10px;
            background: #0b0f19;
            line-height: 1.6;
        }

        .docsense-response pre code,
        .docsense-custom-response pre code {
            padding: 0;
            background: transparent;
            color: #e5e7eb;
            font-family: Consolas, "Courier New", monospace;
            font-size: 13px;
        }

        .docsense-response :not(pre) > code,
        .docsense-custom-response :not(pre) > code {
            padding: 2px 5px;
            border-radius: 4px;
            background: #30303a;
            color: #c4b5fd;
            font-family: Consolas, "Courier New", monospace;
            font-size: 0.9em;
        }

        .docsense-response blockquote,
        .docsense-custom-response blockquote {
            margin: 12px 0;
            padding: 10px 14px;
            border-left: 3px solid #8b5cf6;
            border-radius: 4px;
            background: #20202a;
        }

        .docsense-response blockquote p,
        .docsense-custom-response blockquote p {
            margin-bottom: 0;
        }

        .docsense-response table,
        .docsense-custom-response table {
            display: block;
            max-width: 100%;
            overflow-x: auto;
            border-collapse: collapse;
            margin: 12px 0 16px;
        }

        .docsense-response th,
        .docsense-response td,
        .docsense-custom-response th,
        .docsense-custom-response td {
            padding: 8px 10px;
            border: 1px solid #374151;
            text-align: left;
        }

        .docsense-response th,
        .docsense-custom-response th {
            background: #27272a;
            color: #ffffff;
        }

        .docsense-response hr,
        .docsense-custom-response hr {
            border: 0;
            border-top: 1px solid #383838;
            margin: 18px 0;
        }

        .docsense-response a,
        .docsense-custom-response a {
            color: #c4b5fd;
            text-decoration: underline;
            overflow-wrap: anywhere;
        }
    `;

    (document.head || document.documentElement).appendChild(style);
}

function applyCheatMode() {
    let style = document.getElementById('docsense-cheat-mode-style');

    if (!style) {
        style = document.createElement('style');
        style.id = 'docsense-cheat-mode-style';
        (document.head || document.documentElement).appendChild(style);
    }

    style.textContent = cheatModeEnabled ? `
        .docsense-heading-button,
        .docsense-selection-actions,
        .docsense-code-wrapper .docsense-code-explain-button,
        .docsense-content-explain-button {
            display: none !important;
        }
    ` : '';

    if (cheatModeEnabled) {
        document.querySelectorAll(
            '.docsense-selection-actions'
        ).forEach(element => element.remove());
    }
}

document.addEventListener('mouseup', (event) => {
    if (siteBlocked || !cheatModeEnabled) return;

    // Ignore selections made inside Sidekick UI.
    if (event.target instanceof Element &&
        event.target.closest('#docsense-answer-dot, #docsense-inline-answer')) {
        return;
    }

    const selection = window.getSelection();
    const selectedText = getSelectionContext(selection);

    document.getElementById('docsense-answer-dot')?.remove();

    if (!selectedText || !selection?.rangeCount) return;

    const rect = selection.getRangeAt(0).getBoundingClientRect();

    if (!rect.width && !rect.height) return;

    // Create a small dot beside the selected text.
    const dot = document.createElement('button');
    dot.id = 'docsense-answer-dot';
    dot.type = 'button';
    dot.title = 'Get a concise AI response';
    dot.setAttribute('aria-label', 'Get AI response');

    dot.style.cssText = `
        position: fixed;
        left: ${Math.max(8, Math.min(rect.right + 6, window.innerWidth - 16))}px;
        top: ${Math.max(8, Math.min(rect.top, window.innerHeight - 16))}px;
        width: 8px;
        height: 8px;
        min-width: 8px;
        min-height: 8px;
        padding: 0;
        margin: 0;
        border: none;
        border-radius: 50%;
        background: #8b5cf6;
        box-shadow: none;
        outline: none;
        appearance: none;
        cursor: pointer;
        z-index: 2147483647;
    `;

    document.body.appendChild(dot);

    // Keep the selected text and position even after clicking the dot.
    const textToExplain = selectedText;
    const answerLeft = Math.max(12, window.innerWidth - 432);
    const answerTop = 24;

    dot.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
    });

    dot.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();

        dot.remove();
        document.getElementById('docsense-inline-answer')?.remove();

        const answer = document.createElement('div');
        answer.id = 'docsense-inline-answer';

        answer.style.cssText = `
            position: fixed;
            left: ${answerLeft}px;
            top: ${answerTop}px;
            width: max-content;
            max-width: min(420px, calc(100vw - 24px));
            max-height: 45vh;
            overflow-y: auto;
            z-index: 2147483647;
            color: inherit;
            background: transparent;
            border: none;
            box-shadow: none;
            padding: 0;
            margin: 0;
            font: 14px/1.6 sans-serif;
            white-space: normal;
        `;

        answer.innerHTML = `
            <span style="display:inline-flex;gap:4px;align-items:center">
                <span class="docsense-dot">.</span>
                <span class="docsense-dot">.</span>
                <span class="docsense-dot">.</span>
            </span>
        `;

        if (!document.getElementById('docsense-dot-style')) {
            const style = document.createElement('style');
            style.id = 'docsense-dot-style';
            style.textContent = `
                @keyframes docsense-dot-pulse {
                    0%, 60%, 100% { opacity: .25; }
                    30% { opacity: 1; }
                }
                .docsense-dot {
                    font-size: 22px;
                    animation: docsense-dot-pulse 1.2s infinite;
                }
                .docsense-dot:nth-child(2) { animation-delay: .2s; }
                .docsense-dot:nth-child(3) { animation-delay: .4s; }
            `;
            document.head.appendChild(style);
        }

        document.body.appendChild(answer);

        // Close only when clicking outside the answer.
        const closeOnOutsideClick = (clickEvent) => {
            if (
                answer.isConnected &&
                !answer.contains(clickEvent.target)
            ) {
                answer.remove();
                document.removeEventListener(
                    'click',
                    closeOnOutsideClick,
                    true
                );
            }
        };

        // Register after this click finishes.
        setTimeout(() => {
            if (answer.isConnected) {
                document.addEventListener(
                    'click',
                    closeOnOutsideClick,
                    true
                );
            }
        }, 0);

        const prompt = window.SidekickPrompts.buildCheatModePrompt({
            text: textToExplain
        });

        try {
            const response = await askAI(
                prompt,
                (partial) => renderStreamingResponse(answer, partial)
            );

            if (answer.isConnected) {
                await displayDocsenseResponse(
                    answer,
                    String(response)
                );
            }
        } catch (error) {
            console.error('[Sidekick] Request failed:', error);

            if (answer.isConnected) {
                answer.textContent = 'Could not get a response. Please try again.';
            }
        }
    });
});

function initializeDocsense() {

    addDocsenseResponseStyles();

    refreshPageContent();

    initializeSelectionMode();

    initializeDynamicPageContent();
}

function refreshPageContent() {
    removeTranscriptInjectedButtons();
    const extraction = window.SidekickExtraction.page.extractPageForContent();

    // Keep full DOM extraction for Sidekick context; only inject UI buttons on H1, H2, and code blocks.
    window.docsenseData = extraction.data;
    injectHeadingButtons(extraction.sections);
    injectCodeButtons(extraction.codeBlocks);
}

function makeInjectedButtonsAlwaysVisible() {
    document.querySelectorAll(
        '.docsense-heading-button, .docsense-code-explain-button, ' +
        '.docsense-content-explain-button'
    ).forEach(button => {
        button.style.setProperty('opacity', '1', 'important');
        button.style.setProperty('pointer-events', 'auto', 'important');
    });
}

function containsInjectableContent(node) {
    if (!(node instanceof Element)) return false;
    if (
        node.matches(
            '.docsense-code-wrapper, .docsense-heading-button, ' +
            '.docsense-content-explain-button'
        ) ||
        window.SidekickExtraction.dom.isSidekickUI(node)
    ) {
        return false;
    }

    const selector = 'h1, h2, pre';
    return node.matches(selector) || Boolean(node.querySelector(selector));
}

function initializeDynamicPageContent() {
    if (siteBlocked) return;
    if (dynamicObserver) {
        dynamicObserver.disconnect();
        dynamicObserver = null;
    }
    const observer = new MutationObserver((mutations) => {
        if (siteBlocked) return;
        const hasContentChanges = mutations.some((mutation) => {
            const removedInjection = [...mutation.removedNodes].some(node =>
                node instanceof Element &&
                node.matches(
                    '.docsense-heading-button, .docsense-code-explain-button, ' +
                    '.docsense-content-explain-button'
                )
            );
            if (removedInjection) return true;

            if (mutation.type === 'characterData') {
                const parent = mutation.target.parentElement;
                return Boolean(
                    parent?.closest('h1, h2, h3, h4, h5, h6, p, li, ul, ol, pre')
                );
            }

            return [...mutation.addedNodes].some(node => {
                if (node instanceof Element) {
                    return containsInjectableContent(node);
                }

                return node.nodeType === Node.TEXT_NODE &&
                    Boolean(
                        node.parentElement?.closest(
                            'h1, h2, h3, h4, h5, h6, p, li, ul, ol, pre'
                        )
                    );
            });
        });

        if (!hasContentChanges) return;

        clearTimeout(dynamicRefreshTimeout);
        dynamicRefreshTimeout = setTimeout(() => {
            if (!siteBlocked) refreshPageContent();
        }, isYouTubePage() ? 450 : 180);
    });

    dynamicObserver = observer;
    observer.observe(document.documentElement, {
        childList: true,
        characterData: true,
        subtree: true
    });
}

// Only initialize on sites the user has not blocked or paused.
chrome.storage.local.get(['sidekickBlockedHosts'], (localRes) => {
    chrome.storage.session.get(['sidekickPausedHosts'], (sessionRes) => {
        const blocked = isHostInList(localRes?.sidekickBlockedHosts) ||
            isHostInList(sessionRes?.sidekickPausedHosts);
        if (blocked) {
            siteBlocked = true;
            return;
        }
        sidekickStarted = true;
        initializeDocsense();
    });
});
})();