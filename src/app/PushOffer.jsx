import React, { useState } from 'react';
import { Button } from '../components/app';
import { requestNotificationPermission } from '../lib/notifications';
import { useT } from '../i18n';

// Push on this device: offered here, and the browser asks only after a tap on "Turn on".
const PushOffer = () => {
    const t = useT();
    const supported = typeof window !== 'undefined' && 'Notification' in window;
    const [permission, setPermission] = useState(() => (supported ? window.Notification.permission : 'unsupported'));
    const [busy, setBusy] = useState(false);
    if (permission !== 'default') return null;
    const turnOn = async () => {
        setBusy(true);
        await requestNotificationPermission();
        setBusy(false);
        setPermission(window.Notification.permission);
    };
    return (
        <div className="mb-5 flex items-center gap-3 rounded-[1.25rem] bg-black/[0.04] py-3 pl-4 pr-3 dark:bg-white/[0.06]">
            <p className="min-w-0 flex-1 text-[14px] leading-snug">
                <span className="block font-bold">{t('Get these on this device')}</span>
                <span className="block text-gray-600 dark:text-zinc-400">{t('Passes and campaigns, as they happen. Turn it off any time.')}</span>
            </p>
            <Button size="sm" onClick={turnOn} loading={busy} className="shrink-0">{t('Turn on')}</Button>
        </div>
    );
};

export default PushOffer;
