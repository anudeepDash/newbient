import { useCallback, useEffect, useState } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../../../lib/firebase';
import { daysBefore, istDay } from '../../../lib/pointsBoard';

/*
 * What the NB points leaderboard reads: every balance once, and the last 30
 * days of the ledger only when a shorter period is picked. Read on opening and
 * on Refresh, not live: the ledger gets a line per person per day.
 */
const read = async (q) => (await getDocs(q)).docs.map(d => ({ ...d.data(), id: d.id }));
const sample = () => import.meta.env.DEV && sessionStorage.getItem('nb-preview-account');
const loadBalances = async () => (sample() ? (await import('../../../dev/samplePoints.js')).balances() : read(collection(db, 'nb_balances')));
const loadLedger = async (today) => (sample() ? (await import('../../../dev/samplePoints.js')).ledger()
    : read(query(collection(db, 'nb_ledger'), where('day', '>=', daysBefore(today, 29)))));

export function usePointsData(needLedger) {
    const [round, setRound] = useState(0);
    const [state, setState] = useState({ today: istDay(), balances: null, ledger: null, error: false });
    const { ledger } = state;

    useEffect(() => {
        let on = true;
        loadBalances()
            .then(balances => on && setState(s => ({ ...s, balances, error: false })))
            .catch((e) => { console.warn('[admin/points]', e?.code || e); if (on) setState(s => ({ ...s, error: true })); });
        return () => { on = false; };
    }, [round]);

    useEffect(() => {
        if (!needLedger || ledger) return undefined;
        let on = true;
        loadLedger(state.today)
            .then(lines => on && setState(s => ({ ...s, ledger: lines, error: false })))
            .catch((e) => { console.warn('[admin/points]', e?.code || e); if (on) setState(s => ({ ...s, error: true })); });
        return () => { on = false; };
    }, [needLedger, ledger, round, state.today]);

    const refresh = useCallback(() => {
        setState({ today: istDay(), balances: null, ledger: null, error: false });
        setRound(n => n + 1);
    }, []);
    return { ...state, refresh };
}
