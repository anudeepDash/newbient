import React, { useState } from 'react';
import UserPlus from '../../../icons/user-plus';
import X from '../../../icons/x';
import { cn } from '../../../lib/utils';
import { monthStartIST, tierProgress } from '../../../lib/creator/referralTiers';
import { appPath } from '../../host';
import { creatorPassId } from '../format';
import { inviteUrl } from '../referral';
import { useT } from '../../../i18n';
import { MUTED, Row } from './plain';

/*
 * "Refer more creators": one row at the end of Openings, for approved creators.
 * It opens Referrals, which has the link and the WhatsApp button.
 * The × hides it on this device for 14 days. It comes back sooner when you
 * reach a new tier or a new month starts; after three dismissals it waits
 * for your next tier.
 */

const HIDE_MS = 14 * 86400000;
const keyFor = (uid) => `newbi.referBanner.${uid}`;

const readDismissal = (uid) => {
    try { return JSON.parse(localStorage.getItem(keyFor(uid)) || 'null'); } catch { return null; }
};

const isHidden = (d, tierId) => {
    if (!d) return false;
    if ((d.tier || null) !== (tierId || null)) return false;
    if (d.count >= 3) return true;
    return Date.now() < d.at + HIDE_MS && d.at >= monthStartIST();
};

const ReferRow = ({ creator, referrals }) => {
    const t = useT();
    const uid = creator.uid || creator.id;
    const approved = referrals?.me?.approved || 0;
    const { tier, next, toNext } = tierProgress(approved);
    const [dismissal, setDismissal] = useState(() => readDismissal(uid));
    const link = inviteUrl(creatorPassId(creator));

    if (creator.profileStatus !== 'approved' || !referrals || referrals.failed || !link) return null;
    if (isHidden(dismissal, tier?.id)) return null;

    const dismiss = () => {
        const prev = dismissal && (dismissal.tier || null) === (tier?.id || null) ? dismissal.count || 0 : 0;
        const d = { at: Date.now(), tier: tier?.id || null, count: prev + 1 };
        try { localStorage.setItem(keyFor(uid), JSON.stringify(d)); } catch { /* private mode: hide for this visit only */ }
        setDismissal(d);
    };
    const title = !tier
        ? t('Invite a creator, become a Scout')
        : next ? (toNext === 1 ? t('1 more creator to {tier}', { tier: next.label }) : t('{n} more creators to {tier}', { n: toNext, tier: next.label })) : t('You’re a {tier}. Keep the top spot.', { tier: tier.label });

    return (
        <Row
            icon={UserPlus}
            title={title}
            to={appPath('/creator/referrals')}
            end={(
                <button type="button" onClick={dismiss} aria-label={t('Hide for now')} className={cn('-mr-3.5 mt-1.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors hover:text-gray-950 dark:hover:text-white', MUTED)}>
                    <X size={16} />
                </button>
            )}
        >
            {next ? t(next.reward) : t('Every creator you bring in keeps you on the leaderboard.')}
        </Row>
    );
};

export default ReferRow;
