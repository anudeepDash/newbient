import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Megaphone from '../../../icons/megaphone';
import Tag from '../../../icons/tag';
import ScanLine from '../../../icons/scan-line';
import QrCode from '../../../icons/qr-code';
import { Button } from '../ui';
import Sheet from '../Sheet';
import CouponsPanel from '../ticketing/CouponsPanel';
import PromoteSheet from '../ticketing/PromoteSheet';
import LeftBookingsSheet from '../ticketing/LeftBookingsSheet';
import ShoppingCart from '../../../icons/shopping-cart';
import SendPassesSheet from '../ticketing/SendPassesSheet';
import { canSeeOutreach } from '../campaigns/outreach/outreachApi';
import { useStore } from '../../../lib/store';
import { useStoreSubscription } from '../../../hooks/useStoreSubscription';
import { ticketDeliveryOf } from '../../../lib/ticketing';

/*
 * Newbi's selling tools for one trip date: WhatsApp promotion, coupons, and passes and the
 * scanner when the trip gives a QR. They read the database directly, so they're for Newbi
 * staff only: never render this for the 'ghumi_admin' role.
 */
const TripTools = ({ event }) => {
    useStoreSubscription(['coupons', 'ticketOrders']);
    const role = useStore(s => s.user?.role);
    const coupons = useStore(s => s.coupons);
    const ticketOrders = useStore(s => s.ticketOrders);
    const orders = useMemo(() => (ticketOrders || []).filter(o => o.eventId === event.id), [ticketOrders, event.id]);
    const [open, setOpen] = useState(null); // 'promote' | 'left' | 'coupons' | 'passes'
    const close = () => setOpen(null);
    const qr = ticketDeliveryOf(event) === 'qr';

    return (
        <div className="flex flex-wrap gap-2">
            {canSeeOutreach(role) && !event.draft && !event.isHidden && <Button className="h-11" onClick={() => setOpen('promote')}><Megaphone size={14} /> Promote on WhatsApp</Button>}
            {canSeeOutreach(role) && !event.draft && !event.isHidden && <Button className="h-11" onClick={() => setOpen('left')}><ShoppingCart size={14} /> Left before paying</Button>}
            <Button className="h-11" onClick={() => setOpen('coupons')}><Tag size={14} /> Coupons</Button>
            {qr && <Button className="h-11" onClick={() => setOpen('passes')}><QrCode size={14} /> Send passes</Button>}
            {qr && <Button as={Link} to={`/admin/scanner?eventId=${encodeURIComponent(event.id)}`} className="h-11"><ScanLine size={14} /> Scan passes</Button>}
            <Sheet open={open === 'coupons'} onClose={close} size="lg" title="Coupons" subtitle={event.title}>
                <CouponsPanel eventId={event.id} coupons={coupons || []} orders={orders} />
            </Sheet>
            <PromoteSheet open={open === 'promote'} onClose={close} event={event} />
            <LeftBookingsSheet open={open === 'left'} onClose={close} event={event} />
            <SendPassesSheet open={open === 'passes'} onClose={close} event={event} orders={orders} />
        </div>
    );
};

export default TripTools;
