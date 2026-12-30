import React, { useEffect, useRef, useState } from 'react';
import { Button, Sheet } from '../../components/app';
import { cn } from '../../lib/utils';
import { copyToClipboard } from '../../lib/clipboard';
import { useStore as useLegacyStore } from '../../lib/store.js';
import { sharePicture } from '../community/giveaway/storyCard';
import { useT } from '../../i18n';
import { STORIES, drawStories } from './storyCard';

/*
 * Pick a story and share it: swipe between them, or tap a name. They're drawn
 * when the sheet opens, one after another, so the tap on Share hands the phone a finished
 * picture straight away (iPhones refuse a share that comes late). The squad's
 * link is copied at the same time, for Instagram's link sticker.
 */
const StorySheet = ({ open, onClose, info }) => {
    const t = useT();
    const [made, setMade] = useState({}); // by key: { blob, url }, or null for one that couldn't be drawn
    const [at, setAt] = useState(0);
    const trackRef = useRef(null);
    const namesRef = useRef(null);
    const key = JSON.stringify(info);
    useEffect(() => {
        if (!open) return undefined;
        let alive = true;
        const urls = [];
        setMade({});
        setAt(0);
        drawStories(JSON.parse(key), (name, blob) => {
            const url = blob ? URL.createObjectURL(blob) : null;
            if (url) urls.push(url);
            setMade(m => ({ ...m, [name]: url ? { blob, url } : null }));
        }, () => !alive);
        return () => { alive = false; urls.forEach(u => URL.revokeObjectURL(u)); };
    }, [open, key]);

    // One that couldn't be drawn is left out; the rest are placeholders until their picture is ready.
    const stories = STORIES.filter(x => made[x.key] !== null).map(x => ({ key: x.key, label: x.label, ...made[x.key] }));
    const failed = !stories.length;
    const current = stories[at];
    const onScroll = () => {
        const el = trackRef.current;
        const mid = el.scrollLeft + el.clientWidth / 2;
        const gaps = [...el.children].map(c => Math.abs(c.offsetLeft - el.offsetLeft + c.clientWidth / 2 - mid));
        setAt(gaps.indexOf(Math.min(...gaps)));
    };
    // The name of the one you're on stays in view.
    useEffect(() => {
        const row = namesRef.current;
        const name = row?.children[at];
        if (name) row.scrollTo({ left: name.offsetLeft - row.offsetLeft - (row.clientWidth - name.clientWidth) / 2, behavior: 'smooth' });
    }, [at]);
    const show = (i) => {
        const el = trackRef.current;
        const c = el?.children[i];
        if (c) el.scrollTo({ left: c.offsetLeft - el.offsetLeft - (el.clientWidth - c.clientWidth) / 2, behavior: 'smooth' });
    };
    const share = async () => {
        copyToClipboard(info.link);
        const how = await sharePicture(current.blob, { name: `newbi-${current.key}.png`, title: info.title });
        if (how === 'downloaded') useLegacyStore.getState().addToast?.(t('Picture saved and link copied.'), 'success');
    };
    return (
        <Sheet
            open={open}
            onClose={onClose}
            title={t('Pick your story')}
            footer={(
                <div className="space-y-2.5">
                    <Button size="lg" className="w-full" onClick={share} disabled={!current?.url}>{t('Share this one')}</Button>
                    <p className="text-center text-[13px] text-gray-600 dark:text-zinc-400">{t('Your squad link is copied too. Put it over the button with Instagram’s link sticker.')}</p>
                </div>
            )}
        >
            {failed ? <p className="py-10 text-center text-[15px]">{t('The pictures couldn’t be made. Try again in a moment.')}</p> : (
                <div className="space-y-4">
                    <div ref={trackRef} onScroll={onScroll} className="-mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-[21%] [scrollbar-width:none] sm:px-[27%] [&::-webkit-scrollbar]:hidden">
                        {stories.map((s, i) => (
                            <button key={s.key} type="button" onClick={() => show(i)} aria-label={t(s.label)} className={cn('aspect-[9/16] w-full shrink-0 snap-center overflow-hidden rounded-3xl bg-black/[0.06] transition-opacity duration-300 dark:bg-white/[0.06]', !s.url && 'animate-pulse', s.url && i !== at && 'opacity-45')}>
                                {s.url && <img src={s.url} alt="" draggable={false} className="h-full w-full" />}
                            </button>
                        ))}
                    </div>
                    <div ref={namesRef} className="-mx-5 flex gap-1 overflow-x-auto px-5 [scrollbar-width:none] sm:justify-center [&::-webkit-scrollbar]:hidden">
                        {stories.map((s, i) => (
                            <button key={s.key} type="button" aria-pressed={i === at} onClick={() => show(i)} className={cn('h-10 shrink-0 rounded-full px-3.5 text-[14px] font-bold', i === at ? 'bg-gray-900 text-white dark:bg-white dark:text-black' : 'text-gray-600 dark:text-zinc-400')}>{t(s.label)}</button>
                        ))}
                    </div>
                </div>
            )}
        </Sheet>
    );
};

export default StorySheet;
