import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import CalendarPlus from '../../icons/calendar-plus';
import ChevronRight from '../../icons/chevron-right';
import { Button, Sheet } from '../../components/app';
import { HAIR, Row } from '../creator/home/plain';
import { INTENTS, useAuthGate, useResumeIntent } from '../auth/AuthGate';
import { appPath } from '../host';
import { useT } from '../../i18n';
import { useMyPlans } from './plansStore';
import { namesOf, whenOf } from './planWords';
import { useStartPlan } from './useStartPlan';

/*
 * "Make a plan" on a show's page, under "Going with friends?" (squads/SquadRow, the same look).
 * Opens the plan that already has this show; with other plans open, asks which to add it to.
 * kind/id: as for squads, see api/_lib/squads.js.
 */
const PlanRow = ({ kind, id }) => {
    const t = useT();
    const plans = useMyPlans();
    const navigate = useNavigate();
    const { run } = useAuthGate();
    const { busy, go } = useStartPlan();
    const [choosing, setChoosing] = useState(false);
    const show = { kind, id };
    const had = plans?.find(p => p.stops.some(s => s.kind === kind && s.ref === id));
    const start = () => go('start', { shows: [show] });
    useResumeIntent(INTENTS.planStart, (p) => { if (p?.id === id && p?.kind === kind) start(); });
    const tap = () => {
        if (had) { navigate(appPath(`/plans/${had.code}`)); return; }
        if (plans?.length) { setChoosing(true); return; }
        run({ type: INTENTS.planStart, payload: show }, start, { require: ['name'] });
    };
    return (
        <>
            <button
                type="button"
                disabled={busy}
                onClick={tap}
                style={{ WebkitTapHighlightColor: 'transparent' }}
                className="flex w-full items-center gap-3.5 rounded-2xl bg-black/[0.04] p-4 text-left transition-transform duration-200 active:scale-[0.985] disabled:opacity-60 dark:bg-white/[0.06]"
            >
                <CalendarPlus size={20} className="mt-0.5 shrink-0 self-start" />
                <span className="min-w-0 flex-1">
                    <span className="block text-[16px] font-bold">{had ? t('Your plan') : t('Make a plan')}</span>
                    <span className="line-clamp-2 text-[14px] opacity-70">{busy ? t('Opening your plan…') : had ? namesOf(had.stops) : t('Add dinner or an afterparty, and share the night')}</span>
                </span>
                <ChevronRight size={18} className="shrink-0 opacity-50" />
            </button>
            <Sheet open={choosing} onClose={() => setChoosing(false)} title={t('Add it to which plan?')} width="sm" footer={<Button variant="secondary" size="lg" className="w-full" disabled={busy} onClick={start}>{t('Make a new plan')}</Button>}>
                <div className={HAIR}>
                    {(plans || []).map(p => <Row key={p.code} title={whenOf(p.stops)} onClick={() => go('add', { code: p.code, show })}>{namesOf(p.stops)}</Row>)}
                </div>
            </Sheet>
        </>
    );
};

export default PlanRow;
