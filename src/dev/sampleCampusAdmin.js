/*
 * Dev server only: Admin → Campus for the stand-in account. Made-up people, kept in the
 * page's memory: every answer works, nothing is sent or saved, a reload starts again.
 */
import { missingFromProgram, missingFromTask, readProgram, readTask } from '../lib/campus';

const inDays = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const ago = (hours) => new Date(Date.now() - hours * 3600000).toISOString();
const year = new Date().getFullYear() + 2;
const ok = (data) => ({ ok: true, data });
const no = (error, code = 'ERROR') => ({ ok: false, code, error });

const PEOPLE = [
    ['Kabir Rao', 'Riverside Institute', 'B.Tech', 'Delhi'], ['Meera Nair', 'North City College', 'BA English', 'Delhi'], ['Aman Verma', 'Lakeside University', 'BBA', 'Hyderabad'],
    ['Tara Singh', 'North City College', 'B.Des', 'Delhi'], ['Joel Mathew', 'Hill View College', 'B.Sc', 'Bengaluru'], ['Zoya Khan', 'Lakeside University', 'B.Com', 'Hyderabad'],
    ['Dev Patel', 'Riverside Institute', 'B.Tech', 'Delhi'], ['Anika Bose', 'Hill View College', 'BA Economics', 'Bengaluru'],
].map(([name, college, course, city], i) => ({ uid: `s${i + 10}`, name, college, course, city, gradYear: year - (i % 3) }));
const card = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="860" height="540"><rect width="860" height="540" fill="#e2e8f0"/><rect x="40" y="40" width="780" height="460" rx="24" fill="#fff"/><rect x="40" y="40" width="780" height="100" rx="24" fill="#0f766e"/><text x="76" y="104" font-family="Arial" font-size="38" font-weight="700" fill="#fff">SAMPLE STUDENT CARD</text><rect x="76" y="180" width="180" height="220" fill="#cbd5e1"/><text x="300" y="230" font-family="Arial" font-size="34" fill="#111">Sample Student</text><text x="300" y="290" font-family="Arial" font-size="26" fill="#475569">Not a real card</text></svg>')}`;

let db = null;
const seed = (programs, tasks) => {
    const apply = (program, i, status, hours, why, done = 0) => ({ id: `${program}_${PEOPLE[i].uid}`, program, brand: programs.find(p => p.id === program)?.brand || 'Paperplane Notebooks (sample)', ...PEOPLE[i], why, answer: '', instagram: '', status, done, at: ago(hours) });
    db = {
        today: inDays(0),
        pending: [
            { uid: 'n1', name: 'Riya Sharma', college: 'North City Collge', course: 'B.Com', city: 'Delhi', gradYear: year, status: 'pending', method: 'id', askedAt: ago(12 * 24), hasId: true },
            { uid: 'n2', name: 'Farhan Ali', college: 'Lakeside University', course: 'BBA', city: 'Hyderabad', gradYear: year, status: 'pending', method: 'id', askedAt: ago(5), hasId: true },
        ],
        students: PEOPLE.map((s, i) => ({ ...s, status: i === 7 ? 'ended' : 'verified', until: inDays(i === 7 ? -3 : 300 - i * 9), method: i % 2 ? 'id' : 'email', verifiedAt: ago(i * 30 + 4), hasId: false })),
        tasks: tasks.map((t, i) => ({ ...t, status: ['live', 'live', 'live', 'closed', 'draft'][i], taken: 4, done: [2, 1, 5, 9, 0][i], places: [16, null, 30, 9, null][i], ...(t.ambassadors ? { program: 'p2' } : {}), city: i ? '' : 'Delhi' })),
        programs: [
            ...programs.map((p, i) => ({ ...p, status: 'live', places: [6, 10, 1, 20][i], picked: [0, 2, 0, 0][i], createdAt: '', ...(p.id === 'p2' ? { closes: inDays(-1) } : {}) })),
            { ...programs[0], id: 'p3', brand: 'Paperplane Notebooks (sample)', status: 'ended', places: 5, picked: 1, starts: inDays(-120), ends: inDays(-20) },
            { ...programs[0], id: 'p4', brand: 'Draft brand (sample)', logo: '', work: [], status: 'draft', places: 0, picked: 0, closes: '', starts: '', ends: '' },
        ],
        ambassadors: [
            { ...apply('p1', 0, 'sent', 80, 'I run the music society and know every batch on campus.'), answer: 'A tasting outside the canteen on the first Friday.', instagram: 'kabir.sample' },
            apply('p1', 1, 'sent', 30, 'I write for the college magazine and host the open mic every month.'), apply('p1', 3, 'no', 90, 'I like the drink.'),
            apply('p2', 0, 'picked', 300, 'I already review headphones for friends.', 3), apply('p2', 6, 'picked', 280, 'I run the tech club.', 1), apply('p5', 4, 'sent', 2, 'I grew our fest page to nine thousand followers.'), apply('p3', 5, 'picked', 3000, 'I draw on everything.', 6),
        ],
        entries: [
            { id: 'e1', task: 't2', uid: 's10', title: tasks[2].title, name: 'Kabir Rao', college: 'Riverside Institute', points: 30, proof: { text: 'Shared it in the CSE batch group, nine people asked for the link.' }, at: ago(26) },
            { id: 'e2', task: 't1', uid: 's13', title: tasks[0].title, name: 'Tara Singh', college: 'North City College', points: 50, proof: { photo: card, text: 'Tastes like a lime soda, less sweet.' }, at: ago(1) },
        ],
        domains: { 'northcity.in': 'North City College' },
    };
};
const put = (list, row) => { db[list] = db[list].some(x => x.id === row.id) ? db[list].map(x => (x.id === row.id ? row : x)) : [row, ...db[list]]; };

