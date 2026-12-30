import React from 'react';
import Users from '../../../icons/users';
import GuestlistTaskConfig from '../GuestlistTaskConfig';
import { Choice, Field, fieldCls } from '../uploads/UploadKit';
import { cn } from '../../../lib/utils';

/*
 * The guestlist that belongs to an event, used by the ticket sale editor and
 * the editor for events without tickets. Reads and writes the guestlist fields
 * of the form (see eventModel.js).
 */

const GuestlistSwitch = ({ checked, onChange }) => (
    <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn('flex w-full items-center gap-3 rounded-xl border p-3.5 text-left transition-colors',
            checked ? 'border-emerald-500/60 bg-neon-green/[0.07] dark:border-neon-green/50' : 'border-black/10 hover:border-black/20 dark:border-white/10 dark:hover:border-white/20')}
    >
        <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', checked ? 'bg-emerald-500 text-white dark:bg-neon-green dark:text-black' : 'bg-black/5 text-gray-600 dark:text-zinc-400 dark:bg-white/[0.06]')}><Users size={18} /></span>
        <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-bold">Guestlist</span>
            <span className="block text-[12px] text-gray-500">People sign up for a spot or RSVP in the app</span>
        </span>
        <span className={cn('relative h-7 w-12 shrink-0 rounded-full transition-colors', checked ? 'bg-emerald-500 dark:bg-neon-green' : 'bg-black/15 dark:bg-white/15')}>
            <span className={cn('absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-[left]', checked ? 'left-[22px]' : 'left-0.5')} />
        </span>
    </button>
);

const GuestlistOptions = ({ form, set, error }) => (
    <>
        <GuestlistSwitch checked={form.isGuestlistEnabled} onChange={(v) => set({ isGuestlistEnabled: v })} />
        {form.isGuestlistEnabled && (
            <div className="mt-5 space-y-4 border-t border-black/[0.06] pt-5 dark:border-white/[0.06]">
                <Choice value={form.guestlistMode} onChange={(v) => set({ guestlistMode: v })} options={[
                    { value: 'qr', label: 'QR passes', hint: 'Each guest gets a pass to scan' },
                    { value: 'rsvp', label: 'RSVP only', hint: 'A headcount, no pass' },
                ]} />
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    <Field label="Capacity" optional hint="Then people join a waitlist">
                        <input className={fieldCls} type="number" inputMode="numeric" min="0" placeholder="No limit" value={form.maxSpots} onChange={(e) => set({ maxSpots: e.target.value })} />
                    </Field>
                    <Field label="Spots per person" hint="Above 1 asks for +1 names">
                        <input className={cn(fieldCls, error && 'border-red-500/60 dark:border-red-500/60')} type="number" inputMode="numeric" min="1" value={form.perUserLimit} onChange={(e) => set({ perUserLimit: e.target.value })} />
                    </Field>
                    <Field label="Entry until" optional hint="Guests are reminded on the day" className="col-span-2 sm:col-span-1">
                        <input className={fieldCls} value={form.entryUntil} maxLength={40} placeholder="11:00 pm" onChange={(e) => set({ entryUntil: e.target.value })} />
                    </Field>
                </div>
                {error && <p role="alert" className="text-[12px] font-semibold text-red-700 dark:text-red-400">{error}</p>}
                <GuestlistTaskConfig
                    enabled={form.hasGuestlistTask}
                    taskData={form.guestlistTask}
                    onChange={({ hasGuestlistTask, guestlistTask }) => set({ hasGuestlistTask, guestlistTask })}
                    accentColor="neon-pink"
                />
            </div>
        )}
    </>
);

export default GuestlistOptions;
