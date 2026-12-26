function formatAIErrorMessage(errorMessage, provider) {
    const detail = typeof errorMessage === 'string'
        ? errorMessage.trim()
        : String(errorMessage || '');

    // Don't double-wrap messages that were already formatted cleanly in streamAI().
    if (/^(?:\*\*Message too large|Rate limit reached for )/.test(detail)) {
        return detail;
    }

    const normalized = detail.toLowerCase();
    const providerNames = {
        gemini: 'Google Gemini',
        openai: 'OpenAI',
        groq: 'Groq',
        anthropic: 'Anthropic'
    };
    const providerName = providerNames[provider] || 'The AI provider';
    const withDetails = (guidance) => detail
        ? `${guidance}\n\nProvider details: ${detail}`
        : guidance;

    if (
        /user location is not supported|unsupported[_ -](country|region|location)|country\/region.*not supported|location.*not supported|not available in (your )?(country|region)|not supported in (your )?(country|region)|geographic restriction|geo.?restriction|http 451|\b451\b/.test(normalized)
    ) {
        return withDetails(
            `${providerName} rejected the request because of the location it detected. If you're using a VPN or proxy, it may be routing through an unsupported location. Check your network location or choose another configured provider.`
        );
    }

    if (/no .{0,30}api key|missing.{0,20}api key|api key.{0,30}(missing|required)/.test(normalized)) {
        return withDetails(
            `Add a valid ${providerName} API key in Sidekick Settings, then try again.`
        );
    }

    if (
        /invalid[_ -]api[_ -]key|api[_ -]key[_ -]invalid|api key.{0,30}(not valid|invalid|expired|revoked)|incorrect api key|invalid api key|unauthorized|authentication failed|http 401|\b401\b/.test(normalized)
    ) {
        return withDetails(
            `The ${providerName} API key was rejected. Check that the key is correct, active, and saved in Sidekick Settings.`
        );
    }

    // Detect "Request too large / Limit X, Requested Y" BEFORE generic billing/quota regex
    // (Groq appends "console.groq.com/settings/billing" to 413 TPM errors).
    const tooLargeMatch = detail.match(/limit\s+(\d+)[,\s]+requested\s+(\d+)/i);
    if (tooLargeMatch || /request too large|payload too large|context[_ -]length|http 413|\b413\b/.test(normalized)) {
        if (tooLargeMatch) {
            const limit = Number(tooLargeMatch[1]);
            const requested = Number(tooLargeMatch[2]);
            const fmt = (n) => n >= 1000 ? `${(n / 1000).toFixed(1)}K` : String(n);
            return `**Message too large for ${providerName}:** this request was **${fmt(requested)} tokens**, exceeding the model's **${fmt(limit)} tokens/min** limit.\n\n**How to fix:** Start a new chat, detach the page context, or switch to **Gemini 3.5 Flash-Lite** (1M context, free).`;
        }
        return `**Message too large for ${providerName}.** Try starting a new chat, detaching the page context, or switching to a larger-context model like **Gemini 3.5 Flash-Lite**.`;
    }

    if (
        /insufficient[_ -]quota|resource[_ -]exhausted|quota|billing|payment required|credits? exhausted|hard limit/.test(normalized)
    ) {
        return withDetails(
            `${providerName} reports that your account has no available API quota or billing allowance. Check the provider's billing and usage settings.`
        );
    }

    if (/rate.?limit|too many requests|http 429|\b429\b/.test(normalized)) {
        return withDetails(
            `${providerName} is receiving requests too quickly. Wait a little and try again, or check your provider's rate limits.`
        );
    }

    if (
        /model.{0,40}(not[_ -]found|does not exist|unavailable|unsupported)|unsupported.{0,20}model|http 404|\b404\b/.test(normalized)
    ) {
        return withDetails(
            `The selected model may be unavailable to your ${providerName} account. Check the model name and your access to it in Sidekick Settings and the provider dashboard.`
        );
    }

    if (/no .{0,30}model|model.{0,30}(not configured|required)/.test(normalized)) {
        return withDetails(
            `Choose a ${providerName} model in Sidekick Settings, then try again.`
        );
    }

    if (
        /permission|forbidden|access denied|not authorized|http 403|\b403\b/.test(normalized)
    ) {
        return withDetails(
            `${providerName} denied access to this request. Check your account, project permissions, and model access with the provider.`
        );
    }

    if (
        /context length|maximum context|max[_ -]tokens|token limit|prompt.{0,20}too long|request.{0,20}too large|payload too large|http 413|\b413\b|invalid request|bad request/.test(normalized)
    ) {
        return withDetails(
            `The request may be too long or invalid for the selected ${providerName} model. Try a shorter prompt or select a model with a larger context limit.`
        );
    }

    if (
        /failed to fetch|fetch failed|networkerror|network error|err_internet|err_name_not_resolved|err_connection|connection reset|connection refused|offline/.test(normalized)
    ) {
        return withDetails(
            `Sidekick couldn't reach ${providerName}. Check your internet connection and whether a firewall, proxy, or VPN is blocking the provider's API.`
        );
    }

    if (/timed? out|timeout|deadline exceeded/.test(normalized)) {
        return withDetails(
            `${providerName} did not respond in time. Check your connection and try again.`
        );
    }

    if (
        /overloaded|temporarily unavailable|service unavailable|internal server error|http 5\d\d|\b5\d\d\b|server error/.test(normalized)
    ) {
        return withDetails(
            `${providerName} is temporarily unavailable or busy. Wait a moment and try again.`
        );
    }

    if (/unsupported ai provider/.test(normalized)) {
        return withDetails(
            'The configured AI provider is not supported. Select Gemini, OpenAI, Groq, or Anthropic in Sidekick Settings.'
        );
    }

    if (/non-empty prompt/.test(normalized)) {
        return withDetails('Sidekick could not send an empty request. Try again.');
    }

    if (/returned an empty response|did not return a readable stream/.test(normalized)) {
        return withDetails(
            `${providerName} did not return a usable response. Try again or select another model.`
        );
    }

    return withDetails(
        `${providerName} request failed. Check your provider settings and try again.`
    );
}

