import React from 'react';
import { isPresent } from '../../../lib/present';
import { cityGroupFor } from '../../../lib/outreach/cityGroups';
import { usePublicFeed } from '../../usePublicFeed';
import WhatsAppGroupRow, { useJoinedGroups } from '../../community/WhatsAppGroupRow';
import { creatorCity } from '../useCreatorData';
import { useT } from '../../../i18n';

/*
 * The creator's city WhatsApp community, one row at the end of Openings, from the
 * admin's Groups page (via the public feed) or the built-in groups. A city
 * without a group yet gets the Newbi WhatsApp community instead. Hidden once
 * they say they joined.
 */
const CityGroupRow = ({ creator, profile }) => {
    const t = useT();
    const feed = usePublicFeed();
    const { isJoined, markJoined } = useJoinedGroups();
    if (!feed || creator.profileStatus === 'rejected' || creator.profileStatus === 'suspended') return null;
    const city = creatorCity(creator, profile);
    const group = cityGroupFor(feed.creatorGroups, city, { withDefaults: true });
    const community = feed.contact?.whatsappCommunity;

    const row = group ? {
        url: group.url,
        title: t('Join the {city} creators community', { city: group.city }),
        body: t('Paid gigs, guestlist passes and meetups in {city} drop there first.', { city: group.city }),
    } : isPresent(community) ? {
        url: community,
        title: t('Join the Newbi creators community'),
        body: city
            ? t('There’s no {city} group yet. Campaigns, passes and meetups are shared here until there is.', { city })
            : t('Campaigns, guestlist passes and meetups are shared here first.'),
    } : null;
    if (!row || isJoined(row.url)) return null;
    return <WhatsAppGroupRow {...row} onJoined={markJoined} />;
};

export default CityGroupRow;