export const adminAnswer = (action, body, { programs, tasks }) => {
    if (!db) seed(programs, tasks);
    if (action === 'admin-list') return ok(structuredClone(db));
    if (action === 'admin-id') return ok({ photo: card });
    if (action === 'admin-contact') return ok({ email: 'student@example.com', phone: '+919000000000', course: 'B.Tech', profile: { year: '3rd year', instagram: 'student.sample', followers: '0', linkedin: 'https://www.linkedin.com/in/sample', collegeAddress: '12 Sample Road, Delhi', clubs: 'Music society, photography club' } });
    if (action === 'admin-program-people') return ok({ people: db.ambassadors.filter(a => a.program === body.id).map(a => ({ ...a, email: 'student@example.com', phone: '+919000000000', profile: {} })) });
    if (action === 'admin-decide') {
        const s = db.pending.find(x => x.uid === body.uid) || db.students.find(x => x.uid === body.uid);
        if (!s) return no('Someone has already checked this one.', 'ALREADY');
        db.pending = db.pending.filter(x => x !== s); db.students = db.students.filter(x => x !== s);
        if (body.ok) db.students.unshift({ ...s, college: body.college, status: 'verified', until: inDays(300), verifiedAt: ago(0), hasId: false });
        return ok({ uid: s.uid });
    }
    if (action === 'admin-entry') {
        const e = db.entries.find(x => x.id === body.id);
        if (!e) return no('Someone has already checked this one.', 'ALREADY');
        db.entries = db.entries.filter(x => x !== e);
        if (body.ok) db.tasks = db.tasks.map(t => (t.id === e.task ? { ...t, done: t.done + 1 } : t));
        return ok({ id: e.id });
    }
    if (action === 'admin-ambassador') {
        const a = db.ambassadors.find(x => x.id === body.id);
        const change = body.ok ? 1 : a.status === 'picked' ? -1 : 0;
        put('ambassadors', { ...a, status: body.ok ? 'picked' : 'no' });
        const p = db.programs.find(x => x.id === a.program);
        put('programs', { ...p, picked: p.picked + change });
        return ok({});
    }
    if (action === 'admin-task-save') {
        const t = readTask(body.task);
        const missing = missingFromTask(t, db.today);
        if (body.live && missing.length) return no(`Before it goes live, add ${missing.join(', ')}.`);
        const old = db.tasks.find(x => x.id === body.id);
        put('tasks', { taken: 0, done: 0, ...old, ...t, id: old?.id || `t${Date.now()}`, status: body.live ? 'live' : 'draft' });
        return ok({});
    }
    if (action === 'admin-task-close') { put('tasks', { ...db.tasks.find(x => x.id === body.id), status: 'closed' }); return ok({}); }
    if (action === 'admin-program-save') {
        const p = readProgram(body.program);
        const missing = missingFromProgram(p, db.today);
        if (body.live && missing.length) return no(`Before it goes live, add ${missing.join(', ')}.`);
        const old = db.programs.find(x => x.id === body.id);
        put('programs', { picked: 0, ...old, ...p, logo: p.logo || old?.logo || '', id: old?.id || `p${Date.now()}`, status: body.live ? 'live' : 'draft' });
        return ok({});
    }
    if (action === 'admin-program-end') { put('programs', { ...db.programs.find(x => x.id === body.id), status: 'ended', ends: db.today }); return ok({}); }
    if (action === 'admin-domains') { db.domains = body.domains; return ok({ domains: body.domains }); }
    return no('This is a sample, so nothing is saved.', 'SAMPLE');
};
