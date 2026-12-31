import React from 'react';
import { Link } from 'react-router-dom';
import Award from '../../icons/award';
import CalendarDays from '../../icons/calendar-days';
import ClipboardCheck from '../../icons/clipboard-check';
import MapPin from '../../icons/map-pin';
import RefreshCw from '../../icons/refresh-cw';
import { programWords } from '../../lib/campusRoles';
import { cn } from '../../lib/utils';
import { useT } from '../../i18n';
import { appPath } from '../host';
import { whenLabel } from '../explore/exploreItems';
import { Frame, LeadButton } from '../home/Spotlight';
import { BrandLogo, niceDay, rupees } from './parts';

/*
 * The one big thing on Campus (campusRows.campusLead decides which). Something to do is
 * a bright panel; a show or a student price is its poster, in the panel Home leads with.
 */

const Bright = ({ box, eyebrow, title, line, cta, to, art }) => (
    <Link to={to} style={{ WebkitTapHighlightColor: 'transparent' }} className={cn('relative block overflow-hidden rounded-[2rem] p-5 text-black transition-transform duration-200 active:scale-[0.985] sm:p-8 lg:p-10', box)}>
        <span className="relative flex flex-col items-start gap-3 pr-20 sm:max-w-[68%] sm:pr-0">
            <span className="rounded-full bg-black px-3 py-1.5 text-[12px] font-bold leading-none text-white">{eyebrow}</span>
            <span className="line-clamp-3 font-heading text-[26px] font-extrabold leading-[1.05] tracking-[-0.035em] sm:text-[36px] lg:text-[44px]">{title}</span>
            {line && <span className="text-[15px] font-semibold leading-snug text-black/75 sm:text-[17px]">{line}</span>}
            <span className="mt-1 flex h-11 items-center rounded-full bg-black px-5 font-heading text-[15px] font-bold text-white">{cta}</span>
        </span>
        <span aria-hidden="true" className="pointer-events-none absolute bottom-4 right-3 sm:bottom-auto sm:right-10 sm:top-1/2 sm:-translate-y-1/2">{art}</span>
    </Link>
);
const Big = ({ icon: Icon }) => (
    <>
        <Icon size={92} variant="sticker" accent="#FFFFFF" className="-rotate-6 sm:hidden" />
        <Icon size={190} variant="sticker" accent="#FFFFFF" className="hidden -rotate-6 sm:block" />
    </>
);

const earns = (t, task) => [task.points > 0 && t('+{n} NB points', { n: task.points }), task.extra].filter(Boolean).join(' · ');

const ShowLead = ({ item }) => {
    const t = useT();
    return (
        <Frame
            image={item.image} color={item.ambientColor} title={item.title} to={item.to} state={item.linkState}
            eyebrow={item.studentPrice ? t('Student price') : t('For students')}
            lines={[{ icon: CalendarDays, text: whenLabel(item, { plain: true }) }, { icon: MapPin, text: [item.venue, item.city && !String(item.venue || '').includes(item.city) ? item.city : null].filter(Boolean).join(', ') }]}
            why={item.priceLabel}
            quiet
        >
            <LeadButton to={item.to} state={item.linkState}>{t('See show')}</LeadButton>
        </Frame>
    );
};

const CampusLead = ({ lead }) => {
    const t = useT();
    if (!lead) return null;
    if (lead.kind === 'task') {
        const { task, why, days } = lead;
        const look = {
            again: { box: 'bg-[#ffb21f]', eyebrow: t('Send this one again'), line: task.mine?.note, cta: t('Fix it') },
            ending: { box: 'bg-[#ff5fa2]', eyebrow: days <= 0 ? t('Ends today') : days === 1 ? t('Ends tomorrow') : t('Ends in {n} days', { n: days }), line: earns(t, task), cta: t('Do it now') },
            brand: { box: 'bg-neon-green', eyebrow: t('For you, from {brand}', { brand: task.by }), line: earns(t, task), cta: t('See the task') },
            open: { box: 'bg-[#ffd83d]', eyebrow: task.by || t('Task for you'), line: [earns(t, task), t('ends {date}', { date: niceDay(task.ends) })].filter(Boolean).join(' · '), cta: t('See the task') },
        }[why];
        return <Bright {...look} title={task.title} to={appPath(`/campus?task=${task.id}`)} art={<Big icon={why === 'again' ? RefreshCw : ClipboardCheck} />} />;
    }
    if (lead.kind === 'certificate') return <Bright box="bg-[#b9a6ff]" eyebrow={t('Your certificate is ready')} title={t('{brand}, done.', { brand: lead.brand.brand })} line={t('Save it as a PDF or a picture.')} cta={t('See it')} to={appPath(`/campus/certificate/${lead.brand.id}`)} art={<Big icon={Award} />} />;
    if (lead.kind === 'program') {
        const p = lead.program;
        return <Bright box="bg-[#6fdcff]" eyebrow={t(programWords(p).seeking)} title={programWords(p).title} line={[p.gets, t('apply by {date}', { date: niceDay(p.closes) })].join(' · ')} cta={t('See what it takes')} to={appPath(`/campus?brand=${p.id}`)} art={<BrandLogo src={p.logo} className="h-20 w-20 rotate-6 rounded-[1.4rem] border-[3px] border-black shadow-[4px_4px_0_#000] sm:h-44 sm:w-44 sm:rounded-[2.4rem] sm:border-[4px]" />} />;
    }
    if (lead.kind === 'price') {
        const p = lead.price;
        return (
            <Frame
                image={p.image} title={p.title} to={appPath(`/shows/${p.id}`)} eyebrow={t('Student price {price}', { price: rupees(p.price) })}
                lines={[{ icon: CalendarDays, text: niceDay(p.date, { weekday: 'short', day: 'numeric', month: 'short' }) }, { icon: MapPin, text: [p.venue, p.city].filter(Boolean).join(', ') }]}
                why={[p.was && t('Usually {price}', { price: rupees(p.was) }), p.left !== null && p.left <= 20 && t('{n} left', { n: p.left })].filter(Boolean).join(' · ')}
            >
                <LeadButton to={appPath(`/shows/${p.id}`)}>{t('Get the code')}</LeadButton>
            </Frame>
        );
    }
    return <ShowLead item={lead.show} />;
};

export default CampusLead;
