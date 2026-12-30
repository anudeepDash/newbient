import React from 'react';
import Timer from '../../icons/timer';
import DoorOpen from '../../icons/door-open';
import ShieldCheck from '../../icons/shield-check';
import Languages from '../../icons/languages';
import Armchair from '../../icons/armchair';
import Trees from '../../icons/trees';
import Baby from '../../icons/baby';
import Dog from '../../icons/dog';
import Accessibility from '../../icons/accessibility';
import CircleParking from '../../icons/circle-parking';
import Shirt from '../../icons/shirt';
import Info from '../../icons/info';
import { useT } from '../../i18n';

/*
 * A show's smaller facts (quickFacts in eventDetails.js) as icon badges: gates,
 * language, seating, parking. The look is the one on our own event pages.
 */
const ICON = {
    duration: Timer, doors: DoorOpen, age: ShieldCheck, language: Languages, seating: Armchair, venueType: Trees,
    kids: Baby, pets: Dog, accessible: Accessibility, parking: CircleParking, dress: Shirt,
};
// Values that wouldn't say what they are on their own ("3:00 PM").
const PREFIX = { doors: 'Gates', dress: 'Dress code:' };

const FactBadges = ({ facts }) => {
    const t = useT();
    if (!facts.length) return null;
    return (
        <ul className="flex flex-wrap gap-2 py-3.5" aria-label={t('Good to know')}>
            {facts.map((f) => {
                const Icon = ICON[f.key] || Info;
                return (
                    <li key={f.key} title={t(f.label)} aria-label={`${t(f.label)}: ${t(f.value)}`}
                        className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full bg-black/[0.04] px-3 py-1 text-[13px] font-semibold text-gray-800 dark:bg-white/[0.07] dark:text-zinc-200">
                        <Icon size={14} className="shrink-0 text-gray-500 dark:text-zinc-400" aria-hidden="true" />
                        <span>{PREFIX[f.key] ? `${t(PREFIX[f.key])} ${t(f.value)}` : t(f.value)}</span>
                    </li>
                );
            })}
        </ul>
    );
};

export default FactBadges;
