import MapPin from 'lucide-react/dist/esm/icons/map-pin';
import CalendarDays from 'lucide-react/dist/esm/icons/calendar-days';
import Clock from 'lucide-react/dist/esm/icons/clock';
import IndianRupee from 'lucide-react/dist/esm/icons/indian-rupee';
import { format } from 'date-fns';
import { isPresent } from '../../lib/present';
import { eventSaleState } from '../../lib/ticketing';
import { appPath } from '../host';
import { fromPrice } from './useTicketedEvents';
import { clock, venueName } from './eventDetails';
import { t as tNow } from '../../i18n';

/*
 * A show that sells tickets, as a card (Explore, and anywhere else that lists
 * shows). Tapping it opens /tickets/:id (EventPage) as a sheet over the list;
 * booking happens there.
 */

const dayLabel = (day) => {
    if (!day) return null;
    const d = new Date(`${day}T00:00:00`);
    return Number.isNaN(d.getTime()) ? null : format(d, 'EEE d MMM');
};
const rupees = (n) => (n ? tNow('From ₹{amount}', { amount: Number(n).toLocaleString('en-IN') }) : null);

export const ticketCard = (e, from) => {
    const sale = eventSaleState(e);
    return {
        type: 'event',
        image: e.image || e.poster || null,
        ambientColor: e.ambientColor,
        title: e.title,
        eyebrow: e.category || e.performanceType || null,
        description: e.description,
        chips: [{ icon: MapPin, label: e.city }],
        meta: [
            { icon: CalendarDays, label: dayLabel(e.day) },
            { icon: Clock, label: isPresent(e.time) ? clock(e.time) : null },
        ],
        stats: [
            { label: tNow('Tickets'), value: sale.state === 'open' ? rupees(fromPrice(e)) : sale.state === 'upcoming' ? tNow('Soon') : tNow('Closed'), icon: IndianRupee, tone: 'accent' },
            { label: tNow('Venue'), value: venueName(e) || null, icon: MapPin },
        ],
        cta: { label: sale.state === 'open' ? tNow('Book tickets') : tNow('See details') },
        // Opens like every other card: a sheet over the list.
        to: appPath(`/tickets/${encodeURIComponent(e.id)}`),
        linkState: from ? { backgroundLocation: from } : undefined,
    };
};
