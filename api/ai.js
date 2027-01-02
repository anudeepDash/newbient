import { GoogleGenAI } from '@google/genai';
import { getFirestore } from 'firebase-admin/firestore';
import { verifyToken } from './_lib/auth.js';
import { EXPLORE_AI_ACTIONS, handleExploreSearch } from './_lib/exploreSearch.js';
import { ASK_ACTIONS, handleAskNewbi } from './_lib/askNewbi.js';
import { handleAskReport } from './_lib/askReport.js';
import { staffRoleOf } from './_lib/mailing.js';

// ═══════════════════════════════════════════════════════════════════════════
// NEWBI AI BACKEND PROXY v2.0
// Self-healing model discovery — never breaks on Gemini deprecations
// ═══════════════════════════════════════════════════════════════════════════

const GEMINI_API_KEY = process.env.VITE_GEMINI_API_KEY || process.env.GEMINI_API_KEY;
const OPENROUTER_API_KEY = process.env.VITE_OPENROUTER_API_KEY || process.env.OPENROUTER_API_KEY;
const PERPLEXITY_API_KEY = process.env.VITE_PERPLEXITY_API_KEY || process.env.PERPLEXITY_API_KEY;

if (!GEMINI_API_KEY && !OPENROUTER_API_KEY) {
    throw new Error('CRITICAL: Missing AI API keys. App refuses to start.');
}

const ai = GEMINI_API_KEY ? new GoogleGenAI({ apiKey: GEMINI_API_KEY }) : null;

// ── Dynamic Model Discovery ────────────────────────────────────────────
// Instead of hardcoding model names that get deprecated, we query Google's
// API to discover which models are currently available.
// ────────────────────────────────────────────────────────────────────────

let cachedModels = null;
let modelCacheTimestamp = 0;
const MODEL_CACHE_TTL = 6 * 60 * 60 * 1000; // Re-discover every 6 hours

// Hardcoded fallback list in case model discovery itself fails.
// Ordered newest → oldest. Even if these go stale, discovery will override them.
const FALLBACK_MODEL_LIST = [
    'gemini-2.0-flash',
    'gemini-1.5-flash',
    'gemini-2.0-flash-lite',
    'gemini-1.5-pro',
    'gemini-2.5-flash',
];

/**
 * Discover available Gemini Flash models by calling the models.list API.
 * Returns an ordered array of model IDs (best → worst).
 * Results are cached for MODEL_CACHE_TTL.
 */
