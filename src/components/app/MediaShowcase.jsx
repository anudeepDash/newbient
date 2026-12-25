import React, { useState } from 'react';
import Play from 'lucide-react/dist/esm/icons/play';
import Sheet from './Sheet';
import { Section } from './Field';
import { cn } from '../../lib/utils';
import { sizedImage } from '../../lib/image';
import { cleanMedia, parseVideo } from '../../lib/showcase';
import { useT } from '../../i18n';

/*
 * Teaser videos, the master image, photos and credits on ticket pages and
 * campaigns (src/lib/showcase.js). MediaSections goes near the top of the page
 * and MediaCredits at the end; each part shows only when it has something.
 *
 * YouTube, Vimeo and Instagram set their own cookies, so a video is only its
 * cover until someone taps it; the note under it says so.
 */

const PROVIDERS = { youtube: 'YouTube', vimeo: 'Vimeo', instagram: 'Instagram' };

const Credit = ({ label, name, link, className }) => {
    const t = useT();
    if (!name) return null;
    return (
        <p className={cn('text-[12.5px] text-gray-500 dark:text-zinc-400', className)}>
            {t(label)}: {link
                ? <a href={link} target="_blank" rel="noopener noreferrer" className="font-semibold text-gray-800 underline decoration-black/20 underline-offset-2 dark:text-zinc-200 dark:decoration-white/25">{name}</a>
                : <span className="font-semibold text-gray-800 dark:text-zinc-200">{name}</span>}
        </p>
    );
};

const Video = ({ video, playing, onPlay, className }) => {
    const t = useT();
    const { provider, embed, tall } = parseVideo(video.url);
    const title = video.title || t('Teaser');
    const box = cn('block w-full overflow-hidden rounded-2xl bg-black ring-1 ring-inset ring-black/[0.07] dark:ring-white/[0.08]', tall ? 'aspect-[9/16]' : 'aspect-video');
    return (
        <li className={cn('space-y-1.5', tall && 'max-w-[270px]', className)}>
            {!playing ? (
                <button type="button" onClick={onPlay} aria-label={t('Play {name}', { name: title })} className={cn('group relative', box)}>
                    {video.cover
                        ? <img src={sizedImage(video.cover, 960)} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                        : <span className="block h-full w-full bg-gradient-to-br from-emerald-500/40 via-zinc-900 to-sky-500/30" />}
                    <span className="absolute inset-0 flex items-center justify-center bg-black/15 transition-colors group-hover:bg-black/25">
                        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-neon-green text-black shadow-lg"><Play size={22} fill="currentColor" className="ml-1" /></span>
                    </span>
                </button>
            ) : provider === 'file' ? (
                <video src={embed} poster={sizedImage(video.cover, 960) || undefined} controls autoPlay playsInline className={cn(box, 'object-contain')} />
            ) : (
                <iframe src={embed} title={title} className={cn(box, 'border-0')} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
            )}
            <div className="px-1">
                {video.title && <p className="line-clamp-2 text-[14.5px] font-bold leading-snug text-gray-900 dark:text-white">{video.title}</p>}
                <Credit label="Video" name={video.credit} link={video.link} />
                {provider !== 'file' && !playing && <p className="text-[11.5px] text-gray-500 dark:text-zinc-500">{t('Plays from {name}, which sets its own cookies.', { name: PROVIDERS[provider] })}</p>}
            </div>
        </li>
    );
};

export const MediaSections = ({ media }) => {
    const t = useT();
    // One video at a time: starting another puts the last one back to its cover.
    const [playing, setPlaying] = useState(-1);
    const [shown, setShown] = useState(null);
    const [open, setOpen] = useState(false);
    const { master, videos, photos } = cleanMedia(media);
    const show = (picture) => { setShown(picture); setOpen(true); };

    return (
        <>
            {videos.length > 0 && (
                <Section title={t('Watch')}>
                    <ul className="flex snap-x snap-mandatory gap-3 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                        {videos.map((v, i) => (
                            <Video key={`${v.url}-${i}`} video={v} playing={playing === i} onPlay={() => setPlaying(i)} className={cn('shrink-0 snap-start', videos.length > 1 ? 'w-[88%]' : 'w-full')} />
                        ))}
                    </ul>
                </Section>
            )}
            {master && (
                <Section title={t('Poster')}>
                    <button type="button" onClick={() => show({ ...master, poster: true })} aria-label={t('See the full picture')} className="mx-auto block overflow-hidden rounded-2xl ring-1 ring-black/[0.07] dark:ring-white/[0.08]">
                        <img src={sizedImage(master.image, 1280)} alt={t('Poster')} loading="lazy" decoding="async" className="max-h-[70vh] w-auto max-w-full object-contain" />
                    </button>
                    <Credit label="Artwork" name={master.credit} link={master.link} className="px-1 pt-2 text-center" />
                </Section>
            )}
            {photos.length > 0 && (
                <Section title={t('Photos')}>
                    <ul className="flex snap-x gap-2.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                        {photos.map((p, i) => (
                            <li key={`${p.image}-${i}`} className="shrink-0 snap-start">
                                <button type="button" onClick={() => show(p)} aria-label={t('See photo {n}', { n: i + 1 })} className="block overflow-hidden rounded-2xl ring-1 ring-black/[0.07] dark:ring-white/[0.08]">
                                    <img src={sizedImage(p.image, 480)} alt="" loading="lazy" decoding="async" className="h-44 w-44 object-cover" />
                                </button>
                            </li>
                        ))}
                    </ul>
                </Section>
            )}
            <Sheet open={open} onClose={() => setOpen(false)} title={shown?.poster ? t('Poster') : t('Photo')}>
                {shown && (
                    <div className="space-y-3 pb-2">
                        <img src={sizedImage(shown.image, 1280)} alt="" className="mx-auto max-h-[72dvh] min-h-[24dvh] w-auto max-w-full rounded-xl object-contain" />
                        <Credit label={shown.poster ? 'Artwork' : 'Photo'} name={shown.credit} link={shown.link} className="text-center" />
                    </div>
                )}
            </Sheet>
        </>
    );
};

/** Everyone else who made it. */
export const MediaCredits = ({ media }) => {
    const t = useT();
    const { credits } = cleanMedia(media);
    if (!credits.length) return null;
    return (
        <Section title={t('Credits')}>
            <ul className="space-y-1 px-1">
                {credits.map((c, i) => <li key={i}><Credit label={c.role || 'With'} name={c.name} link={c.link} className="text-[13.5px]" /></li>)}
            </ul>
        </Section>
    );
};
