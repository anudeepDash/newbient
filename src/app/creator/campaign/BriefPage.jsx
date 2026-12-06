import React, { useEffect } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import ArrowLeft from 'lucide-react/dist/esm/icons/arrow-left';
import Download from 'lucide-react/dist/esm/icons/download';
import ExternalLink from 'lucide-react/dist/esm/icons/external-link';
import FileText from 'lucide-react/dist/esm/icons/file-text';
import SearchX from 'lucide-react/dist/esm/icons/search-x';
import Paperclip from 'lucide-react/dist/esm/icons/paperclip';
import { Button } from '../../../components/app';
import PdfDocumentViewer from '../../../components/ui/PdfDocumentViewer';
import { useAppStore } from '../../../lib/store/appStore';
import useDynamicMeta from '../../../hooks/useDynamicMeta';
import { cn } from '../../../lib/utils';
import { briefFileKind, cleanBriefFiles, fileSizeLabel, taskById } from '../../../lib/campaignBrief';
import { appPath } from '../../host';
import { EmptyState } from '../../pages/parts';
import { useT } from '../../../i18n';

/*
 * /c/:id/brief (?f=2 for the second file, ?task=<id> for a deliverable's own
 * brief): a campaign's brief files, read
 * inside the app like an invoice or proposal. PDFs page through in the same
 * viewer, pictures show full width, Word / PowerPoint / Excel files open in
 * Microsoft's online viewer. Download is there, but never needed.
 */

const THEME = { text: 'text-emerald-600 dark:text-neon-green', primary: '#39FF14' };

const useCampaign = (id) => {
    const open = useAppStore(s => s.openCampaigns.find(c => c.id === id));
    const loaded = useAppStore(s => s.campaignsById[id]);
    const loadCampaign = useAppStore(s => s.loadCampaign);
    useEffect(() => { if (!open) loadCampaign(id); }, [id, open, loadCampaign]);
    return open || loaded;
};

const download = (file) => {
    // A link with download works for files on our storage; elsewhere it opens in a tab.
    fetch(file.url).then(r => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status))))).then((blob) => {
        const href = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = href;
        a.download = file.name || 'brief';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(href), 10000);
    }).catch(() => window.open(file.url, '_blank', 'noopener'));
};

const Paper = ({ children, className }) => (
    <div className={cn('w-[794px] max-w-full overflow-hidden rounded-[2px] bg-white shadow-[0_20px_60px_rgba(0,0,0,0.12)] dark:shadow-[0_30px_90px_rgba(0,0,0,0.55)]', className)}>{children}</div>
);

const FileBody = ({ file }) => {
    const t = useT();
    const kind = briefFileKind(file);
    if (kind === 'pdf') {
        return (
            <PdfDocumentViewer
                key={file.url}
                pdfUrl={file.url}
                documentData={{ fileName: file.name }}
                theme={THEME}
                onDownload={() => download(file)}
                onPrint={() => window.open(file.url, '_blank', 'noopener')}
            />
        );
    }
    if (kind === 'image') {
        return <Paper className="p-3"><img src={file.url} alt={file.name} className="h-auto w-full object-contain" /></Paper>;
    }
    if (kind === 'office') {
        return (
            <Paper className="w-full max-w-[1100px]">
                <iframe
                    key={file.url}
                    title={file.name}
                    src={`https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(file.url)}`}
                    className="block h-[calc(100dvh-13rem)] min-h-[480px] w-full border-0"
                />
            </Paper>
        );
    }
    return (
        <div className="flex w-full max-w-md flex-col items-center gap-3 rounded-3xl bg-white/70 p-8 text-center ring-1 ring-inset ring-black/[0.07] dark:bg-white/[0.04] dark:ring-white/[0.08]">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-black/[0.05] dark:bg-white/[0.08]"><Paperclip size={22} /></span>
            <p className="text-[15px] font-bold">{file.name}</p>
            <p className="text-[13.5px] text-gray-500 dark:text-zinc-400">{t('This kind of file can’t be shown here. Open it in a new tab instead.')}</p>
            <Button href={file.url} target="_blank" rel="noopener noreferrer" icon={ExternalLink}>{t('Open file')}</Button>
        </div>
    );
};

