import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import Handshake from '../../icons/handshake';
import AlertCircle from '../../icons/alert-circle';
import ChevronLeft from '../../icons/chevron-left';
import Layers from '../../icons/layers';
import Share2 from '../../icons/share-2';
import MessageCircle from '../../icons/message-circle';
import SettingsIcon from '../../icons/settings';
import Eye from '../../icons/eye';
import { useStore } from '../../lib/store';
import { callPoc } from '../../lib/pocApi';
import { useJobFinished } from '../../lib/backgroundJobs';
import { CLIENT_TYPES } from '../../lib/clientDashboard';
import AdminCommunityHubLayout from '../../components/admin/AdminCommunityHubLayout';
import { Badge, Button, Card, EmptyState, SegmentedTabs } from '../../components/admin/ui';
import { Spinner } from '../../components/admin/campaigns/parts';
import PeoplePanel from '../../components/admin/clients/PeoplePanel';
import SharedPanel from '../../components/admin/clients/SharedPanel';
import CreativesPanel from '../../components/admin/clients/CreativesPanel';
import ReportsPanel from '../../components/admin/clients/ReportsPanel';
import WorkPanel from '../../components/admin/clients/WorkPanel';
import SettingsPanel from '../../components/admin/clients/SettingsPanel';
import { Conversation } from '../Client/sections/Messages';

/* The team's side of one client's dashboard: what goes on it, and who can open it. */
const ClientWorkspace = () => {
    const { id } = useParams();
    const [params, setParams] = useSearchParams();
    const [state, setState] = useState({ id: null, data: null, error: '' });
    // Uploads carry on in the background, so an answer can come back after another client was opened.
    const shownId = useRef(id);
    useEffect(() => { shownId.current = id; }, [id]);
    const load = useCallback(async () => {
        const res = await callPoc('client-admin-get', { id });
        if (shownId.current !== id) return;
        setState(s => (res.ok ? { id, data: res.data, error: '' } : { id, data: s.id === id ? s.data : null, error: res.error }));
    }, [id]);
    useEffect(() => { load(); }, [load]);
    useJobFinished(`client:${id}`, load);
    /** Runs an action for this client. → the answer, or null after saying what went wrong. */
    const call = async (action, body) => {
        const res = await callPoc(action, { id, ...body });
        if (!res.ok) { useStore.getState().addToast(res.error, 'error', { title: 'Not saved' }); return null; }
        if (res.data.client) setState(s => (s.id === id ? { ...s, data: { ...s.data, client: res.data.client } } : s));
        return res.data;
    };
    const save = (patch, tell = false) => call('client-admin-save', { patch, tell });

    const back = <Link to="/admin/clients" className="-ml-2 mb-3 inline-flex h-11 items-center gap-1.5 rounded-xl px-2 text-[14px] font-semibold text-gray-500 hover:text-gray-900 dark:hover:text-white"><ChevronLeft size={16} /> Clients</Link>;
    const data = state.id === id ? state.data : null;
    if (!data) {
        return (
            <AdminCommunityHubLayout hideTabs studioHeader={{ title: 'Client', icon: Handshake }}>
                {back}
                {state.id === id && state.error ? <Card><EmptyState icon={AlertCircle} tone="rose" title="Couldn’t open this client" description={state.error} action={<Button onClick={load}>Try again</Button>} /></Card> : <div className="flex justify-center py-20 text-gray-500"><Spinner className="h-6 w-6" /></div>}
            </AdminCommunityHubLayout>
        );
    }
    const { client, can, creatives, reports, messages } = data;
    const unanswered = messages[messages.length - 1]?.from === 'client';
    const changes = creatives.filter(c => c.status === 'changes').length;
    // What we make for them sits under Work, one part at a time. The parts keep their own ?tab= (notices link to them).
    const parts = [
        client.sections.includes('creatives') && { value: 'creatives', label: 'Creatives', ...(changes ? { count: changes, highlight: true } : {}) },
        client.sections.includes('ads') && { value: 'ads', label: 'Ad reports' },
        { value: 'work', label: 'To-dos and files' },
    ].filter(Boolean);
    const tabs = [
        { value: 'work', label: 'Work', icon: Layers, ...(changes ? { count: changes, highlight: true } : {}) },
        { value: 'shared', label: 'Sharing', icon: Share2 },
        { value: 'messages', label: 'Chat', icon: MessageCircle, ...(unanswered ? { count: 1, highlight: true } : {}) },
        { value: 'settings', label: 'People & settings', icon: SettingsIcon },
    ];
    const wanted = params.get('tab') === 'people' ? 'settings' : params.get('tab');
    // A new dashboard starts where the work is: choosing what to share.
    const part = [...parts, ...tabs.slice(1)].some(t => t.value === wanted) ? wanted : (client.people.length ? parts[0].value : 'shared');
    const inWork = parts.some(x => x.value === part);
    const go = (v) => setParams({ tab: v }, { replace: true });
    return (
        <AdminCommunityHubLayout
            hideTabs
            studioHeader={{ title: client.name, description: `${CLIENT_TYPES[client.type].label} dashboard`, icon: Handshake, logo: client.logo || undefined }}
            action={<Button as={Link} to={`/admin/clients/${id}/view`} className="w-full sm:w-auto"><Eye size={16} /> See what they see</Button>}
        >
            {back}
            {client.status === 'paused' && <div className="mb-4"><Badge tone="amber">Paused: the client can’t open it</Badge></div>}
            <div className="-mx-4 mb-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0"><SegmentedTabs value={inWork ? 'work' : part} onChange={(v) => go(v === 'work' ? parts[0].value : v)} items={tabs} /></div>
            <div className="max-w-5xl">
                {inWork && parts.length > 1 && (
                    <div className="mb-5 flex gap-6 overflow-x-auto border-b border-black/[0.08] [scrollbar-width:none] dark:border-white/[0.09]">
                        {parts.map(x => <button key={x.value} type="button" aria-pressed={x.value === part} onClick={() => go(x.value)} className={`h-11 shrink-0 border-b-2 text-[14px] font-bold ${x.value === part ? 'border-gray-900 dark:border-white' : 'border-transparent text-gray-500 hover:text-gray-900 dark:text-zinc-400 dark:hover:text-white'}`}>{x.label}{x.count ? ` (${x.count})` : ''}</button>)}
                    </div>
                )}
                {part === 'creatives' && <CreativesPanel clientId={id} creatives={creatives} call={call} reload={load} />}
                {part === 'ads' && <ReportsPanel reports={reports} call={call} reload={load} />}
                {part === 'work' && <WorkPanel client={client} save={save} />}
                {part === 'shared' && <SharedPanel client={client} can={can} save={save} />}
                {part === 'messages' && <Conversation messages={messages} side="team" placeholder="Reply. They get it by email too" onSend={async (text) => { const ok = await call('client-message', { text }); if (ok) await load(); return Boolean(ok); }} />}
                {part === 'settings' && <div className="space-y-4"><PeoplePanel client={client} can={can} call={call} /><SettingsPanel client={client} can={can} save={save} call={call} /></div>}
            </div>
        </AdminCommunityHubLayout>
    );
};

export default ClientWorkspace;
