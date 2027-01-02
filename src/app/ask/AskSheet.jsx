import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTutorialOn } from '../guide/tutorialOn';
import { useLocation } from 'react-router-dom';
import ArrowUp from '../../icons/arrow-up';
import Mic from '../../icons/mic';
import { Sheet, useIsPhone } from '../../components/app';
import { cn } from '../../lib/utils';
import { useAppStore } from '../../lib/store/appStore';
import { useVoiceSearch } from '../explore/useVoiceSearch';
import { tagsOf } from '../../lib/taste';
import { useT } from '../../i18n';
import { addTurn, clearAsk, closeAsk, forAccount, redoTurn, restoreThread, saveThread, setAnswer, useAsk } from './askStore';
import { askServer, countAsk, noteAnswered } from './askApi';
import { OFF_ANSWER, offTopic, topicOf } from '../../lib/askTopics';
import { aboutShown, appCanAnswer } from './needsAi';
import { carryOn, readAsk } from './readAsk';
import { shortlist, toAskItem } from './shortlist';
import { completeAnswer, earlierOf, foundFor, localAnswer, topicAnswer } from './localAnswer';
import { useAskData } from './useAskData';
import { useArtists } from '../artists/useArtists';
import { artistAsked } from './askArtist';
import { markSeen } from './useBrief';
import { Answer, Greeting } from './AskAnswers';
import AskBooking from './AskBooking';
import { Face, Mine, TalkingN, Thinking } from './AskParts';
import { FILL, LINE, SUB } from './askLook';

/*
 * Ask Newbi: the chat, in a sheet that comes up four fifths of the way on a phone
 * (owner, 2 Jan 2027: not the full screen) and sits at the side on a computer.
 *
 * A question is read on the phone first (./readAsk). Questions about the person's own
 * things, ones asking after an artist we list (./askArtist), and any the app understood
 * every word of (./needsAi) are answered there and then, with no AI. Only the rest goes to
 * the AI, with a short list of what could answer it (./shortlist); it chooses and says
 * why, and the app draws the cards from its own data (./localAnswer). If no AI answers, the
 * app's own pick is shown, so the chat never comes back empty.
 */

const TAP = { WebkitTapHighlightColor: 'transparent' };
const wait = (ms) => new Promise(done => setTimeout(done, ms));
const todayOf = (now = new Date()) => new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

