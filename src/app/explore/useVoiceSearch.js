import { useCallback, useEffect, useRef, useState } from 'react';

/*
 * Talk instead of type: the browser's own speech recognition (Chrome, Edge,
 * Safari). The microphone is only asked for when someone taps the mic.
 * English (India) understands Hinglish well enough for show searches.
 *   const voice = useVoiceSearch({ onFinal: text => search(text), onPartial: setQuery });
 *   voice.supported && <button onClick={voice.toggle}>…</button>
 */
const Recognition = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;

export function useVoiceSearch({ onFinal, onPartial, lang = 'en-IN' } = {}) {
    const [listening, setListening] = useState(false);
    const [error, setError] = useState('');
    const recRef = useRef(null);
    const handlers = useRef({ onFinal, onPartial });
    handlers.current = { onFinal, onPartial };

    useEffect(() => () => recRef.current?.abort?.(), []);

    const stop = useCallback(() => { recRef.current?.stop?.(); }, []);

    const start = useCallback(() => {
        if (!Recognition) return;
        setError('');
        const rec = new Recognition();
        rec.lang = lang;
        rec.interimResults = true;
        rec.maxAlternatives = 1;
        rec.continuous = false;
        rec.onresult = (e) => {
            const text = Array.from(e.results).map(r => r[0]?.transcript || '').join(' ').trim();
            const final = e.results[e.results.length - 1]?.isFinal;
            if (final) handlers.current.onFinal?.(text);
            else handlers.current.onPartial?.(text);
        };
        rec.onerror = (e) => {
            setError(e?.error === 'not-allowed' || e?.error === 'service-not-allowed' ? 'mic-blocked' : e?.error === 'no-speech' ? 'no-speech' : 'failed');
        };
        rec.onend = () => setListening(false);
        recRef.current = rec;
        try { rec.start(); setListening(true); } catch { setListening(false); }
    }, [lang]);

    return { supported: Boolean(Recognition), listening, error, start, stop, toggle: () => (listening ? stop() : start()) };
}
