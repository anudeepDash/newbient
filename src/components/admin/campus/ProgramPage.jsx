import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import ChevronLeft from '../../../icons/chevron-left';
import Copy from '../../../icons/copy';
import Download from '../../../icons/download';
import ExternalLink from '../../../icons/external-link';
import MoreHorizontal from '../../../icons/more-horizontal';
import Pencil from '../../../icons/pencil';
import Plus from '../../../icons/plus';
import CircleStop from '../../../icons/circle-stop';
import Users from '../../../icons/users';
import AdminCommunityHubLayout from '../AdminCommunityHubLayout';
import { Badge, Button, Card, EmptyState, Menu, MenuItem, Panel, SegmentedTabs } from '../ui';
import { askConfirm } from '../../ui/askConfirm';
import { APP_ORIGIN } from '../../../app/seo';
import { copyToClipboard } from '../../../lib/clipboard';
import { PROFILE_FIELDS, followersFrom, followersLabel, labelOf } from '../../../lib/campusProfile';
import { PROGRAM_KINDS, WORK_PLACES, kindOf } from '../../../lib/campusRoles';
import { campusApi } from '../../../lib/showsApi';
import { downloadCsv, fileDate } from '../../../lib/xlsx';
import { Facts, Meter, PersonRow, Problem, Split, Steps, Words, niceDate, plural, programName, programState, toast, waited } from './kit';
import { PERSON, PersonRecord } from './records';
import { TaskList } from './TasksPage';

/* Whether /campus/apply/<id> is on the live app yet (src/app/campus/ApplyPage.jsx). false hides its two buttons; set it to true when that page ships. */
const PUBLIC_PAGES = false;
const publicLink = (p) => `${APP_ORIGIN}/campus/apply/${p.id}`;

const saveSheet = (program, people) => {
    const text = (key) => a => a.profile?.[key] || '';
    downloadCsv({
        filename: `${program.brand} applicants ${fileDate()}`, rows: people,
        columns: [
            { header: 'Name', key: 'name' }, { header: 'Answer', value: a => PERSON[a.status]?.[0] || a.status }, { header: 'Email', key: 'email' }, { header: 'WhatsApp', key: 'phone' },
            { header: 'City', key: 'city' }, { header: 'College', key: 'college' }, { header: 'Finishes', key: 'gradYear' },
            ...PROFILE_FIELDS.filter(f => f.id !== 'whatsapp').map(f => ({ header: f.label, value: f.id === 'course' ? a => a.course || '' : f.id === 'followers' ? a => followersLabel(a.profile?.followers) : f.id === 'instagram' ? a => a.instagram || a.profile?.instagram || '' : text(f.id) })),
            { header: 'Why them', key: 'why' }, { header: program.ask || 'Their answer', key: 'answer' }, { header: 'Tasks done', value: a => a.done || 0 }, { header: 'Applied', key: 'at', type: 'datetime' },
        ],
    });
};