async function discoverModels() {
    const now = Date.now();
    if (cachedModels && (now - modelCacheTimestamp) < MODEL_CACHE_TTL) {
        return cachedModels;
    }

    if (!GEMINI_API_KEY) {
        console.warn('[AI PROXY] ⚠️ No Gemini API key — skipping model discovery');
        return FALLBACK_MODEL_LIST;
    }

    try {
        const response = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models?key=${GEMINI_API_KEY}`
        );

        if (!response.ok) {
            const errBody = await response.text().catch(() => '');
            // 400 or 403 = key leaked/revoked/invalid — mark as dead
            if (response.status === 403 || response.status === 400) {
                const isKeyDead = errBody.includes('leaked') || errBody.includes('PERMISSION_DENIED') || errBody.includes('API key') || errBody.includes('API_KEY_INVALID');
                if (isKeyDead) {
                    console.error('[AI PROXY] 🚨 GEMINI API KEY IS DEAD (invalid/leaked/revoked). Skipping ALL Gemini models.');
                    cachedModels = ['__KEY_DEAD__'];
                    modelCacheTimestamp = Date.now();
                    return cachedModels;
                }
            }
            throw new Error(`Models API returned ${response.status}`);
        }

        const data = await response.json();
        const models = data.models || [];

        // Filter for Flash models that support generateContent
        const flashModels = models
            .filter(m => {
                const name = m.name?.replace('models/', '') || '';
                const supportsGenerate = m.supportedGenerationMethods?.includes('generateContent');
                const isFlash = name.includes('flash');
                // Exclude experimental/preview models for stability
                const isStable = !name.includes('exp') && !name.includes('preview');
                return supportsGenerate && isFlash && isStable;
            })
            .map(m => m.name.replace('models/', ''))
            // Sort by version number descending (highest version first)
            .sort((a, b) => {
                const versionA = parseModelVersion(a);
                const versionB = parseModelVersion(b);
                // Higher version first
                if (versionB !== versionA) return versionB - versionA;
                // Prefer non-lite over lite
                const aIsLite = a.includes('lite') ? 1 : 0;
                const bIsLite = b.includes('lite') ? 1 : 0;
                return aIsLite - bIsLite;
            });

        if (flashModels.length > 0) {
            cachedModels = flashModels;
            modelCacheTimestamp = now;
            return flashModels;
        }

        console.warn('[AI PROXY] ⚠️ No Flash models found in API response, using fallback list');
        return FALLBACK_MODEL_LIST;
    } catch (err) {
        console.error('[AI PROXY] ❌ Model discovery failed:', err.message);
        // Use cached models if available (even if expired), otherwise fallback
        return cachedModels || FALLBACK_MODEL_LIST;
    }
}

/** Extract a numeric version from a model name like "gemini-3.5-flash" → 3.5 */
function parseModelVersion(modelName) {
    const match = modelName.match(/gemini[- ](\d+(?:\.\d+)?)/);
    return match ? parseFloat(match[1]) : 0;
}

/** Invalidate cache so next request re-discovers models */
function invalidateModelCache() {
    cachedModels = null;
    modelCacheTimestamp = 0;
}

// ── Admin check ─────────────────────────────────────────────────────────
// The proxy spends paid AI credits, so only admin-panel users may call it
// (same rule as the admin login: an entry in `admins` with an admin role).
// Results are cached briefly per user.
const ADMIN_ROLES = ['founder', 'super_admin', 'developer', 'admin', 'editor', 'scanner', 'content_admin', 'gate_manager', 'blog_writer'];
const adminCache = new Map();
const ADMIN_CACHE_TTL = 5 * 60 * 1000;

async function isAdminCaller(decodedToken) {
    const key = decodedToken.uid;
    const cached = adminCache.get(key);
    if (cached && Date.now() - cached.at < ADMIN_CACHE_TTL) return cached.ok;

    const db = getFirestore();
    let ok = false;
    const email = decodedToken.email ? String(decodedToken.email).trim() : '';
    for (const candidate of [...new Set([email, email.toLowerCase()])].filter(Boolean)) {
        const snap = await db.collection('admins').where('email', '==', candidate).limit(1).get();
        if (!snap.empty) {
            ok = ADMIN_ROLES.includes(snap.docs[0].data()?.role);
            break;
        }
    }
    adminCache.set(key, { ok, at: Date.now() });
    return ok;
}

const MAX_PROMPT_CHARS = 200000;
// Strict callers (AI studio) get an answer or a clear error before the
// platform cuts the function off, and are never routed to keyless public AIs.
const STRICT_DEADLINE_MS = 50000;

// ── Small JSON answers for public features (Explore's AI search) ─────────
// Gemini first (discovered models), then two OpenRouter models, within a
// deadline. Returns the text, or null when nothing answered.
const PUBLIC_DEADLINE_MS = 20000;
async function generateJson(systemPrompt, userPrompt) {
    const startedAt = Date.now();
    const late = () => Date.now() - startedAt > PUBLIC_DEADLINE_MS;
    if (ai) {
        const models = await discoverModels();
        if (!(models.length === 1 && models[0] === '__KEY_DEAD__')) {
            for (const model of models.slice(0, 3)) {
                if (late()) break;
                try {
                    const response = await ai.models.generateContent({
                        model,
                        contents: userPrompt,
                        config: { systemInstruction: systemPrompt, responseMimeType: 'application/json', temperature: 0.2 },
                    });
                    if (response.text) return response.text;
                } catch (e) {
                    console.warn(`[AI PROXY] public ${model}:`, String(e?.message || e).slice(0, 120));
                }
            }
        }
    }
    if (OPENROUTER_API_KEY && OPENROUTER_API_KEY.length > 10) {
        for (const model of ['google/gemini-2.0-flash-001', 'openai/gpt-4o-mini']) {
            if (late()) break;
            try {
                const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${OPENROUTER_API_KEY}`, 'HTTP-Referer': 'https://newbi.live', 'X-Title': 'Newbi Entertainment' },
                    body: JSON.stringify({ model, messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userPrompt }], max_tokens: 1200, response_format: { type: 'json_object' } }),
                });
                if (r.ok) {
                    const data = await r.json();
                    const text = data.choices?.[0]?.message?.content;
                    if (text) return text;
                }
            } catch (e) {
                console.warn(`[AI PROXY] public openrouter ${model}:`, String(e?.message || e).slice(0, 120));
            }
        }
    }
    return null;
}

