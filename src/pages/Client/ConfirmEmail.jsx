import React, { useCallback, useEffect, useState } from 'react';
import LogOut from '../../icons/log-out';
import MailCheck from '../../icons/mail-check';
import { auth } from '../../lib/firebase';
import { Button } from '../../components/admin/ui';
import { Spinner } from '../../components/admin/campaigns/parts';
import AccessNotice from '../../components/admin/workspace/AccessNotice';

/*
 * An account made with an email and password opens a dashboard only once the email is
 * proved theirs (trustedEmail in api/_lib/clientDashboard.js). This sends the link, and
 * lets them in when they come back from it.
 */
const ConfirmEmail = ({ email, onConfirmed, onSignOut }) => {
    const [busy, setBusy] = useState('');
    const [sent, setSent] = useState(false);
    const [error, setError] = useState('');

    /** Has the link been opened? The session has to be renewed for the server to see it. */
    const check = useCallback(async () => {
        const user = auth?.currentUser;
        if (!user) return false;
        await user.reload();
        if (!user.emailVerified) return false;
        await user.getIdToken(true);
        await onConfirmed();
        return true;
    }, [onConfirmed]);
    useEffect(() => {
        const back = () => { if (document.visibilityState === 'visible') check().catch(() => {}); };
        document.addEventListener('visibilitychange', back);
        return () => document.removeEventListener('visibilitychange', back);
    }, [check]);

    const run = async (what, fn) => {
        setBusy(what);
        setError('');
        try { await fn(); } catch (err) {
            console.warn('[client confirm email]', err?.code || err);
            const code = String(err?.code || '');
            setError(code.includes('too-many-requests') ? 'We’ve sent a few already. Check your inbox and spam, or try again in a while.' : code.includes('network') ? 'Check your connection and try again.' : 'That didn’t work. Please try again.');
        } finally { setBusy(''); }
    };
    const send = () => run('send', async () => {
        const { sendEmailVerification } = await import('firebase/auth');
        await sendEmailVerification(auth.currentUser);
        setSent(true);
    });
    const confirmed = () => run('check', async () => { if (!(await check())) setError('Not confirmed yet. Open the link in the email first.'); });

    return (
        <AccessNotice
            icon={MailCheck}
            tone="green"
            title={sent ? 'Check your inbox' : 'Confirm your email'}
            actions={(
                <>
                    {sent && <Button variant="primary" onClick={confirmed} disabled={Boolean(busy)} className="h-12 w-full">{busy === 'check' && <Spinner className="h-4 w-4" />} I’ve opened the link</Button>}
                    <Button variant={sent ? undefined : 'primary'} onClick={send} disabled={Boolean(busy)} className="h-12 w-full">{busy === 'send' && <Spinner className="h-4 w-4" />} {sent ? 'Send it again' : 'Email me the link'}</Button>
                    <Button variant="ghost" onClick={onSignOut} className="h-12 w-full"><LogOut size={15} /> Use another account</Button>
                </>
            )}
        >
            {sent
                ? <>We sent a link to <b className="break-words">{email}</b>. Open it, then come back here. It may be in spam.</>
                : <>One last step: we’ll email a link to <b className="break-words">{email}</b> to check it’s yours.</>}
            {error && <p role="alert" className="mt-3 font-semibold text-rose-600 dark:text-rose-400">{error}</p>}
        </AccessNotice>
    );
};

export default ConfirmEmail;
