import { format } from 'date-fns';
import { LANDING_ORIGIN } from '../host';
import { originFor, productionSiteOf } from '../seo';
import { planCode, planDays } from '../../lib/planLink';
import { useStore as useLegacyStore } from '../../lib/store.js';
import { rupees } from '../ask/askLook';

/* A plan's days in words ("Saturday 9 January"), from ../ask/localAnswer planOf. */
export const planWhen = (plan) => planDays(plan.days.filter(d => d.date).map(d => d.key));

/* newbi.live/plan/<stops>, or null when nothing in the plan has a page to open. On localhost and previews it stays on that host. */
export const planUrl = (plan, host = window.location.host) => {
    const code = planCode(plan.days.flatMap(d => d.stops.map(s => s.card.thing.key)));
    return code ? `${productionSiteOf(host) ? LANDING_ORIGIN : originFor('landing', host)}/plan/${code}` : null;
};

/* What goes in the chat above the link: each stop, and what it costs. */
export const planText = (t, plan) => {
    const when = planWhen(plan);
    const many = plan.days.length > 1;
    const stops = plan.days.flatMap(d => [
        ...(many && d.date ? ['', format(d.date, 'EEEE d MMMM')] : []),
        ...d.stops.map(({ card: { thing }, time, ap }) => [time ? `${time} ${ap}` : null, [thing.title, thing.venue].filter(Boolean).join(', ')].filter(Boolean).join(' · ')),
    ]);
    return [
        when ? t('Here’s a plan for {when}. Are you in?', { when }) : t('Here’s a plan. Are you in?'),
        ...(many ? [] : ['']),
        ...stops,
        ...(plan.total ? ['', t('From {amount} each', { amount: rupees(plan.total) })] : []),
    ].join('\n');
};

/*
 * Opens the phone's share sheet, or copies the plan where there isn't one (or it won't open).
 * → 'shared' | 'copied' | 'closed' | 'failed'
 */
export const sharePlan = async (t, plan) => {
    const text = planText(t, plan);
    const url = planUrl(plan);
    if (navigator.share) {
        try {
            await navigator.share({ title: t('A plan for a night out'), text, ...(url ? { url } : {}) });
            return 'shared';
        } catch (err) {
            if (err?.name === 'AbortError') return 'closed';
        }
    }
    try {
        await navigator.clipboard.writeText([text, url].filter(Boolean).join('\n\n'));
        return 'copied';
    } catch {
        useLegacyStore.getState().addToast?.(t('Couldn’t share the plan. Please try again.'), 'error');
        return 'failed';
    }
};
