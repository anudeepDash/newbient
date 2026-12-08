import { appUrl } from '../app/host';
/*
 * A volunteer gig's own page in the app. Gigs aren't listed anywhere in the
 * app: the team shares this link (Admin → Volunteer gigs → Copy link), and
 * notifications open it. Old links (/community?gig=ID) still redirect here.
 */
export const gigPath = (id) => `/gig/${encodeURIComponent(String(id || ''))}`;

/* A full app link to share, from anywhere (the admin included): app.newbi.live/<path>, or this origin in dev and previews. */
export const appShareUrl = (path) => {
    const url = appUrl(path);
    return /^https?:\/\//.test(url) ? url : `${window.location.origin}${url}`;
};

/* The full link to share (app.newbi.live/gig/ID). */
export const gigUrl = (id) => appShareUrl(gigPath(id));

/* A form's page in the app. Forms aren't listed either: they're shared by link (Admin → Forms → Copy link). */
export const formUrl = (id) => appShareUrl(`/forms/${encodeURIComponent(String(id || ''))}`);
