import React from 'react';
import TourList from '../../tour/TourList';
import { APP_TOURS } from '../../tour/tours/app';
import { HAIR, Heading, Row } from '../creator/home/plain';
import { useAppStore } from '../../lib/store/appStore';
import { isAdminRole } from '../../constants/roles';
import { adminUrl, appPath, landingUrl } from '../host';
import { PageBody } from '../pages/PageHeader';
import useDynamicMeta from '../../hooks/useDynamicMeta';
import MessageCircle from '../../icons/message-circle';
import LayoutDashboard from '../../icons/layout-dashboard';
import { useExtraTabs } from './who';

/*
 * The tours, kept for whoever wants one again: /guide, and /guide/<tour>, which starts that
 * one at once. The way around first, then one for each tab they have. The team's tours are
 * in the admin (/admin/guide).
 */
const GuidePage = () => {
    const isStaff = useAppStore(s => isAdminRole(s.authUser?.role));
    const tabs = useExtraTabs().split(',');
    useDynamicMeta({ title: 'Take a tour of Newbi', description: 'Newbi shows you around on the real screens: finding a show, booking, your passes, campaigns and Campus.' });
    return (
        <PageBody>
            <TourList list={Object.values(APP_TOURS).filter(t => !t.tab || tabs.includes(t.tab))} tours={APP_TOURS} base={appPath('/guide')} before="Lost?" title="I’ll show you" word="around.">
                <section className="max-w-xl space-y-1">
                    <Heading title="Still stuck?" />
                    <div className={HAIR}>
                        <Row icon={MessageCircle} title="Write to us" href={landingUrl('/contact')} sameTab>A person on the team answers</Row>
                        {isStaff && <Row icon={LayoutDashboard} title="Tours of the admin" href={adminUrl('/admin/guide')} sameTab>Every area, on its real pages</Row>}
                    </div>
                </section>
            </TourList>
        </PageBody>
    );
};

export default GuidePage;
