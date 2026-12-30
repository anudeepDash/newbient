import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import ChevronLeft from 'lucide-react/dist/esm/icons/chevron-left';
import ChevronRight from 'lucide-react/dist/esm/icons/chevron-right';
import ChevronDown from 'lucide-react/dist/esm/icons/chevron-down';
import Pencil from 'lucide-react/dist/esm/icons/pencil';
import Share2 from 'lucide-react/dist/esm/icons/share-2';
import MoreHorizontal from 'lucide-react/dist/esm/icons/more-horizontal';
import ExternalLink from 'lucide-react/dist/esm/icons/external-link';
import Copy from 'lucide-react/dist/esm/icons/copy';
import Pin from 'lucide-react/dist/esm/icons/pin';
import Lock from 'lucide-react/dist/esm/icons/lock';
import Unlock from 'lucide-react/dist/esm/icons/unlock';
import Send from 'lucide-react/dist/esm/icons/send';
import Trash2 from 'lucide-react/dist/esm/icons/trash-2';
import Megaphone from 'lucide-react/dist/esm/icons/megaphone';
import Users from 'lucide-react/dist/esm/icons/users';
import Star from 'lucide-react/dist/esm/icons/star';
import UserCheck from 'lucide-react/dist/esm/icons/user-check';
import UserPlus from 'lucide-react/dist/esm/icons/user-plus';
import UserX from 'lucide-react/dist/esm/icons/user-x';
import Inbox from 'lucide-react/dist/esm/icons/inbox';
import CheckCheck from 'lucide-react/dist/esm/icons/check-check';
import Wallet from 'lucide-react/dist/esm/icons/wallet';
import MapPin from 'lucide-react/dist/esm/icons/map-pin';
import Gift from 'lucide-react/dist/esm/icons/gift';
import GraduationCap from 'lucide-react/dist/esm/icons/graduation-cap';
import MessageCircle from 'lucide-react/dist/esm/icons/message-circle';
import Zap from 'lucide-react/dist/esm/icons/zap';
import ShieldCheck from 'lucide-react/dist/esm/icons/shield-check';
import Sparkles from 'lucide-react/dist/esm/icons/sparkles';
import Check from 'lucide-react/dist/esm/icons/check';
import X from 'lucide-react/dist/esm/icons/x';
import Phone from 'lucide-react/dist/esm/icons/phone';
import Instagram from 'lucide-react/dist/esm/icons/instagram';
import Layers from 'lucide-react/dist/esm/icons/layers';
import AlertCircle from 'lucide-react/dist/esm/icons/alert-circle';
import Undo2 from 'lucide-react/dist/esm/icons/undo-2';
import Upload from 'lucide-react/dist/esm/icons/upload';
import MailCheck from 'lucide-react/dist/esm/icons/mail-check';
import { cn, getCampaignSpotsInfo, normalizePhoneNumber } from '../../../lib/utils';
import ConnectedMenu from '../ConnectedMenu';
import { useStore } from '../../../lib/store';
import { notifySpecificUser } from '../../../lib/notificationTriggers';
import { notifyEvent } from '../../../lib/mailApi';
import { creatorCampaignPath, findCampaignById } from '../../../lib/campaignLinks';
import { copyToClipboard } from '../../../lib/clipboard';
import { exportSubtitle, fileDate } from '../../../lib/xlsx';
import { accent } from '../theme';
import {
    Avatar, Badge, Button, Card, EmptyState, Menu, MenuItem, SearchInput, SegmentedTabs, Select, StatTile,
} from '../ui';
import { Toggle } from '../uploads/UploadKit';
import ExportMenu from '../ExportMenu';
import CreatorDetailModal from '../CreatorDetailModal';
import ApplicantSheet from './ApplicantSheet';
import { MessageSheet, PayoutSheet, ChangesSheet } from './ActionSheets';
import TicketsSheet from './TicketsSheet';
import ShortlistUploadSheet from './ShortlistUploadSheet';
import CompletedWorkSheet from './CompletedWorkSheet';
import InviteGuestsSheet from './InviteGuestsSheet';
import ClientAccessSheet from './ClientAccessSheet';
import { canManagePocs } from '../../../constants/roles';
import { clientSheetSpec, deliverablesSheetSpec, newbiIdOf } from './shortlistModel';
import CampaignTickets from './CampaignTickets';
import { BriefFilesList, ScriptPicksCard } from './BriefSummary';
import { canGetTicket, passFor, passesByCreator, useCampaignPasses, passCategoryOptions } from './ticketModel';
import TicketSheetsSheet from '../ticketing/TicketSheetsSheet';
import Table2 from 'lucide-react/dist/esm/icons/table-2';
import Ticket from 'lucide-react/dist/esm/icons/ticket';
import { BrandMark, CampaignStatusPill, CampaignThumb, CheckBox, ConfirmSheet, ReferralTierBadge, Spinner, StageBadge } from './parts';
import { referralTierMap } from '../creators/creatorData';
import { creatorKey } from '../creatorPortal/creatorUtils';
import {
    STAGES, applicantsFor, orphanSubmitters, isSelected, campaignStatus, creatorHandle, creatorPhotoOf, creatorKeys, creatorRef, formatCount, formatDay,
    inr, stageMeta, taskTypeOf, platformOf, daysUntil, waNumber, isUniversalCity,
} from './campaignModel';
import { isRequiredTask, taskWindow } from '../../../lib/creator/tasks';
import OutreachTab from './outreach/OutreachTab';
import FeedbackTab from './feedback/FeedbackTab';
import { stripPastedStyles } from '../../../lib/taskLinks';
import { canSeeOutreach } from './outreach/outreachApi';

const SORTS = [
    { value: 'recommended', label: 'Best match first' },
    { value: 'followers', label: 'Most followers' },
    { value: 'name', label: 'Name A–Z' },
];

// Deliverables tab filters, and the order people are listed in under each deliverable.
const TASK_FILTERS = {
    all: { label: 'Everyone', test: () => true },
    review: { label: 'To review', test: s => s === 'submitted', empty: 'All caught up', hint: 'Nothing is waiting for review. New submissions appear here.' },
    approved: { label: 'Approved', test: s => s === 'approved', empty: 'Nothing approved yet', hint: 'Approved work, and work marked done from a sheet, shows here.' },
    todo: { label: 'Not done', test: s => s === 'not_started' || s === 'rejected', empty: 'Everyone has sent theirs', hint: 'Shortlisted creators who haven’t sent a deliverable, or were asked for changes, show here.' },
};
const DELIVERABLE_ORDER = { submitted: 0, rejected: 1, approved: 2, not_started: 3 };