const Thread = ({ onAsk }) => {
    const t = useT();
    const data = useAskData();
    const turns = useAsk(s => s.turns);
    const working = useRef(null);
    const ends = useRef({});
    // What the answer is worked out from is read when it is asked, not when the effect was set up.
    const guides = useTutorialOn();
    const latest = useRef({ ...data, guides });
    // The artists we list, so someone asking after a person finds them (./askArtist).
    const { artists } = useArtists();
    const known = useRef(artists);
    useEffect(() => { latest.current = { ...data, guides }; known.current = artists; });
    const pending = turns.find(x => !x.answer) || null;
    // The lists are usually in already. If one is slow, answer from what has arrived rather than keep them waiting.
    const [waited, setWaited] = useState(false);
    useEffect(() => { const id = setTimeout(() => setWaited(true), 4000); return () => clearTimeout(id); }, []);
    const ready = data.loaded || waited;

    // Last time's thread comes back once the lists it is drawn from are in, and is kept again after each answer.
    const uid = useAsk(s => s.uid);
    useEffect(() => { if (ready) restoreThread(latest.current.things); }, [ready, uid]);
    const answered = turns.filter(x => x.answer).length;
    useEffect(() => { if (answered) saveThread(); }, [answered]);

    // The waiting things count as seen once the chat has shown them.
    useEffect(() => { if (data.brief.moves.length) markSeen(data.brief.moves); }, [data.brief.moves]);

    useEffect(() => {
        if (!pending || !ready || working.current === pending.id) return;
        working.current = pending.id;
        (async () => {
            const d = latest.current;
            const all = useAsk.getState().turns;
            const prior = all.slice(0, all.findIndex(x => x.id === pending.id)).filter(x => x.answer);
            const last = prior[prior.length - 1]?.answer || null;
            let ask = carryOn(last?.ask || null, readAsk(pending.q, { cities: d.cities, guides: d.guides }));
            // "Cheaper ones": under the dearest of what was just shown.
            if (ask.follow && ask.budget === null && /\b(cheaper|sasta|saste|kam)\b/i.test(ask.text)) {
                const prices = (last?.cards || []).map(c => Number(c.thing.price)).filter(Boolean);
                if (prices.length) ask = { ...ask, budget: Math.max(...prices) - 1 };
            }
            // "Anything like it?" after one show: the same kind of night, without that show.
            let similarTo = null;
            if (/\b(like (it|this|that|these)|similar|same vibe|aisa hi)\b/i.test(ask.text) && last?.cards?.[0]) {
                similarTo = last.cards[0].thing;
                const types = tagsOf(similarTo).filter(x => x.startsWith('type:')).map(x => x.slice(5));
                ask = { ...ask, follow: true, types: types.length ? types : ask.types, words: [], carried: [], wants: [], range: null, rangeWords: null };
            }
            // Asking after an artist by name: answered here, from what we wrote about them.
            const artist = similarTo ? null : artistAsked(known.current, ask, d.things);
            if (artist) ask = { ...ask, about: 'artist', artistKey: artist.key, artistName: artist.name };
            // "Compare them", "what time does it start": the ones just shown.
            const shown = (last?.cards || []).map(c => c.thing.key);
            if (!similarTo) ask = aboutShown(ask, shown);
            const started = Date.now();
            let answer;
            let earned = 0;
            // What the app answered with no AI: told to the server for the report, without holding up the answer.
            let alone = null;
            const topic = ask.about === 'find' && !offTopic(pending.q) ? topicOf(pending.q) : null;
            if (topic) {
                answer = topicAnswer(topic);
                alone = { layout: 'none', topic };
            } else if (ask.about !== 'find') {
                answer = localAnswer(t, { ask, short: { list: [], answers: 0 } });
                countAsk(ask.about);
            } else {
                // "Something different" leaves out everything this chat has already shown.
                const hide = ask.fresh ? prior.flatMap(x => (x.answer.cards || []).map(c => c.thing.key)) : similarTo ? [similarTo.key] : [];
                const short = shortlist(d.things, ask, { taste: d.taste, city: d.city, roles: d.roles, shown, hide });
                // The tour's example (guide/askDemo.js) is always the app's own answer, and isn't a question anyone asked.
                const own = pending.local ? { ask, short } : pending.ai || offTopic(pending.q) ? null : appCanAnswer(ask, short);
                if (own && !short.list.length && !d.loaded) {
                    // Nothing has arrived yet, which isn't the same as there being nothing on.
                    answer = { layout: 'none', lead: t('Still'), word: t('loading'), text: t('The listings are slow to arrive right now. Ask me again in a moment.'), cards: [], next: [pending.q.slice(0, 40)], by: 'app' };
                } else if (own) {
                    ask = own.ask;
                    answer = localAnswer(t, own);
                    if (!pending.local) alone = { layout: answer.layout, found: foundFor(own) };
                } else {
                    ask = { ...ask, deep: true };
                    const res = await askServer({ q: pending.q, items: short.list.map(toAskItem), earlier: earlierOf(prior), city: ask.city || d.city, roles: d.roles, today: todayOf(), people: ask.people, found: foundFor({ ask, short }) });
                    earned = res.points || 0;
                    // Not about Newbi, and the server couldn't be asked: the same one reply it would give.
                    answer = (res.ok && completeAnswer(t, res.answer, { ask, short })) || (offTopic(pending.q) ? { ...OFF_ANSWER, cards: [], by: 'app' } : null) || {
                        ...localAnswer(t, { ask, short }),
                        note: res.limit === 'day' ? t('That’s today’s AI answers used up, so these are the app’s own picks.') : res.limit === 'burst' ? t('That was a lot of questions at once, so these are the app’s own picks.')
                            : res.limit === 'paused' ? t('AI answers are off for you until tomorrow, because a few questions weren’t about Newbi. These are the app’s own picks.') : null,
                    };
                }
            }
            // How Newbi works, or a refusal: the next question doesn't follow on from it.
            if (answer.layout === 'none') ask = { ...ask, about: 'topic' };
            // Long enough to read as thinking, not a flicker.
            await wait(Math.max(0, 550 - (Date.now() - started)));
            setAnswer(pending.id, { ...answer, ask, ...(earned ? { points: earned } : {}) });
            if (alone) {
                const points = await noteAnswered({ q: pending.q, city: ask.city || d.city, ...alone });
                if (points) setAnswer(pending.id, { ...answer, ask, points });
            }
        })();
    }, [pending, ready, t]);

    // A question just asked slides to the top of the sheet, with room under it for the answer. A chat that is
    // reopened, or brought back from last time, is simply there at its latest message: no scroll through the lot.
    const count = turns.length;
    const seen = useRef(null);
    useLayoutEffect(() => {
        const before = seen.current;
        seen.current = count;
        const el = count ? ends.current[turns[count - 1].id] : null;
        if (!el?.scrollIntoView) return;
        const asked = before !== null && count === before + 1 && !turns[count - 1].answer;
        const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        el.scrollIntoView({ block: 'start', behavior: asked && !reduce ? 'smooth' : 'instant' });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [count]);

    const who = { name: data.name, photo: data.photo };
    const restoredFor = useAsk(s => s.restored);
    return (
        // A tap that opens something from an answer is counted, so the team can see whether answers are any use.
        <div onClickCapture={(e) => { if (e.target.closest?.('a[href]')) countAsk('open'); }} className="flex min-h-full flex-col gap-5 pb-2 pt-4">
            {!turns.length && (ready && restoredFor !== undefined ? <Greeting data={data} onAsk={onAsk} /> : <Thinking label={t('Loading')} />)}
            {turns.map((turn, i) => (
                <section key={turn.id} ref={(el) => { ends.current[turn.id] = el; }} aria-live={i === count - 1 ? 'polite' : undefined} className={cn('flex scroll-mt-3 flex-col gap-5', i === count - 1 && 'min-h-[calc(100%-0.5rem)]')}>
                    <Mine {...who}>{turn.q}</Mine>
                    {turn.answer ? <Answer onRedo={turn.answer.by === 'app' && !turn.answer.note && !turn.ai && !turn.local ? () => redoTurn(turn.id) : null} answer={turn.answer} data={data} onAsk={onAsk} first={i === 0} last={i === count - 1} /> : <Thinking label={t('Newbi is thinking')} />}
                </section>
            ))}
            {turns.length > 0 && !pending && (
                <button type="button" onClick={clearAsk} className={cn('flex min-h-[44px] shrink-0 items-center self-start text-[13px] font-semibold underline underline-offset-4', SUB)}>{t('Start a new chat')}</button>
            )}
        </div>
    );
};

const AskSheet = () => {
    const t = useT();
    const open = useAsk(s => s.open);
    const busy = useAsk(s => s.turns.some(x => !x.answer));
    const uid = useAppStore(s => s.authUser?.uid) || null;
    const name = useAppStore(s => (s.profile?.name || s.authUser?.displayName || '').trim().split(/\s+/)[0] || '');
    const photo = useAppStore(s => s.profile?.photoURL || s.authUser?.photoURL || null);
    const phone = useIsPhone();
    const location = useLocation();
    const [value, setValue] = useState('');
    const input = useRef(null);
    const base = useRef(null);

    useEffect(() => { forAccount(uid); }, [uid]);

    const ask = (text) => {
        const q = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 240);
        if (!q || useAsk.getState().turns.some(x => !x.answer)) return;
        addTurn(q);
        setValue('');
    };
    const voice = useVoiceSearch({ onFinal: text => ask(text), onPartial: setValue });

    // On a computer the box is ready to type in. On a phone the keyboard would hide the answer.
    useEffect(() => { if (open && !phone) { const id = setTimeout(() => input.current?.focus(), 250); return () => clearTimeout(id); } return undefined; }, [open, phone]);

    // A card that opens as a sheet sits over the chat. One that goes to a page of its own closes it.
    const here = `${location.pathname}${location.search}`;
    useEffect(() => {
        if (!open) { base.current = null; return; }
        if (location.state?.backgroundLocation) return;
        if (base.current === null) base.current = here;
        else if (base.current !== here) closeAsk();
    }, [open, here, location.state]);

    return (
        <Sheet
            open={open}
            onClose={closeAsk}
            title={t('Ask Newbi')}
            side
            backdrop={<span />}
            className="!bg-white max-md:h-[80dvh] max-md:max-h-[80dvh] dark:!bg-[#08090b] [&_[data-sheet-footer]]:border-black/10 [&_[data-sheet-footer]]:bg-white [&_[data-sheet-footer]]:px-4 [&_[data-sheet-footer]]:pt-2.5 dark:[&_[data-sheet-footer]]:border-white/10 dark:[&_[data-sheet-footer]]:bg-[#08090b]"
            bodyClassName={cn('border-t', LINE)}
            header={(
                <div className="flex items-start pl-3.5 md:pl-2">
                    <TalkingN size={52} still className="mt-3" />
                    <span className="flex-1" />
                    <button type="button" onClick={() => ask(t('What do you know about me?'))} aria-label={t('What Newbi knows about you')} style={TAP} className="-mr-2 flex h-10 w-11 shrink-0 items-center justify-center">
                        <Face name={name} photo={photo} size={32} />
                    </button>
                </div>
            )}
            footer={(
                <form onSubmit={(e) => { e.preventDefault(); ask(value); }}>
                    <div className={cn('flex items-center gap-1 rounded-full p-[5px]', FILL)}>
                        <label className="min-w-0 flex-1">
                            <span className="sr-only">{t('Ask Newbi')}</span>
                            <input
                                ref={input}
                                type="text"
                                value={value}
                                onChange={e => setValue(e.target.value)}
                                maxLength={240}
                                enterKeyHint="send"
                                autoComplete="off"
                                placeholder={voice.listening ? t('Listening…') : t('Ask for anything')}
                                className="h-11 w-full rounded-full border-0 bg-transparent pl-[15px] pr-1 text-[16px] text-gray-900 outline-none placeholder:text-zinc-500 focus:ring-0 dark:text-white"
                            />
                        </label>
                        {voice.supported && (
                            <button type="button" onClick={voice.toggle} aria-label={voice.listening ? t('Stop listening') : t('Speak')} aria-pressed={voice.listening} style={TAP} className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-full', voice.listening && 'bg-neon-pink text-black')}>
                                <Mic size={20} variant="line" />
                            </button>
                        )}
                        <button type="submit" disabled={busy || !value.trim()} aria-label={t('Send')} style={TAP} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-neon-green text-black transition-opacity disabled:opacity-40">
                            <ArrowUp size={20} strokeWidth={2.5} variant="line" />
                        </button>
                    </div>
                    {voice.error === 'mic-blocked' && <p role="alert" className="mt-2 text-center text-[12px] font-semibold text-red-600 dark:text-red-400">{t('The microphone is blocked for this site. You can still type.')}</p>}
                    <p className={cn('mt-2 text-center text-[12px] leading-4', SUB)}>{t('Newbi is an AI. Check the details before you book.')}</p>
                </form>
            )}
        >
            <Thread onAsk={ask} />
            <AskBooking />
        </Sheet>
    );
};

export default AskSheet;
