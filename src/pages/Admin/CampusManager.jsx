import React, { useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import ClipboardCheck from '../../icons/clipboard-check';
import GraduationCap from '../../icons/graduation-cap';
import HeartHandshake from '../../icons/heart-handshake';
import ListChecks from '../../icons/list-checks';
import Mail from '../../icons/mail';
import Plus from '../../icons/plus';
import AdminCommunityHubLayout from '../../components/admin/AdminCommunityHubLayout';
import { Button, Card } from '../../components/admin/ui';
import CheckPage from '../../components/admin/campus/CheckPage';
import DomainsSheet from '../../components/admin/campus/DomainsSheet';
import ProgramEditor from '../../components/admin/campus/ProgramEditor';
import ProgramPage from '../../components/admin/campus/ProgramPage';
import ProgramsPage from '../../components/admin/campus/ProgramsPage';
import StudentsPage from '../../components/admin/campus/StudentsPage';
import TaskEditor from '../../components/admin/campus/TaskEditor';
import TasksPage from '../../components/admin/campus/TasksPage';
import { useCampusAdmin } from '../../components/admin/campus/useCampusAdmin';

/*
 * The Campus section of the admin (api/_lib/campus.js): one loaded set of lists behind
 * four sidebar pages, and a page for each programme.
 *   /admin/campus                    what's waiting for an answer
 *   /admin/campus/programmes[/:id]   ambassadors, internships and crew
 *   /admin/campus/tasks              tasks for students
 *   /admin/campus/students           who's verified, and which email endings are a college's
 * Student prices are set on each show, in Listed shows.
 */
const PAGES = {
    '': { title: 'To check', icon: ClipboardCheck, description: 'Student IDs, finished tasks and applications waiting for your answer' },
    programmes: { title: 'Programmes', icon: HeartHandshake, description: 'Ambassadors, internships and event crew' },
    tasks: { title: 'Tasks', icon: ListChecks, description: 'What students can do for NB points' },
    students: { title: 'Students', icon: GraduationCap, description: 'Everyone with a verified college' },
};

const CampusManager = () => {
    const [section = '', id = ''] = (useParams()['*'] || '').replace(/\/$/, '').split('/');
    const campus = useCampusAdmin();
    const [task, setTask] = useState(null); // null | 'new' | a task, or the start of one
    const [editing, setEditing] = useState(null); // null | 'new' | a programme
    const [domains, setDomains] = useState(false);
    const page = PAGES[section];
    const { data, error } = campus;
    if (!page || (id && section !== 'programmes')) return <Navigate to="/admin/campus" replace />;
    const program = data && id ? campus.programOf(id) : null;
    if (data && id && (!program || program.status === 'draft')) return <Navigate to="/admin/campus/programmes" replace />;

    const newTask = <Button variant="primary" className="w-full sm:w-auto" disabled={!data} onClick={() => setTask('new')}><Plus size={15} /> New task</Button>;
    const newProgram = <Button variant="primary" className="w-full sm:w-auto" disabled={!data} onClick={() => setEditing('new')}><Plus size={15} /> New programme</Button>;
    const action = { programmes: newProgram, tasks: newTask, students: <Button className="w-full sm:w-auto" disabled={!data} onClick={() => setDomains(true)}><Mail size={15} /> College emails</Button> }[section];

    return (
        <>
            {program ? (
                <ProgramPage key={program.id} program={program} campus={campus} onEdit={setEditing} onOpenTask={setTask} onTask={p => setTask({ kind: 'brand', by: p.brand, program: p.id })} />
            ) : (
                <AdminCommunityHubLayout hideTabs studioHeader={page} action={action}>
                    {error && !data ? <Card className="flex items-center justify-between gap-3 p-4 text-[14px] font-semibold text-red-700 dark:text-red-300"><span>{error}</span><Button onClick={campus.load}>Try again</Button></Card>
                        : !data ? <Card className="p-10 text-center text-[14px] text-gray-500 dark:text-zinc-400">Loading Campus…</Card>
                            : section === 'programmes' ? <ProgramsPage campus={campus} onEdit={setEditing} newButton={newProgram} />
                                : section === 'tasks' ? <TasksPage campus={campus} onOpen={setTask} newButton={newTask} />
                                    : section === 'students' ? <StudentsPage campus={campus} />
                                        : <CheckPage campus={campus} />}
                </AdminCommunityHubLayout>
            )}
            <TaskEditor open={Boolean(task)} task={task === 'new' ? null : task} campus={campus} onClose={() => setTask(null)} />
            {editing && <ProgramEditor program={editing === 'new' ? null : editing} campus={campus} onClose={() => setEditing(null)} />}
            <DomainsSheet open={domains} domains={data?.domains} onClose={() => setDomains(false)} onDone={campus.load} />
        </>
    );
};

export default CampusManager;
