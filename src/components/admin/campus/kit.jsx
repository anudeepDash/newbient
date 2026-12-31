import React, { createContext, useContext, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import Mail from '../../../icons/mail';
import MessageCircle from '../../../icons/message-circle';
import Sheet from '../Sheet';
import { Avatar, SURFACE } from '../ui';
import { useAccent } from '../theme';
import { useStore } from '../../../lib/store';
import { cn } from '../../../lib/utils';
import { sizedImage } from '../../../lib/image';
import { programOver } from '../../../lib/campus';
import { PROFILE_FIELDS, enoughFollowers, followersFrom, followersLabel } from '../../../lib/campusProfile';
import { kindOf, programWords } from '../../../lib/campusRoles';

/* Shared pieces of Admin → Campus. */

export const toast = (msg, tone = 'success') => useStore.getState().addToast(msg, tone);
const asDate = (d) => new Date(d.length === 10 ? `${d}T00:00:00` : d);
export const niceDate = (d) => (d ? asDate(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
export const shortDate = (d) => (d ? asDate(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '');
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const daysSince = (iso) => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86400000));
/* How long something has waited: "just now", "3h", "2 days". */
export const waited = (iso) => {
    if (!iso) return '';
    const hours = Math.floor((Date.now() - new Date(iso).getTime()) / 3600000);
    return hours < 1 ? 'just now' : hours < 24 ? `${hours}h` : plural(Math.floor(hours / 24), 'day');
};

/* 'live' | 'draft' | 'over', with the words and colour for it. */
export const taskState = (t, today) => (t.status === 'draft' ? { id: 'draft', label: 'Draft', tone: 'amber' }
    : t.status !== 'live' ? { id: 'over', label: 'Closed', tone: 'gray' }
        : t.ends < today ? { id: 'over', label: 'Over', tone: 'gray' } : { id: 'live', label: 'Live', tone: 'green' });
export const programState = (p, today) => (p.status === 'draft' ? { id: 'draft', label: 'Draft', tone: 'amber' }
    : programOver(p, today) ? { id: 'over', label: 'Ended', tone: 'gray' }
        : p.closes >= today && p.picked < p.places ? { id: 'live', label: 'Taking applications', tone: 'green' } : { id: 'live', label: 'Running', tone: 'blue' });
export const programName = (p) => (kindOf(p) === 'ambassador' ? p.brand : programWords(p).is) || 'Untitled';

/* "Brand ambassador, Fizz Co." or "Design intern at Newbi" */
export const roleName = (p) => (kindOf(p) === 'ambassador' ? `Brand ambassador, ${p.brand}` : programWords(p).is);

export const Problem = ({ children }) => (children ? <p role="alert" className="text-[13px] font-semibold text-red-700 dark:text-red-300">{children}</p> : null);

/* A label over buttons. `Field` is a <label>, so tapping its words would press the first button. */
export const Group = ({ label, hint, optional, children }) => (
    <div role="group" aria-label={label}>
        <p className="mb-1 text-[12px] font-bold text-gray-500 dark:text-zinc-400">{label}{optional && <span className="font-medium"> (optional)</span>}</p>
        {children}
        {hint && <p className="mt-1.5 text-[12px] text-gray-500 dark:text-zinc-400">{hint}</p>}
    </div>
);

export const Logo = ({ src, name, size = 48 }) => (src
    ? <span className="flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-black/[0.06] bg-white dark:border-white/10" style={{ width: size, height: size }}><img src={sizedImage(src, 160)} alt="" className="h-full w-full object-contain" /></span>
    : <Avatar name={name} size={size} />);

export const Meter = ({ value, max, className }) => {
    const a = useAccent();
    return <span aria-hidden="true" className={cn('block h-1.5 overflow-hidden rounded-full bg-black/[0.07] dark:bg-white/10', className)}><span className={cn('block h-full rounded-full', a.dot)} style={{ width: `${max ? Math.min(100, Math.round((value / max) * 100)) : 0}%` }} /></span>;
};

/* Label and value, one under the other. rows: [label, value]; empty ones are left out. */
export const Facts = ({ rows }) => {
    const shown = rows.filter(r => r[1]);
    if (!shown.length) return null;
    return (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
            {shown.map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-[12px] text-gray-500 dark:text-zinc-400">{label}</dt><dd className="mt-0.5 break-words text-[14px] font-semibold">{value}</dd></div>)}
        </dl>
    );
};
export const Words = ({ title, children }) => (children ? <section><h3 className="text-[12px] text-gray-500 dark:text-zinc-400">{title}</h3><div className="mt-1 max-w-[65ch] whitespace-pre-line break-words text-[15px] leading-relaxed">{children}</div></section> : null);
export const Steps = ({ items }) => <ul className="list-disc space-y-1 pl-5">{(items || []).map((s, i) => <li key={i}>{s}</li>)}</ul>;

const linkCls = 'break-all font-semibold underline underline-offset-4';
const Out = ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer" className={linkCls}>{children}</a>;
const insta = (name) => name && <Out href={`https://www.instagram.com/${encodeURIComponent(name)}/`}>@{name}</Out>;

/* What a student keeps on their own profile, as it is now. */
export const ProfileFacts = ({ profile = {}, course = '', wants = '' }) => {
    const show = {
        course, year: profile.year, instagram: insta(profile.instagram),
        followers: profile.followers && <>{followersLabel(profile.followers)}{!enoughFollowers(profile.followers, wants) && <span className="block text-[12px] text-amber-800 dark:text-amber-300">You asked for {followersFrom(wants)}</span>}</>,
        linkedin: profile.linkedin && <Out href={profile.linkedin}>Open profile</Out>, youtube: profile.youtube && <Out href={profile.youtube}>Open channel</Out>,
        collegeAddress: profile.collegeAddress, collegeMap: profile.collegeMap && <Out href={profile.collegeMap}>Open the map</Out>, collegeInstagram: insta(profile.collegeInstagram),
    };
    return (
        <>
            <Facts rows={PROFILE_FIELDS.filter(f => f.id in show).map(f => [f.label, show[f.id]])} />
            <Words title="Clubs, societies or fest teams">{profile.clubs}</Words>
            <Words title="What they’ve done before">{profile.experience}</Words>
        </>
    );
};

const reachCls = 'inline-flex h-10 min-w-0 items-center gap-2 rounded-xl border border-black/10 px-3 text-[13px] font-semibold hover:border-black/20 dark:border-white/10 dark:hover:border-white/20';
export const Reach = ({ contact }) => {
    if (!contact) return <p className="text-[13px] text-gray-500 dark:text-zinc-400">Loading their details…</p>;
    if (!contact.phone && !contact.email) return <p className="text-[13px] text-gray-500 dark:text-zinc-400">No phone or email on their account.</p>;
    return (
        <div className="flex flex-wrap gap-2">
            {contact.phone && <a className={reachCls} href={`https://wa.me/${contact.phone.replace(/\D/g, '')}`} target="_blank" rel="noopener noreferrer"><MessageCircle size={14} className="shrink-0" /> {contact.phone}</a>}
            {contact.email && <a className={reachCls} href={`mailto:${contact.email}`}><Mail size={14} className="shrink-0" /> <span className="truncate">{contact.email}</span></a>}
        </div>
    );
};

const wideQuery = '(min-width: 1024px)';
const subscribe = (fn) => { const m = window.matchMedia(wideQuery); m.addEventListener('change', fn); return () => m.removeEventListener('change', fn); };
export const useWide = () => useSyncExternalStore(subscribe, () => window.matchMedia(wideQuery).matches);

/* One record with its buttons: beside the list on a wide screen, a sheet otherwise. */
const Beside = createContext(false);
export const RecordFrame = ({ open, onClose, title, subtitle, footer, children }) => {
    const beside = useContext(Beside);
    if (!beside) return <Sheet open={open} onClose={onClose} title={title} subtitle={subtitle} footer={footer} bodyClassName="space-y-6">{children}</Sheet>;
    return (
        <section aria-label={title} className={cn(SURFACE, 'flex max-h-[inherit] flex-col overflow-hidden')}>
            <header className="shrink-0 px-6 pt-6"><h2 className="text-[20px] font-extrabold leading-tight tracking-tight">{title}</h2>{subtitle && <p className="mt-1 text-[14px] text-gray-500 dark:text-zinc-400">{subtitle}</p>}</header>
            <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-5">{children}</div>
            {footer && <footer className="shrink-0 border-t border-black/[0.06] px-6 py-4 dark:border-white/[0.08]">{footer}</footer>}
        </section>
    );
};

/*
 * A list with the open record beside it. Answering one opens the next, so a queue is
 * worked through without going back to the list. On a phone the record is a sheet.
 * items: [{ key, … }]; row(item) → what's in its line; children(item, { open, onClose, onDone }).
 */
export const Split = ({ items, row, children }) => {
    const wide = useWide();
    const a = useAccent();
    const [picked, setPicked] = useState(null);
    const last = useRef(null);
    // As tall as the window has room for under the page's title, so the buttons are always in view.
    const box = useRef(null);
    const [above, setAbove] = useState(200);
    useLayoutEffect(() => {
        const measure = () => { if (box.current) setAbove(Math.round(box.current.getBoundingClientRect().top + window.scrollY)); };
        measure();
        window.addEventListener('resize', measure);
        return () => window.removeEventListener('resize', measure);
    }, [wide]);
    const item = items.find(i => i.key === picked) || (wide ? items[0] : null);
    if (item) last.current = item;
    const shown = item || last.current; // kept while the sheet slides away
    const onDone = () => {
        const at = items.indexOf(item);
        setPicked(wide ? (items[at + 1] || items[at - 1])?.key || null : null);
    };
    const list = (
        <ul className={cn(SURFACE, 'divide-y divide-black/[0.05] overflow-hidden dark:divide-white/[0.06]', wide && 'max-h-[inherit] overflow-y-auto')}>
            {items.map(i => (
                <li key={i.key}>
                    <button type="button" onClick={() => setPicked(i.key)} aria-current={wide && i === item ? 'true' : undefined}
                        className={cn('flex min-h-[68px] w-full items-center gap-3 px-4 py-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-500/40', wide && i === item ? a.soft : 'hover:bg-black/[0.02] dark:hover:bg-white/[0.03]')}>
                        {row(i)}
                    </button>
                </li>
            ))}
        </ul>
    );
    const record = shown && <React.Fragment key={shown.key}>{children(shown, { open: Boolean(item), onClose: () => setPicked(null), onDone })}</React.Fragment>;
    if (!wide) return <>{list}{record}</>;
    return (
        <div ref={box} style={{ maxHeight: `max(440px, calc(100dvh - ${above + 24}px))` }} className="grid grid-cols-[minmax(260px,360px)_minmax(0,1fr)] items-start gap-5">
            {list}
            <div className="max-h-[inherit] min-w-0"><Beside.Provider value>{record}</Beside.Provider></div>
        </div>
    );
};
export const PersonRow = ({ name, detail, aside, tone }) => (
    <>
        <Avatar name={name} size={40} />
        <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-bold">{name}</span><span className="block truncate text-[13px] text-gray-500 dark:text-zinc-400">{detail}</span></span>
        {aside && <span className={cn('shrink-0 text-[12px] tabular-nums', tone || 'text-gray-500 dark:text-zinc-400')}>{aside}</span>}
    </>
);
