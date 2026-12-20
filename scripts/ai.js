function formatAIErrorMessage(errorMessage, provider) {
    const detail = typeof errorMessage === 'string'
        ? errorMessage.trim()
        : String(errorMessage || '');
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
            stream: true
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

            return {
                error: {
                    message: errorMessage ||
                        `AI API request failed (HTTP ${response.status}).`
                }
            };
        }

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

        return {};
    } catch (error) {
        if (signal?.aborted) return {};

        console.error(`${provider} streaming API error:`, error);
        return { error: { message: error.message } };
    }
}
