import React, { useState } from 'react';
import CityInput from '../CityInput';
import { fieldCls } from '../uploads/UploadKit';
import SuggestInput from '../../ui/SuggestInput';
import { Button as AppButton } from '../../app';
import ProgramBody, { programFacts } from '../../../app/campus/ProgramBody';
import SheetHero, { Part } from '../../../app/campus/SheetHero';
import { BrandLogo } from '../../../app/campus/parts';
import { t } from '../../../i18n';
import { missingFromProgram, readProgram } from '../../../lib/campus';
import { DetailRows } from '../../../app/campus/DetailsForm';
import { FOLLOWERS, NEEDS, labelOf } from '../../../lib/campusProfile';
import { PROGRAM_KINDS, WORK_PLACES, kindOf, programWords } from '../../../lib/campusRoles';
import { campusApi } from '../../../lib/showsApi';
import { cn } from '../../../lib/utils';
import Builder, { Block, Start } from './builder/Builder';
import Phone from './builder/Phone';
import { Amount, Ask, Chips, Day, Extra, Grow, Lines, LogoPicker, addDays, addMonths } from './builder/controls';
import { PROGRAM_STARTS, ROLES } from './builder/starters';
import { programName, toast } from './kit';
import { keepTyping } from './keepTyping';

const EMPTY = { kind: 'ambassador', role: '', place: '', hours: '', followers: '', brand: '', logo: '', about: '', work: [], gets: '', ask: '', city: '', places: '', closes: '', starts: '', ends: '', needs: NEEDS };
const formOf = (p) => ({ ...EMPTY, ...Object.fromEntries(Object.keys(EMPTY).map(k => [k, p?.[k] || EMPTY[k]])), kind: kindOf(p) });
const BLOCK_OF = { 'the brand': 'role', 'the role': 'role', 'where they’ll work': 'role', 'its logo': 'role', 'what they get': 'gets', 'what they’ll do': 'work' };
// An internship or crew call isn't always for a brand.
const OTHER_WORDS = { 'the brand': 'who it’s with', 'what they get': 'the pay' };
const NO_LOGO = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="#d1d5db"/></svg>')}`;

const Box = ({ label, tall }) => <div><p className="px-1 text-[13px] font-bold text-gray-700 dark:text-zinc-300">{label}</p><div className={cn('mt-1.5 rounded-2xl border border-black/10 bg-white dark:border-white/10 dark:bg-white/[0.05]', tall ? 'h-24' : 'h-12')} /></div>;

const ProgramPhone = ({ form, part, onPart }) => {
    const f = readProgram(form);
    const p = {
        ...f, brand: f.brand || (f.kind === 'ambassador' ? 'Your brand' : '…'), logo: form.logo || NO_LOGO, gets: f.gets || (f.kind === 'ambassador' ? 'What they get' : 'What it pays'),
        work: f.work.length ? f.work : ['The first thing they’ll do'], left: f.places, mine: null, open: true,
    };
    const words = programWords(p);
    const parts = (root) => {
        const [gets, work, when, about] = root.querySelectorAll('section');
        return part === 'ask' ? [{ id: 'ask', el: root.firstElementChild }] : [{ id: 'role', el: root.firstElementChild }, { id: 'gets', el: gets }, { id: 'work', el: work }, { id: 'when', el: when }, { id: 'about', el: about }];
    };
    // What they fill in once they tap the button, while that's what is being edited.
    if (part === 'ask') {
        return (
            <Phone key="ask" part={part} onPart={onPart} parts={parts} footer={<AppButton size="lg" className="w-full">Send my application</AppButton>}>
                <div className="space-y-6 px-5 pb-6 pt-12">
                    {f.needs.length > 0 && <section><DetailRows title="A bit about you" ids={f.needs} /><p className="mt-3 text-[13px] text-gray-600 dark:text-zinc-400">In short steps, and only what their profile doesn’t have yet.</p></section>}
                    <Part title="Why you?"><Box label="" tall /></Part>
                    {f.ask && <Part title={f.ask}><Box label="" tall /></Part>}
                </div>
            </Phone>
        );
    }
    return (
        <Phone key="page" part={part} onPart={onPart} parts={parts} footer={<AppButton size="lg" className="w-full">I want this</AppButton>}>
            <SheetHero box="bg-[#6fdcff]" eyebrow={words.seeking} title={words.title} {...programFacts(t, p, Boolean(f.closes && f.places))} art={<BrandLogo src={p.logo} name="" className="h-24 w-24 rotate-6 rounded-[1.6rem] border-[4px] border-black shadow-[4px_4px_0_#000]" />} />
            <div className="space-y-7 px-5 pb-7 pt-12"><ProgramBody p={p} /></div>
        </Phone>
    );
};

