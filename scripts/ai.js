async function requestProvider(prompt, apiKey, model, provider) {
    let url;
    let headers = { 'Content-Type': 'application/json' };
    let body;

    if (provider === 'gemini') {
        url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
        body = {
            contents: [{ parts: [{ text: prompt }] }]
        };
    } else if (provider === 'openai' || provider === 'groq') {
        url = provider === 'openai'
            ? 'https://api.openai.com/v1/chat/completions'
            : 'https://api.groq.com/openai/v1/chat/completions';
        headers.Authorization = `Bearer ${apiKey}`;
        body = {
            model,
            messages: [{ role: 'user', content: prompt }]
        };
    } else if (provider === 'anthropic') {
        url = 'https://api.anthropic.com/v1/messages';
        headers['x-api-key'] = apiKey;
        headers['anthropic-version'] = '2023-06-01';
        headers['anthropic-dangerous-direct-browser-access'] = 'true';
        body = {
            model,
            max_tokens: 4096,
            messages: [{ role: 'user', content: prompt }]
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

async function askAI(prompt, apiKey, model, provider) {
    try {
        return await requestProvider(prompt, apiKey, model, provider);
    } catch (error) {
        if (provider !== 'gemini' || !/503|busy|overloaded|unavailable/i.test(error.message)) {
            throw error;
        }

        await new Promise((resolve) => setTimeout(resolve, 3000));
        return requestProvider(prompt, apiKey, model, provider);
    }
}

async function streamAI(prompt, apiKey, model, provider, onText, signal, retryCount = 0) {
    let url;
    let headers = { 'Content-Type': 'application/json' };
    let body;

    if (provider === 'gemini') {
        url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;
        body = {
            contents: [{ parts: [{ text: prompt }] }]
        };
    } else if (provider === 'openai' || provider === 'groq') {
        url = provider === 'openai'
            ? 'https://api.openai.com/v1/chat/completions'
            : 'https://api.groq.com/openai/v1/chat/completions';
        headers.Authorization = `Bearer ${apiKey}`;
        body = {
            model,
            messages: [{ role: 'user', content: prompt }],
            stream: true
        };
    } else if (provider === 'anthropic') {
        url = 'https://api.anthropic.com/v1/messages';
        headers['x-api-key'] = apiKey;
        headers['anthropic-version'] = '2023-06-01';
        headers['anthropic-dangerous-direct-browser-access'] = 'true';
        body = {
            model,
            max_tokens: 4096,
            messages: [{ role: 'user', content: prompt }],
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
                        retryCount + 1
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