function parseValidatedImageDataUrl(imageDataUrl) {
    if (typeof imageDataUrl !== 'string' || !imageDataUrl) return null;
    if (imageDataUrl.length > 5500000) return null;
    const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(imageDataUrl);
    if (!match) return null;
    return { mimeType: match[1], base64: match[2], dataUrl: imageDataUrl };
}

function isModelVisionCapable(provider, model) {
    const m = String(model || '').toLowerCase();
    if (provider === 'gemini') return true;
    if (provider === 'anthropic') return true;
    if (provider === 'openai') return !/^o1-mini\b|^o3-mini\b/i.test(m);
    if (provider === 'groq') return /vision|llama-4/i.test(m);
    return false;
}

async function requestProvider(prompt, apiKey, model, provider, imageDataUrl) {
    let url;
    let headers = { 'Content-Type': 'application/json' };
    let body;
    const image = parseValidatedImageDataUrl(imageDataUrl);

    if (image && !isModelVisionCapable(provider, model)) {
        throw new Error(`The selected ${provider} model (${model}) does not support screenshots. Switch to a vision model (e.g. Gemini, GPT-4o, Claude) or turn off "Include screen".`);
    }

    if (provider === 'gemini') {
        url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const parts = [{ text: prompt }];
        if (image) {
            parts.push({ inline_data: { mime_type: image.mimeType, data: image.base64 } });
        }
        body = {
            contents: [{ parts }]
        };
    } else if (provider === 'openai' || provider === 'groq') {
        url = provider === 'openai'
            ? 'https://api.openai.com/v1/chat/completions'
            : 'https://api.groq.com/openai/v1/chat/completions';
        headers.Authorization = `Bearer ${apiKey}`;
        const content = image
            ? [
                { type: 'text', text: prompt },
                { type: 'image_url', image_url: { url: image.dataUrl } }
            ]
            : prompt;
        body = {
            model,
            messages: [{ role: 'user', content }]
        };
    } else if (provider === 'anthropic') {
        url = 'https://api.anthropic.com/v1/messages';
        headers['x-api-key'] = apiKey;
        headers['anthropic-version'] = '2023-06-01';
        headers['anthropic-dangerous-direct-browser-access'] = 'true';
        const content = image
            ? [
                { type: 'image', source: { type: 'base64', media_type: image.mimeType, data: image.base64 } },
                { type: 'text', text: prompt }
            ]
            : prompt;
        body = {
            model,
            max_tokens: 4096,
            messages: [{ role: 'user', content }]
        };
    } else {
        throw new Error(`Unsupported AI provider: ${provider}`);
    }

    const response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(body)
    });
    const data = await response.json();

    if (!response.ok) {
        const message = data?.error?.message || data?.message ||
            `Request failed with status ${response.status}.`;
        throw new Error(message);
    }

    if (provider === 'gemini') {
        return data?.candidates?.[0]?.content?.parts
            ?.map((part) => part.text || '')
            .join('\n')
            .trim();
    }

    if (provider === 'anthropic') {
        return data?.content
            ?.filter((part) => part.type === 'text')
            .map((part) => part.text)
            .join('\n')
            .trim();
    }

    const content = data?.choices?.[0]?.message?.content;
    return typeof content === 'string'
        ? content.trim()
        : content?.map((part) => part.text || '').join('\n').trim();
}

