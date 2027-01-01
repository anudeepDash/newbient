import React from 'react';
import { Link } from 'react-router-dom';
import ChevronDown from '../../icons/chevron-down';
import Sticker from '../../components/brand/Sticker';
import { sizedImage } from '../../lib/image';
import { isPresent } from '../../lib/present';
import { cn } from '../../lib/utils';

/*
 * The top of every page: one big sentence on two lines. The first, in grey, is who or where
 * ("Evening, Anudeep."); the second says what matters there, and its key word is the green
 * sticker ("Rooftop Sessions is in 5 days."). Tapping that word takes you to it.
 *
 *   before, face  the grey line, and a photo set inside it ({ photo, name })
 *   quiet         the grey line a step smaller on phones, so a hello and a name fit on one line
 *   airy          looser words and lines, for a headline with more under it (Creator)
 *   title, word   the second line, and the words of it that are the sticker
 *   to / onWord   where the word leads, or what it opens (Explore's city)
 *   children      what belongs under it, on the right on desktop
 */
export const TITLE = 'font-heading text-[33px] font-extrabold leading-[1.06] tracking-[-0.04em] min-[390px]:text-[36px] sm:text-[46px] lg:text-[60px]';

/* Your photo as a letter of the sentence: a small tilted tile, or your initial. */
const Face = ({ photo, name }) => (
    <span aria-hidden="true" className="relative -top-[0.04em] mr-[0.22em] inline-flex h-[0.94em] w-[0.94em] -rotate-6 items-center justify-center overflow-hidden rounded-[0.26em] border-2 border-black bg-neon-pink align-middle text-black dark:border-white">
        {photo ? <img src={sizedImage(photo, 160)} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" /> : <span className="text-[0.56em] leading-none tracking-normal">{(name || '?').trim().charAt(0).toUpperCase()}</span>}
    </span>
);

// A grey line longer than this (a full college name) is set smaller, on two lines at most.
const LONG = 26;

const WORD = 'nb-head-word inline-block max-w-full text-left transition-transform duration-200 active:scale-[0.97]';

const Headline = ({ before, face, quiet, airy, title, word, to, onWord, wordLabel, children, className }) => {
    const cls = cn(WORD, title && 'ml-[0.07em]');
    const sticker = isPresent(word) && <Sticker subtle>{word}</Sticker>;
    return (
        <header className={cn('flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between lg:gap-8', className)}>
            <h1 className={cn('min-w-0 break-words', TITLE, airy && 'leading-[1.2] tracking-[-0.025em] [word-spacing:0.08em] sm:leading-[1.16]')}>
                {isPresent(before) && <span className={cn('nb-head-line text-gray-500 dark:text-zinc-400', String(before).length > LONG ? 'mb-[0.2em] line-clamp-2 text-[0.6em] leading-[1.15] tracking-[-0.03em]' : 'block', quiet && 'max-sm:mb-[0.15em] max-sm:text-[0.7em] max-sm:tracking-[-0.03em]')}>{face && <Face {...face} />}{before}</span>}{' '}
                <span className="nb-head-line nb-head-line-2 block text-balance">
                    {title}{title && ' '}
                    {sticker && (onWord ? (
                        <button type="button" onClick={onWord} aria-label={wordLabel} style={{ WebkitTapHighlightColor: 'transparent' }} className={cls}>
                            {sticker}
                            <span className="ml-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-black/[0.06] align-middle text-gray-700 dark:bg-white/[0.1] dark:text-zinc-200 lg:h-9 lg:w-9"><ChevronDown size={16} /></span>
                        </button>
                    ) : to ? (
                        <Link key={word} to={to} aria-label={wordLabel} style={{ WebkitTapHighlightColor: 'transparent' }} className={cn(cls, 'lg:hover:-rotate-2')}>{sticker}</Link>
                    ) : <span key={word} className={cls}>{sticker}</span>)}
                </span>
            </h1>
            {children}
        </header>
    );
};

export default Headline;
