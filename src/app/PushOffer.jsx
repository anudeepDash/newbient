import React, { useState } from 'react';
import Bell from '../icons/bell';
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
        <div className="mb-4 flex items-center gap-3 rounded-2xl bg-black/[0.03] p-4 dark:bg-white/[0.04]">
            <Bell size={20} className="icon-first-line text-[14px] leading-snug text-gray-500 dark:text-zinc-400" />
            <p className="min-w-0 flex-1 text-[14px] leading-snug text-gray-600 dark:text-zinc-400">{t('Get updates about your passes and campaigns on this device. You can turn them off any time.')}</p>
            <Button size="sm" onClick={turnOn} loading={busy}>{t('Turn on')}</Button>
        </div>
    );
};

export default PushOffer;