/* One programme: the people, its tasks, and what students read. */
const ProgramPage = ({ program: p, campus, onEdit, onTask, onOpenTask }) => {
    const [tab, setTab] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const state = programState(p, campus.today);
    const running = state.id === 'live';
    const people = campus.data.ambassadors.filter(a => a.program === p.id).map(a => ({ ...a, key: a.id }));
    const by = (status) => people.filter(a => a.status === status);
    const tasks = campus.data.tasks.filter(t => t.program === p.id);
    const tabs = [
        ...(running || by('sent').length ? [{ value: 'sent', label: running ? 'Waiting' : 'Not answered', count: by('sent').length, highlight: running && by('sent').length > 0 }] : []),
        { value: 'picked', label: PROGRAM_KINDS[kindOf(p)].people, count: by('picked').length },
        ...(by('no').length ? [{ value: 'no', label: 'Not picked', count: by('no').length }] : []),
        { value: 'tasks', label: 'Tasks', count: tasks.length },
        { value: 'about', label: 'What students read' },
    ];
    const on = tabs.some(t => t.value === tab) ? tab : by('sent').length ? 'sent' : 'picked';

    const download = async () => {
        setBusy(true); setError('');
        const r = await campusApi('admin-program-people', { id: p.id });
        setBusy(false);
        if (r.ok) saveSheet(p, r.data.people); else setError(r.error);
    };
    const end = async () => {
        const yes = await askConfirm({ title: `End ${p.brand}’s programme today?`, body: `Its tasks close and ${p.picked === 1 ? 'the 1 person picked gets their certificate' : `all ${p.picked} people picked get their certificates`} now. It can’t be started again.`, confirmLabel: 'End it', cancelLabel: 'Keep it running', danger: true });
        if (!yes) return;
        setBusy(true); setError('');
        const r = await campusApi('admin-program-end', { id: p.id });
        setBusy(false);
        if (!r.ok) { setError(r.error); return; }
        toast('Ended. Certificates are ready.');
        campus.apply();
    };
    const copy = async () => ((await copyToClipboard(publicLink(p))) ? toast('Link copied.') : toast('Copy it by hand: your browser blocked it.', 'error'));

    return (
        <>
            <Link to="/admin/campus/programmes" className="ml-2 mt-3 inline-flex h-11 items-center gap-1.5 rounded-xl px-2 text-[14px] font-semibold text-gray-500 hover:text-gray-900 dark:text-zinc-400 dark:hover:text-white sm:ml-4 lg:-mb-6 lg:ml-8"><ChevronLeft size={16} /> Programmes</Link>
            <AdminCommunityHubLayout
                hideTabs
                studioHeader={{ title: programName(p), logo: p.logo, description: [PROGRAM_KINDS[kindOf(p)].label, p.city || 'Every city', `${niceDate(p.starts)} to ${niceDate(p.ends)}`].join(' · ') }}
                action={(
                    <div className="flex w-full gap-2 sm:w-auto">
                        {running && <Button className="flex-1 sm:flex-none" onClick={() => onEdit(p)}><Pencil size={15} /> Edit</Button>}
                        {running && <Button variant="primary" className="flex-1 sm:flex-none" onClick={() => onTask(p)}><Plus size={15} /> Give a task</Button>}
                        {(running || people.length > 0) && (
                            <Menu title={programName(p)} trigger={({ toggle, open }) => <Button className="w-11 px-0" aria-label="More" aria-expanded={open} disabled={busy} onClick={toggle}><MoreHorizontal size={18} /></Button>}>
                                {PUBLIC_PAGES && running && <MenuItem icon={Copy} onClick={copy} hint="Anyone can open it and apply">Copy public link</MenuItem>}
                                {PUBLIC_PAGES && running && <MenuItem icon={ExternalLink} as="a" href={publicLink(p)} target="_blank" rel="noopener noreferrer">Open public page</MenuItem>}
                                {people.length > 0 && <MenuItem icon={Download} onClick={download} hint="With contact details">Download everyone</MenuItem>}
                                {running && <MenuItem icon={CircleStop} danger onClick={end}>End it early</MenuItem>}
                            </Menu>
                        )}
                    </div>
                )}
            >
                <div className="space-y-5">
                    <Problem>{error}</Problem>
                    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-[14px]">
                        <Badge tone={state.tone}>{state.label}</Badge>
                        <span className="flex items-center gap-3"><Meter value={p.picked || 0} max={p.places} className="w-28" /><span className="font-semibold tabular-nums">{p.picked || 0} of {p.places} picked</span></span>
                        {running && <span className="text-gray-500 dark:text-zinc-400">{p.closes >= campus.today ? `Apply by ${niceDate(p.closes)}` : `Applications closed ${niceDate(p.closes)}`}</span>}
                    </div>
                    <SegmentedTabs value={on} onChange={setTab} items={tabs} className="carousel-scrollbar max-w-full overflow-x-auto" />
                    {['sent', 'picked', 'no'].includes(on) && (by(on).length ? (
                        <Split key={on} items={by(on)} row={a => <PersonRow name={a.name} detail={a.college} aside={on === 'picked' ? `${plural(a.done || 0, 'task')} done` : waited(a.at)} />}>
                            {(a, props) => <PersonRecord person={a} campus={campus} {...props} />}
                        </Split>
                    ) : <Card><EmptyState icon={Users} title={on === 'sent' ? 'Nobody waiting' : 'Nobody picked yet'} description={!running ? undefined : on === 'sent' ? 'New applications land here and in To check.' : 'People you pick show here with the tasks they’ve done.'} /></Card>)}
                    {on === 'tasks' && <TaskList tasks={tasks} campus={campus} onOpen={onOpenTask} empty={running ? 'Give them one, and only the people you picked will see it.' : undefined} />}
                    {on === 'about' && (
                        <Panel className="space-y-6">
                            <Words title="What they’ll do"><Steps items={p.work} /></Words>
                            <Words title={kindOf(p) === 'ambassador' ? 'What they get' : 'Pay'}>{p.gets}</Words>
                            <Words title="About the brand">{p.about}</Words>
                            <Facts rows={[['Where', WORK_PLACES[p.place]], ['Hours', p.hours], ['Instagram followers', followersFrom(p.followers)], ['Your question', p.ask], ['Details they must give', (p.needs || []).map(labelOf).join(', ')]]} />
                        </Panel>
                    )}
                </div>
            </AdminCommunityHubLayout>
        </>
    );
};

export default ProgramPage;
