import { Link } from 'react-router-dom';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import Target from 'lucide-react/dist/esm/icons/target';
import FileText from 'lucide-react/dist/esm/icons/file-text';
import Mic2 from 'lucide-react/dist/esm/icons/mic-2';
import Users from 'lucide-react/dist/esm/icons/users';
import IndianRupee from 'lucide-react/dist/esm/icons/indian-rupee';
import Ticket from 'lucide-react/dist/esm/icons/ticket';
import ClipboardList from 'lucide-react/dist/esm/icons/clipboard-list';
import ImageIcon from 'lucide-react/dist/esm/icons/image';
import Send from 'lucide-react/dist/esm/icons/send';
import Plus from 'lucide-react/dist/esm/icons/plus';
import Layers from 'lucide-react/dist/esm/icons/layers';
import AlertCircle from 'lucide-react/dist/esm/icons/alert-circle';
import { cn } from '../../../lib/utils';
import { useStore } from '../../../lib/store';
import { isTrip } from '../../../lib/ticketing';
import { useStoreSubscription } from '../../../hooks/useStoreSubscription';
import { PREDEFINED_CITIES, CREATOR_NICHES, nicheKey, isCampaignCityMatch, campaignCityList, normalizeCity } from '../../../lib/constants';
import { cleanByCity } from '../../../lib/campaignCity';
import { accent } from '../theme';
import { Button, EmptyState, Card } from '../ui';
import { Field, fieldCls, Toggle, Choice } from '../uploads/UploadKit';
import { BuilderCard, ImageSlot } from '../events/EditorParts';
import EditorFrame, { StepPanel, CardPreview, revealField } from '../EditorFrame';
import RichEditor from '../RichEditor';
import LivePreview from '../LivePreview';
import TaskCard from './TaskCard';
import { ConfirmSheet, Spinner } from './parts';
import OpenFormCard, { OPEN_FORM_FIELDS, openFormFromCampaign, openFormPayload, validateOpenForm } from './outreach/OpenFormCard';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../../../lib/firebase';
import { TASK_TYPES, blankTask, newTaskId, campaignStatus, stripHtml, formatDay, toDayInput, daysUntil, inr } from './campaignModel';
import ThemedSelect from '../ThemedSelect';
import { cleanPassTiers, cleanPassCategories } from './ticketModel';
import X from 'lucide-react/dist/esm/icons/x';
import { AmbientColorField } from '../forms/kit';
import { cleanAmbient } from '../../../lib/ambientColor';
import { cleanBriefFiles, cleanScripts } from '../../../lib/campaignBrief';
import BriefFilesEditor from './BriefFilesEditor';
import LineupEditor from '../events/LineupEditor';
import MediaEditor from '../events/MediaEditor';
import { artistRow, cleanLineup, lineupProblem } from '../../../lib/artists';
import { cleanMedia, mediaForm, mediaProblem } from '../../../lib/showcase';
import FormatFillSheet, { FormatFillBar } from '../forms/FormatFillSheet';
import { applyCampaignFormat, parseCampaignFormat, CAMPAIGN_FORMAT, CAMPAIGN_FORMAT_EXAMPLE, CAMPAIGN_FORMAT_PROMPT } from './campaignFormat';

/*
 * Create / edit a campaign. Sections follow the order an admin thinks in:
 * what it is, what creators must do, who can apply, what they get, when,
 * how it looks, and who can see it. Drawn in the shared editor layout
 * (EditorFrame); every step stays mounted, so uploads survive a switch.
 */

const STEPS = [
    { id: 'cm-basics', label: 'Basics', icon: Target, desc: 'What the campaign is and whose it is', errors: ['title'] },
    { id: 'cm-brief', label: 'Brief', icon: FileText, desc: 'What the brand wants and the vibe. Creators read this before applying.', errors: ['description'] },
    { id: 'cm-lineup', label: 'Artists', icon: Mic2, desc: 'Optional: who the campaign is about, with a photo, a short bio and their Spotify. Creators see them under the brief.', errors: ['lineup'] },
    { id: 'cm-deliverables', label: 'Deliverables', icon: Layers, desc: 'What each selected creator has to post or do, and by when', errors: [] },
    { id: 'cm-eligibility', label: 'Who can apply', icon: Users, desc: 'Applicants who meet these are marked as a match, and can be auto-selected', errors: [] },
    { id: 'cm-pay', label: 'Pay and spots', icon: IndianRupee, desc: 'What creators get, and how many you need', errors: ['reward', 'spotsLeft'] },
    { id: 'cm-tickets', label: 'Event and passes', icon: Ticket, desc: 'Optional: the event this campaign is for, and passes for selected creators. You send them from the campaign (Send tickets); they go out in the app, by email and on WhatsApp.', errors: [] },
    { id: 'cm-open', label: 'Open form', icon: ClipboardList, desc: 'A public link anyone can apply from, without the app', errors: null },
    { id: 'cm-look', label: 'Images and video', icon: ImageIcon, desc: 'How the campaign looks, and who made it', errors: ['media'] },
    { id: 'cm-visibility', label: 'Publish', icon: Send, desc: 'Who sees it and what happens when people apply', errors: ['applyFormUrl'] },
];
// Errors no other step claims come from the open form's own checks.
const CLAIMED = new Set(STEPS.flatMap(x => x.errors || []));

const toStr = (v) => (v === undefined || v === null || v === '' || Number.isNaN(Number(v)) ? '' : String(v));

/* A stored campaign's cities as a list (the older ones have one city as text). "Any" etc. = none. */
const campaignCities = (c) => {
    const list = Array.isArray(c?.targetCities) && c.targetCities.length ? c.targetCities : campaignCityList(c?.targetCity);
    return [...new Set(list.map(x => String(x).trim()).filter(x => x && !isCampaignCityMatch(x, '')))];
};

const blankForm = (uid) => ({
    title: '', brand: '', brandLogo: '', description: '', whatsappLink: '',
    briefFiles: [], scripts: [], scriptPick: false, lineup: [], media: mediaForm(),
    targetCity: 'Any', targetCities: [], showToAllCities: false, targetCollege: '', minInstagramFollowers: '', preferredNiches: [],
    reward: '', payoutPerCreator: '', totalSpots: '', spotsLeft: '',
    thumbnail: '', ambientColor: '', websiteApplyEnabled: true, autoShortlistEligible: false, isPinned: false,
    applyMethod: 'newbi', applyFormUrl: '', applyFormNeedsSignIn: false,
    eventId: '', ticketsPerCreator: '', passKind: 'qr', passTiers: [], passCategories: [],
    eventName: '', eventDate: '', eventEndDate: '', eventTime: '', venue: '', boxOfficeTime: '', entryVia: '',
    status: 'Open', tasks: [], createdBy: uid || '',
    ...OPEN_FORM_FIELDS,
});

