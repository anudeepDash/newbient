import React from 'react';
import { Link } from 'react-router-dom';
import ChevronRight from '../../../icons/chevron-right';
import { appPath } from '../../host';
import { ToneChip } from '../ui';
import { useT } from '../../../i18n';
import { outreachStatus, useOutreachMine } from './useOutreachMine';

/*
 * "Your campaigns": the campaigns you applied to with an open form, each
 * linking to your campaign page (groups, I've joined, posts, ticket, payout).
 * Renders nothing when you have none.
 */

const MyOutreachCampaigns = () => {
    const t = useT();
    const items = useOutreachMine();
    if (!items.length) return null;
    return (
        <section className="space-y-2" aria-label={t('Your campaigns')}>
            <h2 className="px-1 font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-gray-500 dark:text-zinc-400">{t('Your campaigns')}</h2>
            <ul className="space-y-2">
                {items.map(item => {
                    const { label, tone, path } = outreachStatus(item);
                    const body = (
                        <>
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-[15px] font-bold">{item.title}</span>
                            </span>
                            <ToneChip tone={tone} className="shrink-0 whitespace-nowrap">{t(label)}</ToneChip>
                            {path && <ChevronRight size={18} className="shrink-0 text-gray-400" />}
                        </>
                    );
                    const cls = 'flex min-h-[56px] items-center gap-3 rounded-2xl bg-white/70 px-4 py-3 ring-1 ring-inset ring-black/[0.06] dark:bg-white/[0.04] dark:ring-white/[0.08]';
                    return <li key={`${item.campaignId}_${item.appId}`}>{path ? <Link to={appPath(path)} className={cls}>{body}</Link> : <div className={cls}>{body}</div>}</li>;
                })}
            </ul>
        </section>
    );
};

export default MyOutreachCampaigns;
