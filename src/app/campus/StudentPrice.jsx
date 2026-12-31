import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import ChevronRight from '../../icons/chevron-right';
import Copy from '../../icons/copy';
import Check from '../../icons/check';
import GraduationCap from '../../icons/graduation-cap';
import { Button } from '../../components/app';
import { copyToClipboard } from '../../lib/clipboard';
import { campusApi } from '../../lib/showsApi';
import { useStore as useLegacyStore } from '../../lib/store.js';
import { hasCapability, useAppStore } from '../../lib/store/appStore';
import { useT } from '../../i18n';
import { appPath } from '../host';
import { useCampusOn } from './launch';
import { rupees } from './parts';
import { setPriceTaken, useCampusHome } from './useCampus';

/*
 * The student price on a show's page. Everyone sees that there is one; the price
 * and the code are for verified students. The code is fetched on a tap, which is
 * also what counts it (one per student).
 */
const BOX = 'flex w-full items-center gap-3 rounded-2xl bg-sky-500/10 p-4 text-left ring-1 ring-inset ring-sky-500/25';

const StudentPrice = ({ show }) => {
    const t = useT();
    const on = useCampusOn() && Boolean(show.student);
    const isStudent = useAppStore(s => hasCapability(s, 'campus'));
    const { home } = useCampusHome(on);
    const [got, setGot] = useState(null);
    const [busy, setBusy] = useState(false);
    const [copied, setCopied] = useState(false);
    if (!on) return null;
    if (!isStudent) {
        return (
            <Link to={appPath('/campus')} className={BOX}>
                <GraduationCap size={20} className="mt-0.5 shrink-0 self-start text-sky-700 dark:text-sky-300" />
                <span className="min-w-0 flex-1"><span className="block text-[16px] font-bold">{t('There’s a student price')}</span><span className="block text-[14px] text-gray-600 dark:text-zinc-400">{t('Verify your college to see it.')}</span></span>
                <ChevronRight size={18} className="shrink-0 text-gray-500 dark:text-zinc-400" />
            </Link>
        );
    }
    const p = home?.prices.find(x => x.id === show.id);
    if (!p) return null;
    const fail = (msg) => useLegacyStore.getState().addToast?.(msg, 'error');
    const get = async () => {
        setBusy(true);
        const r = await campusApi('price', { id: show.id });
        setBusy(false);
        if (!r.ok) { fail(r.error); return; }
        setGot(r.data);
        setPriceTaken(show.id);
    };
    const copy = async () => { if (await copyToClipboard(got.code)) { setCopied(true); setTimeout(() => setCopied(false), 1800); } };
    const gone = p.left === 0 && !p.mine;
    return (
        <div className={`${BOX} flex-wrap`}>
            <GraduationCap size={20} className="mt-0.5 shrink-0 self-start text-sky-700 dark:text-sky-300" />
            <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-bold">{t('Student price {price}', { price: rupees(p.price) })}</span>
                <span className="block text-[14px] text-gray-600 dark:text-zinc-400">{gone ? t('All taken') : got ? (got.note || (got.platform ? t('Type the code on {platform} when you pay.', { platform: got.platform }) : t('Type the code when you pay.'))) : [p.was && t('Usually {price}', { price: rupees(p.was) }), p.left !== null && !p.mine && t('{n} left', { n: p.left })].filter(Boolean).join(' · ') || t('For verified students')}</span>
            </span>
            {got ? <button type="button" onClick={copy} className="flex h-12 w-full items-center justify-between gap-2 rounded-xl bg-white px-4 font-mono text-[15px] font-bold ring-1 ring-inset ring-black/10 dark:bg-white/10 dark:ring-white/15">{got.code}{copied ? <Check size={16} /> : <Copy size={16} />}<span className="sr-only">{t('Copy code')}</span></button>
                : !gone && <Button size="sm" className="w-full sm:w-auto" onClick={get} loading={busy}>{p.mine ? t('Show code') : t('Get the code')}</Button>}
        </div>
    );
};

export default StudentPrice;
