import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Instagram from '../../../icons/instagram';
import Trash2 from '../../../icons/trash-2';
import { useStore as useLegacyStore } from '../../../lib/store.js';
import { Button, Sheet, TextInput } from '../../../components/app';
import { CREATOR_NICHE_OPTIONS, COLLAB_OPTIONS, GENDER_IDS } from '../../../lib/creator/options';
import { appPath } from '../../host';
import { callCreatorApi } from '../api';
import { compactCount, handleOf } from '../format';
import { ChoiceChip, FormBlock, Notice } from '../ui';
import { isPresent } from '../../../lib/present';
import { cn } from '../../../lib/utils';
import { HAIR, Heading, MUTED, TEXT_LINK } from './plain';
import JoinCommunitySheet from '../../community/JoinCommunitySheet';
import CompleteProfileSheet from '../../profile/CompleteProfileSheet';
import { CITIES } from '../../community/welcomeForm';
import DetailsStep, { validateDetails } from '../apply/DetailsStep';
import { useInstagramConnect } from '../useInstagramConnect';
import { useT } from '../../../i18n';

/*
 * Profile: contact details are the account's own (the same "Edit profile"
 * sheet as /profile, opened here); city, Instagram and the creator fields are
 * edited in one sheet and saved through the server, which keeps the review
 * status as it is (a new Instagram username is checked again). At the bottom, the creator can delete their
 * creator profile (the server's creator-self-delete); the account stays.
 */

/*
 * A titled list of details: the name of each on the left, yours on the right. Empty ones are
 * left out, and so is the whole list unless it's `always` shown. rows: [{ label, value, href, action }]
 */
const Details = ({ title, action, always, rows, children }) => {
    const shown = rows.filter(r => isPresent(r.value) || r.action);
    if (!shown.length && !always) return null;
    return (
        <section className="space-y-1">
            <Heading title={title}>{action}</Heading>
            <dl className={HAIR}>
                {shown.map(({ label, value, href, action: act }) => (
                    <div key={label} className="flex items-baseline gap-4 py-3">
                        <dt className={cn('w-[5.5rem] shrink-0 text-[14px] sm:w-28', MUTED)}>{label}</dt>
                        <dd className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-4 text-[16px] font-semibold leading-snug [overflow-wrap:anywhere]">
                            {isPresent(value) && (href ? <a href={href} target="_blank" rel="noopener noreferrer" className="underline decoration-black/25 underline-offset-4 hover:decoration-current dark:decoration-white/30">{value}</a> : <span className="min-w-0 whitespace-pre-line">{value}</span>)}
                            {act && <button type="button" onClick={act.onClick} className={cn(TEXT_LINK, '-my-3 !text-[14px]')}>{act.label}</button>}
                        </dd>
                    </div>
                ))}
            </dl>
            {children}
        </section>
    );
};

const bare = (v) => String(v || '').replace(/^@/, '');
const at = (v) => (v ? `@${bare(v)}` : null);
const nichesOf = (c) => {
    const list = Array.isArray(c.niches) && c.niches.length ? c.niches : Array.isArray(c.specializations) && c.specializations.length ? c.specializations : [c.categories].filter(Boolean);
    return list.filter(id => CREATOR_NICHE_OPTIONS.some(n => n.id === id)).slice(0, 3);
};
const nicheLabel = (c) => {
    const labels = nichesOf(c).map(id => (id === 'Others' ? c.customNiche : CREATOR_NICHE_OPTIONS.find(n => n.id === id)?.label)).filter(Boolean);
    return labels.length ? labels.join(', ') : (c.categories || null);
};

const detailsFrom = (c) => ({
    niches: nichesOf(c),
    customNiche: c.customNiche || '',
    cityPageFocus: c.cityPageFocus || '',
    collegeName: c.collegeName || '',
    gender: GENDER_IDS.has(c.gender) ? c.gender : '',
    collaboration: COLLAB_OPTIONS.some(o => o.id === c.doBarter) ? c.doBarter : 'both',
    commercials: c.commercials || '',
    bio: c.bio || '',
    linkedin: c.linkedin || '',
    youtube: c.youtube || '',
    twitter: c.twitter || '',
});

const InstagramSection = ({ creator }) => {
    const t = useT();
    const { available, connect, busy, message } = useInstagramConnect({ creator, returnPath: '/creator/profile' });
    const handle = handleOf(creator.instagram);

    return (
        <Details
            title="Instagram"
            always={available}
            rows={[
                { label: t('Account'), value: handle ? `@${handle}` : null, href: handle ? `https://instagram.com/${handle}` : undefined },
                { label: t('Followers'), value: compactCount(creator.instagramFollowers) },
                { label: t('Verified'), value: creator.instagramVerified ? (creator.instagramVerifiedVia === 'oauth' ? t('Connected with Instagram') : t('Checked by Newbi')) : null },
            ]}
        >
            {message && <Notice tone={message.tone}>{message.text}</Notice>}
            {available && (
                <div className="space-y-3 pt-3">
                    <p className={cn('text-[14px] leading-relaxed', MUTED)}>{t('Connect a Professional (Creator or Business) account so brands see your real follower count.')}</p>
                    <Button variant="secondary" icon={Instagram} loading={busy} onClick={connect}>{t('Connect Instagram')}</Button>
                </div>
            )}
        </Details>
    );
};

