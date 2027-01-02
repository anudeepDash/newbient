import React from 'react';
import { Link, useParams } from 'react-router-dom';
import TourList from '../../tour/TourList';
import { APP_TOURS, APP_TRACKS } from '../../tour/tours/app';
import { HAIR, Heading, MUTED, Row, TEXT_LINK } from '../creator/home/plain';
import { useAppStore } from '../../lib/store/appStore';
import { isAdminRole } from '../../constants/roles';
import { adminUrl, appPath, landingUrl } from '../host';
import { PageBody } from '../pages/PageHeader';
import { useExtraTabs } from './who';
import useDynamicMeta from '../../hooks/useDynamicMeta';
import MessageCircle from '../../icons/message-circle';
import LayoutDashboard from '../../icons/layout-dashboard';

/*
 * The guide in the app: /guide, /guide/<who>, and /guide/<who>/<tour>, which starts that
 * tour at once. The tours themselves run on the real pages (src/tour, drawn by AppTour in
 * the shell). The team's tours are in the admin (/admin/guide).
 *
 * The groups follow the tab bar: Going out for everyone, Creators and Campus for people who
 * have those tabs. The rest are one quiet line at the end, and a link to one still opens it.
 */
const GuidePage = () => {
    const isStaff = useAppStore(s => isAdminRole(s.authUser?.role));
    const { track } = useParams();
    const tabs = useExtraTabs().split(',');
    const mine = APP_TRACKS.filter(t => !t.tab || tabs.includes(t.tab) || t.id === track);
    const others = APP_TRACKS.filter(t => !mine.includes(t));
    useDynamicMeta({ title: 'Take a tour of Newbi', description: 'A live walk through Newbi on the real screens: finding a show, booking, your pass at the gate, creator campaigns, Campus and more.' });
    return (
        <PageBody>
            <TourList tracks={mine} hasTab={id => tabs.includes(id)} tours={APP_TOURS} base={appPath('/guide')} before="Take a tour." title="We’ll show you" word="around.">
                {others.length > 0 && (
                    <p className={`flex flex-wrap items-center gap-x-1.5 text-[15px] ${MUTED}`}>
                        There are also tours
                        {others.map((t, n) => <React.Fragment key={t.id}>{n > 0 && 'and'}<Link to={appPath(`/guide/${t.id}`)} className={`${TEXT_LINK} text-gray-900 dark:text-white`}>{t.also}</Link></React.Fragment>)}
                    </p>
                )}
                <section className="space-y-1 lg:max-w-[50%]">
                    <Heading title="Still stuck?" />
                    <div className={HAIR}>
                        <Row icon={MessageCircle} title="Write to us" href={landingUrl('/contact')} sameTab>A person on the team answers</Row>
                        {isStaff && <Row icon={LayoutDashboard} title="Tours of the admin" href={adminUrl('/admin/guide')} sameTab>Every area, walked through on its real pages</Row>}
                    </div>
                </section>
            </TourList>
        </PageBody>
    );
};

export default GuidePage;
