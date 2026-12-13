import React, { useEffect, useMemo, useState } from 'react';
import Camera from 'lucide-react/dist/esm/icons/camera';
import Eye from 'lucide-react/dist/esm/icons/eye';
import Video from 'lucide-react/dist/esm/icons/video';
import MapPin from 'lucide-react/dist/esm/icons/map-pin';
import Upload from 'lucide-react/dist/esm/icons/upload';
import ExternalLink from 'lucide-react/dist/esm/icons/external-link';
import CircleCheck from 'lucide-react/dist/esm/icons/circle-check';
import Lock from 'lucide-react/dist/esm/icons/lock';
import ChevronDown from 'lucide-react/dist/esm/icons/chevron-down';
import Maximize2 from 'lucide-react/dist/esm/icons/maximize-2';
import { cn } from '../../../lib/utils';
import { copyToClipboard } from '../../../lib/clipboard';
import { isPresent } from '../../../lib/present';
import { canSubmitTask, deliverableKind, isRequiredTask, submitNeeds, taskWindow } from '../../../lib/creator/tasks';
import { cleanTaskDescription, extractTaskActionLinks, linkifyContent } from '../../../lib/taskLinks';
import TaskLinks from './TaskLinks';
import { Button } from '../../../components/app';
import { dueLabel } from '../format';
import { ToneChip } from '../ui';
import { useT } from '../../../i18n';
import { sizedImage } from '../../../lib/image';
import { cleanBriefFiles, pickableScripts } from '../../../lib/campaignBrief';
import { BriefFiles, ScriptPicker } from './BriefExtras';
import PictureViewer from '../../../components/ui/PictureViewer';

/*
 * One deliverable: what to make, its links, and (for shortlisted creators) its status and submit buttons.
 * A deliverable with a Google Form shows the form and "Mark as submitted" to shortlisted creators only;
 * everyone else sees what to make, not where to send it.
 *
 * Two ways a deliverable isn't taking submissions: not opened yet ("Opens soon", brief still shown so
 * creators can plan), or closed by the team ("Closed": the brief goes, and anyone who sent something
 * sees what they sent and where it stands).
 *
 * A deliverable the creator has already sent (in review or approved) folds down to its
 * title row, so the ones still to do stand out; tapping the row opens it again.
 */

const TYPES = {
    content_post: { label: 'Feed post', icon: Camera },
    story: { label: 'Story', icon: Eye },
    reel: { label: 'Reel', icon: Video },
    visit_event: { label: 'Event visit', icon: MapPin },
};

const typeOf = (task) => TYPES[deliverableKind(task)] || null;

const STATUS = {
    submitted: { label: 'In review', tone: 'blue' },
    approved: { label: 'Approved', tone: 'green' },
    rejected: { label: 'Changes needed', tone: 'amber' },
};

export const hasSubmitForm = (task) => /^https?:\/\//i.test(String(task?.googleFormLink || '').trim());

/* What a creator sent for a closed deliverable: the link, the screenshot and their note. */
const YourSubmission = ({ submission }) => {
    const t = useT();
    const link = isPresent(submission?.contentLink) && /^https?:/.test(submission.contentLink) ? submission.contentLink : null;
    const proof = isPresent(submission?.proofUrl) && /^https:/.test(submission.proofUrl) ? submission.proofUrl : null;
    const note = String(submission?.note || '').trim();
    const sentOn = submission?.submittedAt ? new Date(submission.submittedAt) : null;
    const viaForm = submission?.via === 'google_form' && !link && !proof;
    const [viewing, setViewing] = useState(false);
    return (
        <div className="ml-[3.25rem] space-y-2 rounded-xl bg-black/[0.04] px-3 py-2.5 dark:bg-white/[0.05]">
            <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-gray-500 dark:text-zinc-400">{t('Your submission')}</span>
                {sentOn && !Number.isNaN(sentOn.getTime()) && (
                    <span className="text-[12px] text-gray-500 dark:text-zinc-400">{t('Sent {date}', { date: sentOn.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) })}</span>
                )}
            </div>
            {link && (
                <a href={link} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 truncate text-[13px] font-semibold text-emerald-700 dark:text-neon-green">
                    <ExternalLink size={13} className="shrink-0" /> <span className="truncate">{link}</span>
                </a>
            )}
            {proof && (
                <button type="button" onClick={() => setViewing(true)} aria-label={t('Open your screenshot')} className="block w-fit">
                    <img src={sizedImage(proof, 480)} alt={t('Your screenshot')} className="max-h-40 rounded-lg object-cover ring-1 ring-black/[0.06] dark:ring-white/[0.08]" />
                </button>
            )}
            {viewing && proof && <PictureViewer pictures={[proof]} onClose={() => setViewing(false)} fileName="newbi-screenshot" storyPreview={false} />}
            {note && <p className="whitespace-pre-line text-[13px] text-gray-700 dark:text-zinc-300">{note}</p>}
            {viaForm && <p className="text-[13px] text-gray-600 dark:text-zinc-400">{t('Sent through the Google Form.')}</p>}
        </div>
    );
};