async function askAI(prompt, apiKey, model, provider, imageDataUrl) {
    try {
        return await requestProvider(prompt, apiKey, model, provider, imageDataUrl);
    } catch (error) {
        if (provider !== 'gemini' || !/503|busy|overloaded|unavailable/i.test(error.message)) {
            throw error;
        }

        await new Promise((resolve) => setTimeout(resolve, 3000));
        return requestProvider(prompt, apiKey, model, provider, imageDataUrl);
    }
}

function formatResetHuman(raw) {
    if (!raw) return '';
    const s = String(raw).trim();
    // Parse ISO timestamp (Anthropic)
    if (/^\d{4}-\d{2}-\d{2}T/.test(s)) {
        const diffMs = new Date(s).getTime() - Date.now();
        if (!Number.isFinite(diffMs) || diffMs <= 0) return '< 1m';
        const totalMin = Math.floor(diffMs / 60000);
        const days = Math.floor(totalMin / (60 * 24));
        const hrs = Math.floor((totalMin % (60 * 24)) / 60);
        const mins = totalMin % 60;
        if (days > 0) return hrs > 0 ? `${days}d ${hrs}h` : `${days}d`;
        if (hrs > 0) return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
        return totalMin >= 1 ? `${totalMin}m` : '< 1m';
    }
    // Parse duration strings like "471h43m43.111s", "54m3.361s", "53.34s", "1m2s"
    const hMatch = s.match(/(\d+(?:\.\d+)?)h/i);
    const mMatch = s.match(/(\d+(?:\.\d+)?)m/i);
    const sMatch = s.match(/(\d+(?:\.\d+)?)s/i);
    if (hMatch || mMatch || sMatch) {
        const totalSec = (hMatch ? Number(hMatch[1]) * 3600 : 0) +
            (mMatch ? Number(mMatch[1]) * 60 : 0) +
            (sMatch ? Number(sMatch[1]) : 0);
        if (totalSec <= 0) return '< 1m';
        const totalMin = Math.floor(totalSec / 60);
        const days = Math.floor(totalMin / (60 * 24));
        const hrs = Math.floor((totalMin % (60 * 24)) / 60);
        const mins = totalMin % 60;
        if (days > 0) return hrs > 0 ? `${days}d ${hrs}h` : `${days}d`;
        if (hrs > 0) return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
        return totalMin >= 1 ? `${totalMin}m` : '< 1m';
    }
    // Plain number (Retry-After seconds)
    if (/^\d+(?:\.\d+)?$/.test(s)) {
        const secs = Number(s);
        if (secs < 60) return '< 1m';
        const mins = Math.round(secs / 60);
        if (mins < 60) return `${mins}m`;
        const hrs = Math.floor(mins / 60);
        return `${hrs}h`;
    }
    return s;
}

function extractRateLimits(headers, provider) {
    if (!headers || typeof headers.get !== 'function') return null;

    const num = (name) => {
        const raw = headers.get(name);
        if (raw === null || raw === '') return null;
        const parsed = Number(raw);
        return Number.isFinite(parsed) ? parsed : null;
    };

    const str = (name) => {
        const raw = headers.get(name);
        return raw ? String(raw).trim() : '';
    };

    if (provider === 'anthropic') {
        const reqLimit = num('anthropic-ratelimit-requests-limit');
        const reqRemaining = num('anthropic-ratelimit-requests-remaining');
        const reqReset = str('anthropic-ratelimit-requests-reset');
        const tokLimit = num('anthropic-ratelimit-tokens-limit');
        const tokRemaining = num('anthropic-ratelimit-tokens-remaining');
        const tokReset = str('anthropic-ratelimit-tokens-reset');
        if (reqLimit === null && tokLimit === null) return null;
        return { reqLimit, reqRemaining, reqReset, tokLimit, tokRemaining, tokReset };
    }

    // OpenAI & Groq standard rate-limit headers
    const reqLimit = num('x-ratelimit-limit-requests');
    const reqRemaining = num('x-ratelimit-remaining-requests');
    const reqReset = str('x-ratelimit-reset-requests');
    const tokLimit = num('x-ratelimit-limit-tokens');
    const tokRemaining = num('x-ratelimit-remaining-tokens');
    const tokReset = str('x-ratelimit-reset-tokens');
    if (reqLimit === null && tokLimit === null) return null;
    return { reqLimit, reqRemaining, reqReset, tokLimit, tokRemaining, tokReset };
}

