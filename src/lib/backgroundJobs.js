import { useCallback, useEffect, useRef, useState } from 'react';
import { create } from 'zustand';

/*
 * Long work started from a panel (uploads, bulk sends, imports) that carries on after the panel
 * is closed. While its panel is open the job shows there; once closed, it shows in the corner
 * tray (components/ui/JobsTray.jsx), wherever in the app you go.
 *
 *   const panel = usePanelJob({ open, key: `passes:${id}` });
 *   panel.run({ title, work: async (job) => { job.report(40, 'Uploading'); return data; },
 *               onDone, onError,     // only while the panel that started it is still open
 *               say: (data) => 'Sent to 40' });   // what the tray says otherwise
 *   panel.job   // { percent, step } while running, else null
 *
 * key: one job of this kind at a time. Reopening the panel finds the running one again, so
 * nothing is sent twice. `work` must only touch the panel through job.report, onDone and onError.
 */
export const useJobs = create(() => ({ jobs: [] }));

const DONE_MS = 10000;
const finishedListeners = new Set();
let nextId = 1;

const find = (id) => useJobs.getState().jobs.find(j => j.id === id);
const patch = (id, change) => useJobs.setState(s => ({ jobs: s.jobs.map(j => (j.id === id ? { ...j, ...change } : j)) }));
export const dismissJob = (id) => useJobs.setState(s => ({ jobs: s.jobs.filter(j => j.id !== id) }));
export const isRunning = (job) => job.status === 'running';

// A reload or a closed tab would stop the work, so the browser asks first.
const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
if (typeof window !== 'undefined') {
    let on = false;
    useJobs.subscribe(({ jobs }) => {
        const busy = jobs.some(isRunning);
        if (busy === on) return;
        on = busy;
        window[busy ? 'addEventListener' : 'removeEventListener']('beforeunload', warn);
    });
}

/** Starts a job. owner: the open panel's token, or null to go straight to the tray. */
export const startJob = (owner, options) => {
    const { title, key = '', scope = key, step = 'Getting ready', work, onDone, onError, say, retry = true } = options;
    const running = key && useJobs.getState().jobs.find(j => j.key === key && isRunning(j));
    if (running) return running.id;
    const id = nextId;
    nextId += 1;
    // An earlier failure of the same thing is settled by this go.
    useJobs.setState(s => ({ jobs: [...s.jobs.filter(j => !key || j.key !== key), { id, key, title, step, percent: 0, status: 'running', panel: owner }] }));
    const attached = () => Boolean(owner) && find(id)?.panel === owner;
    const job = {
        report: (percent, nextStep) => patch(id, { percent: Math.max(0, Math.min(100, percent || 0)), ...(nextStep ? { step: nextStep } : {}) }),
        count: (done, total, nextStep) => job.report(total ? (done / total) * 100 : 0, `${nextStep} ${done} of ${total}`),
    };
    const finish = async () => {
        try {
            const result = await work(job);
            if (attached()) { dismissJob(id); onDone?.(result); } else {
                const said = say?.(result) || 'Done';
                const { text, problem = false } = typeof said === 'string' ? { text: said } : said;
                patch(id, { status: problem ? 'failed' : 'done', text, panel: null });
                if (!problem) setTimeout(() => dismissJob(id), DONE_MS);
            }
        } catch (err) {
            console.error('[job]', title, err);
            if (attached()) { dismissJob(id); onError?.(err); } else {
                patch(id, {
                    status: 'failed', panel: null, text: err?.message || 'Something went wrong.',
                    retry: retry ? () => { dismissJob(id); startJob(null, options); } : null,
                });
            }
        }
        if (scope) finishedListeners.forEach(fn => fn(scope));
    };
    finish();
    return id;
};

/** For a panel that starts long work. See the top of this file. */
export const usePanelJob = ({ open = true, key = '' } = {}) => {
    const [token, setToken] = useState(null);
    const tokenRef = useRef(null);
    useEffect(() => {
        if (!open) return undefined;
        const mine = {};
        tokenRef.current = mine;
        setToken(mine);
        const running = key && useJobs.getState().jobs.find(j => j.key === key && isRunning(j));
        if (running) patch(running.id, { panel: mine });
        return () => {
            tokenRef.current = null;
            if (useJobs.getState().jobs.some(j => j.panel === mine)) useJobs.setState(s => ({ jobs: s.jobs.map(j => (j.panel === mine ? { ...j, panel: null } : j)) }));
        };
    }, [open, key]);
    const job = useJobs(s => (open && token ? s.jobs.find(j => j.panel === token && isRunning(j)) : null)) || null;
    const run = useCallback((options) => startJob(tokenRef.current, { key, ...options }), [key]);
    return { job, run };
};

/** Calls fn when a job with this scope (its key, unless it set one) ends, well or not. */
export const useJobFinished = (scope, fn) => {
    const latest = useRef(fn);
    useEffect(() => { latest.current = fn; });
    useEffect(() => {
        if (!scope) return undefined;
        const listen = (ended) => { if (ended === scope) latest.current(); };
        finishedListeners.add(listen);
        return () => { finishedListeners.delete(listen); };
    }, [scope]);
};
