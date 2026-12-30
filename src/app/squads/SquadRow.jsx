import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Users from '../../icons/users';
import ChevronRight from '../../icons/chevron-right';
import { squadsApi } from '../../lib/showsApi';
import { useAppStore } from '../../lib/store/appStore';
import { useStore as useLegacyStore } from '../../lib/store.js';
import { INTENTS, useAuthGate, useResumeIntent } from '../auth/AuthGate';
import { appPath } from '../host';
import { useT } from '../../i18n';

/*
 * "Going with friends?" on a show's page: starts a squad and opens it, or
 * opens the one you're already in. kind/id: see api/_lib/squads.js.
 */
const SquadRow = ({ kind, id, trip = false }) => {
    const t = useT();
    const navigate = useNavigate();
    const location = useLocation();
    const uid = useAppStore(s => s.authUser?.uid) || null;
    const { run } = useAuthGate();
    const [squad, setSquad] = useState(null);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        setSquad(null);
        if (!uid) return undefined;
        let alive = true;
        squadsApi('mine', null, { method: 'GET', query: { kind, id } }).then((r) => { if (alive && r.ok) setSquad(r.data.squad); });
        return () => { alive = false; };
    }, [uid, kind, id]);

    // Over a list, the squad opens over that same list and Back returns here.
    const open = (code) => navigate(appPath(`/s/${code}`), { state: location.state });
    const start = async () => {
        if (busy) return;
        setBusy(true);
        const res = await squadsApi('start', { kind, id });
        setBusy(false);
        if (res.ok) open(res.data.squad.code);
        else useLegacyStore.getState().addToast?.(res.error, 'error');
    };
    useResumeIntent(INTENTS.squadStart, (p) => { if (p?.id === id && p?.kind === kind) start(); });

    const others = (squad?.members.length || 1) - 1;
    return (
        <button
            type="button"
            disabled={busy}
            onClick={() => (squad ? open(squad.code) : run({ type: INTENTS.squadStart, payload: { kind, id } }, start, { require: ['name'] }))}
            style={{ WebkitTapHighlightColor: 'transparent', ...(trip ? { background: 'var(--g-soft)' } : null) }}
            className="flex w-full items-center gap-3.5 rounded-2xl bg-black/[0.04] p-4 text-left transition-transform duration-200 active:scale-[0.985] disabled:opacity-60 dark:bg-white/[0.06]"
        >
            {/* Beside the first line, so it doesn't float mid-row when the line under it wraps on a narrow phone. */}
            <Users size={20} className="mt-0.5 shrink-0 self-start" />
            <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-bold">{squad ? t('Your squad') : t('Going with friends?')}</span>
                <span className="block text-[14px] opacity-70">
                    {busy ? t('Starting your squad…') : !squad ? t('Start a squad and share the link in your group') : others === 0 ? t('Just you so far. Share the link.') : others === 1 ? t('You and 1 other') : t('You and {n} others', { n: others })}
                </span>
            </span>
            <ChevronRight size={18} className="shrink-0 opacity-50" />
        </button>
    );
};

export default SquadRow;
