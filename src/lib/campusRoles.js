/*
 * What each kind of programme on Campus is called, wherever it's named: the page, the
 * Newbi ID, notifications. Pure. A programme saved before kinds is an ambassador one.
 */
export const PROGRAM_KINDS = {
    ambassador: { label: 'Brand ambassador', hint: 'Represents a brand at their college', people: 'Ambassadors', group: 'Be a brand’s ambassador' },
    internship: { label: 'Internship', hint: 'A role at Newbi or a brand', people: 'Interns', group: 'Internships' },
    crew: { label: 'Event crew', hint: 'Works at a show or a fest', people: 'Crew', group: 'Work at a show' },
};
export const kindOf = (p) => (PROGRAM_KINDS[p?.kind] ? p.kind : 'ambassador');
export const WORK_PLACES = { campus: 'On campus', office: 'At the office', venue: 'At the venue', remote: 'From home', hybrid: 'Office and home' };

export const programWords = (p) => {
    const { brand = '', role = '' } = p || {};
    const kind = kindOf(p);
    if (kind === 'ambassador') return { title: `Be ${brand}’s ambassador`, seeking: 'Looking for ambassadors', is: `${brand}’s ambassador`, tag: 'Ambassador', wants: `${brand} wants student ambassadors`, last: `${brand} ambassadors` };
    const at = `${role || PROGRAM_KINDS[kind].label} ${kind === 'crew' ? 'for' : 'at'} ${brand}`;
    return { title: at, seeking: PROGRAM_KINDS[kind].label, is: at, tag: kind === 'crew' ? 'Crew' : 'Intern', wants: `${PROGRAM_KINDS[kind].label}: ${at}`, last: at };
};
/* "Ambassador for Loop, Fizz · Design intern at Newbi" */
export const rolesLine = (brands = []) => {
    const names = brands.filter(b => kindOf(b) === 'ambassador').map(b => b.brand);
    return [names.length && `Ambassador for ${names.join(', ')}`, ...brands.filter(b => kindOf(b) !== 'ambassador').map(b => programWords(b).is)].filter(Boolean).join(' · ');
};
