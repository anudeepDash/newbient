import React, { useState } from 'react';
import Plus from 'lucide-react/dist/esm/icons/plus';
import Trash2 from 'lucide-react/dist/esm/icons/trash-2';
import ArrowUp from 'lucide-react/dist/esm/icons/arrow-up';
import ArrowDown from 'lucide-react/dist/esm/icons/arrow-down';
import Upload from 'lucide-react/dist/esm/icons/upload';
import Images from 'lucide-react/dist/esm/icons/images';
import { Button } from '../ui';
import { fieldCls } from '../uploads/UploadKit';
import { ImageSlot } from './EditorParts';
import { useStore } from '../../../lib/store';
import { cn } from '../../../lib/utils';
import { sizedImage } from '../../../lib/image';
import { MAX_CREDITS, MAX_PHOTOS, MAX_VIDEOS, mediaRow, parseVideo } from '../../../lib/showcase';
import { canLookupVideo, lookupVideo } from '../../../lib/videoLookup';

/*
 * Teaser videos, the master image, photos and credits, shared by ticket sales
 * and campaigns (src/lib/showcase.js). value is mediaForm(); onChange takes a
 * function of the latest value, because uploads finish after other edits.
 */

// Storage takes files up to 100 MB; longer videos belong on YouTube or Vimeo.
const MAX_VIDEO_MB = 95;
const ROLES = ['Video', 'Photography', 'Poster design', 'Creative direction', 'Sound', 'Lights', 'Production', 'Venue partner', 'Media partner', 'Styling'];
const plain = { autoCapitalize: 'off', autoCorrect: 'off', spellCheck: false };

const IconButton = ({ label, danger, children, ...props }) => (
    <button type="button" aria-label={label} title={label} {...props}
        className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-gray-400 transition-colors disabled:opacity-25',
            danger ? 'hover:bg-red-500/10 hover:text-red-500' : 'hover:bg-black/5 hover:text-gray-700 dark:hover:bg-white/5 dark:hover:text-zinc-200')}>
        {children}
    </button>
);

const CreditFields = ({ of, value, onPatch }) => (
    <div className="grid gap-2 sm:grid-cols-2">
        <input className={fieldCls} value={value.credit || ''} maxLength={80} onChange={(e) => onPatch({ credit: e.target.value })} placeholder={`${of} by (optional)`} aria-label={`${of} credit`} />
        <input className={fieldCls} value={value.link || ''} onChange={(e) => onPatch({ link: e.target.value })} placeholder="Their @instagram or link" aria-label={`${of} credit link`} {...plain} />
    </div>
);

const Group = ({ title, hint, children }) => (
    <div className="space-y-3 border-t border-black/[0.06] pt-5 first:border-0 first:pt-0 dark:border-white/[0.08]">
        <div>
            <p className="text-[13px] font-bold">{title} <span className="font-normal text-gray-500">(optional)</span></p>
            <p className="text-[12px] text-gray-500">{hint}</p>
        </div>
        {children}
    </div>
);