/** A stored campaign → editable form values (strings for number inputs). */
const toForm = (c, { copy = false } = {}) => ({
    ...blankForm(c.createdBy),
    title: copy ? `Copy of ${c.title || 'campaign'}` : (c.title || ''),
    brand: c.brand || '',
    brandLogo: c.brandLogo || '',
    description: c.description || '',
    briefFiles: cleanBriefFiles(c.briefFiles),
    scripts: cleanScripts(c.scripts),
    scriptPick: Boolean(c.scriptPick),
    lineup: cleanLineup(c.lineup).map(artistRow),
    media: mediaForm(c.media),
    whatsappLink: c.whatsappLink || '',
    targetCity: c.targetCity || 'Any',
    targetCities: campaignCities(c),
    showToAllCities: Boolean(c.showToAllCities),
    targetCollege: c.targetCollege && c.targetCollege !== 'Any' ? c.targetCollege : '',
    minInstagramFollowers: Number(c.minInstagramFollowers) ? String(Number(c.minInstagramFollowers)) : '',
    preferredNiches: Array.isArray(c.preferredNiches) ? c.preferredNiches : [],
    reward: c.reward || '',
    payoutPerCreator: toStr(c.payoutPerCreator),
    totalSpots: toStr(c.totalSpots),
    spotsLeft: copy ? '' : toStr(c.spotsLeft),
    thumbnail: c.thumbnail || '',
    ambientColor: cleanAmbient(c.ambientColor),
    eventId: c.eventId || '',
    ticketsPerCreator: toStr(c.ticketsPerCreator),
    passKind: ['confirmation', 'guestlist'].includes(c.passKind) ? c.passKind : 'qr',
    passTiers: cleanPassTiers(c.passTiers).map(t => ({ name: t.name, minFollowers: toStr(t.minFollowers), qty: toStr(t.qty) })),
    passCategories: cleanPassCategories(c.passCategories),
    eventName: c.eventName || '',
    eventDate: toDayInput(c.eventDate) || '',
    eventEndDate: toDayInput(c.eventEndDate) || '',
    eventTime: c.eventTime || '',
    venue: c.venue || '',
    boxOfficeTime: c.boxOfficeTime || '',
    entryVia: ['guestlist', 'tickets'].includes(c.entryVia) ? c.entryVia : '',
    websiteApplyEnabled: c.websiteApplyEnabled !== false,
    applyMethod: ['newbi', 'form', 'both'].includes(c.applyMethod) ? c.applyMethod : 'newbi',
    applyFormUrl: c.applyFormUrl || '',
    applyFormNeedsSignIn: Boolean(c.applyFormNeedsSignIn),
    // Stored truthiness: an old campaign without the flag never auto-selected.
    autoShortlistEligible: Boolean(c.autoShortlistEligible),
    isPinned: copy ? false : Boolean(c.isPinned),
    status: copy ? 'Draft' : ({ open: 'Open', draft: 'Draft', live: 'Live' }[campaignStatus(c)] || c.status || 'Closed'),
    ...openFormFromCampaign(c, { copy }),
    tasks: (c.tasks || []).map((t, i) => ({
        ...t,
        // A copied campaign starts with its deliverables closed, like new ones.
        ...(copy ? { id: newTaskId(), submissions: {}, completedBy: [], verifiedBy: [], submissionsOpen: false, submissionsClosed: false, openCities: [] } : {}),
        title: t.title || '',
        taskType: t.taskType || 'custom',
        platform: t.platform || 'instagram',
        priority: t.priority || 'required',
        deadline: t.deadline || '',
        taskLinks: t.taskLinks || [],
        creativeAssets: t.creativeAssets || [],
        briefFiles: cleanBriefFiles(t.briefFiles),
        scripts: cleanScripts(t.scripts),
        scriptPick: Boolean(t.scriptPick),
        order: t.order ?? i,
    })),
});

const num = (v) => (v === '' || v === null || v === undefined ? null : Math.max(0, Number(v) || 0));

/** Form values → what gets saved. Only fields this editor owns. */
const toPayload = (f) => ({
    title: f.title.trim(),
    brand: f.brand.trim(),
    brandLogo: f.brandLogo.trim(),
    description: f.description || '',
    // Brief files creators open in the app (/c/:id/brief), and the scripts they pick from (lib/campaignBrief.js).
    briefFiles: cleanBriefFiles(f.briefFiles),
    scripts: cleanScripts(f.scripts),
    scriptPick: Boolean(f.scriptPick && cleanScripts(f.scripts).length),
    // The artists creators are posting about (lib/artists.js); the same list a ticket sale has.
    lineup: cleanLineup(f.lineup),
    // Teaser videos, the master image, photos and credits (lib/showcase.js).
    media: cleanMedia(f.media),
    whatsappLink: f.whatsappLink.trim(),
    // One or more cities (targetCities), with targetCity the same list as text ("Mumbai, Pune"),
    // which every city check reads (isCampaignCityMatch splits it). Empty = anywhere.
    targetCities: f.targetCities,
    targetCity: f.targetCities.join(', ') || 'Any',
    // A one-city campaign listed for creators everywhere too (they can open it; applying still needs the city).
    showToAllCities: Boolean(f.showToAllCities && f.targetCities.length),
    targetCollege: f.targetCollege.trim() || 'Any',
    minInstagramFollowers: num(f.minInstagramFollowers) || 0,
    preferredNiches: f.preferredNiches,
    reward: f.reward.trim(),
    payoutPerCreator: num(f.payoutPerCreator),
    totalSpots: num(f.totalSpots),
    spotsLeft: num(f.spotsLeft),
    thumbnail: f.thumbnail.trim(),
    ambientColor: cleanAmbient(f.ambientColor),
    // Event passes for selected creators: a linked event (optional; without one the pass uses the
    // name, date and venue below), QR pass, confirmation or guestlist place (no QR for those two), and how many each.
    eventId: f.eventId || null,
    ticketsPerCreator: num(f.ticketsPerCreator) || 1,
    // Passes go out only when an admin sends them (Send tickets); this clears the old auto-send setting.
    ticketAutoIssue: null,
    passKind: ['confirmation', 'guestlist'].includes(f.passKind) ? f.passKind : 'qr',
    // Ticket categories by Instagram followers (VIP 50K+, …); applied when passes are sent.
    passTiers: cleanPassTiers(f.passTiers),
    // Categories creators can be sent: the linked event's ticked ones and any typed in here. One is picked per creator when sending.
    passCategories: cleanPassCategories(f.passCategories),
    // On the pass, email and WhatsApp. With a linked event, anything filled in here overrides it.
    eventName: f.eventName.trim(),
    eventDate: f.eventDate || '',
    // The last day of a show over several days: passes without a day in their category are then good every day.
    eventEndDate: f.eventEndDate && (!f.eventDate || f.eventEndDate > f.eventDate) ? f.eventEndDate : '',
    eventTime: f.eventTime.trim(),
    venue: f.venue.trim(),
    boxOfficeTime: f.boxOfficeTime.trim(),
    entryVia: f.entryVia || null,
    websiteApplyEnabled: f.websiteApplyEnabled,
    // How creators apply: one tap with their Newbi ID, a Google Form, or either.
    applyMethod: f.applyFormUrl.trim() ? f.applyMethod : 'newbi',
    applyFormUrl: f.applyFormUrl.trim(),
    applyFormNeedsSignIn: Boolean(f.applyFormUrl.trim() && f.applyFormNeedsSignIn),
    // Off unless switched on: eligible applicants go straight onto the shortlist (checked by the server).
    autoShortlistEligible: Boolean(f.websiteApplyEnabled && f.autoShortlistEligible),
    isPinned: f.isPinned,
    status: f.status,
    // The open application form (outreach): public fields only; the group link and template are private.
    ...openFormPayload(f),
    tasks: f.tasks.map((t, i) => ({
        ...t,
        title: (t.title || '').trim() || `Deliverable ${i + 1}`,
        order: i,
        taskLinks: (t.taskLinks || []).filter(l => String(l.url || '').trim()),
        // The deliverable's own brief files and scripts (lib/campaignBrief.js).
        briefFiles: cleanBriefFiles(t.briefFiles),
        scripts: cleanScripts(t.scripts),
        scriptPick: Boolean(t.scriptPick && cleanScripts(t.scripts).length),
        // What differs by city (lib/campaignCity.js); only with two or more cities.
        byCity: f.targetCities.length > 1 ? cleanByCity(t.byCity, f.targetCities) : {},
    })),
});

const firstImageFrom = (e) => {
    const items = (e.clipboardData || e.originalEvent?.clipboardData)?.items;
    if (!items) return null;
    for (const item of items) {
        if (item.kind === 'file' && item.type.startsWith('image/')) return item.getAsFile();
    }
    return null;
};

