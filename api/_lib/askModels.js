/**
 * Who answers Ask Newbi, in order (owner, 2 Jan 2027):
 *
 *   1. Vercel AI Gateway   the team's free monthly credit, on cheap models, and only
 *                          with companies that don't train on what people write
 *   2. Cloudflare Workers AI   free every day; doesn't train on it either
 *   3. Gemini's free tier      Google may use free-tier messages to improve its products
 *   4. OpenRouter's free models   each model has its own terms
 *
 * Steps 3 and 4 are the "free tiers". ASK_FREE_TIERS=off leaves them out, for when
 * only companies that never train on messages may be asked. Nothing personal is sent
 * to any of them (api/_lib/askNewbi.js says what is), and the Privacy page names them.
 *
 * Each one is asked the same way (OpenAI's chat format), with a day's limit of its own
 * so one busy day can't use up a month's credit. If none answers, the app shows its own
 * ranked cards instead (src/app/ask/localAnswer.js).
 *
 * Models can be changed without a deploy:
 *   ASK_VERCEL_MODELS, ASK_CLOUDFLARE_MODELS, ASK_GEMINI_MODELS, ASK_OPENROUTER_MODELS   comma-separated ids
 *   ASK_VERCEL_A_DAY, ASK_CLOUDFLARE_A_DAY, ASK_GEMINI_A_DAY, ASK_OPENROUTER_A_DAY       requests a day for the whole site
 */

const val = (env, name) => String(env?.[name] || '').trim();
const ids = (value, fallback) => {
    const own = String(value || '').split(',').map(s => s.trim()).filter(Boolean);
    return own.length ? own : fallback;
};

/* Requests a day for the whole site, under what each gives free. */
export const A_DAY = { vercel: 150, cloudflare: 180, gemini: 300, openrouter: 45 };
export const allowedADay = (who, env = process.env) => {
    const own = Number(val(env, `ASK_${who.toUpperCase()}_A_DAY`));
    return Number.isFinite(own) && own > 0 ? Math.round(own) : A_DAY[who] || 0;
};

/**
 * The ones that can be asked right now, first to last. `must` goes with every request
 * (it is what keeps a promise); `nice` only tunes, and is dropped with the temperature if a model refuses them.
 * On Vercel the function proves who it is with the token Vercel hands each request
 * (the x-vercel-oidc-token header), so no key is stored for the gateway.
 */
export const providers = ({ env = process.env, headers = {} } = {}) => {
    const out = [];
    const gatewayKey = val(env, 'AI_GATEWAY_API_KEY') || String(headers['x-vercel-oidc-token'] || '').trim() || val(env, 'VERCEL_OIDC_TOKEN');
    if (gatewayKey && val(env, 'ASK_VERCEL') !== 'off') {
        out.push({
            who: 'vercel',
            url: 'https://ai-gateway.vercel.sh/v1/chat/completions',
            key: gatewayKey,
            models: ids(env.ASK_VERCEL_MODELS, ['openai/gpt-6-luna', 'deepseek/deepseek-v4.1-flash']),
            json: true,
            // Only companies that don't train on what people write. The privacy page promises it.
            must: { providerOptions: { gateway: { disallowPromptTraining: true } } },
            nice: { reasoning_effort: 'low' },
        });
    }
    const account = val(env, 'CLOUDFLARE_ACCOUNT_ID');
    const cfToken = val(env, 'CLOUDFLARE_AI_TOKEN');
    if (/^[a-f0-9]{32}$/i.test(account) && cfToken) {
        out.push({
            who: 'cloudflare',
            url: `https://api.cloudflare.com/client/v4/accounts/${account}/ai/v1/chat/completions`,
            key: cfToken,
            models: ids(env.ASK_CLOUDFLARE_MODELS, ['@cf/google/gemma-4-26b-a4b-it']),
            // Gemma isn't held to a JSON answer here: the shape is asked for in the prompt and checked by us.
            json: false,
            // It thinks at length before it writes unless told not to, and runs out of time.
            nice: { chat_template_kwargs: { enable_thinking: false } },
        });
    }
    if (val(env, 'ASK_FREE_TIERS') === 'off') return out;
    const geminiKey = val(env, 'GEMINI_API_KEY') || val(env, 'VITE_GEMINI_API_KEY');
    if (geminiKey) {
        out.push({
            who: 'gemini',
            url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
            key: geminiKey,
            models: ids(env.ASK_GEMINI_MODELS, ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']),
            json: true,
        });
    }
    const openrouterKey = val(env, 'OPENROUTER_API_KEY') || val(env, 'VITE_OPENROUTER_API_KEY');
    if (openrouterKey.length > 10) {
        out.push({
            who: 'openrouter',
            url: 'https://openrouter.ai/api/v1/chat/completions',
            key: openrouterKey,
            models: ids(env.ASK_OPENROUTER_MODELS, ['google/gemma-4-26b-a4b-it:free', 'google/gemma-4-31b-it:free']),
            json: true,
            headers: { 'HTTP-Referer': 'https://newbi.live', 'X-Title': 'Newbi' },
        });
    }
    return out;
};

/* The words of an answer in OpenAI's chat format, whichever way the model wrote them. */
export const textOf = (data) => {
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content === 'string') return content.trim();
    if (Array.isArray(content)) return content.map(part => (typeof part === 'string' ? part : part?.text || '')).join('').trim();
    return '';
};