// ── Main Handler ────────────────────────────────────────────────────────

export default async function handler(req, res) {
    // Enable CORS
    const allowedOrigins = ['https://www.newbi.live', 'https://newbi.live', 'https://newbi-ent.vercel.app', 'http://localhost:5173'];
    const origin = req.headers.origin;
    
    if (allowedOrigins.includes(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
    }
    
    res.setHeader('Access-Control-Allow-Credentials', true);
    res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
    res.setHeader('Access-Control-Allow-Headers', 'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version, X-Newbi-Secret');

    if (req.method === 'OPTIONS') {
        res.status(200).end();
        return;
    }

    // ── Health Check (GET) ──────────────────────────────────────────────
    if (req.method === 'GET') {
        try {
            const models = await discoverModels();
            return res.status(200).json({
                status: 'ok',
                version: '2.0',
                geminiAvailable: !!ai,
                discoveredModels: models,
                openrouterAvailable: !!(OPENROUTER_API_KEY && OPENROUTER_API_KEY.length > 10),
                cacheAge: cachedModels ? Math.round((Date.now() - modelCacheTimestamp) / 1000) + 's' : 'none'
            });
        } catch (e) {
            const correlationId = Math.random().toString(36).substring(2, 15);
            console.error(`[AI PROXY] Health Check Error [Correlation ID: ${correlationId}]:`, e);
            return res.status(500).json({ status: 'error', error: 'Internal server error', correlationId });
        }
    }

    // Explore's AI search: open to everyone, with its own fixed prompt and rate limit (api/_lib/exploreSearch.js).
    // Off until launch: it only answers when EXPLORE_AI_SEARCH=on is set in Vercel.
    if (req.method === 'POST' && EXPLORE_AI_ACTIONS.has(req.body?.action)) {
        if (process.env.EXPLORE_AI_SEARCH !== 'on') return res.status(404).json({ success: false, error: 'Not available yet.' });
        const token = await verifyToken(req).catch(() => null);
        return handleExploreSearch(req, res, { db: getFirestore(), token, generate: generateJson });
    }

    // Ask Newbi, the chat in the app: open to everyone, with its own fixed prompt and limits (api/_lib/askNewbi.js).
    // It only answers when ASK_NEWBI=on is set in Vercel; until then the app answers with its own picks.
    if (req.method === 'POST' && ASK_ACTIONS.has(req.body?.action)) {
        if (process.env.ASK_NEWBI !== 'on') return res.status(404).json({ success: false, error: 'Not available yet.' });
        const token = await verifyToken(req).catch(() => null);
        return handleAskNewbi(req, res, { db: getFirestore(), token });
    }

    const decodedToken = await verifyToken(req);
    if (!decodedToken) {
        console.warn('[AI PROXY] 🚨 Auth Failed: Missing or invalid token');
        return res.status(401).json({ error: 'Unauthorized: Valid Firebase ID Token required' });
    }

    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method Not Allowed' });
    }

    // What people ask Ask Newbi, for the admin's report (api/_lib/askReport.js). The same roles as its page (constants/adminNavigation).
    if (req.body?.action === 'ask-report') {
        const db = getFirestore();
        if (!['founder', 'super_admin', 'developer', 'admin'].includes(await staffRoleOf(decodedToken, db).catch(() => ''))) return res.status(403).json({ success: false, error: 'Only Newbi’s admins can see this.' });
        return handleAskReport(req, res, { db });
    }

    try {
        if (!(await isAdminCaller(decodedToken))) {
            return res.status(403).json({ error: 'Forbidden: AI tools are for admin accounts only' });
        }
    } catch (e) {
        console.error('[AI PROXY] Admin check failed:', e.message);
        return res.status(503).json({ error: "Couldn't verify admin access. Please try again." });
    }

    const { systemPrompt = '', userPrompt, type } = req.body || {};
    const strict = req.body?.strict === true;
    const startedAt = Date.now();
    const outOfTime = () => strict && Date.now() - startedAt > STRICT_DEADLINE_MS;
    let sawRateLimit = false;

    if (!userPrompt) {
        return res.status(400).json({ error: 'User prompt is required' });
    }
    if (String(userPrompt).length + String(systemPrompt).length > MAX_PROMPT_CHARS) {
        return res.status(413).json({ error: 'Prompt is too long' });
    }

    try {
        // ═══════════════════════════════════════════════════════════════
        // 1. TRY GEMINI (Modern SDK with Dynamic Model Discovery)
        // ═══════════════════════════════════════════════════════════════
        if (ai) {
            const models = await discoverModels();

            // If key is dead (leaked/revoked), skip Gemini entirely
            if (models.length === 1 && models[0] === '__KEY_DEAD__') {
                console.warn('[AI PROXY] ⚠️ Skipping Gemini: API key is dead (leaked/revoked). Get a new key from https://aistudio.google.com/apikey');
            } else {
                for (const modelName of models) {
                    if (outOfTime()) break;
                    try {
                        const response = await ai.models.generateContent({
                            model: modelName,
                            contents: userPrompt,
                            config: {
                                systemInstruction: systemPrompt + "\n\nReturn valid JSON.",
                                responseMimeType: "application/json"
                            }
                        });

                        const text = response.text;
                        if (text && text.length > 20) {
                            return res.status(200).json({ content: text, provider: `gemini-${modelName}` });
                        }
                        console.warn(`[AI PROXY] ⚠️ ${modelName} returned empty/short response, trying next...`);
                    } catch (modelError) {
                        const errMsg = modelError.message || '';
                        const status = modelError.status || modelError.httpStatusCode || 0;

                        // KEY-LEVEL ERROR: leaked, revoked, invalid, or permission denied
                        // Immediately break out — no point trying other models with the same dead key
                        if (status === 403 || status === 400 || errMsg.includes('leaked') || errMsg.includes('PERMISSION_DENIED') || errMsg.includes('API_KEY_INVALID') || errMsg.includes('API Key not found')) {
                            console.error(`[AI PROXY] 🚨 API KEY ERROR (${status}): ${errMsg.substring(0, 150)}`);
                            console.error('[AI PROXY] 🚨 Skipping ALL remaining Gemini models — key is dead.');
                            // Cache the dead state so future requests don't waste time
                            cachedModels = ['__KEY_DEAD__'];
                            modelCacheTimestamp = Date.now();
                            break;
                        }
                        
                        // If model is not found (404) or deprecated, invalidate cache and try next
                        if (status === 404 || errMsg.includes('not found') || errMsg.includes('not supported')) {
                            console.warn(`[AI PROXY] ⚠️ Model ${modelName} is gone (404). Trying next...`);
                            invalidateModelCache(); // Force re-discovery on next request
                            continue;
                        }
                        
                        // Rate limit / quota / 503 high demand — try next model
                        if (status === 429 || status === 503 || errMsg.includes('quota') || errMsg.includes('rate') || errMsg.includes('high demand') || errMsg.includes('temporarily unavailable')) {
                            sawRateLimit = true;
                            console.warn(`[AI PROXY] ⚠️ ${modelName} overloaded/rate-limited (${status}). Trying next model...`);
                            continue;
                        }
                        
                        // Other errors — log and try next
                        console.warn(`[AI PROXY] ⚠️ ${modelName} error: ${errMsg.substring(0, 150)}`);
                        continue;
                    }
                }
                console.warn('[AI PROXY] ⚠️ All Gemini models exhausted, falling through to backup providers...');
            }
        } else {
            console.warn('[AI PROXY] ⚠️ Skipping Gemini: GEMINI_API_KEY is not defined in environment');
        }

        // ═══════════════════════════════════════════════════════════════
        // 2. TRY OPENROUTER (FETCH)
        // ═══════════════════════════════════════════════════════════════
        if (OPENROUTER_API_KEY && OPENROUTER_API_KEY.length > 10) {
            // Try valid, active OpenRouter models — fast & stable first
            const orModels = [
                'google/gemini-2.0-flash-001',
                'google/gemini-flash-1.5',
                'meta-llama/llama-3.3-70b-instruct',
                'openai/gpt-4o-mini',
                'deepseek/deepseek-chat',
            ];

            for (const orModel of orModels) {
                if (outOfTime()) break;
                try {
                    const orRes = await fetch('https://openrouter.ai/api/v1/chat/completions', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
                            'HTTP-Referer': 'https://newbi.live', 
                            'X-Title': 'Newbi Entertainment'
                        },
                        body: JSON.stringify({
                            model: orModel,
                            messages: [
                                { role: "system", content: systemPrompt },
                                { role: "user", content: userPrompt }
                            ],
                            max_tokens: 8192,
                            response_format: { type: "json_object" }
                        })
                    });

                    if (orRes.ok) {
                        const data = await orRes.json();
                        if (data.choices?.[0]?.message?.content) {
                            return res.status(200).json({ 
                                content: data.choices[0].message.content, 
                                provider: `openrouter-${orModel}` 
                            });
                        }
                    } else {
                        const errText = await orRes.text();
                        if (orRes.status === 429) sawRateLimit = true;
                        console.warn(`[AI PROXY] ⚠️ OpenRouter ${orModel} not OK:`, errText.substring(0, 120));
                        if (errText.includes('credits') || errText.includes('max_tokens')) continue;
                    }
                } catch (e) {
                    console.error(`[AI PROXY] OpenRouter ${orModel} failed:`, e.message);
                }
            }
        }

        // Strict callers stop here: no keyless public services for client data.
        if (strict) {
            if (outOfTime()) return res.status(504).json({ error: 'The AI took too long to answer' });
            if (sawRateLimit) return res.status(429).json({ error: 'AI rate limit reached' });
            return res.status(503).json({ error: 'AI service unavailable' });
        }

        // ═══════════════════════════════════════════════════════════════
        // 3. TRY AIRFORCE (FREE PROXY)
        // ═══════════════════════════════════════════════════════════════
        try {
            const afRes = await fetch('https://api.airforce/v1/chat/completions', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    model: 'gpt-4o-mini',
                    messages: [
                        { role: 'system', content: systemPrompt + '\n\nReturn ONLY JSON.' },
                        { role: 'user', content: userPrompt }
                    ]
                })
            });
            if (afRes.ok) {
                const data = await afRes.json();
                if (data.choices?.[0]?.message?.content) {
                    return res.status(200).json({ 
                        content: data.choices[0].message.content, 
                        provider: `airforce` 
                    });
                }
            }
        } catch (e) {
            console.error('[AI PROXY] Airforce path failed:', e.message);
        }

        // ═══════════════════════════════════════════════════════════════
        // 4. TRY POLLINATIONS (FREE KEYLESS PROXY)
        // ═══════════════════════════════════════════════════════════════
        try {
            const pollRes = await fetch('https://gen.pollinations.ai/v1/chat/completions', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    messages: [
                        { role: 'system', content: systemPrompt + '\n\nIMPORTANT: Return ONLY valid JSON matching the schema.' },
                        { role: 'user', content: userPrompt }
                    ],
                    model: 'openai',
                    jsonMode: true
                })
            });
            if (pollRes.ok) {
                const pollData = await pollRes.json();
                const content = pollData.choices?.[0]?.message?.content;
                if (content && content.length > 20) {
                    return res.status(200).json({ 
                        content: content, 
                        provider: 'pollinations' 
                    });
                }
            }
        } catch (e) {
            console.error('[AI PROXY] Pollinations path failed:', e.message);
        }

        // If all paths fail
        res.status(503).json({ error: 'All neural paths failed. Please try again later.' });

    } catch (globalError) {
        const correlationId = Math.random().toString(36).substring(2, 15);
        console.error(`[AI PROXY] Global Collapse [Correlation ID: ${correlationId}]:`, globalError);
        res.status(500).json({ error: 'Internal server error', correlationId });
    }
}
