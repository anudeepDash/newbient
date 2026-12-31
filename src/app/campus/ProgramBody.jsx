import React from 'react';
import Award from '../../icons/award';
import Gift from '../../icons/gift';
import { enoughFollowers, followersFrom } from '../../lib/campusProfile';
import { WORK_PLACES, kindOf } from '../../lib/campusRoles';
import { cn } from '../../lib/utils';
import { useT } from '../../i18n';
import { daysTo, todayIST } from './campusRows';
import { BrandPatch, niceDay } from './parts';
import { Part, Standing, Steps } from './SheetHero';

/*
 * What a programme is, the same in the app's sheet (ProgramSheet.jsx) and on its public
 * page (ApplyPage.jsx): what you get, what you'll do, when, and about the brand.
 */

/* Under its name: the rest in one plain line, and only the last day to apply as a chip. */
export const programFacts = (t, p, canApply) => {
    const left = daysTo(p.closes, todayIST());
    return {
        line: [
            p.city || (kindOf(p) === 'ambassador' ? t('Any college') : t('Any city')),
            p.place && t(WORK_PLACES[p.place]),
            p.hours,
            canApply && (p.left === 1 ? t('1 place') : t('{n} places', { n: p.left })),
        ].filter(Boolean).join(' · '),
        facts: canApply ? [{ text: left <= 0 ? t('Closes tonight') : left === 1 ? t('Closes tomorrow') : t('Apply by {date}', { date: niceDay(p.closes) }), strong: true }] : [],
    };
};

/* One thing you get: a picture and a line. */
const Get = ({ art, children }) => (
    <li className="flex items-center gap-4 rounded-2xl bg-black/[0.04] p-3.5 dark:bg-white/[0.06]">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center">{art}</span>
        <span className="min-w-0 break-words text-[16px] font-semibold leading-snug">{children}</span>
    </li>
);

/* Applied, picked, on the job: how far along, by date. */
const Dates = ({ p, status }) => {
    const t = useT();
    const steps = [
        [status ? t('You applied') : t('Apply by'), status ? '' : niceDay(p.closes), Boolean(status)],
        [status === 'picked' ? t('You’re in') : t('We pick'), '', status === 'picked'],
        [t('Starts'), niceDay(p.starts), false],
        [t('Ends'), niceDay(p.ends), false],
    ];
    return (
        <ol className="grid grid-cols-4 gap-2">
            {steps.map(([label, date, done]) => (
                <li key={label} className="min-w-0">
                    <span className={cn('block h-1.5 rounded-full', done ? 'bg-emerald-500 dark:bg-neon-green' : 'bg-black/10 dark:bg-white/[0.14]')} />
                    <span className="mt-2 block text-[12px] leading-tight text-gray-600 dark:text-zinc-400">{label}</span>
                    {date && <span className="block text-[14px] font-bold leading-tight">{date}</span>}
                </li>
            ))}
        </ol>
    );
};

const ProgramBody = ({ p, status, student }) => {
    const t = useT();
    return (
        <>
            <Part title={t('What you get')}>
                <ul className="space-y-2.5">
                    <Get art={<Gift size={44} variant="sticker" className="-rotate-6" />}>{p.gets}</Get>
                    <Get art={<BrandPatch src={p.logo} label="" className="h-12 w-12 rotate-6" />}>{t('Their badge beside your name and on your Newbi ID')}</Get>
                    <Get art={<Award size={44} variant="sticker" className="rotate-3" />}>{t('A certificate, if you stay to the end')}</Get>
                </ul>
            </Part>
            {p.followers && !status && (
                <Standing>{enoughFollowers(student?.profile?.followers, p.followers) || !student?.profile?.followers
                    ? t('{brand} is looking for people with {n} followers on Instagram.', { brand: p.brand, n: followersFrom(p.followers) })
                    : t('{brand} hopes for {n} followers on Instagram. You can still apply: say why you’re right for it.', { brand: p.brand, n: followersFrom(p.followers) })}</Standing>
            )}
            <Part title={t('What you’ll do')}><Steps items={p.work} /></Part>
            {status !== 'no' && <Part title={t('When')}><Dates p={p} status={status} /></Part>}
            {p.about && <Part title={t('About {brand}', { brand: p.brand })}><p className="whitespace-pre-line text-[15px] leading-relaxed text-gray-700 dark:text-zinc-300">{p.about}</p></Part>}
            <p className="text-[13px] text-gray-600 dark:text-zinc-400">{t('When you post about the brand, mark the post as an ad.')}</p>
        </>
    );
};

export default ProgramBody;