const BriefPage = () => {
    const t = useT();
    const { id } = useParams();
    const [params, setParams] = useSearchParams();
    const campaign = useCampaign(id);
    const taskId = params.get('task');
    const task = taskId ? taskById(campaign, taskId) : null;
    const files = cleanBriefFiles((taskId ? task : campaign)?.briefFiles);
    const index = Math.min(Math.max(0, (Number(params.get('f')) || 1) - 1), Math.max(0, files.length - 1));
    const file = files[index];

    useDynamicMeta(campaign ? { title: `${task?.title || t('Brief')} · ${campaign.title || ''}`.trim(), image: campaign.thumbnail || undefined } : { page: 'campaign' });
    useEffect(() => { window.scrollTo({ top: 0 }); }, [index]);

    const back = appPath(`/c/${encodeURIComponent(id)}${taskId ? `?taskId=${encodeURIComponent(taskId)}` : ''}`);
    const where = task ? [task.title || t('Deliverable'), campaign?.title] : [t('Brief'), campaign?.title];
    const showFile = (i) => {
        const next = {};
        if (taskId) next.task = taskId;
        if (i) next.f = String(i + 1);
        setParams(next, { replace: true });
    };

    if (campaign === undefined) {
        return <div className="mx-auto max-w-3xl px-4 py-10"><div className="h-[70dvh] animate-pulse rounded-3xl bg-black/[0.05] dark:bg-white/[0.05]" /></div>;
    }
    if (!campaign || !file) {
        return (
            <div className="mx-auto max-w-xl px-4 py-10">
                <EmptyState
                    icon={SearchX}
                    title={campaign ? t('No brief file yet') : t('Campaign not found')}
                    message={campaign ? (taskId ? t('The team hasn’t added a brief file to this deliverable.') : t('The team hasn’t added a brief file to this campaign.')) : t('It may have ended or the link is wrong.')}
                    action={<Button variant="secondary" to={campaign ? back : appPath('/creator')}>{campaign ? t('Back to the campaign') : t('See open campaigns')}</Button>}
                />
            </div>
        );
    }

    return (
        <div className="min-h-[calc(100dvh-3.5rem)]">
            {/* What you're reading, and the way back */}
            <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-30 border-b border-black/[0.05] bg-[#f4f4f1]/85 backdrop-blur-xl dark:border-white/[0.05] dark:bg-[#050608]/85 lg:top-[4.5rem]">
                <div className="mx-auto flex max-w-6xl items-center gap-2 px-3 py-2 sm:px-6 lg:px-8">
                    <Link to={back} aria-label={t('Back to the campaign')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-gray-700 hover:bg-black/[0.05] dark:text-zinc-300 dark:hover:bg-white/[0.07]">
                        <ArrowLeft size={19} />
                    </Link>
                    <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-neon-green/15 text-emerald-700 dark:text-neon-green sm:flex"><FileText size={17} /></span>
                    <div className="min-w-0 flex-1">
                        <p className="truncate text-[14.5px] font-bold leading-tight">{file.name}</p>
                        <p className="truncate text-[12px] leading-tight text-gray-500 dark:text-zinc-400">{[...where, fileSizeLabel(file.size)].filter(Boolean).join(' · ')}</p>
                    </div>
                    <button type="button" onClick={() => download(file)} aria-label={t('Download')} title={t('Download')}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-gray-700 hover:bg-black/[0.05] dark:text-zinc-300 dark:hover:bg-white/[0.07]">
                        <Download size={18} />
                    </button>
                </div>
                {files.length > 1 && (
                    <div className="mx-auto flex max-w-6xl gap-1.5 overflow-x-auto px-3 pb-2 [scrollbar-width:none] sm:px-6 lg:px-8 [&::-webkit-scrollbar]:hidden">
                        {files.map((f, i) => (
                            <button
                                key={`${f.url}-${i}`}
                                type="button"
                                onClick={() => showFile(i)}
                                className={cn('h-9 max-w-[14rem] shrink-0 truncate rounded-full px-3.5 text-[13px] font-bold ring-1 ring-inset transition-colors',
                                    i === index ? 'bg-gray-900 text-white ring-gray-900 dark:bg-white dark:text-black dark:ring-white' : 'bg-white/60 text-gray-700 ring-black/[0.08] hover:bg-white dark:bg-white/[0.05] dark:text-zinc-300 dark:ring-white/10')}
                            >
                                {i + 1}. {f.name}
                            </button>
                        ))}
                    </div>
                )}
            </div>

            <div className="mx-auto flex w-full max-w-6xl flex-col items-center px-3 pb-24 pt-4 sm:px-6 sm:pt-8 lg:px-8">
                <FileBody file={file} />
            </div>
        </div>
    );
};

export default BriefPage;
