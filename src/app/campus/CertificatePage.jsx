import React, { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import Award from '../../icons/award';
import Download from '../../icons/download';
import ImageIcon from '../../icons/image';
import { Button } from '../../components/app';
import useDynamicMeta from '../../hooks/useDynamicMeta';
import { campusApi } from '../../lib/showsApi';
import { useAppStore } from '../../lib/store/appStore';
import { useT } from '../../i18n';
import { appPath } from '../host';
import AppNotFound from '../pages/AppNotFound';
import { BackButton } from '../pages/ExpandedCard';
import PageHeader, { PageBody } from '../pages/PageHeader';
import { EmptyState } from '../pages/parts';
import { certificateFile, certificatePdf, drawCertificate } from './certificate';
import { useCampusOn } from './launch';

/* /campus/certificate/<programme>: yours to see and save once the programme has ended. */
const CertificatePage = () => {
    const t = useT();
    const { id } = useParams();
    useDynamicMeta({ page: 'campus' });
    const on = useCampusOn();
    const authReady = useAppStore(s => s.authReady);
    const uid = useAppStore(s => s.authUser?.uid);
    const [cert, setCert] = useState(null);
    const [picture, setPicture] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState('');
    const canvas = useRef(null);
    useEffect(() => {
        if (!on || !uid) return undefined;
        let alive = true;
        setCert(null); setPicture(''); setError('');
        (async () => {
            const r = await campusApi('certificate', null, { method: 'GET', query: { id } });
            if (!alive) return;
            if (!r.ok) { setError(r.error); return; }
            try {
                const drawn = await drawCertificate(r.data.certificate);
                if (!alive) return;
                canvas.current = drawn;
                setCert(r.data.certificate);
                setPicture(drawn.toDataURL('image/png'));
            } catch (e) { console.error(e); if (alive) setError(t('We couldn’t draw it on this phone. Try another browser.')); }
        })();
        return () => { alive = false; };
    }, [on, uid, id]); // eslint-disable-line react-hooks/exhaustive-deps
    if (!on) return authReady ? <AppNotFound /> : null;

    const savePdf = async () => {
        setBusy('pdf');
        try { (await certificatePdf(canvas.current)).save(certificateFile(cert, 'pdf')); } catch (e) { console.error(e); setError(t('The PDF didn’t save. Save the picture instead.')); }
        setBusy('');
    };
    return (
        <PageBody>
            <div>
                <BackButton to={appPath('/campus')}>{t('Campus')}</BackButton>
                <PageHeader title={t('Your')} highlight={t('certificate.')} subtitle={cert ? t('For being {brand}’s ambassador.', { brand: cert.brand }) : ''} />
            </div>
            {authReady && !uid ? <EmptyState icon={Award} title={t('Sign in to see it')} message={t('Use the account you were an ambassador with.')} />
                : error && !cert ? <EmptyState icon={Award} title={t('Nothing to show yet')} message={error} action={<Button variant="secondary" to={appPath('/campus')}>{t('Back to Campus')}</Button>} />
                    : !cert ? <div className="aspect-[2000/1414] w-full max-w-3xl animate-pulse rounded-2xl bg-black/[0.05] dark:bg-white/[0.05]" /> : (
                        <div className="max-w-3xl space-y-5">
                            <img src={picture} width={2000} height={1414} alt={t('Certificate: {name}, campus ambassador for {brand}', { name: cert.name, brand: cert.brand })} className="h-auto w-full rounded-2xl shadow-[0_18px_44px_-20px_rgba(0,0,0,0.45)]" />
                            <div className="flex flex-col gap-3 sm:flex-row">
                                <Button size="lg" icon={Download} loading={busy === 'pdf'} onClick={savePdf}>{t('Save as PDF')}</Button>
                                <Button size="lg" variant="secondary" icon={ImageIcon} href={picture} download={certificateFile(cert, 'png')}>{t('Save the picture')}</Button>
                            </div>
                            {error && <p role="alert" className="text-[14px] font-semibold text-red-600 dark:text-red-400">{error}</p>}
                        </div>
                    )}
        </PageBody>
    );
};

export default CertificatePage;