/* Deletes the creator profile after a confirm sheet that says what goes and what stays. */
const DeleteCreatorProfile = () => {
    const t = useT();
    const navigate = useNavigate();
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);

    const remove = async () => {
        setBusy(true);
        setError(null);
        const res = await callCreatorApi('creator-self-delete');
        setBusy(false);
        if (!res.ok) return setError(res.error);
        setOpen(false);
        useLegacyStore.getState().addToast?.(t('Your account and passes are still here.'), 'success', { title: t('Creator profile deleted') });
        navigate(appPath('/profile'), { replace: true });
        return undefined;
    };

    return (
        <>
            <div className="border-t border-black/[0.08] pt-4 dark:border-white/[0.1]">
                <button type="button" onClick={() => { setError(null); setOpen(true); }} className={cn(TEXT_LINK, 'text-red-700 dark:text-red-400')}>{t('Delete creator profile')}</button>
                <p className={cn('text-[14px]', MUTED)}>{t('Your Newbi account, passes and tickets stay. You can apply again later.')}</p>
            </div>
            <Sheet
                open={open}
                onClose={() => !busy && setOpen(false)}
                title={t('Delete your creator profile?')}
                subtitle={t('This can’t be undone.')}
                footer={(
                    <div className="space-y-2">
                        {error && <p role="alert" className="text-[14px] font-medium text-red-600 dark:text-red-400">{error}</p>}
                        <Button className="w-full" variant="danger" icon={Trash2} loading={busy} onClick={remove}>{t('Delete creator profile')}</Button>
                        <Button className="w-full" variant="secondary" disabled={busy} onClick={() => setOpen(false)}>{t('Keep it')}</Button>
                    </div>
                )}
            >
                <ul className="list-disc space-y-2 pb-2 pl-5 text-[15px] text-gray-700 dark:text-zinc-300">
                    <li>{t('Your Newbi ID, niches, rates, bio and campaign applications go.')}</li>
                    <li>{t('Your Instagram is unlinked, so its verification goes too.')}</li>
                    <li>{t('Your account, guestlist passes and tickets stay.')}</li>
                </ul>
            </Sheet>
        </>
    );
};