/* The booking link, shown the way the caption is: the link itself, with Copy beside it. */
const BookingLink = ({ url, story }) => {
    const t = useT();
    const [copied, setCopied] = useState(false);
    const copy = () => copyToClipboard(url).then(ok => { if (ok) { setCopied(true); setTimeout(() => setCopied(false), 1800); } });
    return (
        <div className="rounded-xl bg-black/[0.04] px-3 py-2.5 dark:bg-white/[0.05]">
            <div className="mb-1 flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-gray-500 dark:text-zinc-400">{t('Booking link to use')}</span>
                <button type="button" onClick={copy} className="text-[12px] font-bold text-emerald-700 dark:text-neon-green">{copied ? t('Copied') : t('Copy')}</button>
            </div>
            <p className="break-all text-[14px] text-gray-800 dark:text-zinc-200">{url}</p>
            {story && <p className="mt-1 text-[12px] text-gray-500 dark:text-zinc-400">{t('Add it as the link sticker on your story.')}</p>}
        </div>
    );
};

const TaskCard = ({ task, index, status, submission, canSubmit, onSubmit, onMarkSubmitted, marking, highlight, campaign = null, scriptPick = null }) => {
    const t = useT();
    const required = isRequiredTask(task);
    const type = typeOf(task);
    const phase = taskWindow(task);
    const closed = phase === 'closed';
    // The team opens deliverables one at a time: until then it's shown, but can't be sent yet.
    const opensSoon = phase === 'upcoming' && status !== 'submitted' && status !== 'approved';
    // Once closed, only a "Changes needed" one can still go back in.
    const canSend = canSubmit && canSubmitTask(task, status);
    const showBrief = !closed || canSend;
    const allLinks = useMemo(() => extractTaskActionLinks(task), [task]);
    const links = useMemo(() => (canSend ? allLinks : allLinks.filter(l => l.type !== 'google_form')), [allLinks, canSend]);
    // The booking link gets its own box under the caption; the rest stay as pills.
    const bookingLinks = links.filter(l => l.type === 'ticket');
    const otherLinks = links.filter(l => l.type !== 'ticket');
    const withForm = canSend && hasSubmitForm(task);
    // A reel is sent as its link, a story as a screenshot, anything else either way.
    const needs = submitNeeds(task);
    const description = useMemo(() => {
        const cleaned = cleanTaskDescription(task.description || '', allLinks);
        return isPresent(cleaned?.replace(/<[^>]+>/g, '')) ? linkifyContent(cleaned) : null;
    }, [task.description, allLinks]);
    const meta = STATUS[status];
    // This deliverable's own brief files and scripts (set in the campaign editor).
    const hasFiles = Boolean(campaign) && cleanBriefFiles(task.briefFiles).length > 0;
    const scripts = campaign ? pickableScripts(task) : [];
    const caption = String(task.captionScript || '').trim();
    // Pictures the team attached for this deliverable: the ones to post, or to go by.
    const pictures = (Array.isArray(task.creativeAssets) ? task.creativeAssets : []).filter(u => typeof u === 'string' && /^https:\/\//i.test(u));
    const [copied, setCopied] = useState(false);
    const [viewer, setViewer] = useState(null);
    const copyCaption = () => copyToClipboard(caption).then(ok => { if (ok) { setCopied(true); setTimeout(() => setCopied(false), 1800); } });
    // Closed by the team: say so instead of the due date (which may not even be set).
    const due = closed ? t('Submissions closed') : dueLabel(task.deadline);

    // One quiet line: what it is and when. "Required" is the norm, so only "Optional" is said.
    const line = [type ? t(type.label) : null, due, required ? null : t('Optional')].filter(Boolean).join(' · ');

    // Sent already: folded to its title row. One opened from a link (highlight) starts open.
    const done = status === 'submitted' || status === 'approved';
    const [open, setOpen] = useState(!done || Boolean(highlight));
    useEffect(() => { setOpen(!done || Boolean(highlight)); }, [done, highlight]);
    const Head = done ? 'button' : 'div';
    // A heading can't sit inside a button.
    const Title = done ? 'span' : 'h3';

    return (
        <li
            id={`task-${task.id}`}
            className={cn(
                'scroll-mt-24 space-y-3 rounded-2xl bg-white/60 p-3.5 ring-1 ring-inset dark:bg-white/[0.04]',
                highlight ? 'ring-2 ring-emerald-500/50 dark:ring-neon-green/50' : 'ring-black/[0.06] dark:ring-white/[0.08]'
            )}
        >
            {/* Icon · what and when · status · the link, on one row. */}
            <div className="flex items-center gap-3">
                <Head
                    {...(done ? { type: 'button', onClick: () => setOpen(o => !o), 'aria-expanded': open } : {})}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-700 dark:bg-neon-green/10 dark:text-neon-green">
                        {status === 'approved' ? <CircleCheck size={18} /> : type ? <type.icon size={18} /> : <span className="text-[14px] font-black">{index + 1}</span>}
                    </span>
                    <span className="block min-w-0 flex-1">
                        <Title className="block truncate text-[15px] font-bold leading-snug">{isPresent(task.title) ? task.title : t('Deliverable {n}', { n: index + 1 })}</Title>
                        {line && <span className="mt-0.5 block truncate text-[13px] text-gray-500 dark:text-zinc-400">{line}</span>}
                    </span>
                    {opensSoon
                        ? <ToneChip tone="gray" className="shrink-0">{t('Opens soon')}</ToneChip>
                        : meta
                            ? <ToneChip tone={meta.tone} className="shrink-0">{t(meta.label)}</ToneChip>
                            : closed && <ToneChip tone="gray" icon={Lock} className="shrink-0">{t('Closed')}</ToneChip>}
                    {done && <ChevronDown size={18} aria-hidden="true" className={cn('shrink-0 text-gray-400 transition-transform duration-200 dark:text-zinc-500', open && 'rotate-180')} />}
                </Head>
                {open && showBrief && otherLinks.length === 1 && <TaskLinks links={otherLinks} compact className="shrink-0" />}
            </div>

            {open && (<>
            {/* The deliverable's own brief, caption and extra links, lined up under the title. */}
            {showBrief && (description || pictures.length > 0 || caption || bookingLinks.length > 0 || otherLinks.length > 1 || hasFiles || scripts.length > 0) && (
                <div className="space-y-3 pl-[3.25rem]">
                    {description && <div className="nb-brief nb-brief-sm break-words" dangerouslySetInnerHTML={{ __html: description }} />}
                    {pictures.length > 0 && (
                        <div className="rounded-xl bg-black/[0.04] p-3 dark:bg-white/[0.05]">
                            <div className="mb-2.5 flex items-center justify-between gap-2">
                                <span className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-gray-500 dark:text-zinc-400">
                                    {pictures.length === 1 ? t('Picture to use') : t('Pictures to use')}
                                    {pictures.length > 1 && <span className="rounded-full bg-black/[0.07] px-1.5 py-0.5 tracking-normal text-gray-700 dark:bg-white/10 dark:text-zinc-200">{pictures.length}</span>}
                                </span>
                                <button type="button" onClick={() => setViewer(0)} className="text-[12px] font-bold text-emerald-700 dark:text-neon-green">{t('Open')}</button>
                            </div>
                            {/* One: the whole picture on a blur of itself. Two: side by side. More: a strip to swipe. */}
                            <ul className={cn(
                                pictures.length === 1 && 'block',
                                pictures.length === 2 && 'grid grid-cols-2 gap-2',
                                pictures.length > 2 && '-mx-3 flex snap-x scroll-px-3 gap-2 overflow-x-auto px-3 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
                            )}>
                                {pictures.map((url, i) => (
                                    <li key={`${url}-${i}`} className={cn(pictures.length > 2 && 'w-[38%] max-w-[150px] shrink-0 snap-start')}>
                                        <button
                                            type="button"
                                            onClick={() => setViewer(i)}
                                            aria-label={t('Open picture {n}', { n: i + 1 })}
                                            className={cn(
                                                'group relative block w-full overflow-hidden rounded-xl bg-black ring-1 ring-black/[0.08] transition active:scale-[0.97] dark:ring-white/[0.12]',
                                                pictures.length === 1 ? 'h-48 sm:h-56' : pictures.length === 2 ? 'aspect-square' : 'aspect-[4/5]'
                                            )}
                                        >
                                            {pictures.length === 1 && <img src={sizedImage(url, 160)} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full scale-125 object-cover opacity-70 blur-2xl" />}
                                            <img
                                                src={sizedImage(url, 480)}
                                                alt=""
                                                loading="lazy"
                                                className={cn('relative h-full w-full transition duration-300 group-hover:scale-[1.03]', pictures.length === 1 ? 'object-contain' : 'object-cover')}
                                            />
                                            <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/60 to-transparent" />
                                            {pictures.length > 1 && (
                                                <span aria-hidden="true" className="absolute left-2 top-2 flex h-6 min-w-6 items-center justify-center rounded-full bg-black/55 px-1.5 font-mono text-[11px] font-bold text-white backdrop-blur">{i + 1}</span>
                                            )}
                                            <span aria-hidden="true" className="absolute bottom-2 right-2 flex h-8 w-8 items-center justify-center rounded-full bg-white/20 text-white ring-1 ring-inset ring-white/25 backdrop-blur">
                                                <Maximize2 size={14} />
                                            </span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                            <p className="mt-2 text-[12px] text-gray-500 dark:text-zinc-400">{t('Tap to view, download or share.')}</p>
                            {viewer !== null && <PictureViewer pictures={pictures} start={viewer} onClose={() => setViewer(null)} fileName={type?.label === 'Story' ? 'newbi-story' : 'newbi-picture'} />}
                        </div>
                    )}
                    {caption && (
                        <div className="rounded-xl bg-black/[0.04] px-3 py-2.5 dark:bg-white/[0.05]">
                            <div className="mb-1 flex items-center justify-between gap-2">
                                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-gray-500 dark:text-zinc-400">{t('Caption to use')}</span>
                                <button type="button" onClick={copyCaption} className="text-[12px] font-bold text-emerald-700 dark:text-neon-green">{copied ? t('Copied') : t('Copy')}</button>
                            </div>
                            <p className="whitespace-pre-line text-[14px] text-gray-800 dark:text-zinc-200">{caption}</p>
                        </div>
                    )}
                    {bookingLinks.map(l => <BookingLink key={l.url} url={l.url} story={deliverableKind(task) === 'story'} />)}
                    {otherLinks.length > 1 && <TaskLinks links={otherLinks} />}
                    {hasFiles && <BriefFiles campaign={campaign} task={task} />}
                    {scripts.length > 0 && (
                        <ScriptPicker campaign={campaign} task={task} scripts={scripts} canPick={canSubmit} picked={scriptPick} locked={status === 'approved'} />
                    )}
                </div>
            )}

            {status === 'rejected' && isPresent(submission?.rejectionReason) && (
                <p className="rounded-xl bg-amber-500/10 px-3 py-2 text-[13px] text-amber-900 dark:text-amber-200">{submission.rejectionReason}</p>
            )}
            {closed && !showBrief && status !== 'not_started' ? (
                <YourSubmission submission={submission} />
            ) : isPresent(submission?.contentLink) && /^https?:/.test(submission.contentLink) && (
                <a href={submission.contentLink} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 truncate text-[13px] font-semibold text-emerald-700 dark:text-neon-green">
                    <ExternalLink size={13} className="shrink-0" /> <span className="truncate">{submission.contentLink}</span>
                </a>
            )}

            {canSubmit && opensSoon && (
                <p className="pl-[3.25rem] text-[13px] text-gray-500 dark:text-zinc-400">{t('Not open for submissions yet. We’ll let you know when to post this one.')}</p>
            )}
            {canSend && status !== 'approved' && (
                withForm ? (
                    <div className="flex flex-wrap items-center gap-2">
                        {status !== 'submitted' && (
                            <Button size="sm" icon={CircleCheck} loading={marking} onClick={() => onMarkSubmitted?.(task)}>
                                {status === 'rejected' ? t('Mark as resubmitted') : t('Mark as submitted')}
                            </Button>
                        )}
                        <Button size="sm" variant="secondary" icon={Upload} onClick={() => onSubmit(task)}>
                            {needs === 'link'
                                ? (status === 'submitted' ? t('Add your reel link') : t('Send the reel link instead'))
                                : needs === 'screenshot'
                                    ? (status === 'submitted' ? t('Add your story screenshot') : t('Send a screenshot instead'))
                                    : (status === 'submitted' ? t('Add a link or screenshot') : t('Send a link instead'))}
                        </Button>
                    </div>
                ) : (
                    <Button
                        variant={status === 'not_started' || status === 'rejected' ? 'primary' : 'secondary'}
                        size="sm"
                        icon={Upload}
                        onClick={() => onSubmit(task)}
                    >
                        {status === 'rejected' ? t('Resubmit')
                            : status === 'submitted' ? t('Update submission')
                                : needs === 'link' ? t('Submit reel link')
                                    : needs === 'screenshot' ? t('Submit story screenshot')
                                        : t('Submit')}
                    </Button>
                )
            )}
            </>)}
        </li>
    );
};

export default TaskCard;