const MediaEditor = ({ value, onChange, onBusyChange }) => {
    const addToast = useStore(s => s.addToast);
    const [busy, setBusy] = useState(null); // { key, percent }
    const setList = (key, fn) => onChange(m => ({ ...m, [key]: fn(m[key]) }));
    const patch = (key, id, values) => setList(key, l => l.map(x => (x.id === id ? { ...x, ...values } : x)));
    const remove = (key, id) => setList(key, l => l.filter(x => x.id !== id));
    const move = (key, i, dir) => setList(key, (l) => {
        const next = [...l];
        const [row] = next.splice(i, 1);
        next.splice(i + dir, 0, row);
        return next;
    });
    const setMaster = (values) => onChange(m => ({ ...m, master: { ...m.master, ...values } }));

    // One upload or lookup at a time; the form can't be saved until it's done.
    const run = async (key, title, work) => {
        setBusy({ key, percent: 0 });
        onBusyChange?.(true);
        try {
            await work((percent) => setBusy({ key, percent }));
        } catch (err) {
            console.error(err);
            addToast('Check your connection and try again.', 'error', { title });
        } finally {
            setBusy(null);
            onBusyChange?.(false);
        }
    };
    const store = async (file, onProgress) => {
        const url = await useStore.getState().uploadFile(file, { onProgress });
        if (!url) throw new Error('No URL');
        return url;
    };
    const isImage = (file) => {
        if (file?.type?.startsWith('image/')) return true;
        addToast('Pick an image file, like a JPG or PNG.', 'warning');
        return false;
    };
    const uploadMaster = (file) => isImage(file) && run('master', 'Image not uploaded', async (p) => setMaster({ image: await store(file, p) }));
    const uploadCover = (id, file) => isImage(file) && run(id, 'Image not uploaded', async (p) => patch('videos', id, { cover: await store(file, p) }));
    const uploadVideo = (file) => {
        // An iPhone's .mov often won't play on Android or in Chrome, so it's asked for as MP4.
        if (!/^video\/(mp4|webm|x-m4v)$/i.test(file.type)) { addToast('Export it as an MP4 first, so it plays on every phone.', 'warning', { title: 'Not an MP4' }); return; }
        if (file.size > MAX_VIDEO_MB * 1024 * 1024) { addToast(`Videos can be up to ${MAX_VIDEO_MB} MB. Put longer ones on YouTube and paste the link.`, 'warning', { title: 'Video too big' }); return; }
        run('video', 'Video not uploaded', async (p) => {
            const url = await store(file, p);
            setList('videos', l => [...l, mediaRow({ url, title: '', cover: '', credit: '', link: '' })].slice(0, MAX_VIDEOS));
        });
    };
    // Fills only what's empty.
    const fromLink = (video) => run(video.id, 'Couldn’t read that video link', async () => {
        const { title, file } = await lookupVideo(video.url);
        if (title) setList('videos', l => l.map(v => (v.id === video.id && !v.title.trim() ? { ...v, title: title.slice(0, 120) } : v)));
        if (file && !video.cover) patch('videos', video.id, { cover: await store(file) });
    });
    const uploadPhotos = (files) => {
        const images = files.filter(f => f.type?.startsWith('image/'));
        if (!images.length) { addToast('Pick image files, like JPG or PNG.', 'warning'); return; }
        const room = MAX_PHOTOS - value.photos.length;
        if (images.length > room) addToast(`Only the first ${room} added: there can be up to ${MAX_PHOTOS} photos.`, 'warning');
        run('photos', 'Some photos weren’t uploaded', async () => {
            for (const file of images.slice(0, room)) {
                const image = await store(file);
                setList('photos', l => [...l, mediaRow({ image, credit: '', link: '' })].slice(0, MAX_PHOTOS));
            }
        });
    };
    const pasted = (e, use) => {
        const file = Array.from(e.clipboardData?.items || []).find(i => i.kind === 'file' && i.type.startsWith('image/'))?.getAsFile();
        if (file) { e.preventDefault(); use(file); }
    };
    const locked = Boolean(busy);

    return (
        <div className="space-y-5">
            <Group title="Teaser videos" hint={`Paste a YouTube, Vimeo or Instagram link, or upload an MP4 (up to ${MAX_VIDEO_MB} MB). They play on the page.`}>
                {value.videos.map((v, i) => {
                    const known = parseVideo(v.url);
                    return (
                        <div key={v.id} className="space-y-2 rounded-2xl border border-black/[0.06] p-3 dark:border-white/[0.08]">
                            <div className="flex items-center gap-3">
                                <label className="relative flex h-14 w-24 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-xl bg-black/5 text-[11px] font-semibold text-gray-500 dark:bg-white/5" aria-label="Cover picture">
                                    {v.cover ? <img src={sizedImage(v.cover, 240)} alt="" className="h-full w-full object-cover" /> : <span className="flex items-center gap-1"><Upload size={13} /> Cover</span>}
                                    {busy?.key === v.id && <span className="absolute inset-0 flex items-center justify-center bg-black/50 font-bold text-white">…</span>}
                                    <input type="file" accept="image/*" disabled={locked} className="absolute inset-0 cursor-pointer opacity-0" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) uploadCover(v.id, f); }} />
                                </label>
                                <p className="min-w-0 flex-1 truncate text-[14px] font-bold">{v.title || `Video ${i + 1}`}</p>
                                <div className="flex shrink-0">
                                    <IconButton label="Move up" onClick={() => move('videos', i, -1)} disabled={i === 0}><ArrowUp size={15} /></IconButton>
                                    <IconButton label="Move down" onClick={() => move('videos', i, 1)} disabled={i === value.videos.length - 1}><ArrowDown size={15} /></IconButton>
                                    <IconButton label="Remove video" danger disabled={busy?.key === v.id} onClick={() => remove('videos', v.id)}><Trash2 size={15} /></IconButton>
                                </div>
                            </div>
                            <div className="flex flex-col gap-2 sm:flex-row">
                                <input className={fieldCls} value={v.url} onChange={(e) => patch('videos', v.id, { url: e.target.value })} placeholder="https://youtube.com/watch?v=…" aria-label="Video link" inputMode="url" {...plain} />
                                {canLookupVideo(v.url) && <Button variant="secondary" className="h-12 shrink-0" disabled={locked} onClick={() => fromLink(v)}>Fill title and cover</Button>}
                            </div>
                            {v.url.trim() && !known && <p className="text-[12px] font-semibold text-red-600 dark:text-red-400">Use a link to one YouTube, Vimeo or Instagram video.</p>}
                            <input className={fieldCls} value={v.title} maxLength={120} onChange={(e) => patch('videos', v.id, { title: e.target.value })} placeholder="Title (optional)" aria-label="Video title" />
                            <CreditFields of="Video" value={v} onPatch={(x) => patch('videos', v.id, x)} />
                        </div>
                    );
                })}
                {value.videos.length < MAX_VIDEOS && (
                    <div className="flex flex-wrap gap-2">
                        <Button variant="secondary" className="h-11" onClick={() => setList('videos', l => [...l, mediaRow({ url: '', title: '', cover: '', credit: '', link: '' })])}><Plus size={14} /> Add a link</Button>
                        <label className={cn('relative inline-flex h-11 cursor-pointer items-center gap-2 overflow-hidden rounded-xl border border-dashed border-black/20 px-4 text-[13px] font-semibold text-gray-600 dark:border-white/20 dark:text-zinc-300', locked && 'pointer-events-none opacity-60')}>
                            <Upload size={14} /> {busy?.key === 'video' ? `Uploading ${busy.percent}%` : 'Upload a video'}
                            <input type="file" accept="video/mp4,video/webm,.m4v,.mov" disabled={locked} className="absolute inset-0 cursor-pointer opacity-0" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) uploadVideo(f); }} />
                        </label>
                    </div>
                )}
            </Group>

            <Group title="Master image" hint="The full poster or key artwork, any shape. The page shows all of it, uncropped; the 16:9 image stays at the top.">
                <div className="max-w-xs">
                    <ImageSlot label={busy?.key === 'master' ? 'Master image · uploading…' : 'Master image'} hint="Any shape · paste works" aspect="aspect-[4/5]" contain
                        previewUrl={value.master.image} url={value.master.image}
                        onFile={uploadMaster} onUrl={(v) => setMaster({ image: v })} onClear={() => setMaster({ image: '' })}
                        onPaste={(e) => pasted(e, uploadMaster)} />
                </div>
                {value.master.image && <CreditFields of="Artwork" value={value.master} onPatch={setMaster} />}
            </Group>

            <Group title="Photos" hint={`Past shows, the venue, behind the scenes. Up to ${MAX_PHOTOS}.`}>
                {value.photos.map((p, i) => (
                    <div key={p.id} className="flex items-center gap-3">
                        <img src={sizedImage(p.image, 160)} alt="" className="h-[104px] w-20 shrink-0 rounded-xl object-cover sm:h-16 sm:w-16" />
                        <div className="min-w-0 flex-1"><CreditFields of="Photo" value={p} onPatch={(x) => patch('photos', p.id, x)} /></div>
                        <div className="flex shrink-0 flex-col sm:flex-row">
                            <IconButton label="Move up" onClick={() => move('photos', i, -1)} disabled={i === 0}><ArrowUp size={15} /></IconButton>
                            <IconButton label={`Remove photo ${i + 1}`} danger onClick={() => remove('photos', p.id)}><Trash2 size={15} /></IconButton>
                        </div>
                    </div>
                ))}
                {value.photos.length < MAX_PHOTOS && (
                    <label className={cn('relative inline-flex h-11 cursor-pointer items-center gap-2 overflow-hidden rounded-xl border border-dashed border-black/20 px-4 text-[13px] font-semibold text-gray-600 dark:border-white/20 dark:text-zinc-300', locked && 'pointer-events-none opacity-60')}>
                        <Images size={15} /> {busy?.key === 'photos' ? 'Uploading…' : 'Add photos'}
                        <input type="file" accept="image/*" multiple disabled={locked} className="absolute inset-0 cursor-pointer opacity-0" onChange={(e) => { const files = Array.from(e.target.files || []); e.target.value = ''; if (files.length) uploadPhotos(files); }} />
                    </label>
                )}
            </Group>

            <Group title="Other credits" hint="Designers, sound, venue or media partners. Listed at the end of the page.">
                <datalist id="media-credit-roles">{ROLES.map(r => <option key={r} value={r} />)}</datalist>
                {value.credits.map((c, i) => (
                    <div key={c.id} className="flex items-center gap-2">
                        <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-3">
                            <input className={fieldCls} value={c.role} maxLength={40} list="media-credit-roles" onChange={(e) => patch('credits', c.id, { role: e.target.value })} placeholder="Poster design" aria-label="What they did" />
                            <input className={fieldCls} value={c.name} maxLength={80} onChange={(e) => patch('credits', c.id, { name: e.target.value })} placeholder="Name" aria-label="Name" />
                            <input className={fieldCls} value={c.link} onChange={(e) => patch('credits', c.id, { link: e.target.value })} placeholder="@instagram or link" aria-label="Link" {...plain} />
                        </div>
                        <IconButton label={`Remove credit ${i + 1}`} danger onClick={() => remove('credits', c.id)}><Trash2 size={15} /></IconButton>
                    </div>
                ))}
                {value.credits.length < MAX_CREDITS && (
                    <Button variant="secondary" className="h-11" onClick={() => setList('credits', l => [...l, mediaRow({ role: '', name: '', link: '' })])}><Plus size={14} /> Add credit</Button>
                )}
            </Group>
        </div>
    );
};

export default MediaEditor;