// A campaign started from an event begins with its name, picture and link to it.
const formForEvent = (uid, eventId) => {
    const form = blankForm(uid);
    if (!eventId) return form;
    const e = (useStore.getState().upcomingEvents || []).find(x => x.id === eventId);
    return { ...form, eventId, title: e?.title || '', thumbnail: e?.image || e?.hubImage || '' };
};

const CampaignEditor = ({ campaign, source, startEventId, isEdit, loaded, creators, onSave, onCancel, onCopyTaskLink }) => {
    useStoreSubscription(['upcomingEvents']);
    const user = useStore(s => s.user);
    const addToast = useStore(s => s.addToast);
    const upcomingEvents = useStore(s => s.upcomingEvents);
    const [form, setForm] = useState(() => formForEvent(user?.uid, startEventId));
    const [readyFor, setReadyFor] = useState(isEdit ? null : 'new');
    const baseline = useRef(JSON.stringify(form));
    const [openTask, setOpenTask] = useState(null);
    const [errors, setErrors] = useState({});
    const [saving, setSaving] = useState(false);
    const [uploading, setUploading] = useState({});
    const [step, setStep] = useState('cm-basics');
    const [previewOpen, setPreviewOpen] = useState(false);
    const scrollRef = useRef(null);
    const goStep = (id) => { setStep(id); scrollRef.current?.scrollTo({ top: 0 }); };
    const [announce, setAnnounce] = useState(true);
    const [removeTask, setRemoveTask] = useState(null);
    const [leaving, setLeaving] = useState(false);
    const [newCity, setNewCity] = useState('');
    const [formatOpen, setFormatOpen] = useState(false);
    // Upcoming events to link (plus the one already linked, even if it has passed).
    const eventOptions = useMemo(() => {
        const today = new Date(); today.setHours(0, 0, 0, 0);
        return (upcomingEvents || [])
            .filter(e => e.id === form.eventId || (!isTrip(e) && (!e.date || new Date(e.date) >= today)))
            .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')))
            .map(e => ({ id: e.id, label: [e.title || 'Untitled event', e.date ? formatDay(e.date) : null].filter(Boolean).join(' · ') }));
    }, [upcomingEvents, form.eventId]);

    // The linked event's own ticket categories (GA, Fan Pit, VIP…), to pick from below.
    const eventCategories = useMemo(() => {
        const ev = (upcomingEvents || []).find(e => e.id === form.eventId);
        return cleanPassCategories((ev?.ticketCategories || []).map(c => c?.name));
    }, [upcomingEvents, form.eventId]);

    // A pass name of the team's own (Creator Pass, Media…), next to the event's categories.
    const [ownCategory, setOwnCategory] = useState('');
    const addOwnCategory = () => {
        const name = ownCategory.trim().slice(0, 60);
        if (!name) return;
        const match = [...eventCategories, ...form.passCategories].find(n => n.toLowerCase() === name.toLowerCase()) || name;
        if (!form.passCategories.includes(match)) set({ passCategories: [...form.passCategories, match].slice(0, 20) });
        setOwnCategory('');
    };

    // Load the campaign once per id (and a duplicate source once). Later
    // listener updates (a creator submitting) must not wipe the admin's edits.
    useEffect(() => {
        if (isEdit) {
            if (!campaign || readyFor === campaign.id) return;
            const next = toForm(campaign);
            setForm(next);
            baseline.current = JSON.stringify(next);
            setReadyFor(campaign.id);
            setAnnounce(!campaign.announcedAt);
        } else if (source && readyFor !== `copy:${source.id}`) {
            const next = { ...toForm(source, { copy: true }), createdBy: user?.uid || '' };
            setForm(next);
            baseline.current = JSON.stringify(blankForm(user?.uid));
            setReadyFor(`copy:${source.id}`);
        }
    }, [isEdit, campaign, source, readyFor, user?.uid]);

    const dirty = JSON.stringify(form) !== baseline.current;

    // Warn before closing the tab with unsaved changes.
    useEffect(() => {
        if (!dirty || saving) return undefined;
        const onBefore = (e) => { e.preventDefault(); e.returnValue = ''; };
        window.addEventListener('beforeunload', onBefore);
        return () => window.removeEventListener('beforeunload', onBefore);
    }, [dirty, saving]);

    const set = (patch) => setForm(prev => ({ ...prev, ...patch }));
    // The brief files editor sends a patch, or a function of the latest form (uploads finish one by one).
    const setBrief = (patch) => setForm(prev => ({ ...prev, ...(typeof patch === 'function' ? patch(prev) : patch) }));
    // The same for one deliverable's brief, found by id (it may move while a file uploads).
    const setTaskBrief = (taskId, patch) => setForm(prev => ({
        ...prev,
        tasks: prev.tasks.map((t) => {
            if (String(t.id) !== String(taskId)) return t;
            const current = { briefFiles: t.briefFiles || [], scripts: t.scripts || [], scriptPick: Boolean(t.scriptPick) };
            return { ...t, ...(typeof patch === 'function' ? patch(current) : patch) };
        }),
    }));
    const setTask = (index, patch) => setForm(prev => ({ ...prev, tasks: prev.tasks.map((t, i) => (i === index ? { ...t, ...patch } : t)) }));

    const upload = async (key, file, apply) => {
        if (!file) return;
        if (!file.type?.startsWith('image/')) { addToast('Choose an image file, like a JPG or PNG.', 'warning'); return; }
        setUploading(u => ({ ...u, [key]: true }));
        try {
            const url = await useStore.getState().uploadFile(file);
            if (!url) throw new Error('No URL');
            apply(url);
        } catch {
            addToast('Check your connection and try again.', 'error', {
                title: 'Image not uploaded',
                action: { label: 'Try again', onClick: () => upload(key, file, apply) },
            });
        } finally {
            setUploading(u => ({ ...u, [key]: false }));
        }
    };

    const addTask = (kind) => {
        const t = blankTask(kind, form.tasks);
        setForm(prev => ({ ...prev, tasks: [...prev.tasks, t] }));
        setOpenTask(t.id);
    };
    const moveTask = (index, dir) => setForm(prev => {
        const tasks = [...prev.tasks];
        const j = index + dir;
        if (j < 0 || j >= tasks.length) return prev;
        [tasks[index], tasks[j]] = [tasks[j], tasks[index]];
        return { ...prev, tasks };
    });
    const duplicateTask = (index) => {
        const src = form.tasks[index];
        if (!src) return;
        const copy = { ...src, id: newTaskId(), title: `${src.title || 'Deliverable'} (copy)`, submissions: {}, completedBy: [], verifiedBy: [] };
        setForm(prev => {
            const tasks = [...prev.tasks];
            tasks.splice(index + 1, 0, copy);
            return { ...prev, tasks };
        });
        setOpenTask(copy.id);
    };
    const submissionsCount = (t) => Object.values(campaign?.tasks?.find(x => String(x.id) === String(t.id))?.submissions || {}).filter(s => s?.status).length;
    const askRemoveTask = (index) => {
        const t = form.tasks[index];
        if (submissionsCount(t) > 0 || stripHtml(t.description) || t.googleFormLink || t.ticketLink) setRemoveTask(index);
        else setForm(prev => ({ ...prev, tasks: prev.tasks.filter((_, i) => i !== index) }));
    };

    const validate = () => {
        const e = {};
        if (!form.title.trim()) e.title = 'Give the campaign a title.';
        if (!stripHtml(form.description) && !/<img/i.test(form.description) && !form.briefFiles.length) e.description = 'Write a short brief or upload the brief file, so creators know what this is.';
        const artistIssue = lineupProblem(form.lineup);
        if (artistIssue) e.lineup = artistIssue;
        const mediaIssue = mediaProblem(form.media);
        if (mediaIssue) e.media = mediaIssue;
        if (!form.reward.trim()) e.reward = 'Say what creators get (money, products, entry…).';
        const total = num(form.totalSpots);
        const left = num(form.spotsLeft);
        if (total !== null && left !== null && left > total) e.spotsLeft = "Spots left can't be more than total spots.";
        if (form.applyMethod !== 'newbi') {
            if (!form.applyFormUrl.trim()) e.applyFormUrl = 'Paste the Google Form link.';
            else if (!/^https:\/\/(docs\.google\.com\/forms\/|forms\.gle\/)/i.test(form.applyFormUrl.trim())) e.applyFormUrl = 'Use a Google Form link (docs.google.com/forms/… or forms.gle/…).';
        }
        Object.assign(e, validateOpenForm(form, { targetCity: form.targetCity }));
        return e;
    };

    const originalStatus = isEdit && campaign ? campaignStatus(campaign) : null;
    const goingLive = form.status === 'Open' && originalStatus !== 'open';

    const save = async (statusOverride) => {
        if (saving) return;
        if (isEdit && readyFor !== campaign?.id) return;
        const next = statusOverride ? { ...form, status: statusOverride } : form;
        const e = validate();
        // A draft can be saved half-finished; only a title is needed.
        const blocking = next.status === 'Draft' ? (e.title ? { title: e.title } : {}) : e;
        setErrors(blocking);
        if (Object.keys(blocking).length) {
            const firstKey = Object.keys(blocking)[0];
            revealField(`cm-field-${firstKey}`, setStep);
            addToast('Fix the highlighted fields, then save again.', 'warning', { title: 'Campaign not saved yet' });
            return;
        }
        setSaving(true);
        try {
            // Two campaigns can't share an open-form link.
            const slug = String(next.slug || '').trim().toLowerCase();
            if (slug && db) {
                const taken = await getDocs(query(collection(db, 'campaigns'), where('slug', '==', slug)));
                if (taken.docs.some(d => d.id !== campaign?.id)) {
                    setErrors({ slug: 'Another campaign already uses this link name.' });
                    revealField('cm-field-slug', setStep);
                    addToast('Another campaign already uses this link name. Pick a different one.', 'warning', { title: 'Link name taken' });
                    return;
                }
            }
            const payload = toPayload(next);
            if (!isEdit) payload.createdBy = next.createdBy || user?.uid || '';
            const willGoLive = payload.status === 'Open' && originalStatus !== 'open';
            await onSave(payload, { notify: willGoLive ? announce : undefined });
            baseline.current = JSON.stringify(next);
        } catch (err) {
            console.error('Failed to save campaign:', err);
            if (err?.message?.includes('no longer exists')) addToast('Someone deleted this campaign, so your changes can’t be saved.', 'error', { title: 'Campaign not saved' });
            else addToast('Check your connection and try again.', 'error', {
                title: 'Campaign not saved',
                action: { label: 'Try again', onClick: () => save(statusOverride) },
            });
        } finally {
            setSaving(false);
        }
    };

    const cancel = () => {
        if (dirty && !saving) setLeaving(true);
        else onCancel();
    };

    const appliedSoFar = useMemo(() => (isEdit && campaign ? (creators || []).filter(c => (c.joinedCampaigns || []).includes(campaign.id)).length : 0), [isEdit, campaign, creators]);
    const previewData = useMemo(() => ({ ...toPayload(form), id: 'preview' }), [form]);
    const nicheSet = new Set(form.preferredNiches.map(nicheKey));

    if (isEdit && !campaign) {
        return (
            <Card className="rounded-2xl">
                {loaded ? (
                    <EmptyState icon={AlertCircle} tone="rose" title="Campaign not found" description="It may have been deleted, or the link is wrong." action={<Button onClick={onCancel}>Back to campaigns</Button>} />
                ) : (
                    <div className="flex justify-center py-16 text-gray-400"><Spinner className="h-6 w-6" /></div>
                )}
            </Card>
        );
    }

    const editReady = !isEdit || readyFor === campaign?.id;
    const primaryLabel = saving ? 'Saving…' : isEdit ? 'Save changes' : form.status === 'Open' ? 'Publish campaign' : form.status === 'Draft' ? 'Save draft' : 'Create campaign';
    const err = (key) => errors[key] && <p className="mt-1 text-[12px] font-semibold text-rose-600 dark:text-rose-300">{errors[key]}</p>;
    // Cities: none = anywhere in India; pick one or more (a city outside the list can be typed in).
    const setCities = (list) => set({ targetCities: list, targetCity: list.join(', ') || 'Any' });
    const toggleCity = (city) => setCities(form.targetCities.includes(city) ? form.targetCities.filter(c => c !== city) : [...form.targetCities, city]);
    const addTypedCity = () => {
        const city = newCity.trim().replace(/,/g, ' ').replace(/\s+/g, ' ');
        setNewCity('');
        if (!city || isCampaignCityMatch(city, '')) return;
        if (form.targetCities.some(c => normalizeCity(c) === normalizeCity(city))) return;
        setCities([...form.targetCities, city]);
    };
    const pickableCities = PREDEFINED_CITIES.filter(c => !isCampaignCityMatch(c, ''));
    const typedCities = form.targetCities.filter(c => !pickableCities.includes(c));

    const busyUploading = Object.values(uploading).some(Boolean);
    const steps = STEPS.map(({ errors: keys, ...x }) => ({
        ...x,
        count: x.id === 'cm-deliverables' ? form.tasks.length : undefined,
        alert: keys ? keys.some(k => errors[k]) : Object.keys(errors).some(k => !CLAIMED.has(k)),
    }));
    // What the main button does, said on every step: the switch for telling creators is on the last one.
    const saveSummary = goingLive
        ? (announce ? 'Goes live and tells matching creators' : 'Goes live without telling creators')
        : ({ Draft: 'Saved as a draft, hidden from creators', Open: 'Stays open for creators', Live: 'Event is on, applications closed' }[form.status] || 'Closed to new applicants');

    return (
        <>
            <EditorFrame
                overlay
                title={isEdit ? (form.title || 'Edit campaign') : source ? 'Duplicate campaign' : 'New campaign'}
                status={dirty ? <span className="text-amber-600 dark:text-amber-300">Unsaved changes</span> : isEdit ? 'All changes saved' : 'Nothing saved yet'}
                onBack={cancel}
                backLabel="Back to campaigns"
                primary={{ label: primaryLabel, shortLabel: saving ? 'Saving…' : isEdit ? 'Save' : form.status === 'Open' ? 'Publish' : 'Save', onClick: () => save(), disabled: saving || !editReady || busyUploading, busy: saving }}
                footerActions={!isEdit && form.status !== 'Draft' ? <Button variant="ghost" onClick={() => save('Draft')} disabled={saving || busyUploading}><span className="sm:hidden">Draft</span><span className="hidden sm:inline">Save as draft</span></Button> : null}
                steps={steps}
                step={step}
                onStep={goStep}
                contentRef={scrollRef}
                summary={{ label: busyUploading ? 'Uploading…' : 'When you save', value: saveSummary, text: true }}
                preview={(
                    <CardPreview caption="Live preview · how creators see the card">
                        <LivePreview type="campaign" data={previewData} hideDecorations />
                        <div className="rounded-2xl border border-black/[0.06] p-4 text-[13px] dark:border-white/[0.08]">
                            <p className="font-bold">Checklist</p>
                            <ul className="mt-2 space-y-1.5 text-gray-600 dark:text-zinc-300">
                                {[
                                    [Boolean(form.title.trim()), 'Title'],
                                    [Boolean(stripHtml(form.description) || form.briefFiles.length), 'Brief'],
                                    [form.tasks.length > 0, 'At least one deliverable'],
                                    [Boolean(form.reward.trim()), 'Reward'],
                                    [Boolean(form.thumbnail), 'Campaign image'],
                                ].map(([ok, label]) => (
                                    <li key={label} className="flex items-center gap-2">
                                        <span className={cn('h-2 w-2 rounded-full', ok ? accent('green').dot : 'bg-black/15 dark:bg-white/20')} />
                                        <span className={ok ? '' : 'text-gray-400'}>{label}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    </CardPreview>
                )}
                previewOpen={previewOpen}
                onPreviewOpen={setPreviewOpen}
            >
                <form id="campaign-editor" onSubmit={(e) => { e.preventDefault(); save(); }} noValidate className="space-y-5">
                    {editReady && <FormatFillBar text="Have the brief in a message, a PDF or notes? Paste it once and fill the whole campaign." onClick={() => setFormatOpen(true)} />}
                    <StepPanel id="cm-basics" step={step}>
                    <BuilderCard>
                        <div className="space-y-4">
                            <Field label="Campaign title">
                                <input id="cm-field-title" className={cn(fieldCls, errors.title && 'border-rose-500/60')} value={form.title} onChange={(e) => set({ title: e.target.value })} placeholder="e.g. Red Bull campus takeover" />
                                {err('title')}
                            </Field>
                            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_200px]">
                                <Field label="Brand" optional>
                                    <input className={fieldCls} value={form.brand} onChange={(e) => set({ brand: e.target.value })} placeholder="e.g. Red Bull" />
                                </Field>
                                <ImageSlot
                                    label={uploading.brandLogo ? 'Brand logo · uploading…' : 'Brand logo'}
                                    aspect="aspect-[3/1] sm:aspect-[2/1]"
                                    contain
                                    previewUrl={form.brandLogo}
                                    url={form.brandLogo}
                                    onFile={(f) => upload('brandLogo', f, (url) => set({ brandLogo: url }))}
                                    onUrl={(v) => set({ brandLogo: v })}
                                    onClear={() => set({ brandLogo: '' })}
                                    onPaste={(e) => { const f = firstImageFrom(e); if (f) { e.preventDefault(); upload('brandLogo', f, (url) => set({ brandLogo: url })); } }}
                                />
                            </div>
                            <div>
                                <span className="mb-1 block text-[12px] font-bold text-gray-500">Status</span>
                                <Choice
                                    value={['Open', 'Draft', 'Live'].includes(form.status) ? form.status : 'Closed'}
                                    onChange={(v) => set({ status: v })}
                                    options={[
                                        { value: 'Open', label: 'Open', hint: 'Live, creators can apply' },
                                        { value: 'Draft', label: 'Draft', hint: 'Hidden from creators' },
                                        { value: 'Closed', label: 'Closed', hint: 'Visible, no new applicants' },
                                        { value: 'Live', label: 'Live', hint: 'Event is on, applications closed' },
                                    ]}
                                />
                            </div>
                        </div>
                    </BuilderCard>
                    </StepPanel>

                    <StepPanel id="cm-brief" step={step}>
                    <BuilderCard>
                        <div className="space-y-4">
                            <div id="cm-field-description">
                                <RichEditor value={form.description} onChange={(v) => set({ description: v })} placeholder="The brand, the goal, the tone, do's and don'ts…" minHeight={180} label="Campaign brief" stripStyles />
                                {err('description')}
                            </div>
                            <BriefFilesEditor
                                files={form.briefFiles}
                                scripts={form.scripts}
                                scriptPick={form.scriptPick}
                                onChange={setBrief}
                                onUploadingChange={(busy) => setUploading(u => ({ ...u, briefFiles: busy }))}
                            />
                            <Field label="WhatsApp group for shortlisted creators" optional hint="Sent in the shortlist welcome (email and WhatsApp), and shown as a button in the campaign.">
                                <input className={fieldCls} value={form.whatsappLink} onChange={(e) => set({ whatsappLink: e.target.value })} placeholder="https://chat.whatsapp.com/…" inputMode="url" autoCapitalize="off" />
                            </Field>
                        </div>
                    </BuilderCard>
                    </StepPanel>

                    <StepPanel id="cm-lineup" step={step}>
                    <BuilderCard>
                        <div id="cm-field-lineup">
                            <LineupEditor
                                rows={form.lineup}
                                onChange={(fn) => setForm(prev => ({ ...prev, lineup: fn(prev.lineup) }))}
                                onBusyChange={(busy) => setUploading(u => ({ ...u, lineup: busy }))}
                            />
                            {err('lineup')}
                        </div>
                    </BuilderCard>
                    </StepPanel>

                    <StepPanel id="cm-deliverables" step={step}>
                    <BuilderCard>
                        <div className="space-y-3">
                            {form.tasks.length === 0 && (
                                <div className="rounded-xl border border-dashed border-black/10 px-4 py-6 text-center dark:border-white/10">
                                    <Layers size={20} className="mx-auto text-gray-400" />
                                    <p className="mt-2 text-[14px] font-bold">No deliverables yet</p>
                                    <p className="text-[12px] text-gray-500">Add a story, reel or post below. Selected creators see them as tasks.</p>
                                </div>
                            )}
                            {form.tasks.map((t, i) => (
                                <TaskCard
                                    key={t.id || i}
                                    task={t}
                                    index={i}
                                    total={form.tasks.length}
                                    open={openTask === t.id}
                                    onToggle={() => setOpenTask(o => (o === t.id ? null : t.id))}
                                    submissionsCount={submissionsCount(t)}
                                    onChange={setTask}
                                    cities={form.targetCities}
                                    onMove={moveTask}
                                    onDuplicate={duplicateTask}
                                    onRemove={askRemoveTask}
                                    onShare={isEdit && campaign?.tasks?.some(x => String(x.id) === String(t.id)) ? (taskId) => onCopyTaskLink(taskId) : null}
                                    uploading={Boolean(uploading[`task-${t.id}`])}
                                    onBriefChange={(patch) => setTaskBrief(t.id, patch)}
                                    onBriefUploading={(busy) => setUploading(u => ({ ...u, [`taskbrief-${t.id}`]: busy }))}
                                    onUploadAsset={(index, file) => upload(`task-${t.id}`, file, (url) => setForm(prev => ({
                                        ...prev,
                                        tasks: prev.tasks.map((x, j) => (j === index ? { ...x, creativeAssets: [...(x.creativeAssets || []), url] } : x)),
                                    })))}
                                />
                            ))}
                            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                                {TASK_TYPES.map(tt => (
                                    <button
                                        key={tt.value}
                                        type="button"
                                        onClick={() => addTask(tt.value)}
                                        className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-black/10 text-[13px] font-semibold transition-colors hover:border-pink-500/40 hover:bg-pink-500/[0.05] dark:border-white/10 dark:hover:border-neon-pink/40"
                                    >
                                        <Plus size={14} className="text-pink-500 dark:text-neon-pink" /> {tt.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </BuilderCard>

                    <BuilderCard id="cm-dates" title="Deadlines" hint="When each deliverable is due. Creators see these on their tasks.">
                        {form.tasks.length === 0 ? (
                            <p className="text-[13px] text-gray-500">Add deliverables first, then set their due dates here.</p>
                        ) : (
                            <ul className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                                {form.tasks.map((t, i) => {
                                    const d = daysUntil(t.deadline);
                                    return (
                                        <li key={t.id || i} className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:gap-4">
                                            <div className="min-w-0 flex-1">
                                                <p className="truncate text-[14px] font-semibold">{t.title || `Deliverable ${i + 1}`}</p>
                                                <p className={cn('text-[12px]', d !== null && d < 0 ? 'font-semibold text-rose-600 dark:text-rose-300' : 'text-gray-500')}>
                                                    {d === null ? 'No deadline' : d < 0 ? `Was due ${formatDay(t.deadline)}` : d === 0 ? 'Due today' : `Due ${formatDay(t.deadline)} · in ${d} day${d === 1 ? '' : 's'}`}
                                                </p>
                                            </div>
                                            <div className="flex items-center gap-2 sm:w-[220px]">
                                                <input className={cn(fieldCls, 'h-11')} type="date" value={toDayInput(t.deadline)} onChange={(e) => setTask(i, { deadline: e.target.value })} aria-label={`Deadline for ${t.title || `deliverable ${i + 1}`}`} />
                                                {t.deadline && <Button variant="ghost" onClick={() => setTask(i, { deadline: '' })} className="h-11 px-3">Clear</Button>}
                                            </div>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </BuilderCard>
                    </StepPanel>

                    <StepPanel id="cm-eligibility" step={step}>
                    <BuilderCard>
                        <div className="space-y-4">
                            <div>
                                <span className="mb-1 block text-[12px] font-bold text-gray-500">Cities</span>
                                <p className="mb-2 text-[12px] text-gray-500">{form.targetCities.length ? `Creators in ${form.targetCities.join(', ')} can apply.` : 'Creators anywhere in India can apply. Pick one or more cities to limit it.'}</p>
                                <div className="flex flex-wrap gap-1.5">
                                    {[{ id: '', label: 'Anywhere in India' }, ...pickableCities.map(c => ({ id: c, label: c })), ...typedCities.map(c => ({ id: c, label: c }))].map(({ id, label }) => {
                                        const on = id ? form.targetCities.includes(id) : !form.targetCities.length;
                                        return (
                                            <button
                                                key={id || 'anywhere'}
                                                type="button"
                                                aria-pressed={on}
                                                onClick={() => (id ? toggleCity(id) : setCities([]))}
                                                className={cn('h-9 rounded-full border px-3 text-[13px] font-semibold transition-colors',
                                                    on ? cn(accent('pink').solid, 'border-transparent') : 'border-black/10 text-gray-600 hover:border-black/25 dark:border-white/10 dark:text-zinc-300 dark:hover:border-white/25')}
                                            >
                                                {label}
                                            </button>
                                        );
                                    })}
                                </div>
                                <div className="mt-2 flex gap-2">
                                    <input
                                        className={cn(fieldCls, 'h-10 text-[14px]')}
                                        value={newCity}
                                        onChange={(e) => setNewCity(e.target.value)}
                                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTypedCity(); } }}
                                        placeholder="Another city, e.g. Nagpur"
                                        aria-label="Add another city"
                                    />
                                    <Button variant="secondary" onClick={addTypedCity} disabled={!newCity.trim()} className="h-10 shrink-0">Add</Button>
                                </div>
                            </div>
                            {form.targetCities.length > 0 && (
                                <Toggle
                                    label="Show to creators in every city"
                                    hint={`Creators only see campaigns for their own city and for anywhere. Turn on to list this one for everyone too. Only creators in ${form.targetCities.join(', ')} can apply.`}
                                    checked={form.showToAllCities}
                                    onChange={(v) => set({ showToAllCities: v })}
                                />
                            )}
                            <Field label="Minimum Instagram followers" optional>
                                <input className={fieldCls} type="number" min="0" inputMode="numeric" value={form.minInstagramFollowers} onChange={(e) => set({ minInstagramFollowers: e.target.value })} placeholder="0 = anyone" />
                            </Field>
                            <Field label="College or university" optional hint="For campus campaigns. Leave empty for everyone.">
                                <input className={fieldCls} value={form.targetCollege} onChange={(e) => set({ targetCollege: e.target.value })} placeholder="e.g. Delhi University" />
                            </Field>
                            <div>
                                <span className="mb-1 block text-[12px] font-bold text-gray-500">Preferred niches <span className="font-medium">(optional)</span></span>
                                <p className="mb-2 text-[12px] text-gray-500">Creators in these niches get a “niche match” tag in the applicant list. Anyone can still apply.</p>
                                <div className="flex flex-wrap gap-1.5">
                                    {CREATOR_NICHES.filter(n => n !== 'Others').map(n => {
                                        const on = nicheSet.has(nicheKey(n));
                                        return (
                                            <button
                                                key={n}
                                                type="button"
                                                aria-pressed={on}
                                                onClick={() => set({ preferredNiches: on ? form.preferredNiches.filter(x => nicheKey(x) !== nicheKey(n)) : [...form.preferredNiches, n] })}
                                                className={cn('h-9 rounded-full border px-3 text-[13px] font-semibold transition-colors',
                                                    on ? cn(accent('pink').solid, 'border-transparent') : 'border-black/10 text-gray-600 hover:border-black/25 dark:border-white/10 dark:text-zinc-300 dark:hover:border-white/25')}
                                            >
                                                {n}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>
                    </BuilderCard>
                    </StepPanel>

                    <StepPanel id="cm-pay" step={step}>
                    <BuilderCard>
                        <div className="space-y-4">
                            <Field label="Reward shown to creators">
                                <input id="cm-field-reward" className={cn(fieldCls, errors.reward && 'border-rose-500/60')} value={form.reward} onChange={(e) => set({ reward: e.target.value })} placeholder="e.g. ₹5,000 + product hamper" />
                                {err('reward')}
                            </Field>
                            <Field label="Payout per creator (₹)" optional hint="For your records: fills in when you mark someone paid and adds up campaign spend. Not shown to creators.">
                                <input className={fieldCls} type="number" min="0" inputMode="numeric" value={form.payoutPerCreator} onChange={(e) => set({ payoutPerCreator: e.target.value })} placeholder="e.g. 5000" />
                            </Field>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <Field label="Total spots" optional hint="Leave empty for no limit.">
                                    <input className={fieldCls} type="number" min="0" inputMode="numeric" value={form.totalSpots} onChange={(e) => set({ totalSpots: e.target.value })} placeholder="e.g. 50" />
                                </Field>
                                <Field label="Spots left" optional hint={form.totalSpots ? `Empty counts down as creators apply${isEdit ? ` (${appliedSoFar} applied, so ${Math.max(0, Number(form.totalSpots) - appliedSoFar)} left)` : ''}.` : 'Set total spots first, or type a fixed number.'}>
                                    <input id="cm-field-spotsLeft" className={cn(fieldCls, errors.spotsLeft && 'border-rose-500/60')} type="number" min="0" inputMode="numeric" value={form.spotsLeft} onChange={(e) => set({ spotsLeft: e.target.value })} placeholder="Automatic" />
                                    {err('spotsLeft')}
                                </Field>
                            </div>
                            {num(form.payoutPerCreator) > 0 && num(form.totalSpots) > 0 && (
                                <p className={cn('rounded-xl px-3.5 py-2.5 text-[13px] font-semibold', accent('teal').soft, accent('teal').text)}>
                                    Up to {inr(num(form.payoutPerCreator) * num(form.totalSpots))} if every spot is filled.
                                </p>
                            )}
                        </div>
                    </BuilderCard>
                    </StepPanel>

                    <StepPanel id="cm-tickets" step={step}>
                    <BuilderCard>
                        <div className="space-y-4">
                            <Field label="Pass" hint="A QR pass is scanned at the gate. A confirmation tells them they're in, with no QR code. Guestlist tells them their name is on the list. This is the default; you can pick another when you send.">
                                <Choice
                                    value={form.passKind}
                                    onChange={(v) => set({ passKind: v })}
                                    options={[
                                        { value: 'qr', label: 'QR pass', hint: 'Scanned at the gate' },
                                        { value: 'confirmation', label: 'Confirmation', hint: 'No QR code' },
                                        { value: 'guestlist', label: 'Guestlist', hint: 'Name on the list' },
                                    ]}
                                />
                            </Field>
                            <Field label="Linked event" optional hint="Uses that event's name, date, venue and poster, and its gate scanner.">
                                <ThemedSelect className={cn(fieldCls, 'cursor-pointer')} value={form.eventId} onChange={(e) => set({ eventId: e.target.value, passCategories: form.passCategories.filter(n => !eventCategories.includes(n)) })}>
                                    <option value="">No linked event</option>
                                    {eventOptions.map(e => <option key={e.id} value={e.id}>{e.label}</option>)}
                                </ThemedSelect>
                                <p className="mt-1.5 text-[12px] text-gray-500">
                                    {form.eventId
                                        ? <Link to={`/admin/ticketing?eventId=${encodeURIComponent(form.eventId)}`} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-2">Open its tickets, guestlist and check-in</Link>
                                        : 'No event yet? Save the campaign, then start one from the Connected button on its page: the details carry over.'}
                                </p>
                            </Field>
                            <Field
                                label="Ticket categories for creators"
                                optional
                                hint={eventCategories.length > 0
                                    ? 'Tick the linked event’s categories creators can get, or add your own (Creator Pass, Media, Backstage…). You choose one for each creator when you send tickets.'
                                    : 'Add your own pass names (Creator Pass, Media, Backstage…). You choose one for each creator when you send tickets, and it’s printed on their pass.'}
                            >
                                <div className="space-y-2.5">
                                    {(eventCategories.length > 0 || form.passCategories.length > 0) && (
                                        <div className="flex flex-wrap gap-2">
                                            {[...new Set([...eventCategories, ...form.passCategories])].map(name => {
                                                const on = form.passCategories.includes(name);
                                                const own = !eventCategories.includes(name);
                                                return (
                                                    <button
                                                        key={name}
                                                        type="button"
                                                        aria-pressed={on}
                                                        aria-label={own ? `Remove ${name}` : undefined}
                                                        onClick={() => set({ passCategories: on ? form.passCategories.filter(n => n !== name) : [...form.passCategories, name] })}
                                                        className={cn('inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-[13px] font-bold', on ? 'bg-gray-900 text-white dark:bg-white dark:text-black' : 'bg-black/[0.05] text-gray-700 dark:bg-white/[0.06] dark:text-zinc-300')}
                                                    >
                                                        {name}{own && <X size={14} aria-hidden="true" />}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}
                                    <div className="flex gap-2">
                                        <input
                                            className={fieldCls}
                                            value={ownCategory}
                                            onChange={(e) => setOwnCategory(e.target.value)}
                                            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addOwnCategory(); } }}
                                            placeholder="Your own pass name, e.g. Creator Pass"
                                            maxLength={60}
                                            aria-label="Your own pass name"
                                        />
                                        <Button variant="secondary" onClick={addOwnCategory} disabled={!ownCategory.trim() || form.passCategories.length >= 20}><Plus size={14} /> Add</Button>
                                    </div>
                                </div>
                            </Field>
                            <div className="space-y-3 rounded-xl bg-black/[0.02] p-3.5 dark:bg-white/[0.03]">
                                <p className="text-[13px] text-gray-500">
                                    {form.eventId ? 'Shown on the pass. Anything you fill in here replaces the linked event’s.' : 'Shown on the pass. Leave the name empty to use the campaign’s.'}
                                    {!form.eventId && form.passKind === 'qr' ? ' Scan these passes by picking the campaign in the gate scanner.' : ''}
                                </p>
                                <Field label="Event name" optional>
                                    <input className={fieldCls} value={form.eventName} onChange={(e) => set({ eventName: e.target.value })} placeholder={form.eventId ? 'From the linked event' : form.title || 'e.g. Campus Week Finale'} maxLength={120} />
                                </Field>
                                <div className="grid gap-3 sm:grid-cols-2">
                                    <Field label="Date" optional>
                                        <input className={fieldCls} type="date" value={form.eventDate} onChange={(e) => set({ eventDate: e.target.value })} />
                                    </Field>
                                    <Field label="Last day" optional hint="For a show over two or more days. Passes then show both dates and are scanned once a day; a category with a day in its name (Fan Pit – Day 2) keeps that day.">
                                        <input className={fieldCls} type="date" min={form.eventDate || undefined} value={form.eventEndDate} onChange={(e) => set({ eventEndDate: e.target.value })} />
                                    </Field>
                                </div>
                                <div className="grid gap-3 sm:grid-cols-2">
                                    <Field label="Time" optional>
                                        <input className={fieldCls} value={form.eventTime} onChange={(e) => set({ eventTime: e.target.value })} placeholder="e.g. 7 PM" maxLength={40} />
                                    </Field>
                                    <Field label="Box office" optional>
                                        <input className={fieldCls} value={form.boxOfficeTime} onChange={(e) => set({ boxOfficeTime: e.target.value })} placeholder="e.g. Opens 5 PM" maxLength={80} />
                                    </Field>
                                </div>
                                <Field label="Venue" optional>
                                    <input className={fieldCls} value={form.venue} onChange={(e) => set({ venue: e.target.value })} placeholder={form.eventId ? 'From the linked event' : 'e.g. Main Ground, Christ University'} maxLength={160} />
                                </Field>
                                <Field label="Entry" optional hint="Where creators go at the venue. Shown on the pass and in the email.">
                                    <Choice
                                        value={form.entryVia}
                                        onChange={(v) => set({ entryVia: v })}
                                        options={[
                                            { value: '', label: 'Not set', hint: 'Say nothing' },
                                            { value: 'guestlist', label: 'Guestlist counter', hint: 'Go to the guestlist desk' },
                                            { value: 'tickets', label: 'Ticket counter', hint: 'Regular ticket holders’ entry' },
                                        ]}
                                    />
                                </Field>
                            </div>
                            <Field label="Tickets per creator">
                                <input className={fieldCls} type="number" min="1" max="20" inputMode="numeric" value={form.ticketsPerCreator} onChange={(e) => set({ ticketsPerCreator: e.target.value })} placeholder="1" />
                            </Field>
                            <Field label="Categories by followers" optional hint="Pick one of the categories above, your own pass names included, or type a new one. Each creator gets the highest category their Instagram followers reach. Anyone below them, or without a follower count, gets the default above.">
                                <div className="space-y-2">
                                    {form.passTiers.map((t, i) => {
                                        const setTier = (patch) => set({ passTiers: form.passTiers.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
                                        return (
                                            <div key={i} className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,0.8fr)_auto] items-center gap-2">
                                                <input className={fieldCls} value={t.name} onChange={(e) => setTier({ name: e.target.value })} placeholder="e.g. VIP" maxLength={60} aria-label="Category name" list="cm-event-categories" />
                                                <input className={fieldCls} type="number" min="0" inputMode="numeric" value={t.minFollowers} onChange={(e) => setTier({ minFollowers: e.target.value })} placeholder="Min followers" aria-label="Minimum followers" />
                                                <input className={fieldCls} type="number" min="1" max="20" inputMode="numeric" value={t.qty} onChange={(e) => setTier({ qty: e.target.value })} placeholder="Tickets" aria-label="Tickets each" />
                                                <button type="button" onClick={() => set({ passTiers: form.passTiers.filter((_, j) => j !== i) })} aria-label="Remove category" className="flex h-11 w-11 items-center justify-center rounded-xl text-gray-500 hover:bg-black/5 dark:hover:bg-white/5"><X size={16} /></button>
                                            </div>
                                        );
                                    })}
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Button variant="secondary" size="sm" onClick={() => set({ passTiers: [...form.passTiers, { name: '', minFollowers: '', qty: '' }] })}><Plus size={14} /> Add category</Button>
                                        {/* The ticked and own categories above, one tap each, until they have a row here. */}
                                        {form.passCategories.filter(n => !form.passTiers.some(t => t.name.trim().toLowerCase() === n.toLowerCase())).map(name => (
                                            <button
                                                key={name}
                                                type="button"
                                                onClick={() => set({ passTiers: [...form.passTiers, { name, minFollowers: '', qty: '' }] })}
                                                className="inline-flex min-h-9 items-center gap-1 rounded-full bg-black/[0.05] px-3 text-[12px] font-bold text-gray-700 dark:bg-white/[0.06] dark:text-zinc-300"
                                            >
                                                <Plus size={12} aria-hidden="true" />{name}
                                            </button>
                                        ))}
                                    </div>
                                    <datalist id="cm-event-categories">{[...new Set([...eventCategories, ...form.passCategories])].map(n => <option key={n} value={n} />)}</datalist>
                                </div>
                            </Field>
                        </div>
                    </BuilderCard>
                    </StepPanel>

                    <StepPanel id="cm-open" step={step}>
                    <OpenFormCard form={form} set={set} title={form.title} targetCity={form.targetCity} errors={errors} err={err} />
                    </StepPanel>

                    <StepPanel id="cm-look" step={step}>
                    <BuilderCard id="cm-images" title="Images" hint="Upload, paste (Ctrl/Cmd+V) or link">
                        <ImageSlot
                            label={uploading.thumbnail ? 'Campaign image · uploading…' : 'Campaign image (16:9)'}
                            hint="Shown on the campaign card and page"
                            aspect="aspect-video"
                            previewUrl={form.thumbnail}
                            url={form.thumbnail}
                            onFile={(f) => upload('thumbnail', f, (url) => set({ thumbnail: url }))}
                            onUrl={(v) => set({ thumbnail: v })}
                            onClear={() => set({ thumbnail: '' })}
                            onPaste={(e) => { const f = firstImageFrom(e); if (f) { e.preventDefault(); upload('thumbnail', f, (url) => set({ thumbnail: url })); } }}
                        />
                        <AmbientColorField className="mt-5" image={form.thumbnail} value={form.ambientColor} onChange={(v) => set({ ambientColor: v })} />
                    </BuilderCard>

                    <BuilderCard id="cm-media" title="Videos, master image and credits" hint="Teasers and artwork on the campaign page, and who made them">
                        <div id="cm-field-media">
                            <MediaEditor
                                value={form.media}
                                onChange={(fn) => setForm(prev => ({ ...prev, media: fn(prev.media) }))}
                                onBusyChange={(busy) => setUploading(u => ({ ...u, media: busy }))}
                            />
                            {err('media')}
                        </div>
                    </BuilderCard>
                    </StepPanel>

                    <StepPanel id="cm-visibility" step={step}>
                    <BuilderCard>
                        <div className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                            <div className="py-2"><Toggle label="Apply from the website" hint="Creators can apply from the public campaign page" checked={form.websiteApplyEnabled} onChange={(v) => set({ websiteApplyEnabled: v })} /></div>
                            {form.websiteApplyEnabled && (
                                <div className="space-y-3 py-3">
                                    <Field label="How creators apply">
                                        <Choice
                                            value={form.applyMethod}
                                            onChange={(v) => set({ applyMethod: v })}
                                            options={[
                                                { value: 'newbi', label: 'Newbi ID', hint: '1-click apply' },
                                                { value: 'form', label: 'Google Form', hint: 'Opens in the app' },
                                                { value: 'both', label: 'Either', hint: '1-click or the form' },
                                            ]}
                                        />
                                    </Field>
                                    {form.applyMethod !== 'newbi' && (
                                        <Field
                                            label="Google Form link"
                                            hint="Tip: in Google Forms, use “Get pre-filled link” and type {name}, {email}, {phone}, {instagram}, {followers}, {city} or {newbiId} as answers. We fill them in for each creator."
                                        >
                                            <input id="cm-field-applyFormUrl" className={cn(fieldCls, errors.applyFormUrl && 'border-rose-500/60')} value={form.applyFormUrl} onChange={(e) => set({ applyFormUrl: e.target.value })} placeholder="https://forms.gle/…" inputMode="url" autoCapitalize="off" />
                                            {err('applyFormUrl')}
                                        </Field>
                                    )}
                                    <Toggle
                                        label="Shortlist creators who meet the criteria"
                                        hint={`Applicants with an approved creator profile and automatically read Instagram followers go straight onto the shortlist and get the welcome${num(form.minInstagramFollowers) ? `, if they have ${num(form.minInstagramFollowers).toLocaleString('en-IN')}+ followers` : ''}${form.targetCity && form.targetCity !== 'Any' ? ` in ${form.targetCity}` : ''}${num(form.totalSpots) ? `, until all ${num(form.totalSpots)} spots are taken` : ''}. Everyone else waits for you.`}
                                        checked={form.autoShortlistEligible}
                                        onChange={(v) => set({ autoShortlistEligible: v })}
                                    />
                                    {form.applyMethod !== 'newbi' && (
                                        <Toggle
                                            label="The form asks for a Google sign-in"
                                            hint="Turn on for forms with file uploads. Google won't show those inside the app, so it opens in a new tab."
                                            checked={form.applyFormNeedsSignIn}
                                            onChange={(v) => set({ applyFormNeedsSignIn: v })}
                                        />
                                    )}
                                </div>
                            )}
                            <div className="py-2"><Toggle label="Pin to the top" hint="Shows first in lists" checked={form.isPinned} onChange={(v) => set({ isPinned: v })} /></div>
                            {goingLive && (
                                <div className="py-2"><Toggle label="Tell matching creators" hint="Email and app notification to creators in the target city when it goes live. WhatsApp goes from Outreach → WhatsApp → Campaign open, to the creators you pick." checked={announce} onChange={setAnnounce} /></div>
                            )}
                        </div>
                    </BuilderCard>
                    </StepPanel>
                </form>
            </EditorFrame>

            <FormatFillSheet
                open={formatOpen}
                onClose={() => setFormatOpen(false)}
                thing="campaign"
                format={CAMPAIGN_FORMAT} example={CAMPAIGN_FORMAT_EXAMPLE} prompt={CAMPAIGN_FORMAT_PROMPT} fileName="newbi-campaign-format.txt"
                attach="the brand’s brief, their message, or your rough notes"
                neverMadeUp="payouts, spots, dates or links"
                leftOut="Images, brief files, the linked event and the campaign’s status aren’t part of the format: set them in the editor."
                keeps={isEdit ? 'Deliverables and artists with the same name are updated; the others stay. Scripts are replaced.' : 'Its deliverables, artists and scripts replace the ones here.'}
                parse={parseCampaignFormat}
                onFill={(patch) => { setForm(prev => applyCampaignFormat(prev, patch, { editing: isEdit })); setErrors({}); }}
                needs={formatOpen ? Object.values(validate()) : []}
                onDone={() => goStep('cm-basics')}
            />
            <ConfirmSheet
                open={removeTask !== null}
                onClose={() => setRemoveTask(null)}
                title="Remove this deliverable?"
                tone="danger"
                confirmLabel="Remove"
                message={removeTask !== null && (
                    submissionsCount(form.tasks[removeTask] || {}) > 0
                        ? `${submissionsCount(form.tasks[removeTask])} creator${submissionsCount(form.tasks[removeTask]) === 1 ? ' has' : 's have'} already submitted for “${form.tasks[removeTask]?.title}”. Their submissions go with it when you save.`
                        : `“${form.tasks[removeTask]?.title || 'This deliverable'}” and its links and instructions will be removed when you save.`
                )}
                onConfirm={() => { setForm(prev => ({ ...prev, tasks: prev.tasks.filter((_, i) => i !== removeTask) })); setRemoveTask(null); }}
            />
            <ConfirmSheet
                open={leaving}
                onClose={() => setLeaving(false)}
                title="Leave without saving?"
                tone="danger"
                confirmLabel="Discard changes"
                message="Your changes to this campaign haven't been saved."
                onConfirm={() => { setLeaving(false); onCancel(); }}
            />
        </>
    );
};

export default CampaignEditor;
