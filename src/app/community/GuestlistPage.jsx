import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import CalendarDays from '../../icons/calendar-days';
import Users from '../../icons/users';
import MapPin from '../../icons/map-pin';
import Mic2 from '../../icons/mic-vocal';
import Ticket from '../../icons/ticket';
import Hourglass from '../../icons/hourglass';
import Minus from '../../icons/minus';
import Plus from '../../icons/plus';
import Pencil from '../../icons/pencil';
import { Button, CARD_TYPES, Field, Section, Sheet, Stat, StatRow, TextInput } from '../../components/app';
import { useAppStore } from '../../lib/store/appStore';
import { passesGet, passesPost } from '../../lib/passesApi';
import { isPresent } from '../../lib/present';
import useDynamicMeta from '../../hooks/useDynamicMeta';
import { useAuthGate, useResumeIntent, INTENTS, clearPendingIntent } from '../auth/AuthGate';
import { useStore as useLegacyStore } from '../../lib/store.js';
import { auth } from '../../lib/firebase';
import { findOtherAccounts } from '../auth/accountMerge';
import CompleteProfileSheet from '../profile/CompleteProfileSheet';
import { missingFields, requirementsFor } from '../profile/requirements';
import { appPath } from '../host';
import { ROW } from '../pages/DetailLayout';
import { ActionBar, BackButton, BarStatus, ExpandedHero, ExpandedMissing, ExpandedPage, ExpandedSkeleton, ExpandedTitle, useCloseExpanded } from '../pages/ExpandedCard';
import { Notice } from '../creator/ui';
import { VenueField, passWhen } from '../passes/passParts';
import GuestlistTaskFields, { validateTask } from './GuestlistTaskFields';
import { plainText, shareLink } from './communityParts';
import { useLearnFrom } from '../home/useLearnFrom';
import { useT } from '../../i18n';

/*
 * /community/g/:id: a guestlist (or an event with its guestlist on). Replaces
 * EventHubModal as a real page, so it can be shared with a proper preview.
 *
 * Register → sign in (resumes here) → only the missing profile fields (name,
 * verified phone) → guests / the guestlist task when there is one → the
 * server issues the pass and sends it (email, WhatsApp, push) → You → Your
 * passes.
 */

// A spot reserved without an account: kept on this device so the page shows it.
const GUEST_PLACE_KEY = (id) => `nb_guestlist_place_${id}`;
const readGuestPlace = (id) => {
    try { return JSON.parse(window.localStorage.getItem(GUEST_PLACE_KEY(id)) || 'null'); } catch { return null; }
};
const saveGuestPlace = (id, place) => {
    try { window.localStorage.setItem(GUEST_PLACE_KEY(id), JSON.stringify(place)); } catch { /* storage blocked */ }
};