const ProfileTab = ({ creator, profile }) => {
    const t = useT();
    const [editing, setEditing] = useState(false);
    const [contactOpen, setContactOpen] = useState(false);
    const [phoneOpen, setPhoneOpen] = useState(false);
    const [details, setDetails] = useState(() => detailsFrom(creator));
    const [city, setCity] = useState('');
    const [otherCity, setOtherCity] = useState(false);
    const [handle, setHandle] = useState('');
    const [fieldError, setFieldError] = useState(null);
    const [error, setError] = useState(null);
    const [saving, setSaving] = useState(false);
    const currentHandle = handleOf(creator.instagram) || '';
    const [params, setParams] = useSearchParams();

    const openEdit = () => {
        const c = profile?.city || creator.city || '';
        setDetails(detailsFrom(creator));
        setCity(c);
        setOtherCity(Boolean(c) && !CITIES.includes(c));
        setHandle(currentHandle);
        setFieldError(null);
        setError(null);
        setEditing(true);
    };

    // ?edit=details (a badge's "add them now") opens the details sheet straight away.
    useEffect(() => {
        if (params.get('edit') !== 'details') return;
        openEdit();
        const next = new URLSearchParams(params);
        next.delete('edit');
        setParams(next, { replace: true });
        // eslint-disable-next-line
    }, [params]);

    const save = async () => {
        const cleanHandle = handle.trim().replace(/^@+/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/[/?#].*$/, '');
        const invalid = !city.trim() ? { field: 'city', error: t('Add your city.') }
            : !cleanHandle ? { field: 'handle', error: t('Add your Instagram username.') }
                : validateDetails(details, profile?.college);
        setFieldError(invalid);
        if (invalid) return;
        setSaving(true);
        // Gender goes only once picked; the server ignores an empty one.
        const { gender, ...rest } = details;
        const res = await callCreatorApi('creator-apply', { ...rest, ...(gender ? { gender } : {}), city: city.trim(), handle: cleanHandle });
        setSaving(false);
        if (!res.ok) {
            if (res.code === 'connect_required') setError(t('To use a new Instagram account, connect it with "Connect Instagram" on this page.'));
            else if (res.field) setFieldError({ field: res.field, error: res.error });
            else setError(res.error);
            return;
        }
        // The creator and profile listeners pick up the change.
        setEditing(false);
    };

    const cityChoices = city && !CITIES.includes(city) && !otherCity ? [city, ...CITIES] : CITIES;
    const fieldNote = (field) => (fieldError?.field === field ? <p role="alert" className="px-1 text-[13px] font-medium text-red-600 dark:text-red-400">{fieldError.error}</p> : null);

    const collabLabel = COLLAB_OPTIONS.find(o => o.id === creator.doBarter)?.label;
    const collab = collabLabel ? t(collabLabel) : null;

    return (
        <div className="space-y-10 lg:space-y-14">
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-2 lg:gap-16">
                <Details
                    title={t('Creator details')}
                    always
                    action={<button type="button" onClick={openEdit} aria-label={t('Edit creator details')} className={TEXT_LINK}>{t('Edit')}</button>}
                    rows={[
                        { label: t('Niche'), value: nicheLabel(creator) },
                        { label: t('Works on'), value: collab },
                        { label: t('Rate'), value: creator.commercials, action: creator.commercials ? null : { label: t('Add your rate'), onClick: openEdit } },
                        { label: t('About'), value: creator.bio, action: creator.bio ? null : { label: t('Add a short bio'), onClick: openEdit } },
                        { label: t('College'), value: creator.collegeName },
                        { label: t('Gender'), value: GENDER_IDS.has(creator.gender) ? t(creator.gender) : null },
                        { label: 'YouTube', value: at(creator.youtube), href: `https://youtube.com/${at(creator.youtube)}` },
                        { label: 'LinkedIn', value: creator.linkedin || null, href: `https://www.linkedin.com/in/${creator.linkedin}` },
                        { label: 'X', value: at(creator.twitter), href: `https://x.com/${bare(creator.twitter)}` },
                    ]}
                >
                    {(!creator.bio || !creator.commercials) && <p className={cn('pt-2 text-[14px]', MUTED)}>{t('Brands pick creators by their rate and bio. Takes a minute.')}</p>}
                </Details>
                <div className="space-y-10 lg:space-y-14">
                    <InstagramSection creator={creator} />
                    <Details
                        title={t('Contact')}
                        always
                        action={<button type="button" onClick={() => setContactOpen(true)} aria-label={t('Edit contact')} className={TEXT_LINK}>{t('Edit')}</button>}
                        rows={[
                            { label: t('Name'), value: profile?.name || creator.name },
                            { label: t('Email'), value: profile?.email || creator.email },
                            { label: t('Phone'), value: profile?.phone || creator.phone, action: { label: profile?.phoneVerified ? t('Change') : t('Verify'), onClick: () => setPhoneOpen(true) } },
                            { label: t('City'), value: profile?.city || creator.city },
                        ]}
                    />
                </div>
            </div>

            <DeleteCreatorProfile />

            <Sheet
                open={editing}
                onClose={() => setEditing(false)}
                title={t('Creator details')}
                size="full"
                footer={(
                    <div className="space-y-2">
                        {error && <p role="alert" className="text-[14px] font-medium text-red-600 dark:text-red-400">{error}</p>}
                        <Button className="w-full" loading={saving} onClick={save}>{t('Save')}</Button>
                    </div>
                )}
            >
                <div className="space-y-6">
                    <FormBlock label={t('Your city')}>
                        <div className="flex flex-wrap gap-2">
                            {cityChoices.map(c => (
                                <ChoiceChip key={c} selected={city === c && !otherCity} onClick={() => { setOtherCity(false); setCity(c); }} className="py-2">{c}</ChoiceChip>
                            ))}
                            <ChoiceChip selected={otherCity} onClick={() => { setOtherCity(true); setCity(''); }} className="py-2">{t('Other')}</ChoiceChip>
                        </div>
                        {otherCity && <TextInput label={t('City')} value={city} onChange={(e) => setCity(e.target.value)} placeholder={t('e.g. Mysuru')} autoComplete="address-level2" />}
                        {fieldNote('city')}
                    </FormBlock>
                    <FormBlock label={t('Instagram username')} hint={handle.replace(/^@+/, '').trim() !== currentHandle ? t('A new username is checked again: followers and verification come from the new account.') : null}>
                        <TextInput value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="@yourhandle" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
                        {fieldNote('handle')}
                    </FormBlock>
                    <DetailsStep details={details} setDetails={setDetails} profileCollege={profile?.college} fieldError={fieldError} />
                </div>
            </Sheet>

            <JoinCommunitySheet mode="edit" open={contactOpen} onClose={() => setContactOpen(false)} />
            <CompleteProfileSheet
                open={phoneOpen}
                onClose={() => setPhoneOpen(false)}
                required={['phoneVerified']}
                editAll
                title={profile?.phoneVerified ? t('Change phone number') : t('Verify phone number')}
            />
        </div>
    );
};

export default ProfileTab;
