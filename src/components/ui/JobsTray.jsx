import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import X from '../../icons/x';
import Check from '../../icons/check';
import AlertCircle from '../../icons/alert-circle';
import ChevronDown from '../../icons/chevron-down';
import { cn } from '../../lib/utils';
import { dismissJob, isRunning, useJobs } from '../../lib/backgroundJobs';

const iconButton = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-gray-500 hover:text-gray-900 dark:text-zinc-400 dark:hover:text-white';

const Row = ({ job }) => {
    const running = isRunning(job);
    const failed = job.status === 'failed';
    return (
        <li className="px-4 py-2.5">
            <div className="flex items-center gap-2">
                {!running && (failed
                    ? <AlertCircle size={17} className="shrink-0 text-red-600 dark:text-red-400" />
                    : <Check size={17} className="shrink-0 text-emerald-600 dark:text-neon-green" />)}
                <p className="min-w-0 flex-1 truncate text-[14px] font-semibold">{job.title}</p>
                {running ? <span className="text-[13px] tabular-nums text-gray-500 dark:text-zinc-400">{Math.round(job.percent)}%</span>
                    : <button type="button" onClick={() => dismissJob(job.id)} aria-label={`Dismiss ${job.title}`} className={cn(iconButton, '-my-2 -mr-3')}><X size={15} /></button>}
            </div>
            {running ? (
                <>
                    <p className="mt-0.5 truncate text-[13px] text-gray-500 dark:text-zinc-400">{job.step}</p>
                    <div role="progressbar" aria-label={job.title} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(job.percent)} className="mt-2 h-1.5 overflow-hidden rounded-full bg-black/5 dark:bg-white/10">
                        <div className="h-full origin-left rounded-full bg-emerald-500 transition-transform duration-300 dark:bg-neon-green" style={{ transform: `scaleX(${job.percent / 100})` }} />
                    </div>
                </>
            ) : <p role={failed ? 'alert' : 'status'} className="mt-0.5 pl-[25px] text-[13px] text-gray-600 dark:text-zinc-400">{job.text}</p>}
            {failed && job.retry && <button type="button" onClick={job.retry} className="ml-[25px] flex h-10 items-center text-[13px] font-bold text-emerald-700 hover:underline dark:text-neon-green">Try again</button>}
        </li>
    );
};

/* Work still going after its panel was closed: bottom right, above the tab bar on phones. */
const JobsTray = () => {
    const all = useJobs(s => s.jobs);
    const [small, setSmall] = useState(false);
    const still = useReducedMotion();
    const jobs = all.filter(j => !j.panel);
    const running = jobs.filter(isRunning);
    const failed = jobs.filter(j => j.status === 'failed').length;
    const title = running.length ? `${running.length} in progress` : failed ? `${failed} didn’t finish` : 'All done';
    const average = running.length ? running.reduce((n, j) => n + j.percent, 0) / running.length : 0;
    return createPortal(
        <AnimatePresence>
            {jobs.length > 0 && (
                <motion.section
                    aria-label="Background work"
                    initial={still ? { opacity: 0 } : { opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={still ? { opacity: 0 } : { opacity: 0, y: 16 }}
                    transition={{ duration: 0.2 }}
                    className="fixed inset-x-3 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-[290] overflow-hidden rounded-2xl border border-black/10 bg-white text-gray-900 shadow-2xl dark:border-white/10 dark:bg-[#15171c] dark:text-white md:inset-x-auto md:bottom-5 md:right-5 md:w-[360px]"
                >
                    <div className="flex items-center gap-2 py-1 pl-4 pr-1">
                        <p className="min-w-0 flex-1 text-[14px] font-bold">{title}{small && running.length > 0 && <span className="font-medium tabular-nums text-gray-500 dark:text-zinc-400"> · {Math.round(average)}%</span>}</p>
                        <button type="button" onClick={() => setSmall(s => !s)} aria-expanded={!small} aria-label={small ? 'Show details' : 'Hide details'} className={iconButton}><ChevronDown size={17} className={cn('transition-transform', small && 'rotate-180')} /></button>
                        {!running.length && <button type="button" onClick={() => jobs.forEach(j => dismissJob(j.id))} aria-label="Close" className={iconButton}><X size={17} /></button>}
                    </div>
                    {!small && <ul className="max-h-[40dvh] divide-y divide-black/[0.06] overflow-y-auto border-t border-black/[0.06] dark:divide-white/[0.07] dark:border-white/[0.07]">{jobs.map(j => <Row key={j.id} job={j} />)}</ul>}
                </motion.section>
            )}
        </AnimatePresence>,
        document.body,
    );
};

export default JobsTray;
