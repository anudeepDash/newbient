import React, { useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Card } from '../../../components/app';
import { campaignCard, campaignStage as stageOf, campaignStageLabel } from '../../cards';
import { appPath } from '../../host';
import { CardGrid } from '../../pages/parts';
import { useT } from '../../../i18n';
import MyOutreachCampaigns from './MyOutreachCampaigns';
import { useOutreachMine } from './useOutreachMine';
import { Heading, Nothing, TEXT_LINK } from './plain';

/*
 * Deliverables: campaigns you applied to or were picked for, under one heading per stage.
 *   In progress  picked, required tasks not all approved (most left to do first)
 *   Applied      waiting to hear back
 *   Completed    every required task approved
 * Then the ones you applied to with an open form.
 */

const STAGES = [
    { id: 'active', label: 'In progress' },
    { id: 'applied', label: 'Waiting to hear back' },
    { id: 'done', label: 'Completed' },
];

const DeliverablesTab = ({ mine }) => {
    const t = useT();
    const location = useLocation();
    const outreach = useOutreachMine();
    const groups = useMemo(() => STAGES.map(s => ({
        ...s,
        list: mine.filter(m => stageOf(m) === s.id).sort((a, b) => b.progress.todo - a.progress.todo),
    })).filter(s => s.list.length), [mine]);

    if (!mine.length && !outreach.length) {
        return (
            <Nothing title={t('No campaigns yet')}>
                <p>{t('Apply to an open campaign and its deliverables show up here.')}</p>
                <Link to={appPath('/creator')} className={TEXT_LINK}>{t('See openings')}</Link>
            </Nothing>
        );
    }

    return (
        <div className="space-y-9 lg:space-y-12">
            {groups.map(({ id, label, list }) => (
                <section key={id} className="space-y-3 lg:space-y-4">
                    <Heading title={t(label)} count={list.length > 1 ? list.length : null} />
                    <CardGrid>
                        {list.map(({ campaign, progress, shortlisted }) => {
                            const status = campaignStageLabel({ shortlisted, progress });
                            const card = campaignCard(campaign, { applied: true, status, from: location, progress: shortlisted ? progress : null });
                            return <Card key={campaign.id} {...card} cta={{ label: status }} />;
                        })}
                    </CardGrid>
                </section>
            ))}
            <MyOutreachCampaigns title={mine.length ? t('Your other campaigns') : undefined} />
        </div>
    );
};

export default DeliverablesTab;
