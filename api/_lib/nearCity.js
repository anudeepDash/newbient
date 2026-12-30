import { cityLabelOf, nearestCity } from '../../src/lib/cityGeo.js';

/*
 * GET /api/forms?type=near-city → { city: 'Bengaluru' | null }
 *
 * The visitor's rough city, so Explore can put nearby things first. Vercel
 * works it out from the internet connection and hands it over in headers. Only
 * the city's name goes back: nothing is stored or logged, and the answer is
 * never cached, because it is about one visitor. Outside India it is null.
 */
export const cityFromHeaders = (headers = {}) => {
    const country = String(headers['x-vercel-ip-country'] || '').toUpperCase();
    if (country && country !== 'IN') return null;
    const lat = parseFloat(headers['x-vercel-ip-latitude']);
    const lng = parseFloat(headers['x-vercel-ip-longitude']);
    const near = nearestCity(lat, lng);
    if (near) return near;
    let name = String(headers['x-vercel-ip-city'] || '');
    try { name = decodeURIComponent(name); } catch { /* sent as it is */ }
    return cityLabelOf(name) || null;
};

export const handleNearCity = (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    return res.status(200).json({ city: cityFromHeaders(req.headers) });
};
