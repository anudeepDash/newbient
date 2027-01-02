import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { plansApi } from '../../lib/showsApi';
import { useStore as useLegacyStore } from '../../lib/store.js';
import { appPath } from '../host';
import { plansChanged } from './plansStore';

/* Makes a plan, or adds to one, then opens it. go('start', { shows }) | go('add', { code, show }) */
export const useStartPlan = () => {
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const [busy, setBusy] = useState(false);
    const go = async (action, body) => {
        if (busy) return null;
        setBusy(true);
        const r = await plansApi(action, body);
        setBusy(false);
        if (!r.ok) { useLegacyStore.getState().addToast?.(r.error, 'error'); return null; }
        plansChanged();
        const to = appPath(`/plans/${r.data.plan.code}`);
        if (to !== pathname) navigate(to);
        return r.data.plan;
    };
    return { busy, go };
};