async function streamAI(prompt, apiKey, model, provider, onText, signal, retryCount = 0, imageDataUrl = null) {
    let url;
    let headers = { 'Content-Type': 'application/json' };
    let body;
    const image = parseValidatedImageDataUrl(imageDataUrl);

    if (image && !isModelVisionCapable(provider, model)) {
        return {
            error: {
                message: `The selected ${provider} model (${model}) does not support screenshots. Switch to a vision model (e.g. Gemini, GPT-4o, Claude) or turn off "Include screen".`
            }
        };
    }

    if (provider === 'gemini') {
        url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;
        const parts = [{ text: prompt }];
        if (image) {
            parts.push({ inline_data: { mime_type: image.mimeType, data: image.base64 } });
        }
        body = {
            contents: [{ parts }]
        };
    } else if (provider === 'openai' || provider === 'groq') {
        url = provider === 'openai'
            ? 'https://api.openai.com/v1/chat/completions'
            : 'https://api.groq.com/openai/v1/chat/completions';
        headers.Authorization = `Bearer ${apiKey}`;
        const content = image
            ? [
                { type: 'text', text: prompt },
                { type: 'image_url', image_url: { url: image.dataUrl } }
            ]
            : prompt;
        body = {
            model,
            messages: [{ role: 'user', content }],
            stream: true,
            stream_options: { include_usage: true }
        };
    } else if (provider === 'anthropic') {
        url = 'https://api.anthropic.com/v1/messages';
        headers['x-api-key'] = apiKey;
        headers['anthropic-version'] = '2023-06-01';
        headers['anthropic-dangerous-direct-browser-access'] = 'true';
        const content = image
            ? [
                { type: 'image', source: { type: 'base64', media_type: image.mimeType, data: image.base64 } },
                { type: 'text', text: prompt }
            ]
            : prompt;
        body = {
            model,
            max_tokens: 4096,
            messages: [{ role: 'user', content }],
            stream: true
        };
    } else {
        return { error: { message: `Unsupported AI provider: ${provider}` } };
    }

    try {
        const response = await fetch(url, {
            method: 'POST',
            headers,
            body: JSON.stringify(body),
            signal
        });

        if (!response.ok) {
            const errorText = await response.text();
            let errorMessage = errorText;

            try {
                const errorData = JSON.parse(errorText);
                errorMessage =
                    errorData?.error?.message ||
                    errorData?.message ||
                    errorText;
            } catch {
                // Preserve provider error text when the response is not JSON.
            }

            const retryMessage = errorMessage.toLowerCase();
            const shouldRetryGemini = provider === 'gemini' && (
                response.status === 503 ||
                    retryMessage.includes('busy') ||
                    retryMessage.includes('overloaded') ||
                    retryMessage.includes('unavailable')
            );

            if (shouldRetryGemini && retryCount < 1 && !signal?.aborted) {
                await new Promise((resolve) => {
                    const onAbort = () => {
                        clearTimeout(timeout);
                        resolve();
                    };
                    const timeout = setTimeout(() => {
                        signal?.removeEventListener('abort', onAbort);
                        resolve();
                    }, 3000);
                    signal?.addEventListener('abort', onAbort, { once: true });
                });
                if (!signal?.aborted) {
                    return streamAI(
                        prompt,
                        apiKey,
                        model,
                        provider,
                        onText,
                        signal,
                        retryCount + 1,
                        imageDataUrl
                    );
                }
                return {};
            }

            const errRateLimits = extractRateLimits(response.headers, provider);
            if (response.status === 429) {
                const lowerErr = String(errorMessage || '').toLowerCase();
                // Distinguish hard quota/billing exhaustion (e.g. OpenAI "You exceeded your current quota")
                // from a short-lived rate limit.
                if (/insufficient_quota|exceeded your current quota|billing|credits? exhausted|hard limit/.test(lowerErr)) {
                    return {
                        error: { message: errorMessage },
                        rateLimits: errRateLimits
                    };
                }
                const retryAfter = response.headers.get('retry-after') ||
                    errRateLimits?.tokReset ||
                    errRateLimits?.reqReset ||
                    '';
                const waitLabel = formatResetHuman(retryAfter);
                const friendlyMsg = waitLabel
                    ? `Rate limit reached for ${model} — resets in about ${waitLabel}. Please retry shortly or switch to another model.`
                    : `Rate limit reached for ${model}. Your account may not have access or hit a temporary limit — try another model.`;
                return {
                    error: { message: friendlyMsg },
                    rateLimits: errRateLimits
                };
            }

            return {
                error: {
                    message: errorMessage ||
                        `AI API request failed (HTTP ${response.status}).`
                },
                rateLimits: errRateLimits
            };
        }

        const rateLimits = extractRateLimits(response.headers, provider);

        if (!response.body) {
            return {
                error: {
                    message: 'The AI provider did not return a readable stream.'
                }
            };
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let receivedText = false;
        let usage = null;

        const handleEvent = (line) => {
            if (!line.startsWith('data:')) return;

            const data = line.slice(5).trim();
            if (!data || data === '[DONE]') return;

            let event;
            try {
                event = JSON.parse(data);
            } catch (error) {
                throw new Error(
                    `Could not parse a ${provider} streaming event: ${error.message}`
                );
            }

            const eventError =
                event.error?.message ||
                event.response?.error?.message;
            if (eventError) throw new Error(eventError);

            // Capture provider token usage metadata when available.
            if (provider === 'gemini' && event.usageMetadata) {
                const um = event.usageMetadata;
                usage = {
                    inputTokens: Number(um.promptTokenCount) || 0,
                    outputTokens: Number(um.candidatesTokenCount) || 0,
                    totalTokens: Number(um.totalTokenCount) || ((Number(um.promptTokenCount) || 0) + (Number(um.candidatesTokenCount) || 0))
                };
            } else if ((provider === 'openai' || provider === 'groq') && event.usage) {
                const u = event.usage;
                usage = {
                    inputTokens: Number(u.prompt_tokens) || 0,
                    outputTokens: Number(u.completion_tokens) || 0,
                    totalTokens: Number(u.total_tokens) || ((Number(u.prompt_tokens) || 0) + (Number(u.completion_tokens) || 0))
                };
            } else if (provider === 'anthropic') {
                if (event.type === 'message_start' && event.message?.usage) {
                    const prevOut = usage?.outputTokens || 0;
                    const inp = Number(event.message.usage.input_tokens) || 0;
                    usage = { inputTokens: inp, outputTokens: prevOut, totalTokens: inp + prevOut };
                } else if (event.type === 'message_delta' && event.usage) {
                    const prevIn = usage?.inputTokens || 0;
                    const out = Number(event.usage.output_tokens) || 0;
                    usage = { inputTokens: prevIn, outputTokens: out, totalTokens: prevIn + out };
                }
            }

            let text = '';
            if (provider === 'gemini') {
                text = event.candidates?.[0]?.content?.parts
                    ?.map((part) => part.text || '')
                    .join('') || '';
            } else if (provider === 'openai' || provider === 'groq') {
                const content = event.choices?.[0]?.delta?.content;
                text = typeof content === 'string'
                    ? content
                    : Array.isArray(content)
                        ? content.map((part) => part.text || '').join('')
                        : '';
            } else if (
                provider === 'anthropic' &&
                event.type === 'content_block_delta'
            ) {
                text = event.delta?.text || '';
            }

            if (text) {
                receivedText = receivedText || Boolean(text.trim());
                onText(text);
            }
        };

        try {
            while (true) {
                const { value, done } = await reader.read();
                buffer += decoder.decode(value || new Uint8Array(), {
                    stream: !done
                });

                const lines = buffer.split(/\r?\n/);
                buffer = lines.pop() || '';
                lines.forEach(handleEvent);

                if (done) break;
            }

            if (buffer) handleEvent(buffer);
        } finally {
            reader.releaseLock();
        }

        if (!receivedText) {
            return {
                error: {
                    message: 'The AI provider returned an empty response.'
                }
            };
        }

        return { usage, rateLimits };
    } catch (error) {
        if (signal?.aborted) return {};

        console.error(`${provider} streaming API error:`, error);
        return { error: { message: error.message } };
    }
}