const CampaignManage = ({
    campaignId, onBack, onEdit, onDuplicate, onDelete, onSetStatus, onTogglePin, onPatch, onAnnounce, onCopyLink, onCopyTaskLink, busyId,
}) => {
    const campaigns = useStore(s => s.campaigns);
    const creators = useStore(s => s.creators);
    const loaded = useStore(s => Boolean(s.subscriptionsLoaded?.campaigns));
    const addToast = useStore(s => s.addToast);
    const showOutreach = useStore(s => canSeeOutreach(s.user?.role));
    const canGiveAccess = useStore(s => canManagePocs(s.user?.role));
    const campaign = findCampaignById(campaigns, campaignId);

    const [searchParams, setSearchParams] = useSearchParams();
    const tab = ['applicants', 'deliverables', 'tickets', 'brief', ...(showOutreach ? ['outreach', 'feedback'] : [])].includes(searchParams.get('tab')) ? searchParams.get('tab') : 'applicants';
    const stageFilter = ['all', ...STAGES.map(s => s.value)].includes(searchParams.get('stage')) ? searchParams.get('stage') : 'all';
    const openKey = searchParams.get('creator') || '';
    const setParams = (patch, push = false) => {
        const next = new URLSearchParams(searchParams);
        Object.entries(patch).forEach(([key, value]) => {
            if (!value || value === 'all' || (key === 'tab' && value === 'applicants')) next.delete(key); else next.set(key, value);
        });
        setSearchParams(next, { replace: !push });
    };
    // Opening a creator adds a history entry, so Back closes the panel.
    const setParam = (key, value) => setParams({ [key]: value }, key === 'creator' && Boolean(value));
    const showStage = (value) => setParams({ tab: null, stage: stageFilter === value ? null : value });

    const [query, setQuery] = useState('');
    const [fit, setFit] = useState('all');
    const [sort, setSort] = useState('recommended');
    const [checked, setChecked] = useState(() => new Set());
    const [busy, setBusy] = useState(false);
    const [profile, setProfile] = useState(null);
    const [messageTo, setMessageTo] = useState(null);
    const [payTo, setPayTo] = useState(null);
    const [changes, setChanges] = useState(null);
    const [confirm, setConfirm] = useState(null);
    const [confirmToggle, setConfirmToggle] = useState(true);
    const [taskFilter, setTaskFilter] = useState('all'); // a key of TASK_FILTERS
    const [collapsedTasks, setCollapsedTasks] = useState(() => new Set()); // deliverables folded shut
    const [approving, setApproving] = useState({}); // `${creator}|${task}` → true while that approval saves
    const [showBrief, setShowBrief] = useState(false);
    const [ticketsFor, setTicketsFor] = useState(null); // entries for the Send tickets sheet
    const [ticketSheets, setTicketSheets] = useState(false); // bulk QR links for POCs
    const [uploadOpen, setUploadOpen] = useState(false); // the client's shortlist CSV
    const [doneOpen, setDoneOpen] = useState(false); // work already done: a sheet or one person
    const [guestsOpen, setGuestsOpen] = useState(false); // sheet guests: people not on Newbi, to invite
    const [accessOpen, setAccessOpen] = useState(false); // the brand's POCs who can review this campaign
    const { passes, loaded: passesLoaded, error: passesError } = useCampaignPasses(campaign?.id);
    const passMap = useMemo(() => passesByCreator(passes), [passes]);

    const applicants = useMemo(() => (campaign ? applicantsFor(campaign, creators) : []), [campaign, creators]);
    // Referral tiers (Connector and up get priority in shortlisting; see lib/creator/referralTiers.js).
    const referralTiers = useMemo(() => referralTierMap(creators), [creators]);
    // Work sent in under a login with no creator profile linked: reviewable in Deliverables only.
    const orphans = useMemo(() => (campaign ? orphanSubmitters(campaign, creators) : []), [campaign, creators]);
    const deliverableEntries = useMemo(() => [...applicants, ...orphans], [applicants, orphans]);
    const guests = useMemo(() => orphans.filter(a => a.creator.guest && a.progress.items.some(i => i.sub)), [orphans]);
    const hasSubmissions = deliverableEntries.some(a => a.progress.items.some(i => i.sub));
    const byKey = useMemo(() => new Map(applicants.map(a => [a.key, a])), [applicants]);

    const counts = useMemo(() => {
        const c = Object.fromEntries(STAGES.map(s => [s.value, 0]));
        applicants.forEach(a => { c[a.stage] += 1; });
        return c;
    }, [applicants]);
    const totalToReview = deliverableEntries.reduce((n, a) => n + a.progress.toReview, 0);
    // Each deliverable's people: everyone shortlisted, plus anyone who sent work in. To review first.
    const deliverableRows = useMemo(() => new Map((campaign?.tasks || []).map(task => [task.id, deliverableEntries
        .filter(a => (!a.orphan && isSelected(campaign, a.creator)) || a.progress.items.find(i => i.task.id === task.id)?.sub)
        .map(a => ({ a, item: a.progress.items.find(i => i.task.id === task.id) }))
        .sort((x, y) => (DELIVERABLE_ORDER[x.item?.status] ?? 3) - (DELIVERABLE_ORDER[y.item?.status] ?? 3))])), [campaign, deliverableEntries]);
    const filterCounts = useMemo(() => {
        const all = [...deliverableRows.values()].flat();
        return Object.fromEntries(Object.entries(TASK_FILTERS).map(([k, f]) => [k, all.filter(r => f.test(r.item?.status || 'not_started')).length]));
    }, [deliverableRows]);
    const paidOut = applicants.reduce((n, a) => n + (a.payout?.status === 'paid' ? Number(a.payout.amount) || 0 : 0), 0);
    // Actually shortlisted (or paid): someone not shortlisted can have work "to review" too.
    const chosen = (a) => !a.orphan && (isSelected(campaign, a.creator) || a.stage === 'paid');
    const selectedCount = applicants.filter(chosen).length;
    const qualifyingUndecided = applicants.filter(a => (a.stage === 'applied' || a.stage === 'shortlisted') && a.criteria.eligible);
    // Shortlisted by the server on apply (api/_lib/creatorApp.js autoShortlist). The team checks
    // them once; anyone shortlisted after the last check counts as new.
    const autoAt = (a) => a.creator.campaignAutoShortlisted?.[campaign?.id];
    const autoPicked = applicants.filter(a => chosen(a) && autoAt(a));
    const autoToCheck = autoPicked.filter(a => String(autoAt(a)) > String(campaign?.autoShortlistReviewedAt || ''));

    useEffect(() => { setChecked(new Set()); }, [stageFilter, tab, campaignId]);

    const visible = useMemo(() => {
        const term = query.trim().toLowerCase();
        const rank = (a) => (a.criteria.eligible ? 2 : 0) + (a.criteria.nicheMatch ? 1 : 0);
        return applicants
            .filter(a => stageFilter === 'all' || a.stage === stageFilter)
            .filter(a => fit === 'all' || (fit === 'auto' ? chosen(a) && autoAt(a) : fit === 'match' ? a.criteria.eligible : !a.criteria.eligible))
            .filter(a => {
                if (!term) return true;
                const c = a.creator;
                return [c.name, c.instagram, c.city, c.phone, c.email, c.creatorId].some(v => String(v || '').toLowerCase().includes(term));
            })
            .sort((x, y) => {
                if (sort === 'name') return String(x.creator.name || '').localeCompare(String(y.creator.name || ''));
                if (sort === 'recommended') {
                    if (x.progress.toReview !== y.progress.toReview) return y.progress.toReview - x.progress.toReview;
                    if (rank(x) !== rank(y)) return rank(y) - rank(x);
                }
                return y.criteria.followers - x.criteria.followers;
            });
    }, [applicants, stageFilter, fit, query, sort]);

    if (!campaign) {
        return (
            <Card className="rounded-2xl">
                {loaded ? (
                    <EmptyState icon={AlertCircle} tone="rose" title="Campaign not found" description="It may have been deleted, or the link is wrong." action={<Button onClick={onBack}>Back to campaigns</Button>} />
                ) : (
                    <div className="flex justify-center py-16 text-gray-400"><Spinner className="h-6 w-6" /></div>
                )}
            </Card>
        );
    }

    const status = campaignStatus(campaign);
    const spots = getCampaignSpotsInfo(campaign, creators);
    const tasks = campaign.tasks || [];
    const checkedEntries = visible.filter(a => checked.has(a.key));
    const allChecked = visible.length > 0 && checkedEntries.length === visible.length;

    /* ---------- actions ---------- */

    const guard = async (fn) => {
        if (busy) return;
        setBusy(true);
        try { await fn(); } finally { setBusy(false); }
    };

    const reportPartial = (result, okText) => {
        const failed = result?.failed?.length || 0;
        if (failed) addToast(`${failed} couldn't be saved. Try those again.`, 'warning', { title: okText.replace(/\.$/, '') });
        else addToast(okText, 'success');
    };


    /*
     * The welcome for shortlisted creators: the server sends email, WhatsApp (template
     * campaign_shortlisted), push and the in-app alert with the group link, once per creator.
     * `again` resends to people who already got it.
     */
    const sendWelcome = async (entries, again = false) => {
        const ids = entries.map(e => e.creator.id || e.key);
        if (!ids.length) return;
        const res = await notifyEvent('campaign-shortlisted', { campaignId: campaign.id, creatorIds: ids, again });
        if (!res?.success) {
            addToast(res?.error || 'Something went wrong on our side.', 'error', {
                title: 'Welcome message not sent',
                action: { label: 'Try again', onClick: () => sendWelcome(entries, again) },
            });
            return;
        }
        const sent = (res.results || []).filter(r => r.delivery);
        const wa = sent.filter(r => r.delivery.whatsapp === 'sent').length;
        const mail = sent.filter(r => ['sent', 'queued', 'duplicate'].includes(r.delivery.email)).length;
        if (!sent.length) {
            addToast(again ? 'No one is waiting for the welcome message.' : 'Everyone here already got the welcome message.', 'info');
            return;
        }
        const people = n => `${n} ${n === 1 ? 'creator' : 'creators'}`;
        const missedWa = sent.length - wa;
        addToast(`Email: ${mail} · WhatsApp: ${wa}`, 'success', {
            title: `Welcome message sent to ${people(sent.length)}`,
            hint: missedWa
                ? `${people(missedWa)} didn’t get it on WhatsApp — no verified number yet, or the WhatsApp template is still waiting for approval.`
                : null,
        });
    };

    const selectEntries = (entries, notify = true) => guard(async () => {
        try {
            const keys = entries.map(e => e.key);
            const result = await useStore.getState().bulkShortlistCreators(campaign.id, keys, true);
            reportPartial(result, result.done.length === 1 ? 'Creator shortlisted.' : `${result.done.length} creators shortlisted.`);
            setChecked(new Set());
            const done = entries.filter(e => result.done.includes(e.key));
            if (notify) await sendWelcome(done);
        } catch {
            addToast('Check your connection and try again.', 'error', {
                title: "Couldn't shortlist those creators",
                action: { label: 'Try again', onClick: () => selectEntries(entries, notify) },
            });
        }
    });

    const resendWelcome = (entries) => guard(() => sendWelcome(entries, true));

    const unselectEntries = (entries) => guard(async () => {
        try {
            const result = await useStore.getState().bulkShortlistCreators(campaign.id, entries.map(e => e.key), false);
            reportPartial(result, entries.length === 1 ? 'Removed from the campaign.' : `${result.done.length} removed from the campaign.`);
            setChecked(new Set());
        } catch {
            addToast('Check your connection and try again.', 'error', {
                title: "Couldn't remove them from the campaign",
                action: { label: 'Try again', onClick: () => unselectEntries(entries) },
            });
        }
    });

    const setStage = (entries, stage, notify = false) => guard(async () => {
        try {
            const result = await useStore.getState().setCampaignApplicantMeta(campaign.id, entries.map(e => e.key), { stage });
            if (stage === 'declined' && notify) {
                await Promise.allSettled(result.done.map(k => notifySpecificUser(
                    k, `About ${campaign.title}`, `Thanks for applying to "${campaign.title}". You weren't picked this time, but keep an eye out for the next one.`, '/creator-dashboard', 'campaign'
                )));
            }
            const label = stage === 'declined' ? 'Marked as not selected.' : stage === 'shortlisted' ? 'Marked as considering.' : 'Moved back to applied.';
            reportPartial(result, label);
            setChecked(new Set());
        } catch {
            addToast('Check your connection and try again.', 'error', { title: "Couldn't change their status" });
        }
    });

    const savePayout = async (entries, payout, notify) => {
        try {
            const result = await useStore.getState().setCampaignPayout(campaign.id, entries.map(e => e.key), payout);
            if (notify) {
                await Promise.allSettled(result.done.map(k => notifySpecificUser(
                    k, 'Payment sent', `We've sent ${payout.amount ? inr(payout.amount) : 'your payment'} for "${campaign.title}". Thanks for the great work!`, creatorCampaignPath(campaign.id), 'campaign'
                )));
            }
            const added = result.spends.filter(s => s === 'added' || s === 'updated').length;
            reportPartial(result, `${entries.length === 1 ? 'Marked as paid' : `${result.done.length} marked as paid`}${added ? ', and in Spends' : ''}.`);
            setChecked(new Set());
        } catch {
            addToast('Check your connection and try again.', 'error', { title: 'Payment not saved' });
            throw new Error('payout failed');
        }
    };

    const unpay = (entry) => guard(async () => {
        try {
            const { spends } = await useStore.getState().setCampaignPayout(campaign.id, [entry.key], null);
            addToast(spends.includes('cancelled') ? 'Payment undone. Its Spend is marked cancelled.' : 'Payment undone.', 'success');
        } catch {
            addToast('Check your connection and try again.', 'error', {
                title: "Couldn't undo the payment",
                action: { label: 'Try again', onClick: () => unpay(entry) },
            });
        }
    });

    // The server tells each creator (email, push and the in-app alert). Runs in the background,
    // so the next review doesn't wait on it.
    const tellCreators = async (items, statusValue, reason) => {
        const told = await notifyEvent('submission-reviewed', {
            campaignId: campaign.id,
            campaignPath: creatorCampaignPath(campaign.id),
            reviews: items.map(({ entry, task }) => ({ uid: entry.key, taskId: task.id, taskTitle: task.title, status: statusValue === 'approved' ? 'approved' : 'changes', reason })),
        }).catch(() => null);
        if (!told?.success) {
            await Promise.allSettled(items.map(({ entry, task }) => notifySpecificUser(
                entry.key,
                statusValue === 'approved' ? 'Task approved' : 'Changes requested on your task',
                statusValue === 'approved'
                    ? `Your submission for "${task.title}" has been approved. Great work!`
                    : `Your submission for "${task.title}" needs a few changes: ${reason}`,
                creatorCampaignPath(campaign.id),
                'campaign'
            )));
        }
    };

    const review = async (items, statusValue, reason = '') => {
        // items: [{ entry, task }]
        try {
            await useStore.getState().reviewTaskSubmissions(campaign.id, items.map(({ entry, task }) => ({
                taskId: task.id, creatorUid: entry.key, keys: creatorKeys(entry.creator), status: statusValue, rejectionReason: reason,
            })));
        } catch {
            addToast('Check your connection and try again.', 'error', { title: items.length === 1 ? `${items[0].entry.creator.name || 'Review'} not saved` : 'Review not saved' });
            throw new Error('review failed');
        }
        tellCreators(items, statusValue, reason);
        addToast(statusValue === 'approved' ? (items.length === 1 ? 'Approved.' : `${items.length} submissions approved.`) : 'Feedback sent.', 'success');
    };

    // Approvals don't lock the tab: the row shows as approved at once and saves on its own,
    // so the team can go down the list without waiting on each one.
    const approveKey = (entry, task) => `${entry.key}|${task.id}`;
    const approveItems = async (items) => {
        const fresh = items.filter(i => !approving[approveKey(i.entry, i.task)]);
        if (!fresh.length) return;
        const keys = fresh.map(i => approveKey(i.entry, i.task));
        setApproving(cur => ({ ...cur, ...Object.fromEntries(keys.map(k => [k, true])) }));
        try {
            await review(fresh, 'approved');
        } catch {
            // review() already said what went wrong; the rows go back to "To review".
        } finally {
            setApproving(cur => {
                const next = { ...cur };
                keys.forEach(k => { delete next[k]; });
                return next;
            });
        }
    };
    const approve = (entry, task) => approveItems([{ entry, task }]);
    const toggleTask = (id) => setCollapsedTasks(cur => {
        const next = new Set(cur);
        if (next.has(id)) next.delete(id); else next.add(id);
        return next;
    });

    // From "Add completed work": add anyone new to the campaign, then mark their deliverables done.
    const saveCompleted = async ({ adds, items, guests: newGuests = [], welcome, sheet }) => {
        try {
            const guestWork = newGuests.length ? await useStore.getState().addSheetGuests(campaign.id, newGuests, { sheet }) : 0;
            let added = [];
            if (adds.length) {
                const result = await useStore.getState().bulkShortlistCreators(campaign.id, adds.map(e => e.key), true);
                added = adds.filter(e => result.done.includes(e.key));
                const failed = new Set(result.failed);
                items = items.filter(i => !failed.has(i.creatorUid));
            }
            const done = items.length ? await useStore.getState().markDeliverablesDone(campaign.id, items, { sheet }) : 0;
            const both = items.length - done; // done in the app already: now marked from the sheet too
            addToast([
                added.length && `${added.length} added to the campaign`,
                done && `${done} deliverable${done === 1 ? '' : 's'} marked done`,
                both > 0 && `${both} done in the app and the sheet`,
                guestWork > 0 && `${newGuests.length} not on Newbi added (invite them from Not on Newbi)`,
            ].filter(Boolean).join(' · ') || 'Nothing to change.', 'success');
            if (welcome && added.length) await sendWelcome(added);
        } catch (error) {
            addToast('Check your connection and try again.', 'error', { title: "Couldn't save the completed work" });
            throw error;
        }
    };

    // Sheet guests who have joined Newbi since: their account takes the sheet work.
    const linkGuests = async (links) => {
        try {
            const adds = links.filter(l => !isSelected(campaign, l.account)).map(l => l.creatorUid);
            if (adds.length) await useStore.getState().bulkShortlistCreators(campaign.id, Array.from(new Set(adds)), true);
            await useStore.getState().linkSheetGuests(campaign.id, links);
            addToast(`${links.length} moved to their Newbi account${links.length === 1 ? '' : 's'}.`, 'success');
        } catch (error) {
            addToast('Check your connection and try again.', 'error', { title: "Couldn't move their work" });
            throw error;
        }
    };

    const copyList = (entries, kind) => {
        const list = entries.map(a => (kind === 'handles'
            ? (creatorHandle(a.creator) ? `@${creatorHandle(a.creator)}` : null)
            : (a.creator.phone ? normalizePhoneNumber(a.creator.phone) : null))).filter(Boolean);
        if (!list.length) { addToast(kind === 'handles' ? 'No Instagram handles to copy.' : 'No phone numbers to copy.', 'info'); return; }
        copyToClipboard(list.join(', '));
        addToast(`${list.length} ${kind === 'handles' ? 'handles' : 'phone numbers'} copied.`, 'success');
    };

    const askSelect = (entries) => {
        const left = spots.hasSpots ? spots.spotsLeft : null;
        setConfirmToggle(true);
        setConfirm({
            kind: 'select',
            entries,
            title: entries.length === 1 ? `Shortlist ${entries[0].creator.name || 'this creator'}?` : `Shortlist ${entries.length} creators?`,
            message: (
                <>
                    They can then see and submit the deliverables in the campaign{campaign.whatsappLink ? ', and get the WhatsApp group link' : ''}.
                    {!campaign.whatsappLink && <span className="mt-2 block text-[13px] text-gray-500">No WhatsApp group link yet. Add one in the editor to include it in the welcome.</span>}
                    {spots.hasSpots && spots.totalSpots && selectedCount + entries.length > spots.totalSpots && (
                        <span className="mt-2 block font-semibold text-amber-600 dark:text-amber-300">
                            That makes {selectedCount + entries.length} selected for {spots.totalSpots} spots{left !== null ? ` (${left} left)` : ''}.
                        </span>
                    )}
                </>
            ),
            confirmLabel: 'Shortlist',
            toggleLabel: 'Send the welcome: email, WhatsApp and the app',
        });
    };
    const askDecline = (entries) => {
        setConfirmToggle(false);
        setConfirm({
            kind: 'decline',
            entries,
            title: entries.length === 1 ? 'Mark as not selected?' : `Mark ${entries.length} as not selected?`,
            message: 'They stay in the list under “Not selected”, and you can change this later.',
            confirmLabel: 'Not selected',
            tone: 'danger',
            toggleLabel: 'Send a polite “not this time” note',
        });
    };
    const askUnselect = (entries) => {
        setConfirm({
            kind: 'unselect',
            entries,
            title: entries.length === 1 ? `Remove ${entries[0].creator.name || 'this creator'} from the campaign?` : `Remove ${entries.length} creators from the campaign?`,
            message: 'They lose access to the deliverables. Anything they already submitted is kept.',
            confirmLabel: 'Remove',
            tone: 'danger',
        });
    };
    const askApproveAll = (task, items) => {
        setConfirm({
            kind: 'approveAll',
            task,
            items,
            title: `Approve ${items.length} submission${items.length === 1 ? '' : 's'}?`,
            message: `Everything waiting for review on “${task.title}” is approved and each creator is told.`,
            confirmLabel: 'Approve all',
            tone: 'success',
        });
    };
    const setTaskPhase = (task, phase) => guard(async () => {
        try {
            await useStore.getState().setTaskWindow(campaign.id, task.id, phase);
            addToast(phase === 'open' ? `“${task.title}” is open: shortlisted creators can submit it now.` : `“${task.title}” is closed. Creators see what they sent and its status.`, 'success');
        } catch {
            addToast("Couldn't change it. Please try again.", 'error');
        }
    });

    // A submission sent by mistake (or at random): remove it, so the deliverable is "not started" again.
    const askRemoveSubmission = (entry, task) => {
        const who = entry.orphan ? 'this person' : (entry.creator.name || 'this creator');
        setConfirm({
            kind: 'removeSubmission',
            entry,
            task,
            title: 'Delete this submission?',
            message: `${who}’s submission for “${task.title}” is removed, with its link and screenshot. They can submit again. This can’t be undone.`,
            confirmLabel: 'Delete submission',
            tone: 'danger',
        });
    };
    const removeSubmission = (entry, task) => guard(async () => {
        try {
            await useStore.getState().deleteTaskSubmissions(campaign.id, [{ taskId: task.id, keys: [...creatorKeys(entry.creator), entry.key] }]);
            addToast('Submission deleted.', 'success');
        } catch {
            addToast('Check your connection and try again.', 'error', {
                title: "Couldn't delete the submission",
                action: { label: 'Try again', onClick: () => removeSubmission(entry, task) },
            });
        }
    });

    const runConfirm = async () => {
        const c = confirm;
        if (!c) return;
        if (c.kind === 'select') await selectEntries(c.entries, confirmToggle);
        if (c.kind === 'decline') await setStage(c.entries, 'declined', confirmToggle);
        if (c.kind === 'unselect') await unselectEntries(c.entries);
        if (c.kind === 'approveAll') approveItems(c.items);
        if (c.kind === 'removeSubmission') await removeSubmission(c.entry, c.task);
        setConfirm(null);
    };

    const openEntry = openKey ? byKey.get(openKey) : null;

    const exportSpec = () => ({
        filename: `${(campaign.title || 'campaign').replace(/[^\w-]+/g, '_').slice(0, 40)}_applicants_${fileDate()}`,
        sheetName: 'Applicants',
        title: `${campaign.title || 'Campaign'} · applicants`,
        subtitle: exportSubtitle(visible.length, 'applicant', stageFilter !== 'all' ? stageMeta(stageFilter).label : null),
        rows: visible,
        totals: { paid: true },
        columns: [
            { header: 'Newbi ID', value: a => newbiIdOf(a.creator) },
            { header: 'Name', width: 24, value: a => a.creator.name || '' },
            { header: 'Instagram', value: a => (creatorHandle(a.creator) ? `@${creatorHandle(a.creator)}` : '') },
            { header: 'Followers', type: 'number', value: a => a.criteria.followers },
            { header: 'City', value: a => a.creator.city || '' },
            { header: 'Phone', value: a => a.creator.phone || '' },
            { header: 'Email', width: 28, value: a => a.creator.email || '' },
            { header: 'Stage', value: a => stageMeta(a.stage).label },
            { header: 'Meets criteria', value: a => (a.criteria.eligible ? 'Yes' : 'No') },
            { header: 'Niche match', value: a => (a.criteria.nicheMatch ? 'Yes' : '') },
            { header: 'Tasks approved', type: 'number', value: a => a.progress.approved },
            { header: 'Tasks to review', type: 'number', value: a => a.progress.toReview },
            { header: 'Paid', key: 'paid', type: 'money', value: a => (a.payout?.status === 'paid' ? Number(a.payout.amount) || 0 : null) },
            { header: 'Paid on', type: 'date', value: a => (a.payout?.status === 'paid' ? a.payout.paidAt || null : null) },
            { header: 'Payment note', value: a => a.payout?.note || '' },
        ],
    });

    /* ---------- pieces ---------- */

    const primaryAction = (a) => {
        if (a.stage === 'review') return <Button size="sm" variant="secondary" onClick={() => setParam('creator', a.key)} className="h-10"><Inbox size={13} className="text-amber-500" /> Review {a.progress.toReview}</Button>;
        if (a.stage === 'approved') return <Button size="sm" variant="success" onClick={() => setPayTo([a])} className="h-10"><Wallet size={13} /> Mark paid</Button>;
        if (a.stage === 'paid') return <Badge tone="teal" className="h-8 px-3 text-[12px]"><Wallet size={11} /> {inr(a.payout?.amount)}</Badge>;
        if (a.stage === 'selected') {
            const wa = waNumber(a.creator.phone);
            return wa
                ? <Button as="a" size="sm" variant="secondary" href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" className="h-10"><MessageCircle size={13} className="text-emerald-500" /> Chat</Button>
                : <Button size="sm" variant="secondary" onClick={() => setMessageTo([a])} className="h-10"><Send size={13} /> Message</Button>;
        }
        return <Button size="sm" variant="accent" onClick={() => askSelect([a])} disabled={busy} className="h-10"><UserCheck size={13} /> Shortlist</Button>;
    };

    const tasksTab = (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <SegmentedTabs value={taskFilter} onChange={setTaskFilter} items={Object.entries(TASK_FILTERS).map(([value, f]) => ({
                    value, label: f.label, count: filterCounts[value], highlight: value === 'review' && totalToReview > 0,
                }))} />
                <div className="flex flex-wrap items-center gap-2">
                    {tasks.length > 0 && (
                        <Button variant="secondary" onClick={() => setDoneOpen(true)} className="h-11"><CheckCheck size={14} /> Add completed work</Button>
                    )}
                    {guests.length > 0 && (
                        <Button variant="secondary" onClick={() => setGuestsOpen(true)} className="h-11"><UserPlus size={14} /> Not on Newbi · {guests.length}</Button>
                    )}
                    {tasks.length > 0 && (
                        <ExportMenu
                            getSpec={() => deliverablesSheetSpec(campaign, deliverableEntries, { fileDate, exportSubtitle })}
                            label="Download sheet"
                            hint="One row per creator: each deliverable's status, link and date. No phone or email"
                        />
                    )}
                    <Button variant="secondary" onClick={() => onEdit(campaign)} className="h-11"><Pencil size={14} /> Edit deliverables</Button>
                </div>
            </div>
            {tasks.length === 0 ? (
                <Card className="rounded-2xl">
                    <EmptyState icon={Layers} title="No deliverables yet" description="Add the stories, reels or posts selected creators should make." action={<Button variant="accent" onClick={() => onEdit(campaign)}>Add deliverables</Button>} />
                </Card>
            ) : selectedCount === 0 && !hasSubmissions ? (
                <Card className="rounded-2xl">
                    <EmptyState icon={UserCheck} title="Nobody selected yet" description="Select creators from the applicants, and their submissions show up here." action={<Button variant="accent" onClick={() => setParam('tab', 'applicants')}>Go to applicants</Button>} />
                </Card>
            ) : tasks.map((task, idx) => {
                const rows = deliverableRows.get(task.id) || [];
                // An approval still saving already counts as approved.
                const statusOf = (r) => (approving[approveKey(r.a, task)] ? 'approved' : r.item?.status || 'not_started');
                const pending = rows.filter(r => statusOf(r) === 'submitted');
                const approved = rows.filter(r => statusOf(r) === 'approved').length;
                const shown = rows.filter(r => TASK_FILTERS[taskFilter].test(statusOf(r)));
                const collapsed = collapsedTasks.has(task.id || idx);
                const TypeIcon = taskTypeOf(task.taskType).icon;
                const due = daysUntil(task.deadline);
                if (taskFilter !== 'all' && shown.length === 0) return null;
                return (
                    <Card key={task.id || idx} className="overflow-hidden rounded-2xl">
                        <div className={cn('flex flex-wrap items-center gap-3 p-4', !collapsed && 'border-b border-black/[0.06] dark:border-white/[0.06]')}>
                            <button type="button" onClick={() => toggleTask(task.id || idx)} aria-expanded={!collapsed} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                                <ChevronDown size={16} className={cn('shrink-0 text-gray-400 transition-transform', collapsed && '-rotate-90')} />
                                <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', accent('pink').chip)}><TypeIcon size={18} /></span>
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-[15px] font-bold">{task.title || `Deliverable ${idx + 1}`}</span>
                                    <span className="flex flex-wrap items-center gap-x-2.5 text-[12px] text-gray-500">
                                        <span>{platformOf(task.platform).label}</span>
                                        {!isRequiredTask(task) && <span>Optional</span>}
                                        {task.deadline && <span className={cn(due !== null && due < 0 && 'font-semibold text-rose-600 dark:text-rose-300')}>Due {formatDay(task.deadline)}</span>}
                                        <span>{approved} of {rows.length} approved</span>
                                        {pending.length > 0 && <span className="font-semibold text-amber-600 dark:text-amber-300">{pending.length} to review</span>}
                                        {taskWindow(task) === 'upcoming' && (task.openCities || []).length > 0
                                            ? <Badge tone="green">{`Open in ${task.openCities.join(', ')}`}</Badge>
                                            : { open: <Badge tone="green">Open for submissions</Badge>, upcoming: <Badge tone="gray">Not open yet</Badge>, closed: <Badge tone="gray">Closed</Badge> }[taskWindow(task)]}
                                    </span>
                                </span>
                            </button>
                            <div className="flex items-center gap-2">
                                {/* Deliverables open one at a time, and the team closes each when it's done. */}
                                <Button
                                    size="sm"
                                    variant={taskWindow(task) === 'upcoming' ? 'accent' : 'secondary'}
                                    onClick={() => setTaskPhase(task, taskWindow(task) === 'open' ? 'closed' : 'open')}
                                    disabled={busy}
                                    className="h-10"
                                >
                                    {{ open: <><Lock size={14} /> Close</>, upcoming: <><Unlock size={14} /> {(task.openCities || []).length ? 'Open everywhere' : 'Open submissions'}</>, closed: <><Unlock size={14} /> Reopen</> }[taskWindow(task)]}
                                </Button>
                                {pending.length > 1 && (
                                    <Button size="sm" variant="success" onClick={() => askApproveAll(task, pending.map(r => ({ entry: r.a, task })))} className="h-10"><CheckCheck size={14} /> Approve all {pending.length}</Button>
                                )}
                                <Button size="sm" variant="ghost" onClick={() => onCopyTaskLink(campaign.id, task.id)} aria-label="Copy task link" className="h-10 w-10 px-0"><Share2 size={14} /></Button>
                            </div>
                        </div>
                        {!collapsed && <ul className="divide-y divide-black/[0.05] dark:divide-white/[0.05]">
                            {shown.map((row) => {
                                const { a, item } = row;
                                const st = statusOf(row);
                                const saving = Boolean(approving[approveKey(a, task)]);
                                const sub = item?.sub;
                                const link = sub?.contentLink && /^https?:\/\//i.test(sub.contentLink) ? sub.contentLink : sub?.proofUrl;
                                const wa = waNumber(a.creator.phone);
                                return (
                                    <li key={a.key} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center">
                                        <button type="button" onClick={() => !a.orphan && setParam('creator', a.key)} disabled={a.orphan} className="flex min-w-0 flex-1 items-center gap-3 text-left disabled:cursor-default">
                                            <Avatar src={creatorPhotoOf(a.creator)} name={a.creator.name || a.creator.instagram || '?'} size={36} />
                                            <span className="min-w-0">
                                                <span className="block truncate text-[14px] font-semibold">
                                                    {a.creator.guest ? (a.creator.name || `@${a.creator.instagram}`) : a.orphan ? (sub?.test ? `Test by ${sub.tester || 'a developer'}` : 'No creator profile linked') : a.creator.name || 'Creator'}
                                                </span>
                                                {a.creator.guest && <span className="block truncate text-[12px] text-gray-500">{[a.creator.name && a.creator.instagram && `@${a.creator.instagram}`, 'Not on Newbi yet, from a sheet'].filter(Boolean).join(' · ')}</span>}
                                                {a.orphan && !a.creator.guest && !sub?.test && <span className="block truncate font-mono text-[11px] text-gray-400" title="Their login ID. Run scripts/migrate-creators-to-uid.mjs to link their old profile.">Login {a.key.slice(0, 10)}…</span>}
                                                <span className="flex flex-wrap items-center gap-x-2 text-[12px] text-gray-500">
                                                    <Badge tone={st === 'approved' ? 'green' : st === 'submitted' ? 'amber' : st === 'rejected' ? 'rose' : 'gray'}>
                                                        {st === 'approved' ? 'Approved' : st === 'submitted' ? 'To review' : st === 'rejected' ? 'Changes asked' : 'Not started'}
                                                    </Badge>
                                                    {saving && <span>Saving…</span>}
                                                    {sub?.submittedAt && <span>{formatDay(sub.submittedAt)}</span>}
                                                    {sub?.test && <Badge tone="violet">Test</Badge>}
                                                    {!a.orphan && !sub?.test && !isSelected(campaign, a.creator) && a.stage !== 'paid' && <Badge tone="gray">Not shortlisted</Badge>}
                                                </span>
                                            </span>
                                        </button>
                                        <div className="flex items-center gap-2 sm:justify-end">
                                            {link && (
                                                <Button as="a" size="sm" variant="secondary" href={link} target="_blank" rel="noopener noreferrer" className="h-10"><ExternalLink size={13} /> View</Button>
                                            )}
                                            {st === 'submitted' && (
                                                <>
                                                    <Button size="sm" variant="success" onClick={() => approve(a, task)} className="h-10 flex-1 sm:flex-none"><Check size={14} /> Approve</Button>
                                                    <Button size="sm" variant="secondary" onClick={() => setChanges({ entry: a, task })} className="h-10 flex-1 sm:flex-none"><X size={14} /> Changes</Button>
                                                </>
                                            )}
                                            {sub && (
                                                <Button size="sm" variant="ghost" onClick={() => askRemoveSubmission(a, task)} disabled={busy || saving} aria-label="Delete submission" title="Delete submission" className="h-10 w-10 px-0 text-gray-400 hover:text-rose-600 dark:hover:text-rose-300"><Trash2 size={15} /></Button>
                                            )}
                                            {st === 'not_started' && wa && (
                                                <Button
                                                    as="a" size="sm" variant="ghost" target="_blank" rel="noopener noreferrer" className="h-10"
                                                    href={`https://wa.me/${wa}?text=${encodeURIComponent(`Hi ${a.creator.name || ''}! A quick reminder about "${task.title}" for ${campaign.title}${task.deadline ? `, due ${formatDay(task.deadline)}` : ''}. Send it in from your Creator Studio when it's live.`)}`}
                                                >
                                                    <MessageCircle size={13} className="text-emerald-500" /> Nudge
                                                </Button>
                                            )}
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>}
                    </Card>
                );
            })}
            {taskFilter !== 'all' && filterCounts[taskFilter] === 0 && tasks.length > 0 && (selectedCount > 0 || hasSubmissions) && (
                <Card className="rounded-2xl">
                    <EmptyState icon={CheckCheck} tone="green" title={TASK_FILTERS[taskFilter].empty} description={TASK_FILTERS[taskFilter].hint} action={<Button onClick={() => setTaskFilter('all')}>See everyone</Button>} />
                </Card>
            )}
        </div>
    );

    const settingsRow = (label, hint, checkedValue, onChange) => (
        <div className="py-2">
            <Toggle label={label} hint={hint} checked={checkedValue} onChange={(v) => { if (busyId !== campaign.id) onChange(v); }} />
        </div>
    );

    const briefTab = (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
            <Card className="rounded-2xl p-5">
                <h3 className="text-[15px] font-bold">Brief</h3>
                {campaign.description ? (
                    <div className="prose prose-sm mt-3 max-w-none text-gray-700 dark:prose-invert dark:text-zinc-300 [&_a]:text-sky-600" dangerouslySetInnerHTML={{ __html: stripPastedStyles(campaign.description) }} />
                ) : !campaign.briefFiles?.length && <p className="mt-2 text-[13px] text-gray-500">No brief yet.</p>}
                <BriefFilesList campaign={campaign} />
                {tasks.length > 0 && (
                    <>
                        <h3 className="mt-6 text-[15px] font-bold">Deliverables</h3>
                        <ul className="mt-2 space-y-1.5">
                            {tasks.map((t, i) => (
                                <li key={t.id || i} className="text-[13px]">
                                    <div className="flex items-center gap-2">
                                        <span className={cn('h-1.5 w-1.5 rounded-full', accent('pink').dot)} />
                                        <span className="font-semibold">{t.title}</span>
                                        <span className="text-gray-500">{[platformOf(t.platform).label, !isRequiredTask(t) ? 'optional' : null, t.deadline ? `due ${formatDay(t.deadline)}` : null].filter(Boolean).join(' · ')}</span>
                                    </div>
                                    <BriefFilesList campaign={campaign} task={t} />
                                </li>
                            ))}
                        </ul>
                    </>
                )}
                <Button variant="secondary" onClick={() => onEdit(campaign)} className="mt-5 h-11"><Pencil size={14} /> Edit campaign</Button>
            </Card>
            <div className="space-y-4">
                <ScriptPicksCard campaign={campaign} applicants={applicants} />
                <Card className="rounded-2xl p-5">
                    <h3 className="mb-1 text-[15px] font-bold">Settings</h3>
                    <div className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                        {settingsRow('Accepting applications', status === 'draft' ? 'Draft: turning this on publishes it' : 'Open campaigns take new applicants', status === 'open', (v) => onSetStatus(campaign, v ? 'Open' : 'Closed'))}
                        {settingsRow('Apply from the website', 'From the public campaign page', campaign.websiteApplyEnabled !== false, (v) => onPatch(campaign, { websiteApplyEnabled: v }, v ? 'Website applications are on.' : 'Website applications are off.'))}
                        {settingsRow('Pinned to the top', 'Shows first in lists', Boolean(campaign.isPinned), () => onTogglePin(campaign))}
                    </div>
                </Card>
                <Card className="rounded-2xl p-5">
                    <h3 className="mb-3 text-[15px] font-bold">Share</h3>
                    <div className="grid gap-2">
                        <Button variant="secondary" onClick={() => onCopyLink(campaign.id)} className="h-11 justify-start"><Share2 size={14} /> Copy public link</Button>
                        <Button as={Link} to={`/campaign/${encodeURIComponent(campaign.id)}`} target="_blank" rel="noopener noreferrer" variant="secondary" className="h-11 justify-start"><ExternalLink size={14} /> Open public page</Button>
                        {campaign.whatsappLink && <Button as="a" href={campaign.whatsappLink} target="_blank" rel="noopener noreferrer" variant="secondary" className="h-11 justify-start"><MessageCircle size={14} className="text-emerald-500" /> Creator WhatsApp group</Button>}
                        {status === 'open' && (
                            <Button variant="secondary" onClick={() => onAnnounce(campaign)} disabled={busyId === campaign.id} className="h-11 justify-start">
                                <Megaphone size={14} /> Tell matching creators again
                            </Button>
                        )}
                    </div>
                    {campaign.announcedAt && <p className="mt-2 text-[12px] text-gray-500">Last announced {formatDay(campaign.announcedAt, true)}</p>}
                </Card>
            </div>
        </div>
    );

    const applicantsTab = (
        <div className="space-y-4">
            {autoToCheck.length > 0 && (
                <div className={cn('flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center', accent('teal').border, accent('teal').soft)}>
                    <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', accent('teal').chip)}><Sparkles size={18} /></span>
                    <div className="min-w-0 flex-1">
                        <p className="text-[14px] font-bold">{autoToCheck.length} creator{autoToCheck.length === 1 ? ' was' : 's were'} shortlisted automatically</p>
                        <p className="text-[12px] text-gray-600 dark:text-zinc-400">
                            They met the criteria when they applied and already got the welcome. Check their profiles, and remove anyone who isn&apos;t a fit.
                        </p>
                    </div>
                    <div className="flex gap-2">
                        <Button variant="secondary" onClick={() => { setFit('auto'); setQuery(''); setParams({ stage: null }); }} className="h-11 flex-1 sm:flex-none">View them</Button>
                        <Button
                            variant="accent"
                            onClick={() => { setFit('all'); onPatch(campaign, { autoShortlistReviewedAt: new Date().toISOString() }, autoToCheck.length === 1 ? 'Marked as checked.' : `${autoToCheck.length} creators marked as checked.`); }}
                            disabled={busyId === campaign.id}
                            className="h-11 flex-1 sm:flex-none"
                        >
                            <CheckCheck size={14} /> {fit === 'auto' ? 'Done, all checked' : 'Mark as checked'}
                        </Button>
                    </div>
                </div>
            )}
            {qualifyingUndecided.length > 0 && status !== 'closed' && (
                <div className={cn('flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center', accent('pink').border, accent('pink').soft)}>
                    <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', accent('pink').chip)}><Zap size={18} /></span>
                    <div className="min-w-0 flex-1">
                        <p className="text-[14px] font-bold">{qualifyingUndecided.length} applicant{qualifyingUndecided.length === 1 ? ' meets' : 's meet'} the rules</p>
                        <p className="text-[12px] text-gray-600 dark:text-zinc-400">
                            {Number(campaign.minInstagramFollowers) > 0 ? `${formatCount(campaign.minInstagramFollowers)}+ followers` : 'Any follower count'}
                            {!isUniversalCity(campaign.targetCity) ? `, based in ${campaign.targetCity}` : ''}. Shortlist them all at once, go one by one, or upload the client&apos;s picks.
                        </p>
                    </div>
                    <div className="flex gap-2">
                        <Button variant="secondary" onClick={() => { setFit('match'); setParams({ stage: 'applied' }); }} className="h-11 flex-1 sm:flex-none">Review them</Button>
                        <Button variant="accent" onClick={() => askSelect(qualifyingUndecided)} disabled={busy} className="h-11 flex-1 sm:flex-none"><UserCheck size={14} /> Shortlist {qualifyingUndecided.length}</Button>
                    </div>
                </div>
            )}

            <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
                <SearchInput value={query} onChange={setQuery} placeholder="Name, @handle, city or phone" className="xl:w-80 xl:shrink-0" />
                <div className="flex flex-1 items-center gap-2">
                    <Select value={fit} onChange={setFit} label="Fit" className="min-w-0 flex-1 xl:w-48 xl:flex-none" options={[
                        { value: 'all', label: 'Everyone' },
                        { value: 'match', label: 'Meets the rules' },
                        { value: 'below', label: "Doesn't meet them" },
                        ...(autoPicked.length || fit === 'auto' ? [{ value: 'auto', label: 'Shortlisted automatically' }] : []),
                    ]} />
                    <Select value={sort} onChange={setSort} label="Sort" className="hidden min-w-0 flex-1 sm:inline-flex xl:w-48 xl:flex-none" options={SORTS} />
                    <ExportMenu getSpec={() => clientSheetSpec(campaign, applicants, { fileDate, exportSubtitle })} label="Client sheet" hint="Every applicant, no phone or email, with a Shortlist column" />
                    <Button variant="secondary" onClick={() => setUploadOpen(true)} disabled={!applicants.length} className="h-11"><Upload size={14} /><span className="hidden sm:inline">Upload shortlist</span></Button>
                    <ExportMenu getSpec={exportSpec} label="Export" hint="Everything we hold, with phone and email (internal)" className="hidden sm:inline-flex" />
                </div>
            </div>

            <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
                <SegmentedTabs
                    value={stageFilter}
                    onChange={(v) => setParam('stage', v)}
                    items={[
                        { value: 'all', label: 'All', count: applicants.length },
                        ...STAGES.filter(s => counts[s.value] > 0 || s.value === stageFilter || ['applied', 'selected'].includes(s.value)).map(s => ({
                            value: s.value, label: s.label, count: counts[s.value], highlight: s.value === 'review' && counts.review > 0,
                        })),
                    ]}
                />
            </div>

            {applicants.length === 0 ? (
                <Card className="rounded-2xl">
                    <EmptyState
                        icon={Users}
                        title="No applications yet"
                        description={status === 'open' ? 'Share the campaign link with creators, or tell matching creators about it.' : status === 'draft' ? 'Publish the campaign so creators can apply.' : 'Reopen applications to let creators apply.'}
                        action={status === 'open'
                            ? <Button variant="accent" onClick={() => onCopyLink(campaign.id)}><Share2 size={14} /> Copy link</Button>
                            : <Button variant="accent" onClick={() => onSetStatus(campaign, 'Open')}>{status === 'draft' ? 'Publish' : 'Reopen applications'}</Button>}
                    />
                </Card>
            ) : visible.length === 0 ? (
                <Card className="rounded-2xl">
                    <EmptyState icon={Users} title="Nobody here" description="Try another stage, filter or search." action={<Button onClick={() => { setQuery(''); setFit('all'); setParam('stage', null); }}>Show everyone</Button>} />
                </Card>
            ) : (
                <Card className="overflow-hidden rounded-2xl">
                    <div className="flex items-center gap-2 border-b border-black/[0.06] px-2 py-1.5 dark:border-white/[0.06] sm:px-3">
                        <CheckBox
                            checked={allChecked}
                            mixed={!allChecked && checkedEntries.length > 0}
                            onChange={() => setChecked(allChecked ? new Set() : new Set(visible.map(a => a.key)))}
                            label="Select all shown"
                        />
                        <span className="text-[12px] font-semibold text-gray-500">
                            {checkedEntries.length ? `${checkedEntries.length} of ${visible.length} ticked` : `${visible.length} shown`}
                        </span>
                    </div>
                    <ul className="divide-y divide-black/[0.05] dark:divide-white/[0.05]">
                        {visible.map(a => {
                            const c = a.creator;
                            const handle = creatorHandle(c);
                            return (
                                <li key={a.key} className={cn('relative flex items-start gap-1 py-2.5 pl-2 pr-3 transition-colors sm:items-center sm:pl-3', checked.has(a.key) ? accent('pink').soft : 'hover:bg-black/[0.015] dark:hover:bg-white/[0.02]')}>
                                    <CheckBox
                                        checked={checked.has(a.key)}
                                        onChange={(v) => setChecked(prev => { const n = new Set(prev); if (v) n.add(a.key); else n.delete(a.key); return n; })}
                                        label={`Tick ${c.name || 'creator'}`}
                                    />
                                    <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
                                        <button type="button" onClick={() => setParam('creator', a.key)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                                            <Avatar src={creatorPhotoOf(c)} name={c.name} size={42} />
                                            <span className="min-w-0">
                                                <span className="flex items-center gap-1.5">
                                                    <span className="truncate text-[15px] font-bold">{c.name || 'Creator'}</span>
                                                    {c.instagramVerified && <ShieldCheck size={14} className="shrink-0 text-sky-500" aria-label="Instagram verified" />}
                                                </span>
                                                <span className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[12px] text-gray-500">
                                                    {handle && <span className="inline-flex items-center gap-1"><Instagram size={11} /> @{handle}</span>}
                                                    <span className={cn('inline-flex items-center gap-1', !a.criteria.meetsFollowers && 'font-semibold text-amber-600 dark:text-amber-300')}>
                                                        <Users size={11} /> {formatCount(a.criteria.followers)}
                                                    </span>
                                                    <span className={cn('inline-flex items-center gap-1', a.criteria.cityTargeted && !a.criteria.meetsCity && 'font-semibold text-amber-600 dark:text-amber-300')}>
                                                        <MapPin size={11} /> {c.city || 'No city'}
                                                    </span>
                                                </span>
                                            </span>
                                        </button>
                                        <div className="flex flex-wrap items-center gap-1.5 pl-[54px] sm:w-[260px] sm:pl-0">
                                            <StageBadge stage={a.stage} />
                                            {autoAt(a) && chosen(a) && (autoToCheck.includes(a)
                                                ? <Badge tone="amber" title="Shortlisted automatically: met the criteria when they applied. Not checked by the team yet.">Auto · to check</Badge>
                                                : <Badge tone="teal" title="Shortlisted automatically: met the criteria when they applied">Auto</Badge>)}
                                            {a.criteria.eligible ? <Badge tone="green"><Check size={10} strokeWidth={3} /> Meets rules</Badge> : <Badge tone="amber">Below rules</Badge>}
                                            {a.criteria.nicheMatch && <Badge tone="violet"><Sparkles size={10} /> Niche</Badge>}
                                            {referralTiers.get(creatorKey(c)) && <ReferralTierBadge standing={referralTiers.get(creatorKey(c))} />}
                                            {chosen(a) && a.progress.total > 0 && (
                                                <span className="text-[11px] font-semibold text-gray-500">{a.progress.approved}/{a.progress.total} done</span>
                                            )}
                                        </div>
                                        <div className="flex items-center gap-1 pl-[54px] sm:pl-0">
                                            {primaryAction(a)}
                                            <Button size="sm" variant="ghost" onClick={() => setParam('creator', a.key)} aria-label="Open" className="hidden h-10 w-10 px-0 sm:inline-flex"><ChevronRight size={16} /></Button>
                                        </div>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                </Card>
            )}

            {/* Bulk actions for ticked applicants */}
            {checkedEntries.length > 0 && (
                <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 lg:bottom-4">
                    <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-2 rounded-2xl border border-black/10 bg-white/95 p-2 shadow-2xl backdrop-blur-xl dark:border-white/10 dark:bg-zinc-950/95">
                        <span className="px-2 text-[13px] font-bold">{checkedEntries.length} ticked</span>
                        <div className="ml-auto flex flex-wrap items-center gap-1.5">
                            {checkedEntries.some(a => !chosen(a)) && (
                                <Button size="sm" variant="accent" onClick={() => askSelect(checkedEntries.filter(a => !chosen(a)))} disabled={busy} className="h-10"><UserCheck size={13} /> Shortlist</Button>
                            )}
                            {checkedEntries.some(a => a.stage === 'approved' || a.stage === 'selected' || a.stage === 'review') && (
                                <Button size="sm" variant="success" onClick={() => setPayTo(checkedEntries.filter(a => chosen(a) && a.stage !== 'paid'))} disabled={busy} className="hidden h-10 sm:inline-flex"><Wallet size={13} /> Mark paid</Button>
                            )}
                            <Button size="sm" variant="secondary" onClick={() => setMessageTo(checkedEntries)} className="h-10"><Send size={13} /> Message</Button>
                            {checkedEntries.some(canGetTicket) && (
                                <Button size="sm" variant="secondary" onClick={() => setTicketsFor(checkedEntries.filter(canGetTicket))} className="h-10"><Ticket size={13} /> Tickets</Button>
                            )}
                            <Menu trigger={({ toggle }) => (
                                <Button size="sm" variant="secondary" onClick={toggle} aria-label="More bulk actions" className="h-10 w-10 px-0"><MoreHorizontal size={15} /></Button>
                            )}>
                                {checkedEntries.some(a => a.stage === 'applied' || a.stage === 'declined') && (
                                    <MenuItem icon={Star} onClick={() => setStage(checkedEntries.filter(a => a.stage === 'applied' || a.stage === 'declined'), 'shortlisted')} hint="Your private list; they aren't told">Mark as considering</MenuItem>
                                )}
                                {checkedEntries.some(a => a.stage === 'applied' || a.stage === 'shortlisted') && (
                                    <MenuItem icon={UserX} onClick={() => askDecline(checkedEntries.filter(a => a.stage === 'applied' || a.stage === 'shortlisted'))}>Mark as not selected</MenuItem>
                                )}
                                {checkedEntries.some(a => a.stage === 'shortlisted' || a.stage === 'declined') && (
                                    <MenuItem icon={Undo2} onClick={() => setStage(checkedEntries.filter(a => a.stage === 'shortlisted' || a.stage === 'declined'), null)}>Move back to applied</MenuItem>
                                )}
                                {checkedEntries.some(a => chosen(a)) && (
                                    <MenuItem icon={MailCheck} onClick={() => resendWelcome(checkedEntries.filter(a => chosen(a)))} hint="Email, WhatsApp and the app, with the group link">Send the welcome again</MenuItem>
                                )}
                                {checkedEntries.some(a => chosen(a) && a.stage !== 'paid') && (
                                    <MenuItem icon={Wallet} onClick={() => setPayTo(checkedEntries.filter(a => chosen(a) && a.stage !== 'paid'))}>Mark paid</MenuItem>
                                )}
                                <MenuItem icon={Instagram} onClick={() => copyList(checkedEntries, 'handles')}>Copy Instagram handles</MenuItem>
                                <MenuItem icon={Phone} onClick={() => copyList(checkedEntries, 'phones')} hint="For a WhatsApp broadcast list">Copy phone numbers</MenuItem>
                                {checkedEntries.some(a => chosen(a)) && (
                                    <MenuItem icon={UserX} danger onClick={() => askUnselect(checkedEntries.filter(a => chosen(a)))}>Remove from campaign</MenuItem>
                                )}
                            </Menu>
                            <Button size="sm" variant="ghost" onClick={() => setChecked(new Set())} aria-label="Clear ticks" className="h-10 w-10 px-0"><X size={15} /></Button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );

    return (
        <div className="space-y-5 pb-10">
            {/* Header */}
            <div className="flex items-center gap-2">
                <button type="button" onClick={onBack} className="-ml-2 flex h-10 items-center gap-1.5 rounded-xl px-2 text-[13px] font-semibold text-gray-500 hover:text-gray-900 dark:hover:text-white">
                    <ChevronLeft size={16} /> Campaigns
                </button>
                <div className="ml-auto flex items-center gap-2">
                    <ConnectedMenu kind="campaign" item={campaign} buttonClassName="h-10" compact />
                    <Button variant="secondary" onClick={() => onCopyLink(campaign.id)} className="h-10"><Share2 size={14} /><span className="hidden sm:inline">Copy link</span></Button>
                    <Button variant="secondary" onClick={() => onEdit(campaign)} className="h-10"><Pencil size={14} /> Edit</Button>
                    <Menu trigger={({ toggle }) => (
                        <Button variant="secondary" onClick={toggle} aria-label="More campaign actions" className="h-10 w-10 px-0"><MoreHorizontal size={16} /></Button>
                    )}>
                        <MenuItem as={Link} to={`/campaign/${encodeURIComponent(campaign.id)}`} target="_blank" rel="noopener noreferrer" icon={ExternalLink}>Open public page</MenuItem>
                        <MenuItem icon={Ticket} onClick={() => setTicketsFor([])} hint="Newbi passes or official tickets (CSV)">Send tickets</MenuItem>
                        <MenuItem icon={Table2} onClick={() => setTicketSheets(true)} hint="QR links in bulk for POCs, as a spreadsheet">Ticket sheet</MenuItem>
                        {canGiveAccess && <MenuItem icon={ShieldCheck} onClick={() => setAccessOpen(true)} hint="The brand's POCs: shortlist and review only">Client access</MenuItem>}
                        <MenuItem icon={Copy} onClick={() => onDuplicate(campaign)} hint="Opens a copy as a draft">Duplicate</MenuItem>
                        <MenuItem icon={Pin} disabled={busyId === campaign.id} onClick={() => onTogglePin(campaign)}>{campaign.isPinned ? 'Unpin' : 'Pin to top'}</MenuItem>
                        {status === 'open' && <MenuItem icon={Megaphone} disabled={busyId === campaign.id} onClick={() => onAnnounce(campaign)} hint="Email + app notification">Tell matching creators again</MenuItem>}
                        {status === 'draft' && <MenuItem icon={Send} disabled={busyId === campaign.id} onClick={() => onSetStatus(campaign, 'Open')}>Publish</MenuItem>}
                        {status === 'open' && <MenuItem icon={Lock} disabled={busyId === campaign.id} onClick={() => onSetStatus(campaign, 'Closed')}>Close applications</MenuItem>}
                        {status === 'closed' && <MenuItem icon={Unlock} disabled={busyId === campaign.id} onClick={() => onSetStatus(campaign, 'Open')}>Reopen applications</MenuItem>}
                        <div className="my-1 border-t border-black/[0.05] dark:border-white/[0.08]" />
                        <MenuItem icon={Trash2} danger disabled={busyId === campaign.id} onClick={() => onDelete(campaign)}>Delete campaign</MenuItem>
                    </Menu>
                </div>
            </div>

            <Card className="overflow-hidden rounded-2xl">
                <div className="flex flex-col gap-4 p-4 sm:flex-row sm:p-5">
                    <CampaignThumb campaign={campaign} className="aspect-video w-full shrink-0 self-start rounded-xl sm:w-56" />
                    <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                            <CampaignStatusPill campaign={campaign} />
                            {campaign.isPinned && <Badge tone="blue"><Pin size={10} /> Pinned</Badge>}
                            {campaign.websiteApplyEnabled === false && <Badge tone="gray">Website apply off</Badge>}
                            <BrandMark campaign={campaign} />
                        </div>
                        <h2 className="mt-2 text-xl font-extrabold leading-tight tracking-tight sm:text-2xl">{campaign.title || 'Untitled campaign'}</h2>
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-gray-600 dark:text-zinc-300">
                            <span className="inline-flex items-center gap-1.5"><MapPin size={14} className="text-pink-500 dark:text-neon-pink" /> {campaign.targetCity || 'Any city'}</span>
                            {campaign.targetCollege && campaign.targetCollege !== 'Any' && <span className="inline-flex items-center gap-1.5"><GraduationCap size={14} className="text-sky-500" /> {campaign.targetCollege}</span>}
                            {campaign.reward && <span className="inline-flex items-center gap-1.5"><Gift size={14} className="text-emerald-500" /> {campaign.reward}</span>}
                            <span className="inline-flex items-center gap-1.5"><Users size={14} className="text-violet-500" /> {Number(campaign.minInstagramFollowers) > 0 ? `${formatCount(campaign.minInstagramFollowers)}+ followers` : 'Any follower count'}</span>
                            {spots.hasSpots && <span className={cn('inline-flex items-center gap-1.5', spots.isFull && 'font-semibold text-rose-600 dark:text-rose-300')}>{spots.isFull ? 'All spots taken' : `${spots.spotsLeft}${spots.totalSpots ? ` of ${spots.totalSpots}` : ''} spots left`}</span>}
                        </div>
                        {campaign.description && (
                            <div className="mt-3">
                                <div className={cn('prose prose-sm max-w-none text-[13px] text-gray-600 dark:prose-invert dark:text-zinc-400', !showBrief && 'line-clamp-2')} dangerouslySetInnerHTML={{ __html: stripPastedStyles(campaign.description) }} />
                                <button type="button" onClick={() => setShowBrief(v => !v)} className="mt-1 h-8 text-[12px] font-semibold text-pink-600 dark:text-neon-pink">{showBrief ? 'Show less' : 'Read the brief'}</button>
                            </div>
                        )}
                    </div>
                </div>
            </Card>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
                <StatTile icon={Users} tone="blue" label="Applied" value={counts.applied} hint={counts.declined ? `${counts.declined} not selected` : `${applicants.length} in total`} active={stageFilter === 'applied' && tab === 'applicants'} onClick={() => showStage('applied')} />
                <StatTile icon={Star} tone="violet" label="Considering" value={counts.shortlisted} hint="Not told yet" active={stageFilter === 'shortlisted' && tab === 'applicants'} onClick={() => showStage('shortlisted')} />
                <StatTile icon={UserCheck} tone="pink" label="Shortlisted" value={selectedCount} hint={spots.totalSpots ? `of ${spots.totalSpots} spots` : 'Working on deliverables'} active={stageFilter === 'selected' && tab === 'applicants'} onClick={() => showStage('selected')} />
                <StatTile icon={Inbox} tone={totalToReview ? 'amber' : 'gray'} label="To review" value={totalToReview} hint={counts.review ? `From ${counts.review} creator${counts.review === 1 ? '' : 's'}` : 'All caught up'} active={tab === 'deliverables'} onClick={() => setParam('tab', tab === 'deliverables' ? null : 'deliverables')} />
                <StatTile icon={CheckCheck} tone="green" label="Approved" value={counts.approved} hint="Ready to pay" active={stageFilter === 'approved' && tab === 'applicants'} onClick={() => showStage('approved')} />
                <StatTile icon={Wallet} tone="teal" label="Paid" value={inr(paidOut)} hint={`${counts.paid} creator${counts.paid === 1 ? '' : 's'}${campaign.payoutPerCreator ? ` · ${inr(campaign.payoutPerCreator)} each` : ''}`} active={stageFilter === 'paid' && tab === 'applicants'} onClick={() => showStage('paid')} />
            </div>

            <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
                <SegmentedTabs
                    value={tab}
                    onChange={(v) => setParam('tab', v)}
                    items={[
                        { value: 'applicants', label: 'Applicants', count: applicants.length },
                        { value: 'deliverables', label: 'Deliverables', count: totalToReview || undefined, highlight: totalToReview > 0 },
                        ...(campaign.eventId || campaign.eventName || campaign.eventDate || passes.length ? [{ value: 'tickets', label: 'Tickets', count: passes.filter(p => p.status !== 'revoked').length || undefined }] : []),
                        ...(showOutreach ? [{ value: 'outreach', label: 'Outreach' }, { value: 'feedback', label: 'Feedback' }] : []),
                        { value: 'brief', label: 'Brief and settings' },
                    ]}
                />
            </div>

            {tab === 'applicants' ? applicantsTab : tab === 'deliverables' ? tasksTab : tab === 'outreach' ? <OutreachTab campaign={campaign} /> : tab === 'feedback' ? <FeedbackTab campaign={campaign} /> : tab === 'tickets' ? (
                <CampaignTickets campaign={campaign} applicants={applicants} passes={passes} loaded={passesLoaded} error={passesError} onSend={() => setTicketsFor([])} />
            ) : briefTab}

            <ApplicantSheet
                open={Boolean(openEntry)}
                onClose={() => setParam('creator', null)}
                campaign={campaign}
                entry={openEntry}
                referralStanding={openEntry ? referralTiers.get(creatorKey(openEntry.creator)) : null}
                busy={busy}
                onSelect={(e) => askSelect([e])}
                onUnselect={(e) => askUnselect([e])}
                onStage={(e, stage) => (stage === 'declined' ? askDecline([e]) : setStage([e], stage))}
                onPay={(e) => setPayTo([e])}
                onUnpay={unpay}
                onApprove={approve}
                onRequestChanges={(entry, task) => setChanges({ entry, task })}
                onMessage={(e) => setMessageTo([e])}
                onOpenProfile={(c) => setProfile(c)}
                ticket={openEntry ? passFor(passMap, openEntry.creator) : null}
                onSendTicket={(e) => setTicketsFor([e])}
            />

            <TicketSheetsSheet
                open={ticketSheets}
                onClose={() => setTicketSheets(false)}
                campaignId={campaign.id}
                label={campaign.eventName || campaign.title || 'Campaign'}
                categories={passCategoryOptions(campaign)}
                freeCategory
            />

            <TicketsSheet
                open={Boolean(ticketsFor)}
                onClose={() => setTicketsFor(null)}
                campaign={campaign}
                applicants={applicants}
                preselected={ticketsFor || []}
                passes={passes}
            />

            <ShortlistUploadSheet
                open={uploadOpen}
                onClose={() => setUploadOpen(false)}
                campaign={campaign}
                applicants={applicants}
                onShortlist={(entries, welcome) => selectEntries(entries, welcome)}
            />
            <CompletedWorkSheet
                open={doneOpen}
                onClose={() => setDoneOpen(false)}
                campaign={campaign}
                creators={creators}
                applicants={applicants}
                onSave={saveCompleted}
            />
            <InviteGuestsSheet
                open={guestsOpen}
                onClose={() => setGuestsOpen(false)}
                campaign={campaign}
                guests={guests}
                creators={creators}
                onLink={linkGuests}
            />

            {canGiveAccess && <ClientAccessSheet open={accessOpen} onClose={() => setAccessOpen(false)} campaign={campaign} />}
            <MessageSheet open={Boolean(messageTo)} onClose={() => setMessageTo(null)} campaign={campaign} entries={messageTo || []} />
            <PayoutSheet
                open={Boolean(payTo)}
                onClose={() => setPayTo(null)}
                campaign={campaign}
                entries={payTo || []}
                onSave={(payout, notify) => savePayout(payTo || [], payout, notify)}
            />
            <ChangesSheet
                open={Boolean(changes)}
                onClose={() => setChanges(null)}
                title={changes ? `${changes.entry.creator.name || 'Creator'} · ${changes.task.title}` : ''}
                onSend={(reason) => review([changes], 'rejected', reason)}
            />
            <ConfirmSheet
                open={Boolean(confirm)}
                onClose={() => setConfirm(null)}
                title={confirm?.title}
                message={confirm?.message}
                confirmLabel={confirm?.confirmLabel}
                tone={confirm?.tone || 'accent'}
                onConfirm={runConfirm}
                toggle={confirm?.toggleLabel ? { label: confirm.toggleLabel, value: confirmToggle, onChange: setConfirmToggle } : null}
            />
            {profile && <CreatorDetailModal creator={profile} onClose={() => setProfile(null)} />}
        </div>
    );
};

export default CampaignManage;