const GuestlistPage = ({ overlay = false }) => {
    const t = useT();
    const { id } = useParams();
    // ?claim=…: the signed link in a waitlist offer, which confirms the place without signing in.
    const [searchParams] = useSearchParams();
    const claim = searchParams.get('claim');
    const waitlistRef = useRef(false); // this sign-up joins the waitlist (the list is full)
    const uid = useAppStore(s => s.authUser?.uid);
    const authReady = useAppStore(s => s.authReady);
    const profile = useAppStore(s => s.profile);
    const profileLoaded = useAppStore(s => s.profileLoaded);
    const updateProfile = useAppStore(s => s.updateProfile);
    const gate = useAuthGate();
    const navigate = useNavigate();

    const [gl, setGl] = useState(null);
    const [loadError, setLoadError] = useState('');
    const [step, setStep] = useState(null); // null | 'profile' | 'details' | 'guest' (no account)
    const [contact, setContact] = useState({ name: '', email: '', phone: '' });
    // A spot reserved without an account, remembered on this device.
    const [guestPlace, setGuestPlace] = useState(() => readGuestPlace(id));
    const signInOpen = useLegacyStore(s => s.isAuthOpen);
    const askedSignIn = useRef(false);
    const [wantStart, setWantStart] = useState(false);
    const [guests, setGuests] = useState(1);
    const [guestNames, setGuestNames] = useState([]);
    const [task, setTask] = useState({});
    const [uploading, setUploading] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [profileFields, setProfileFields] = useState(null);

    useLearnFrom(gl ? { key: `guestlist:${id}`, kind: 'guestlist', title: gl.title, lineup: gl.artists } : null);
    useDynamicMeta({ page: 'guestlist', title: gl?.title ? t('{title} | Guestlist', { title: gl.title }) : undefined, description: gl ? plainText(gl.description).slice(0, 160) || undefined : undefined, image: gl?.image || undefined });

    const load = useCallback(async () => {
        const res = await passesGet('guestlist', { id });
        if (res.ok) { setGl(res.data.guestlist); setLoadError(''); return; }
        // Not a guestlist but a ticketed show: open its ticket page instead.
        if (res.ticketsId) { navigate(appPath(`/tickets/${encodeURIComponent(res.ticketsId)}`), { replace: true }); return; }
        setLoadError(res.error);
    }, [id, navigate]);

    useEffect(() => { if (authReady) load(); }, [load, authReady, uid]);

    const me = gl?.me || (!uid ? guestPlace : null);
    // The team asked for a fix on the task: only the task is sent again (their guests stay as they were).
    const fixing = me?.status === 'changes';
    // Signed in without an email (a phone sign-in): the form asks for one, for the pass and updates.
    const needsEmail = Boolean(uid) && profileLoaded && !isPresent(profile?.email);
    const needsDetailsStep = Boolean(gl?.task) || (gl?.perUserLimit || 1) > 1 || needsEmail;

    const submit = async () => {
        setError('');
        const asGuest = step === 'guest';
        // In the order the form asks, so the first thing missing is the first thing said.
        if (asGuest) {
            const wrong = (field, message) => { setError(message); document.getElementById(field)?.focus(); };
            if (contact.name.trim().length < 2) return wrong('guest-name', t('Add your name.'));
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contact.email.trim())) return wrong('guest-email', t('Add a valid email address.'));
            if (contact.phone.replace(/\D/g, '').length < 10) return wrong('guest-phone', t('Add your phone number.'));
        }
        if (gl?.task) {
            const problem = validateTask(gl.task, task);
            if (problem) { setError(problem); return; }
        }
        const names = guestNames.slice(0, guests - 1).map(n => String(n || '').trim());
        // Your own name is already on the list; these slots are for the people with you.
        const own = String((asGuest ? contact.name : profile?.name) || '').trim().toLowerCase();
        if (own && names.some(n => n.toLowerCase() === own)) { setError(t('That’s your name, and you’re already on the list. Add the names of the people coming with you.')); return; }
        const email = contact.email.trim().toLowerCase();
        if (!asGuest && needsEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { setError(t('Add a valid email address.')); return; }
        setSubmitting(true);
        if (!asGuest && needsEmail) {
            // Saved on the account too, unless another account has it (Home's banner offers the merge then).
            try {
                const taken = (await findOtherAccounts(email)).some(m => m.matchedBy?.includes('email'));
                if (!taken) await updateProfile({ email });
            } catch { /* the pass still goes to it */ }
        }
        const body = { guestlistId: id, guests, guestNames: names, taskSubmission: gl?.task ? task : null, ...(!asGuest && needsEmail ? { email } : {}), ...(waitlistRef.current ? { waitlist: true } : {}) };
        const res = asGuest
            ? await passesPost('register-guestlist-guest', { ...body, name: contact.name.trim(), email: contact.email.trim(), phone: contact.phone.trim() })
            : await passesPost('register-guestlist', body);
        setSubmitting(false);
        if (res.ok) {
            setStep(null);
            setTask({});
            const place = { ref: res.data.ref, status: res.data.status, ...(res.data.position ? { position: res.data.position } : {}) };
            if (asGuest) { saveGuestPlace(id, place); setGuestPlace(place); }
            setGl(g => ({ ...g, me: place }));
            if (!asGuest) load();
            return;
        }
        if (res.code === 'PROFILE_INCOMPLETE') {
            setProfileFields(res.missing || requirementsFor('guestlist'));
            setStep('profile');
            return;
        }
        setError(res.error);
        if (['FULL', 'CLOSED'].includes(res.code)) load();
    };

    // After sign-in and the profile check: the guests/task step, or straight to registering.
    const proceed = () => {
        if (needsDetailsStep) setStep('details');
        else submit();
    };

    const start = () => {
        setError('');
        const missing = missingFields(profile, requirementsFor('guestlist'));
        if (missing.length) {
            setProfileFields(requirementsFor('guestlist'));
            setStep('profile');
        } else proceed();
    };

    // Right after sign-in the profile is still loading; start once it's there.
    useEffect(() => {
        if (wantStart && uid && profileLoaded && gl) {
            setWantStart(false);
            if (!gl.me) start();
        }
    }, [wantStart, uid, profileLoaded, gl]); // eslint-disable-line react-hooks/exhaustive-deps

    // Signed in: straight on (a Google sign-in isn't asked for a phone). Signed out: the account
    // sheet (Google, email, phone); closing it without signing in opens the form instead.
    const register = (toWaitlist = false) => {
        waitlistRef.current = toWaitlist === true;
        if (!uid) askedSignIn.current = true;
        gate.run({ type: INTENTS.guestlistRegister, payload: { id } }, () => setWantStart(true), { require: requirementsFor('guestlist') });
    };
    useResumeIntent(INTENTS.guestlistRegister, () => setWantStart(true));
    useEffect(() => {
        if (signInOpen || !askedSignIn.current) return;
        askedSignIn.current = false;
        // Signed in: the intent picks it up. Firebase knows at once; the app's copy of the user
        // can arrive a moment after the sheet closes (a phone code, say), so ask Firebase.
        if (uid || auth?.currentUser) return;
        clearPendingIntent();
        setError('');
        setStep('guest');
    }, [signInOpen, uid]);

    const when = gl ? passWhen({ date: gl.date, time: gl.time }) : null;
    const description = useMemo(() => plainText(gl?.description), [gl?.description]);

    const close = useCloseExpanded(appPath('/explore'));
    const back = !overlay ? <BackButton to={appPath('/explore')}>{t('Explore')}</BackButton> : null;
    const KindIcon = CARD_TYPES.guestlist.icon;

    // In a fragment like the loaded page below, so the sheet stays put when the list arrives.
    if (!gl) {
        return (
            <>
            <ExpandedPage
                overlay={overlay}
                onClose={close}
                back={back}
                label={t('Guestlist')}
                body={loadError
                    ? <ExpandedMissing title={t('Guestlist not found')} message={loadError} action={<Button variant="secondary" to={appPath('/explore')}>{t('See what’s on')}</Button>} />
                    : <ExpandedSkeleton />}
            />
            </>
        );
    }

    const statusChip = gl.past ? t('Ended') : gl.closed ? t('Closed') : gl.full ? t('Full') : gl.spotsLeft !== null && gl.spotsLeft <= 20 ? t('{count} spots left', { count: gl.spotsLeft }) : null;
    const share = () => shareLink({ title: gl.title, url: window.location.href });

    // Confirms a place offered from the waitlist (signed in, or with the link's claim).
    const confirmPlace = async () => {
        setError('');
        setSubmitting(true);
        const res = await passesPost('confirm-waitlist', { guestlistId: id, ...(claim ? { claim } : {}) });
        setSubmitting(false);
        if (!res.ok) { setError(res.error); load(); return; }
        const place = { ref: res.data.ref, status: res.data.status };
        if (!uid) { saveGuestPlace(id, place); setGuestPlace(place); }
        setGl(g => ({ ...g, me: place }));
        if (uid) load();
    };

    // The action bar: your place once you're on the list, otherwise the way on.
    const declined = me?.status === 'declined';
    const confirmed = ['issued', 'pending', 'confirmed'].includes(me?.status);
    const offered = me?.status === 'offered' || (Boolean(claim) && !confirmed);
    const offerUntil = me?.offerExpiresAt ? new Date(me.offerExpiresAt).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';
    const action = offered
        ? <Button className="flex-1" size="lg" icon={Ticket} onClick={confirmPlace} loading={submitting}>{t('Confirm my place')}</Button>
        : me?.status === 'waitlisted'
        ? <BarStatus icon={Hourglass} tone="warn">{me.position ? t('You’re #{n} on the waitlist. We’ll message you if a place opens.', { n: me.position }) : t('You’re on the waitlist. We’ll message you if a place opens.')}</BarStatus>
        : fixing
        ? <Button className="flex-1" size="lg" icon={Pencil} onClick={() => { setError(''); setStep('details'); }}>{t('Send the task again')}</Button>
        : me?.status === 'pending'
        ? <BarStatus icon={Hourglass} tone="warn">{t('Request sent. We’ll send your pass once you’re approved.')}</BarStatus>
        : declined
            ? <BarStatus>{t('The team couldn’t confirm your spot this time.')}</BarStatus>
        : me
            ? (me.ref
                ? <Button className="flex-1" size="lg" icon={Ticket} to={appPath(`/p/${me.ref}`)}>{gl.mode === 'rsvp' ? t('View my spot') : t('Open my pass')}</Button>
                : <Button className="flex-1" size="lg" variant="secondary" to={appPath('/profile')}>{t('See your passes')}</Button>)
            : !gl.open && gl.waitlistOpen
                ? <Button className="flex-1" size="lg" variant="secondary" icon={Hourglass} onClick={() => register(true)} loading={submitting && !step}>{t('Join the waitlist')}</Button>
            : !gl.open
                ? <BarStatus>{gl.past ? t('This event has happened.') : gl.full ? t('This guestlist is full.') : t('This guestlist is closed.')}</BarStatus>
                : <Button className="flex-1" size="lg" icon={KindIcon} onClick={() => register(false)} loading={submitting && !step}>{gl.mode === 'rsvp' ? t('Reserve my spot') : t('Get on the list')}</Button>;
    const bar = <ActionBar onShare={share} shareLabel="Share guestlist">{action}</ActionBar>;

    const hero = (
        <ExpandedHero
            image={gl.image}
            ambientColor={gl.ambientColor}
            icon={KindIcon}
            chips={[{ label: statusChip, tone: gl.open ? 'warn' : 'default' }]}
        />
    );
    const lineUp = (gl.artists || []).join(', ');

    return (
        <>
            <ExpandedPage overlay={overlay} onClose={close} back={back} label={gl.title} hero={hero} bar={bar}>
                <ExpandedTitle place={{ icon: MapPin, label: gl.city }} meta={[{ icon: CalendarDays, label: when }]} title={gl.title}>
                    <StatRow>
                        <Stat label={t('Entry')} value={gl.mode === 'rsvp' ? t('Name on list') : t('QR pass')} icon={KindIcon} tone="accent" />
                        <Stat label={t('Spots left')} value={gl.open && gl.spotsLeft !== null ? gl.spotsLeft : null} icon={Users} allowZero />
                        <Stat label={t('Per person')} value={(gl.perUserLimit || 1) > 1 ? t('Up to {max}', { max: gl.perUserLimit }) : null} icon={Users} />
                    </StatRow>
                </ExpandedTitle>

                {fixing && <Notice tone="warn" title={t('The team asked for a fix')}>{me.fix || t('Check the task below and send it again.')}</Notice>}
                {offered && <Notice tone="warn" title={t('A place is free for you')}>{offerUntil ? t('Confirm it before {time}, or it goes to the next person on the waitlist.', { time: offerUntil }) : t('Confirm it soon, or it goes to the next person on the waitlist.')}</Notice>}
                {!offered && gl.waitlistOpen && !me && <Notice tone="info">{t('This guestlist is full. Join the waitlist and we’ll message you on WhatsApp if a place opens.')}</Notice>}
                {me && !['pending', 'declined', 'changes', 'waitlisted', 'offered'].includes(me.status) && <Notice tone="success" title={t('You’re on the list.')}>{gl.mode === 'rsvp' ? t('Your spot is saved. Give your name at the door.') : t('Show your pass at the gate.')}</Notice>}
                {!me && gl.open && gl.needsApproval && <Notice tone="info">{t('The team reviews requests before sending passes.')}</Notice>}
                {error && !step && <Notice tone="error">{error}</Notice>}

                <Section title={t('Details')}>
                    <div className={`divide-y divide-black/[0.05] px-4 dark:divide-white/[0.06] ${ROW}`}>
                        <Field icon={CalendarDays} label={t('When')} value={when} />
                        <VenueField event={gl} />
                        <Field icon={Mic2} label={t('Line-up')} value={lineUp} />
                    </div>
                </Section>

                {gl.task && (!me || fixing) && (
                    <Section title={t('To get on the list')}>
                        <div className={`${ROW} px-4 py-3.5`}>
                            <p className="text-[15px] font-bold">{gl.task.title || t('A quick task')}</p>
                            {isPresent(gl.task.description) && <p className="mt-1 whitespace-pre-line text-[14px] text-gray-600 dark:text-zinc-400">{gl.task.description}</p>}
                        </div>
                    </Section>
                )}

                <Section title={t('About')}>
                    {description && <p className="whitespace-pre-line text-[15px] leading-relaxed text-gray-700 dark:text-zinc-300">{description}</p>}
                </Section>
            </ExpandedPage>

            <CompleteProfileSheet
                open={step === 'profile'}
                required={profileFields || requirementsFor('guestlist')}
                reason={t('for your pass')}
                onClose={() => setStep(s => (s === 'profile' ? null : s))}
                onComplete={() => setTimeout(proceed, 0)}
            />

            <Sheet
                open={step === 'details' || step === 'guest'}
                onClose={() => !submitting && setStep(null)}
                title={step === 'guest' ? t('Reserve your spot') : fixing ? t('Send the task again') : gl.task ? t('One more step') : (gl.perUserLimit || 1) > 1 ? t('How many of you?') : t('Almost there')}
                subtitle={gl.title}
                // The problem shows with the button: at the end of a long form it was off screen, and the button looked dead.
                footer={<div className="space-y-3">
                    {error && <p role="alert" className="text-[14px] font-medium text-red-600 dark:text-red-400">{error}</p>}
                    <Button className="w-full" size="lg" onClick={submit} loading={submitting} disabled={uploading}>{fixing ? t('Send it') : waitlistRef.current ? t('Join the waitlist') : gl.mode === 'rsvp' ? t('Reserve my spot') : t('Get my pass')}</Button>
                </div>}
            >
                <div className="space-y-6">
                    {step === 'details' && needsEmail && (
                        <TextInput
                            id="account-email"
                            label={t('Email')}
                            type="email"
                            inputMode="email"
                            autoComplete="email"
                            autoCapitalize="none"
                            placeholder="you@example.com"
                            hint={t('Your pass and any updates about the night come here.')}
                            value={contact.email}
                            onChange={(e) => setContact(c => ({ ...c, email: e.target.value }))}
                        />
                    )}
                    {step === 'guest' && (
                        // Closed sign-in: reserve with your details instead. The pass comes by email and WhatsApp.
                        <div className="space-y-3">
                            <TextInput id="guest-name" label={t('Your name')} autoComplete="name" autoCapitalize="words" placeholder={t('Full name')} value={contact.name} onChange={(e) => setContact(c => ({ ...c, name: e.target.value }))} />
                            <TextInput id="guest-email" label={t('Email')} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" placeholder="you@example.com" value={contact.email} onChange={(e) => setContact(c => ({ ...c, email: e.target.value }))} />
                            <TextInput id="guest-phone" label={t('Phone number')} type="tel" inputMode="tel" autoComplete="tel" placeholder="98765 43210" hint={t('Your pass comes here on WhatsApp and to your email.')} value={contact.phone} onChange={(e) => setContact(c => ({ ...c, phone: e.target.value }))} />
                            <button type="button" onClick={() => { setStep(null); register(waitlistRef.current); }} className="min-h-10 text-left text-[13px] font-bold text-gray-700 underline decoration-neon-green decoration-2 underline-offset-4 dark:text-zinc-300">
                                {t('Sign in to keep your passes in the app')}
                            </button>
                        </div>
                    )}
                    {fixing && me.fix && <Notice tone="warn">{me.fix}</Notice>}
                    {!fixing && (gl.perUserLimit || 1) > 1 && (
                        <div className="flex items-center justify-between gap-4">
                            <div>
                                <p className="text-[16px] font-bold">{t('Guests')}</p>
                                <p className="text-[13px] text-gray-600 dark:text-zinc-400">{t('Including you, up to {max}', { max: gl.perUserLimit })}</p>
                            </div>
                            <div className="flex items-center gap-3">
                                <button type="button" aria-label={t('Fewer guests')} disabled={guests <= 1} onClick={() => setGuests(g => Math.max(1, g - 1))} className="flex h-11 w-11 items-center justify-center rounded-full border border-black/[0.1] disabled:opacity-40 dark:border-white/[0.12]"><Minus size={16} /></button>
                                <span className="w-6 text-center text-[20px] font-black tabular-nums">{guests}</span>
                                <button type="button" aria-label={t('More guests')} disabled={guests >= gl.perUserLimit || (gl.spotsLeft !== null && guests >= gl.spotsLeft)} onClick={() => setGuests(g => Math.min(gl.perUserLimit, g + 1))} className="flex h-11 w-11 items-center justify-center rounded-full border border-black/[0.1] disabled:opacity-40 dark:border-white/[0.12]"><Plus size={16} /></button>
                            </div>
                        </div>
                    )}
                    {!fixing && guests > 1 && (
                        <div className="space-y-3">
                            <div>
                                <p className="text-[16px] font-bold">{t('Who’s coming with you?')}</p>
                                <p className="text-[13px] text-gray-600 dark:text-zinc-400">{t('Your name is already on the list, so don’t add it here. Only add the friends coming with you; their names go on the door list. You can leave these blank.')}</p>
                            </div>
                            {Array.from({ length: guests - 1 }, (_, i) => (
                                <TextInput
                                    key={i}
                                    id={`guest-name-${i + 2}`}
                                    label={t('Friend {n}', { n: i + 1 })}
                                    value={guestNames[i] || ''}
                                    onChange={(e) => setGuestNames(list => { const next = [...list]; next[i] = e.target.value; return next; })}
                                    maxLength={80}
                                    autoComplete="off"
                                    autoCapitalize="words"
                                    placeholder={t('Friend’s full name')}
                                />
                            ))}
                        </div>
                    )}
                    {gl.task && <GuestlistTaskFields task={gl.task} value={task} onChange={setTask} onUploading={setUploading} />}
                </div>
            </Sheet>
        </>
    );
};

export default GuestlistPage;