/* Mounted while open. program: null for a new one. */
const ProgramEditor = ({ program, campus, onClose }) => {
    const [base, setBase] = useState(() => (program ? formOf(program) : null));
    const [form, setForm] = useState(base);
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');
    const { today, data } = campus;
    const begin = (f) => { const next = formOf(f); setBase(next); setForm(next); };

    if (!form) {
        return (
            <Start
                title="New programme" question="Who are you looking for?" options={PROGRAM_STARTS} onPick={o => begin(o.form)} onBack={onClose} pastTitle="Or run one again"
                past={data.programs.filter(p => p.status !== 'draft').map(p => ({ id: p.id, record: p, name: programName(p), detail: PROGRAM_KINDS[kindOf(p)].label, logo: p.logo }))}
                onCopy={p => begin({ ...p, closes: '', starts: '', ends: '' })}
            />
        );
    }

    const set = (key) => (v) => setForm(f => ({ ...f, [key]: v?.target ? v.target.value : v }));
    const live = program?.status === 'live';
    const ambassador = form.kind === 'ambassador';
    const missing = missingFromProgram(readProgram(form), today).map(text => ({ text: (!ambassador && OTHER_WORDS[text]) || text, block: BLOCK_OF[text] || 'when' }));
    // A brand that's had a programme before brings its logo along.
    const setBrand = (e) => { const brand = e.target.value; const had = data.programs.find(p => p.logo && p.brand.toLowerCase() === brand.trim().toLowerCase()); setForm(f => ({ ...f, brand, logo: f.logo || had?.logo || '' })); };
    const save = async (go) => {
        setBusy(go ? 'live' : 'draft'); setError('');
        const r = await campusApi('admin-program-save', { id: program?.id, program: form, live: go });
        setBusy('');
        if (!r.ok) { setError(r.error); return; }
        toast(!go ? 'Draft saved.' : live ? 'Saved.' : 'It’s live. Verified students can apply.');
        campus.apply();
        onClose();
    };
    const lengths = form.kind === 'crew' ? [['1 day', form.starts], ['2 days', addDays(form.starts, 1)], ['3 days', addDays(form.starts, 2)]] : [['1 month', addMonths(form.starts, 1)], ['2 months', addMonths(form.starts, 2)], ['3 months', addMonths(form.starts, 3)], ['6 months', addMonths(form.starts, 6)]];

    return (
        <Builder
            title={form.brand ? programName(form) : program ? 'Edit programme' : 'New programme'} live={live} missing={missing} busy={busy} error={error}
            onBack={async () => { if (await keepTyping(base, form)) onClose(); }}
            secondary={live ? null : { label: busy === 'draft' ? 'Saving…' : 'Save draft', disabled: !form.brand.trim(), onClick: () => save(false) }}
            onPublish={() => save(true)}
            preview={(part, onPart) => <ProgramPhone form={form} part={part} onPart={onPart} />}
        >
            <Block id="role" title={ambassador ? 'The brand' : 'The role'}>
                {!live && <Chips label="What it is" value={form.kind} onChange={set('kind')} options={Object.entries(PROGRAM_KINDS).map(([value, k]) => ({ value, label: k.label }))} />}
                {!ambassador && <Ask label="Role"><SuggestInput aria-label="Role" options={ROLES[form.kind]} className={fieldCls} value={form.role} onChange={set('role')} maxLength={60} placeholder={ROLES[form.kind][0]} /></Ask>}
                <Ask label={ambassador ? 'Brand' : 'Who it’s with'} hint={ambassador ? undefined : 'The brand, the show, or Newbi'}><SuggestInput aria-label={ambassador ? 'Brand' : 'Who it’s with'} options={data.programs.map(p => p.brand)} className={fieldCls} value={form.brand} onChange={setBrand} maxLength={60} /></Ask>
                <LogoPicker value={form.logo} onChange={set('logo')} />
                {!ambassador && <Ask label="Where they’ll work"><Chips label="Where they’ll work" value={form.place} onChange={set('place')} options={Object.entries(WORK_PLACES).map(([value, label]) => ({ value, label }))} /></Ask>}
                {!ambassador && <Extra label="Add hours" open={Boolean(form.hours)}><Ask label="Hours" optional><input aria-label="Hours" className={fieldCls} value={form.hours} onChange={set('hours')} maxLength={60} placeholder="10 hours a week" /></Ask></Extra>}
                <Extra label="Only one city" open={Boolean(form.city)}><Ask label="City" optional hint="Leave it empty for every city"><CityInput value={form.city} onChange={set('city')} className={fieldCls} /></Ask></Extra>
            </Block>
            <Block id="gets" title={ambassador ? 'What they get' : 'Pay'} hint={ambassador ? 'You pay or hand this over yourself' : 'The amount and how often. If it’s unpaid, say so'}>
                <Grow aria-label={ambassador ? 'What they get' : 'Pay'} value={form.gets} maxLength={160} onChange={e => set('gets')(e.target.value.replace(/\n/g, ' '))} placeholder={ambassador ? '₹2,000 a month and free products' : '₹8,000 a month'} />
            </Block>
            <Block id="work" title="What they’ll do" hint="Press Enter for the next one, or paste a list">
                <Lines value={form.work} onChange={set('work')} placeholders={['Run one tasting a month on your campus', 'Post once a week about it']} add="Add another" />
            </Block>
            <Block id="when" title="Places and dates">
                <Ask label="How many you need"><Amount label="How many you need" value={form.places} onChange={set('places')} choices={[1, 2, 5, 10, 20]} /></Ask>
                <Ask label="Apply by"><Day label="Apply by" value={form.closes} onChange={set('closes')} min={live ? undefined : today} choices={[['In a week', addDays(today, 7)], ['In 2 weeks', addDays(today, 14)], ['In a month', addMonths(today, 1)]]} /></Ask>
                <Ask label="First day"><Day label="First day" value={form.starts} onChange={set('starts')} choices={[['Day after applications close', addDays(form.closes, 1)], ['A week after', addDays(form.closes, 7)]]} /></Ask>
                <Ask label="Last day" hint="Everyone still in gets a certificate the next day"><Day label="Last day" value={form.ends} onChange={set('ends')} min={today} choices={lengths} /></Ask>
            </Block>
            <Block id="about" title={ambassador ? 'About the brand' : `About ${form.brand || 'who it’s with'}`} hint="Optional. Two or three lines is plenty">
                <Grow aria-label="About" value={form.about} maxLength={800} onChange={set('about')} />
            </Block>
            <Block id="ask" title="The application" hint="Students fill each detail in once, and it’s saved for next time">
                <Ask label="Details they must give" hint="Fewer is faster to apply. Clubs, past work and YouTube are optional for them"><Chips many label="Details they must give" value={form.needs} onChange={set('needs')} options={NEEDS.map(value => ({ value, label: labelOf(value) }))} /></Ask>
                <Ask label="Instagram followers you hope for" hint="Shown to students. Anyone can still apply"><Chips label="Instagram followers you hope for" value={form.followers} onChange={set('followers')} options={[{ value: '', label: 'Any number' }, ...FOLLOWERS.filter(x => x.from).map(x => ({ value: x.id, label: x.from }))]} /></Ask>
                <Extra label="Ask them a question" open={Boolean(form.ask)}><Ask label="Your question" optional><input aria-label="Your question" className={fieldCls} value={form.ask} onChange={set('ask')} maxLength={160} placeholder="What would you do first?" /></Ask></Extra>
            </Block>
        </Builder>
    );
};

export default ProgramEditor;
