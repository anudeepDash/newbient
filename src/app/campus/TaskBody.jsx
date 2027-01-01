import React from 'react';
import ExternalLink from '../../icons/external-link';
import ClipboardCheck from '../../icons/clipboard-check';
import RefreshCw from '../../icons/refresh-cw';
import { Button } from '../../components/app';
import { TASK_KINDS } from '../../lib/campus';
import { useT } from '../../i18n';
import { daysTo, todayIST } from './campusRows';
import { niceDay } from './parts';
import SheetHero, { Part, Steps } from './SheetHero';

/*
 * What a task is, the same in the student's sheet (TaskSheet.jsx) and in the team's
 * preview while they write it (components/admin/campus/TaskEditor.jsx).
 */
export const TaskHero = ({ x }) => {
    const t = useT();
    const status = x.mine?.status;
    const canSend = !status || status === 'again';
    const left = daysTo(x.ends, todayIST());
    return (
        <SheetHero
            box={status === 'again' ? 'bg-[#ffb21f]' : status === 'done' ? 'bg-neon-green' : x.ambassadors ? 'bg-[#6fdcff]' : 'bg-[#ffd83d]'}
            eyebrow={x.ambassadors ? t('For you, from {brand}', { brand: x.by }) : x.by || t(TASK_KINDS[x.kind] || 'Task for you')}
            title={x.title}
            facts={[
                x.points > 0 && { text: t('+{n} NB points', { n: x.points }), strong: true },
                x.extra && { text: x.extra },
                canSend && x.ends && { text: left <= 0 ? t('Ends today') : left === 1 ? t('Ends tomorrow') : t('Ends {date}', { date: niceDay(x.ends) }) },
                canSend && x.left !== null && x.left > 0 && x.left <= 20 && { text: x.left === 1 ? t('1 place left') : t('{n} places left', { n: x.left }) },
            ]}
            art={status === 'again' ? <RefreshCw size={92} variant="sticker" accent="#FFFFFF" className="-rotate-6" /> : <ClipboardCheck size={92} variant="sticker" accent="#FFFFFF" className="-rotate-6" />}
        />
    );
};

const TaskAsk = ({ x }) => {
    const t = useT();
    return (
        <>
            <Part title={t('What to do')}><Steps items={x.steps || []} /></Part>
            {x.link && <Button variant="secondary" icon={ExternalLink} href={x.link} target="_blank" rel="noopener noreferrer">{t('Open the link')}</Button>}
            {x.about && <p className="whitespace-pre-line text-[15px] leading-relaxed text-gray-700 dark:text-zinc-300">{x.about}</p>}
            {x.kind === 'brand' && <p className="text-[13px] text-gray-600 dark:text-zinc-400">{t('If you post about this, mark your post as an ad.')}</p>}
        </>
    );
};

export default TaskAsk;