const askOnce = async (p, model, { system, user, maxTokens, ms, fetchFn, withNice }) => {
    const res = await fetchFn(p.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${p.key}`, ...(p.headers || {}) },
        signal: AbortSignal.timeout(ms),
        body: JSON.stringify({
            model,
            messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
            max_tokens: maxTokens,
            ...(p.json ? { response_format: { type: 'json_object' } } : {}),
            // Tuning a model may not take (some fix their own temperature): left out when it says so.
            ...(withNice ? { temperature: 0.3, ...(p.nice || {}) } : {}),
            ...(p.must || {}),
        }),
    });
    if (!res.ok) return { status: res.status, text: '' };
    return { status: 200, text: textOf(await res.json().catch(() => null)) };
};

/**
 * Asks each in turn until one answers, inside `limitMs` in all.
 *   may(who)   resolves false when that one's day is used up (counts the request when true)
 *   ok(text)   says whether an answer is usable; an unusable one moves on to the next
 * → { text, who, model } or null when nobody answered.
 */
export const askChain = async ({ system, user, env = process.env, headers = {}, fetchFn = fetch, may = async () => true, ok = Boolean, limitMs = 14000, maxTokens = 1200, now = Date.now } = {}) => {
    const startedAt = now();
    const left = () => limitMs - (now() - startedAt);
    for (const p of providers({ env, headers })) {
        if (left() < 1500) break;
        // When the day's count can't be read, this one isn't asked: better the app's own answer than an uncounted bill.
        if (!(await may(p.who).catch(() => false))) continue;
        for (const model of p.models) {
            if (left() < 1500) break;
            try {
                const opts = { system, user, maxTokens, fetchFn, ms: Math.max(1000, Math.min(left(), 8000)) };
                let got = await askOnce(p, model, { ...opts, withNice: true });
                // A model that doesn't know a tuning field says 400: ask again without it.
                if (got.status === 400 && left() > 1500) got = await askOnce(p, model, { ...opts, ms: Math.max(1000, Math.min(left(), 8000)), withNice: false });
                if (got.text && ok(got.text)) return { text: got.text, who: p.who, model };
                // A bad key or no credit left: the other models of this company won't answer either.
                if ([401, 402].includes(got.status)) break;
            } catch (e) {
                console.warn(`[ask-newbi] ${p.who} ${model}:`, String(e?.message || e).slice(0, 120));
            }
        }
    }
    return null;
};
