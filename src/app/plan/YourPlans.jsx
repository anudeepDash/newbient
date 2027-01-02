import React, { useState } from 'react';
import { HAIR, Heading, Row, TEXT_LINK } from '../creator/home/plain';
import { appPath } from '../host';
import { useT } from '../../i18n';
import { useMyPlans } from './plansStore';
import { namesOf, whenOf } from './planWords';
import StopSheet from './StopSheet';
import { useStartPlan } from './useStartPlan';

/* On You: the plans you're in that are still to come, and a way to make one without a show. */
const YourPlans = () => {
    const t = useT();
    const plans = useMyPlans();
    const { busy, go } = useStartPlan();
    const [open, setOpen] = useState(false);
    if (!plans) return null;
    return (
        <section className="space-y-1">
            <Heading title={t('Your plans')} count={plans.length || null} note={plans.length ? null : t('Shows, dinner and after, in one link for your friends.')}>
                <button type="button" onClick={() => setOpen(true)} className={TEXT_LINK}>{t('Make a plan')}</button>
            </Heading>
            {plans.length > 0 && <div className={HAIR}>{plans.map(p => <Row key={p.code} title={whenOf(p.stops)} to={appPath(`/plans/${p.code}`)}>{namesOf(p.stops)}</Row>)}</div>}
            <StopSheet open={open} onClose={() => setOpen(false)} busy={busy} title={t('What’s the first stop?')} save={t('Make the plan')} onSave={async (stop) => { if (await go('start', { stop })) setOpen(false); }} />
        </section>
    );
};

export default YourPlans;
