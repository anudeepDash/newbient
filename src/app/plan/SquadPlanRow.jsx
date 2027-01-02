import React from 'react';
import { HAIR, Row } from '../creator/home/plain';
import CalendarPlus from '../../icons/calendar-plus';
import { useT } from '../../i18n';
import { useStartPlan } from './useStartPlan';

/* On a squad's page, for those in it: the plan they made together, or making one. */
const SquadPlanRow = ({ squad }) => {
    const t = useT();
    const { busy, go } = useStartPlan();
    return (
        <div className={HAIR}>
            <Row icon={CalendarPlus} title={squad.plan ? t('Your squad’s plan') : t('Make a plan together')} onClick={() => go('start', { squad: squad.code })}>
                {busy ? t('Opening your plan…') : squad.plan ? t('Every stop of the night. Anyone here can add one.') : t('Dinner before, an afterparty after. Everyone in the squad sees it and can add to it.')}
            </Row>
        </div>
    );
};

export default SquadPlanRow;
