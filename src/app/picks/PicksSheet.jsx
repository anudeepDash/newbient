import React, { useEffect, useState } from 'react';
import { Button, Sheet, TextInput } from '../../components/app';
import { TASTES } from '../../lib/showListings';
import { useAppStore } from '../../lib/store/appStore';
import { useStore as useLegacyStore } from '../../lib/store.js';
import { ChoiceChip, FormBlock } from '../creator/ui';
import { CITIES } from '../community/welcomeForm';
import { useAuthGate } from '../auth/AuthGate';
import { useT } from '../../i18n';
import { sendsGlobalPrivacyControl } from '../../lib/consent';
import { forgetTaste, savePicks, setLearning, usePicks } from './usePicks';

/*
 * Your city, the shows you like, whether Home learns from the shows you open
 * (on unless you turn it off; it's kept with your account), and the Thursday note. The note is off until
 * you tick it yourself, and ticking it needs a verified number.
 */
/* startNote: opened to get the note, so its box is already ticked (Save is the yes). */
const PicksSheet = ({ open, onClose, startNote = false }) => {
    const t = useT();
    const { picks, stopped, taste } = usePicks();
    const profile = useAppStore(s => s.profile);
    const { run } = useAuthGate();
    const learning = taste ? taste.on : true;
    const learned = Object.keys(taste?.tags || {}).length > 0;
    // The browser says no to everything optional, so shows opened in it don't count.
    const blocked = sendsGlobalPrivacyControl();
    const [v, setV] = useState({ city: '', types: [], note: false, learn: false });
    const [other, setOther] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    useEffect(() => {
        if (!open) return;
        const city = picks?.city || profile?.city || '';
        setV({ city, types: picks?.types || [], note: startNote || Boolean(picks?.note), learn: learning });
        setOther(Boolean(city) && !CITIES.includes(city));
        setError('');
        // Only on open (and once your saved picks arrive).
        // eslint-disable-next-line
    }, [open, picks]);
    const set = (patch) => { setV(s => ({ ...s, ...patch })); setError(''); };

    const send = async () => {
        setSaving(true);
        const { learn, ...chosen } = v;
        const r = await savePicks({ ...chosen, city: v.city.trim() });
        setSaving(false);
        if (!r.ok) { setError(r.error); return; }
        if (taste && learn !== taste.on) setLearning(learn);
        useLegacyStore.getState().addToast?.(v.note && !r.data.stopped ? t('Saved. Your first note comes on a Thursday.') : t('Saved.'), 'success');
        onClose();
    };
    const save = () => {
        if (!v.city.trim()) { setError(t('Pick your city.')); return; }
        run(null, send, { require: v.note ? ['phoneVerified'] : [] });
    };

    return (
        <Sheet
            open={open}
            onClose={onClose}
            title={t('Shows for you')}
            footer={(
                <div className="space-y-2">
                    {error && <p role="alert" className="text-[14px] font-medium text-red-600 dark:text-red-400">{error}</p>}
                    <Button size="lg" className="w-full" onClick={save} loading={saving}>{t('Save')}</Button>
                </div>
            )}
        >
            <div className="space-y-7 pb-2">
                <FormBlock label={t('Your city')}>
                    <div className="flex flex-wrap gap-2">
                        {CITIES.map(c => <ChoiceChip key={c} selected={!other && v.city === c} onClick={() => { setOther(false); set({ city: c }); }} className="py-2">{c}</ChoiceChip>)}
                        <ChoiceChip selected={other} onClick={() => { setOther(true); set({ city: '' }); }} className="py-2">{t('Other')}</ChoiceChip>
                    </div>
                    {other && <TextInput label={t('City')} value={v.city} onChange={e => set({ city: e.target.value })} autoComplete="address-level2" />}
                </FormBlock>
                <FormBlock label={t('What you like')} hint={t('Pick none to see everything.')}>
                    <div className="flex flex-wrap gap-2">
                        {TASTES.map(x => <ChoiceChip key={x} selected={v.types.includes(x)} onClick={() => setV(c => ({ ...c, types: c.types.includes(x) ? c.types.filter(y => y !== x) : [...c.types, x] }))} className="py-2">{t(x)}</ChoiceChip>)}
                    </div>
                </FormBlock>
                <div>
                    <label className={`flex items-start gap-3.5 rounded-2xl bg-black/[0.04] p-4 dark:bg-white/[0.06] ${blocked ? 'opacity-60' : 'cursor-pointer'}`}>
                        <input type="checkbox" checked={v.learn && !blocked} disabled={blocked} onChange={e => set({ learn: e.target.checked })} className="mt-0.5 h-6 w-6 shrink-0 accent-[#39FF14]" />
                        <span>
                            <span className="block text-[16px] font-bold">{t('Learn from the shows I open')}</span>
                            <span className="mt-0.5 block text-[14px] leading-snug text-gray-600 dark:text-zinc-400">
                                {blocked ? t('Your browser sends Global Privacy Control, so shows you open in it don’t count.') : t('Home puts more like them first, on every phone you sign in on. We never sell it, and turning it off deletes it.')}
                            </span>
                        </span>
                    </label>
                    {learned && <button type="button" onClick={forgetTaste} className="mt-1 h-10 px-1 text-[14px] font-semibold text-gray-600 underline underline-offset-4 dark:text-zinc-400">{t('Forget what it’s learned so far')}</button>}
                </div>
                <label className="flex cursor-pointer items-start gap-3.5 rounded-2xl bg-black/[0.04] p-4 dark:bg-white/[0.06]">
                    <input type="checkbox" checked={v.note} onChange={e => set({ note: e.target.checked })} className="mt-0.5 h-6 w-6 shrink-0 accent-[#39FF14]" />
                    <span>
                        <span className="block text-[16px] font-bold">{t('Send me the weekend on WhatsApp')}</span>
                        <span className="mt-0.5 block text-[14px] leading-snug text-gray-600 dark:text-zinc-400">{t('Up to three shows, once a week on Thursday. Only ones that match your picks. Reply STOP any time.')}</span>
                    </span>
                </label>
                {v.note && stopped && <p className="text-[14px] font-semibold text-amber-700 dark:text-amber-300">{t('You told Newbi to stop WhatsApp messages. Reply START in our chat to get the note.')}</p>}
            </div>
        </Sheet>
    );
};

export default PicksSheet;
