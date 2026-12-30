import React, { useState } from 'react';
import ChevronRight from '../../icons/chevron-right';
import { WhatsAppBadge } from '../../components/app';
import { cn } from '../../lib/utils';
import { useAuthGate, useResumeIntent } from '../auth/AuthGate';
import { useT } from '../../i18n';
import PicksSheet from './PicksSheet';
import { usePicks } from './usePicks';

const INTENT = 'show-picks';

/* One row that opens your picks: an invitation until you've asked for the note, then what you picked. */
const PicksRow = ({ className, startOpen = false }) => {
    const t = useT();
    const { picks } = usePicks();
    const { run } = useAuthGate();
    const [open, setOpen] = useState(startOpen);
    useResumeIntent(INTENT, () => setOpen(true));
    const chosen = picks?.saved ? [picks.city, ...(picks.types.length ? picks.types : [t('all shows')])] : null;
    const line = chosen ? `${chosen.slice(0, 4).join(', ')}${chosen.length > 4 ? ` +${chosen.length - 4}` : ''}` : t('Up to three shows near you, every Thursday');
    return (
        <>
            <button type="button" onClick={() => run({ type: INTENT }, () => setOpen(true))} style={{ WebkitTapHighlightColor: 'transparent' }} className={cn('flex w-full items-center gap-4 rounded-2xl bg-black/[0.04] p-4 text-left transition-transform duration-200 active:scale-[0.985] dark:bg-white/[0.06]', className)}>
                <WhatsAppBadge size={40} />
                <span className="min-w-0 flex-1">
                    <span className="block text-[16px] font-bold">{picks?.note ? t('Your weekend note is on') : t('Get the weekend on WhatsApp')}</span>
                    <span className="block text-[14px] leading-snug text-gray-600 dark:text-zinc-400">{line}</span>
                </span>
                <ChevronRight size={18} className="shrink-0 opacity-50" />
            </button>
            <PicksSheet open={open} onClose={() => setOpen(false)} />
        </>
    );
};

export default PicksRow;
