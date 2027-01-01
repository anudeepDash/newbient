import React, { useCallback, useState } from 'react';
import { WhatsAppLogo } from '../../components/app';
import { useAppStore } from '../../lib/store/appStore';
import { useStore as useLegacyStore } from '../../lib/store.js';
import { useT } from '../../i18n';
import { Row, TEXT_LINK } from '../creator/home/plain';

/*
 * "Join our WhatsApp group", as one row of text. WhatsApp never tells us who joined,
 * so after the tap the row asks "Did you join?"; a yes hides it on this
 * device (per account). "I’m already in" does the same without the tap.
 */

const keyFor = (uid) => `newbi.waJoined.${uid || 'guest'}`;
const readJoined = (uid) => {
    try { return JSON.parse(localStorage.getItem(keyFor(uid)) || '{}') || {}; } catch { return {}; }
};

/* Which group links this person said they joined, and a way to mark one. */
export const useJoinedGroups = () => {
    const uid = useAppStore(s => s.authUser?.uid);
    const [joined, setJoined] = useState(() => readJoined(uid));
    const [forUid, setForUid] = useState(uid);
    if (forUid !== uid) { setForUid(uid); setJoined(readJoined(uid)); }
    const markJoined = useCallback((url) => {
        const next = { ...readJoined(uid), [url]: Date.now() };
        try { localStorage.setItem(keyFor(uid), JSON.stringify(next)); } catch { /* private mode: hidden for this visit only */ }
        setJoined(next);
    }, [uid]);
    return { isJoined: (url) => Boolean(url && joined[url]), markJoined };
};

const WhatsAppGroupRow = ({ url, title, body, onJoined }) => {
    const t = useT();
    const addToast = useLegacyStore(s => s.addToast);
    const [asking, setAsking] = useState(false);

    const confirm = () => {
        onJoined(url);
        addToast?.(t('Nice, see you in the group.'), 'success');
    };

    return (
        <div>
            <Row icon={WhatsAppLogo} title={title} href={url} onClick={() => setAsking(true)}>{body}</Row>
            <div className="-mt-3 flex flex-wrap items-center gap-x-5 pb-1.5 pl-[38px]">
                {asking ? (
                    <>
                        <span className="text-[15px] font-medium">{t('Did you join the group?')}</span>
                        <button type="button" onClick={confirm} className={TEXT_LINK}>{t('Yes, I’m in')}</button>
                        <button type="button" onClick={() => setAsking(false)} className={TEXT_LINK}>{t('Not yet')}</button>
                    </>
                ) : (
                    <button type="button" onClick={confirm} className={`${TEXT_LINK} !text-[14px] !font-medium text-gray-600 dark:text-zinc-400`}>{t('I’m already in')}</button>
                )}
            </div>
        </div>
    );
};

export default WhatsAppGroupRow;
