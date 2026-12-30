import React, { useEffect, useState } from 'react';
import Link2 from '../../icons/link-2';
import Share2 from '../../icons/share-2';
import { useAppStore } from '../../lib/store/appStore';
import { useStore as useLegacyStore } from '../../lib/store.js';
import { showsApi } from '../../lib/showsApi';
import { shareLink } from '../community/communityParts';
import { APP_ORIGIN } from '../host';
import { useT } from '../../i18n';

/*
 * An approved creator's own link to a show. People who open it and go on to the
 * ticket page are counted for them; nothing is kept about who they are. It says
 * nothing about pay: that's agreed per campaign.
 */

/* The creator whose link this visit came in on (?by=), kept for this tab so it survives a look around. */
export const useCameBy = (showId, search) => {
    const key = `nb-by-${showId}`;
    const fresh = new URLSearchParams(search).get('by') || '';
    const ok = /^[a-z0-9]{6}$/.test(fresh);
    useEffect(() => { if (ok) try { sessionStorage.setItem(key, fresh); } catch { /* private window */ } }, [key, ok, fresh]);
    if (ok) return fresh;
    try { return sessionStorage.getItem(key) || ''; } catch { return ''; }
};

const CreatorLink = ({ show }) => {
    const t = useT();
    const approved = useAppStore(s => s.creatorProfile?.profileStatus === 'approved');
    const [link, setLink] = useState(null); // { code, taps }
    const [busy, setBusy] = useState(false);
    if (!approved) return null;
    const share = async () => {
        let mine = link;
        if (!mine) {
            setBusy(true);
            const r = await showsApi('my-link', { id: show.id });
            setBusy(false);
            if (!r.ok) { useLegacyStore.getState().addToast?.(r.error, 'error'); return; }
            mine = r.data;
            setLink(mine);
        }
        shareLink({ title: show.title, url: `${APP_ORIGIN}/shows/${encodeURIComponent(show.id)}?by=${mine.code}` });
    };
    return (
        <button type="button" onClick={share} disabled={busy} style={{ WebkitTapHighlightColor: 'transparent' }}
            className="flex w-full items-center gap-3.5 rounded-2xl bg-black/[0.04] p-4 text-left transition-transform duration-200 active:scale-[0.985] disabled:opacity-60 dark:bg-white/[0.06]">
            <Link2 size={20} className="mt-0.5 shrink-0 self-start" />
            <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-bold">{t('Your creator link')}</span>
                <span className="block text-[14px] opacity-70">
                    {busy ? t('Making your link…') : !link ? t('Share this show and see how many go for tickets') : link.taps === 1 ? t('1 person went to the ticket page') : t('{n} went to the ticket page', { n: link.taps })}
                </span>
            </span>
            <Share2 size={18} className="shrink-0 opacity-60" />
        </button>
    );
};

export default CreatorLink;
