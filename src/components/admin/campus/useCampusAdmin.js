import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { campusApi } from '../../../lib/showsApi';
import { programOver } from '../../../lib/campus';
import { roleName, toast } from './kit';

/*
 * Everything Admin → Campus shows, loaded once for all four pages. An answer changes
 * the lists straight away (`apply`), then they're read again in the background.
 */
export const useCampusAdmin = () => {
    const [data, setData] = useState(null);
    const [error, setError] = useState('');
    const turn = useRef(0);
    const load = useCallback(async () => {
        const mine = ++turn.current;
        const r = await campusApi('admin-list', {});
        if (mine !== turn.current) return; // a newer read is on its way
        if (r.ok) { setData(r.data); setError(''); } else setError(r.error);
    }, []);
    useEffect(() => { load(); }, [load]);
    const apply = useCallback((change) => { setData(d => (d && change ? change(d) : d)); load(); }, [load]);

    return useMemo(() => {
        if (!data) return { data, error, load, apply };
        const programOf = (id) => data.programs.find(p => p.id === id) || null;
        const running = (p) => p?.status === 'live' && !programOver(p, data.today);
        const applied = data.ambassadors.filter(a => a.status === 'sent' && running(programOf(a.program)));
        // Oldest first, whatever it is.
        const queue = [
            ...data.pending.map(s => ({ key: `id-${s.uid}`, kind: 'id', at: s.askedAt, name: s.name, detail: `Student ID, ${s.college}`, record: s })),
            ...data.entries.map(e => ({ key: `task-${e.id}`, kind: 'task', at: e.at, name: e.name, detail: `Task: ${e.title}`, record: e })),
            ...applied.map(a => ({ key: `person-${a.id}`, kind: 'person', at: a.at, name: a.name, detail: roleName(programOf(a.program)), record: a })),
        ].sort((x, y) => String(x.at).localeCompare(String(y.at)));
        return { data, error, load, apply, programOf, running, applied, queue, today: data.today };
    }, [data, error, load, apply]);
};

/* Sends an answer. If someone else got there first, says so and reads the lists again. */
export const useAnswer = ({ apply, onDone }) => {
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');
    const send = async (name, action, body, { said, change }) => {
        setBusy(name); setError('');
        const r = await campusApi(action, body);
        setBusy('');
        if (r.ok) { toast(said); onDone?.(); apply(change); return true; }
        if (['ALREADY', 'NOT_FOUND'].includes(r.code)) { toast(r.error, 'info'); onDone?.(); apply(); return false; }
        setError(r.error);
        return false;
    };
    return { busy, error, setError, send };
};

/* The lists after one answer, before the server is read again. */
export const without = (list, id, key = 'id') => (d) => ({ ...d, [list]: d[list].filter(x => x[key] !== id) });
export const answered = (person, ok) => (d) => ({
    ...d,
    ambassadors: d.ambassadors.map(a => (a.id === person.id ? { ...a, status: ok ? 'picked' : 'no' } : a)),
    programs: d.programs.map(p => (p.id === person.program ? { ...p, picked: Math.max(0, (p.picked || 0) + (ok ? 1 : person.status === 'picked' ? -1 : 0)) } : p)),
});
