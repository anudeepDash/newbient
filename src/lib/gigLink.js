import { appUrl } from '../app/host';
/*
 * A volunteer gig's own page in the app. Gigs aren't listed anywhere in the
 * app: the team shares this link (Admin → Volunteer gigs → Copy link), and
 * notifications open it. Old links (/community?gig=ID) still redirect here.
 */
export const gigPath = (id) => `/gig/${encodeURIComponent(String(id || ''))}`;

/* The full link to share (app.newbi.live/gig/ID; this origin in dev and previews). */
export const gigUrl = (id) => {
    const url = appUrl(gigPath(id));
    return /^https?:\/\//.test(url) ? url : `${window.location.origin}${url}`;
};
