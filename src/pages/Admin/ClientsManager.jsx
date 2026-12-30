import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Handshake from 'lucide-react/dist/esm/icons/handshake';
import Plus from 'lucide-react/dist/esm/icons/plus';
import AlertCircle from 'lucide-react/dist/esm/icons/alert-circle';
import ChevronRight from 'lucide-react/dist/esm/icons/chevron-right';
import { useStore } from '../../lib/store';
import { callPoc } from '../../lib/pocApi';
import { sizedImage } from '../../lib/image';
import { CLIENT_TYPES } from '../../lib/clientDashboard';
import { CLIENT_MANAGER_ROLES } from '../../constants/roles';
import AdminCommunityHubLayout from '../../components/admin/AdminCommunityHubLayout';
import Sheet from '../../components/admin/Sheet';
import { Avatar, Badge, Button, Card, EmptyState, SearchInput } from '../../components/admin/ui';
import { Spinner } from '../../components/admin/campaigns/parts';
import { Choice, Field, fieldCls } from '../../components/admin/uploads/UploadKit';
import { day } from '../Client/parts';

const NewClient = ({ onClose }) => {
    const navigate = useNavigate();
    const [name, setName] = useState('');
    const [type, setType] = useState('full');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const create = async () => {
        if (busy || !name.trim()) return;
        setBusy(true);
        const res = await callPoc('client-admin-create', { name, type });
        setBusy(false);
        if (res.ok) navigate(`/admin/clients/${res.data.id}`);
        else setError(res.error);
    };
    return (
        <Sheet open onClose={onClose} title="New client" size="md" variant="dialog" footer={<Button variant="primary" onClick={create} disabled={busy || !name.trim()} className="h-12 w-full">{busy && <Spinner />} Create dashboard</Button>}>
            <div className="space-y-5">
                <Field label="Client’s name"><input className={fieldCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Brand or company" maxLength={120} autoFocus /></Field>
                <div>
                    <p className="mb-2 text-[12px] font-bold text-gray-500">Kind of dashboard</p>
                    <Choice columns={2} value={type} onChange={setType} options={Object.entries(CLIENT_TYPES).map(([value, t]) => ({ value, label: t.label, hint: t.hint }))} />
                    <p className="mt-2 text-[13px] text-gray-500 dark:text-zinc-400">It decides what they see first. You can switch sections on or off later.</p>
                </div>
                {error && <p role="alert" className="text-[13px] font-semibold text-red-600 dark:text-red-300">{error}</p>}
            </div>
        </Sheet>
    );
};

const ClientsManager = () => {
    const role = useStore(s => s.user?.role);
    const canManage = CLIENT_MANAGER_ROLES.includes(role);
    const [state, setState] = useState({ loaded: false, clients: [], error: '' });
    const [q, setQ] = useState('');
    const [creating, setCreating] = useState(false);
    const load = useCallback(async () => {
        const res = await callPoc('client-admin-list');
        setState(res.ok ? { loaded: true, clients: res.data.clients, error: '' } : { loaded: true, clients: [], error: res.error });
    }, []);
    useEffect(() => { load(); }, [load]);
    const shown = state.clients.filter(c => String(c.name).toLowerCase().includes(q.trim().toLowerCase()));
    const add = canManage && <Button variant="primary" onClick={() => setCreating(true)} className="w-full sm:w-auto"><Plus size={16} /> New client</Button>;
    return (
        <AdminCommunityHubLayout hideTabs studioHeader={{ title: 'Clients', description: 'A dashboard for each client: their work, approvals and invoices.', icon: Handshake }} action={add}>
            <div className="space-y-4">
                {state.clients.length > 5 && <SearchInput value={q} onChange={setQ} placeholder="Search clients" className="max-w-md" />}
                {!state.loaded ? <div className="flex justify-center py-20 text-gray-400"><Spinner className="h-6 w-6" /></div>
                    : state.error ? <Card><EmptyState icon={AlertCircle} tone="rose" title="Couldn’t load clients" description={state.error} action={<Button onClick={load}>Try again</Button>} /></Card>
                        : shown.length === 0 ? <Card><EmptyState icon={Handshake} title={q ? 'No client by that name' : 'No client dashboards yet'} description={q ? undefined : 'Make one, share their campaigns, events and invoices, then invite them.'} action={!q && add} /></Card>
                            : (
                                <Card className="divide-y divide-black/[0.05] overflow-hidden dark:divide-white/[0.06]">
                                    {shown.map(c => (
                                        <Link key={c.id} to={`/admin/clients/${c.id}`} className="flex items-center gap-3 p-4 transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.03]">
                                            <Avatar src={c.logo ? sizedImage(c.logo, 160) : ''} name={c.name} size={44} />
                                            <span className="min-w-0 flex-1">
                                                <span className="block truncate text-[15px] font-bold">{c.name}</span>
                                                <span className="block truncate text-[13px] text-gray-500 dark:text-zinc-400">{[CLIENT_TYPES[c.type].label, c.people ? `${c.people} ${c.people === 1 ? 'person' : 'people'}` : 'Nobody invited yet', c.lastSeen ? `last opened ${day(c.lastSeen)}` : ''].filter(Boolean).join(' · ')}</span>
                                                <span className="mt-1.5 flex flex-wrap gap-1.5 empty:hidden">
                                                    {c.status === 'paused' && <Badge>Paused</Badge>}
                                                    {c.unanswered && <Badge tone="rose">Message to answer</Badge>}
                                                    {c.changes > 0 && <Badge tone="rose">{c.changes} to change</Badge>}
                                                    {c.waiting > 0 && <Badge tone="amber">{c.waiting} with the client</Badge>}
                                                </span>
                                            </span>
                                            <ChevronRight size={18} className="shrink-0 text-gray-400" />
                                        </Link>
                                    ))}
                                </Card>
                            )}
            </div>
            {creating && <NewClient onClose={() => setCreating(false)} />}
        </AdminCommunityHubLayout>
    );
};

export default ClientsManager;
