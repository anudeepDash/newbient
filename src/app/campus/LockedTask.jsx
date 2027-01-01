import React, { useRef } from 'react';
import { Button, Sheet } from '../../components/app';
import { useT } from '../../i18n';
import { appPath } from '../host';
import { saveNextTask } from './nextProgram';
import ShareFooter from './ShareFooter';
import { Standing } from './SheetHero';
import { TaskHero } from './TaskBody';
import { shareTask } from './share';

/* A task opened from a friend's link before verifying: what it is and what it gives. How to do it is for verified students, and verifying brings them back to it. */
const LockedTask = ({ task, pending, onClose }) => {
    const t = useT();
    // The sheet slides away with what it had.
    const last = useRef(task);
    if (task) last.current = task;
    const x = last.current;
    if (!x) return null;
    return (
        <Sheet
            open={Boolean(task)}
            onClose={onClose}
            title={x.title}
            bleed
            bodyClassName="p-0"
            footer={<ShareFooter onShare={() => shareTask(x)}>{!pending && <Button size="lg" className="w-full" to={appPath('/campus/verify')} onClick={() => saveNextTask(x)}>{t('Verify to do it')}</Button>}</ShareFooter>}
        >
            <TaskHero x={x} />
            <div className="px-5 pb-6 pt-11 sm:px-8">
                <Standing>{pending ? t('We’re checking your student ID. Once that’s done, this task opens for you here.') : t('This is for college students. Verify your college once, with your college email or student ID, and you’ll see how to do it.')}</Standing>
            </div>
        </Sheet>
    );
};

export default LockedTask;
