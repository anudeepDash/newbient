import React, { useState } from 'react';
import BellRing from '../../icons/bell-ring';
import { campusApi } from '../../lib/showsApi';
import { cn } from '../../lib/utils';
import { useT } from '../../i18n';
import { PushOffer } from '../NotificationsSheet';
import { GLASS } from '../pages/parts';
import { setStudent } from './useCampus';

/* News from Campus, on or off (api/_lib/campusNews.js), and, while it's on, notifications on this phone if they aren't yet. */
const AlertsRow = ({ student }) => {
    const t = useT();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const on = student.alerts !== false;
    const flip = async () => {
        setBusy(true); setError('');
        const r = await campusApi('alerts', { on: !on });
        setBusy(false);
        if (r.ok) setStudent(r.data.student); else setError(r.error);
    };
    return (
        <section className="space-y-3">
            <button type="button" role="switch" aria-checked={on} disabled={busy} onClick={flip} className={cn('flex w-full items-center gap-4 rounded-[1.75rem] p-4 text-left disabled:opacity-60', GLASS)}>
                <BellRing size={36} variant="sticker" className="shrink-0 -rotate-6" />
                <span className="min-w-0 flex-1">
                    <span className="block font-heading text-[17px] font-extrabold tracking-[-0.02em]">{t('Campus news')}</span>
                    <span className="block text-[14px] leading-snug text-gray-600 dark:text-zinc-400">{on ? t('New tasks, brands, prices and last days. One a day at most.') : t('Off. You still hear back about what you send us.')}</span>
                </span>
                <span aria-hidden="true" className={cn('relative h-7 w-12 shrink-0 rounded-full transition-colors', on ? 'bg-emerald-500 dark:bg-neon-green' : 'bg-black/15 dark:bg-white/20')}><span className={cn('absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-[left]', on ? 'left-[22px]' : 'left-0.5')} /></span>
            </button>
            {error && <p role="alert" className="px-1 text-[14px] font-semibold text-red-600 dark:text-red-400">{error}</p>}
            {on && <PushOffer />}
        </section>
    );
};

export default AlertsRow;
