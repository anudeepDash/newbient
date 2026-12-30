import { normalizeCity } from './constants.js';

/*
 * Which city is near which, for "near you" on Explore. City centres only, to
 * about a kilometre: enough to say Gurugram is near Delhi, and nothing finer.
 * (lib/location.js is the admin's older helper: it asks an outside service, so the
 * public app doesn't use it.) Keys are normalizeCity() names. A city that isn't here still matches by name.
 */
const CITIES = {
    mumbai: [19.08, 72.88, 'Mumbai'],
    thane: [19.22, 72.98, 'Thane'],
    delhi: [28.61, 77.21, 'Delhi'],
    gurugram: [28.46, 77.03, 'Gurugram'],
    noida: [28.54, 77.39, 'Noida'],
    ghaziabad: [28.67, 77.45, 'Ghaziabad'],
    faridabad: [28.41, 77.31, 'Faridabad'],
    bengaluru: [12.97, 77.59, 'Bengaluru'],
    mysuru: [12.3, 76.64, 'Mysuru'],
    mangaluru: [12.91, 74.86, 'Mangaluru'],
    pune: [18.52, 73.86, 'Pune'],
    hyderabad: [17.39, 78.49, 'Hyderabad'],
    chennai: [13.08, 80.27, 'Chennai'],
    kolkata: [22.57, 88.36, 'Kolkata'],
    ahmedabad: [23.02, 72.57, 'Ahmedabad'],
    gandhinagar: [23.22, 72.64, 'Gandhinagar'],
    vadodara: [22.31, 73.18, 'Vadodara'],
    surat: [21.17, 72.83, 'Surat'],
    rajkot: [22.3, 70.8, 'Rajkot'],
    goa: [15.49, 73.83, 'Goa'],
    chandigarh: [30.73, 76.78, 'Chandigarh'],
    ludhiana: [30.9, 75.86, 'Ludhiana'],
    amritsar: [31.63, 74.87, 'Amritsar'],
    jaipur: [26.91, 75.79, 'Jaipur'],
    udaipur: [24.59, 73.71, 'Udaipur'],
    jodhpur: [26.24, 73.02, 'Jodhpur'],
    kochi: [9.93, 76.27, 'Kochi'],
    thiruvananthapuram: [8.52, 76.94, 'Thiruvananthapuram'],
    kozhikode: [11.26, 75.78, 'Kozhikode'],
    coimbatore: [11.02, 76.96, 'Coimbatore'],
    madurai: [9.93, 78.12, 'Madurai'],
    puducherry: [11.94, 79.81, 'Puducherry'],
    vizag: [17.69, 83.22, 'Vizag'],
    vijayawada: [16.51, 80.65, 'Vijayawada'],
    'bhubaneswar & cuttack': [20.3, 85.82, 'Bhubaneswar'],
    indore: [22.72, 75.86, 'Indore'],
    bhopal: [23.26, 77.41, 'Bhopal'],
    nagpur: [21.15, 79.09, 'Nagpur'],
    nashik: [20.0, 73.79, 'Nashik'],
    kolhapur: [16.7, 74.24, 'Kolhapur'],
    raipur: [21.25, 81.63, 'Raipur'],
    ranchi: [23.34, 85.31, 'Ranchi'],
    patna: [25.59, 85.14, 'Patna'],
    lucknow: [26.85, 80.95, 'Lucknow'],
    kanpur: [26.45, 80.33, 'Kanpur'],
    varanasi: [25.32, 82.97, 'Varanasi'],
    agra: [27.18, 78.01, 'Agra'],
    dehradun: [30.32, 78.03, 'Dehradun'],
    rishikesh: [30.09, 78.27, 'Rishikesh'],
    shimla: [31.1, 77.17, 'Shimla'],
    manali: [32.24, 77.19, 'Manali'],
    jammu: [32.73, 74.86, 'Jammu'],
    srinagar: [34.08, 74.8, 'Srinagar'],
    guwahati: [26.14, 91.74, 'Guwahati'],
    shillong: [25.58, 91.89, 'Shillong'],
};

// Spellings normalizeCity() doesn't fold.
const ALIASES = {
    gurgaon: 'gurugram', 'greater noida': 'noida', mysore: 'mysuru', mangalore: 'mangaluru', trivandrum: 'thiruvananthapuram',
    calicut: 'kozhikode', pondicherry: 'puducherry', panaji: 'goa', panjim: 'goa', margao: 'goa', baroda: 'vadodara', mohali: 'chandigarh',
    panchkula: 'chandigarh', nasik: 'nashik', secunderabad: 'hyderabad', benares: 'varanasi',
};

/* Every city we know, for a picker: the big ones first, the rest by name. */
const BIG = ['Mumbai', 'Delhi', 'Bengaluru', 'Hyderabad', 'Pune', 'Chennai', 'Kolkata', 'Ahmedabad', 'Goa', 'Jaipur', 'Chandigarh', 'Kochi'];
export const ALL_CITIES = [...BIG, ...Object.values(CITIES).map(c => c[2]).filter(n => !BIG.includes(n)).sort((a, b) => a.localeCompare(b))];

/* How far away still counts as near: a trip you'd make for one evening. */
export const NEAR_KM = 90;

export const cityKey = (name) => {
    const key = normalizeCity(name);
    return ALIASES[key] || key;
};

/* The city's usual name ("bangalore" → "Bengaluru"), or the name as given. */
export const cityLabelOf = (name) => CITIES[cityKey(name)]?.[2] || String(name || '').trim();

const rad = (d) => (d * Math.PI) / 180;
export const kmBetween = ([lat1, lng1], [lat2, lng2]) => {
    const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(a));
};

/* Is `city` the same as, or close to, `home`? */
export const isNear = (city, home) => {
    const a = cityKey(city);
    const b = cityKey(home);
    if (!a || !b) return false;
    if (a === b) return true;
    return Boolean(CITIES[a] && CITIES[b]) && kmBetween(CITIES[a], CITIES[b]) <= NEAR_KM;
};

/* The known city closest to a point, or null when none is within `max` km. */
export const nearestCity = (lat, lng, max = 150) => {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    let best = null;
    let bestKm = max;
    Object.values(CITIES).forEach((c) => {
        const km = kmBetween([lat, lng], c);
        if (km <= bestKm) { best = c[2]; bestKm = km; }
    });
    return best;
};
