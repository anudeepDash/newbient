/**
 * Indian states (and union territories), their bigger cities and the states next to them,
 * for sending a show's promotion beyond its own city (Ticketing → Promote): the whole state,
 * nearby states, or cities the team picks. Pure; shared by the admin and the server.
 *
 * People type their city freely ("Bangalore", "Noida", "Navi Mumbai"), so stateOfCity() reads
 * the city's words against this list. A city it doesn't know has no state: it's only reached
 * when the team picks that city by name.
 */

export const STATES = {
    'Andhra Pradesh': { cities: ['Visakhapatnam', 'Vizag', 'Vijayawada', 'Guntur', 'Nellore', 'Tirupati', 'Kakinada', 'Rajahmundry', 'Kurnool', 'Anantapur', 'Amaravati'], near: ['Telangana', 'Karnataka', 'Tamil Nadu', 'Odisha', 'Chhattisgarh'] },
    'Arunachal Pradesh': { cities: ['Itanagar', 'Tawang', 'Pasighat'], near: ['Assam', 'Nagaland'] },
    Assam: { cities: ['Guwahati', 'Dibrugarh', 'Silchar', 'Jorhat', 'Tezpur', 'Nagaon', 'Tinsukia'], near: ['Meghalaya', 'Arunachal Pradesh', 'Nagaland', 'Manipur', 'Mizoram', 'Tripura', 'West Bengal'] },
    Bihar: { cities: ['Patna', 'Gaya', 'Bhagalpur', 'Muzaffarpur', 'Darbhanga', 'Purnia', 'Bodh Gaya'], near: ['Jharkhand', 'Uttar Pradesh', 'West Bengal'] },
    Chhattisgarh: { cities: ['Raipur', 'Bhilai', 'Bilaspur', 'Durg', 'Korba', 'Raigarh'], near: ['Madhya Pradesh', 'Maharashtra', 'Telangana', 'Andhra Pradesh', 'Odisha', 'Jharkhand', 'Uttar Pradesh'] },
    Goa: { cities: ['Goa', 'Panaji', 'Panjim', 'Margao', 'Vasco da Gama', 'Mapusa', 'Calangute', 'Anjuna'], near: ['Maharashtra', 'Karnataka'] },
    Gujarat: { cities: ['Ahmedabad', 'Ahmadabad', 'Surat', 'Vadodara', 'Baroda', 'Rajkot', 'Gandhinagar', 'Bhavnagar', 'Jamnagar'], near: ['Rajasthan', 'Madhya Pradesh', 'Maharashtra'] },
    Haryana: { cities: ['Gurugram', 'Gurgaon', 'Faridabad', 'Panipat', 'Ambala', 'Karnal', 'Rohtak', 'Hisar', 'Sonipat', 'Panchkula'], near: ['Delhi', 'Punjab', 'Himachal Pradesh', 'Rajasthan', 'Uttar Pradesh', 'Chandigarh', 'Uttarakhand'] },
    'Himachal Pradesh': { cities: ['Shimla', 'Manali', 'Dharamshala', 'Kasauli', 'Solan', 'Mandi', 'Kullu'], near: ['Punjab', 'Haryana', 'Uttarakhand', 'Jammu and Kashmir', 'Chandigarh'] },
    Jharkhand: { cities: ['Ranchi', 'Jamshedpur', 'Dhanbad', 'Bokaro', 'Hazaribagh', 'Deoghar'], near: ['Bihar', 'West Bengal', 'Odisha', 'Chhattisgarh', 'Uttar Pradesh'] },
    Karnataka: { cities: ['Bengaluru', 'Bangalore', 'Mysuru', 'Mysore', 'Mangaluru', 'Mangalore', 'Hubli', 'Hubballi', 'Belagavi', 'Belgaum', 'Manipal', 'Udupi', 'Davangere'], near: ['Tamil Nadu', 'Kerala', 'Andhra Pradesh', 'Telangana', 'Maharashtra', 'Goa'] },
    Kerala: { cities: ['Kochi', 'Cochin', 'Ernakulam', 'Thiruvananthapuram', 'Trivandrum', 'Kozhikode', 'Calicut', 'Thrissur', 'Kannur', 'Kollam', 'Alappuzha'], near: ['Tamil Nadu', 'Karnataka'] },
    'Madhya Pradesh': { cities: ['Indore', 'Bhopal', 'Jabalpur', 'Gwalior', 'Ujjain', 'Sagar', 'Rewa'], near: ['Uttar Pradesh', 'Rajasthan', 'Gujarat', 'Maharashtra', 'Chhattisgarh'] },
    Maharashtra: { cities: ['Mumbai', 'Bombay', 'Navi Mumbai', 'Thane', 'Pune', 'Pimpri', 'Nagpur', 'Nashik', 'Aurangabad', 'Chhatrapati Sambhajinagar', 'Kolhapur', 'Solapur', 'Amravati', 'Lonavala'], near: ['Gujarat', 'Madhya Pradesh', 'Chhattisgarh', 'Telangana', 'Karnataka', 'Goa'] },
    Manipur: { cities: ['Imphal'], near: ['Assam', 'Nagaland', 'Mizoram'] },
    Meghalaya: { cities: ['Shillong', 'Tura'], near: ['Assam'] },
    Mizoram: { cities: ['Aizawl'], near: ['Assam', 'Manipur', 'Tripura'] },
    Nagaland: { cities: ['Kohima', 'Dimapur'], near: ['Assam', 'Arunachal Pradesh', 'Manipur'] },
    Odisha: { cities: ['Bhubaneswar', 'Bhubaneshwar', 'Cuttack', 'Rourkela', 'Puri', 'Sambalpur', 'Berhampur'], near: ['West Bengal', 'Jharkhand', 'Chhattisgarh', 'Andhra Pradesh'] },
    Punjab: { cities: ['Ludhiana', 'Amritsar', 'Jalandhar', 'Patiala', 'Mohali', 'Bathinda', 'Zirakpur'], near: ['Haryana', 'Himachal Pradesh', 'Rajasthan', 'Jammu and Kashmir', 'Chandigarh'] },
    Rajasthan: { cities: ['Jaipur', 'Udaipur', 'Jodhpur', 'Kota', 'Ajmer', 'Bikaner', 'Pushkar', 'Jaisalmer', 'Alwar'], near: ['Punjab', 'Haryana', 'Uttar Pradesh', 'Madhya Pradesh', 'Gujarat', 'Delhi'] },
    Sikkim: { cities: ['Gangtok'], near: ['West Bengal'] },
    'Tamil Nadu': { cities: ['Chennai', 'Madras', 'Coimbatore', 'Madurai', 'Tiruchirappalli', 'Trichy', 'Salem', 'Tirunelveli', 'Vellore', 'Ooty', 'Erode'], near: ['Kerala', 'Karnataka', 'Andhra Pradesh', 'Puducherry'] },
    Telangana: { cities: ['Hyderabad', 'Secunderabad', 'Warangal', 'Karimnagar', 'Nizamabad', 'Khammam'], near: ['Andhra Pradesh', 'Karnataka', 'Maharashtra', 'Chhattisgarh'] },
    Tripura: { cities: ['Agartala'], near: ['Assam', 'Mizoram'] },
    'Uttar Pradesh': { cities: ['Lucknow', 'Noida', 'Greater Noida', 'Ghaziabad', 'Kanpur', 'Varanasi', 'Banaras', 'Agra', 'Prayagraj', 'Allahabad', 'Meerut', 'Bareilly', 'Aligarh', 'Gorakhpur', 'Mathura', 'Ayodhya', 'Jhansi'], near: ['Delhi', 'Uttarakhand', 'Haryana', 'Rajasthan', 'Madhya Pradesh', 'Chhattisgarh', 'Jharkhand', 'Bihar', 'Himachal Pradesh'] },
    Uttarakhand: { cities: ['Dehradun', 'Rishikesh', 'Haridwar', 'Nainital', 'Mussoorie', 'Haldwani', 'Roorkee'], near: ['Uttar Pradesh', 'Himachal Pradesh', 'Haryana'] },
    'West Bengal': { cities: ['Kolkata', 'Calcutta', 'Howrah', 'Siliguri', 'Durgapur', 'Asansol', 'Darjeeling', 'Kharagpur'], near: ['Odisha', 'Jharkhand', 'Bihar', 'Sikkim', 'Assam'] },
    Delhi: { cities: ['Delhi', 'New Delhi', 'Delhi NCR', 'NCR'], near: ['Haryana', 'Uttar Pradesh', 'Rajasthan'] },
    Chandigarh: { cities: ['Chandigarh', 'Tricity'], near: ['Punjab', 'Haryana', 'Himachal Pradesh'] },
    'Jammu and Kashmir': { cities: ['Srinagar', 'Jammu', 'Gulmarg'], near: ['Himachal Pradesh', 'Punjab', 'Ladakh'] },
    Ladakh: { cities: ['Leh', 'Kargil'], near: ['Jammu and Kashmir', 'Himachal Pradesh'] },
    Puducherry: { cities: ['Puducherry', 'Pondicherry', 'Pondy'], near: ['Tamil Nadu'] },
};

export const STATE_NAMES = Object.keys(STATES).sort();

const squash = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim();

// Longest names first, so "Navi Mumbai" and "Greater Noida" are found before "Mumbai" and "Noida".
const CITY_INDEX = Object.entries(STATES)
    .flatMap(([state, { cities }]) => cities.map(c => ({ key: squash(c), state })))
    .sort((a, b) => b.key.length - a.key.length);

/** The state a typed city is in ("bangalore" → "Karnataka", "Noida, UP" → "Uttar Pradesh"), or null. */
export const stateOfCity = (city) => {
    const text = ` ${squash(city)} `;
    if (!text.trim()) return null;
    const hit = CITY_INDEX.find(c => text.includes(` ${c.key} `));
    if (hit) return hit.state;
    // Someone who typed their state instead of a city.
    const named = STATE_NAMES.find(s => text.includes(` ${squash(s)} `));
    return named || null;
};

/** The states next to this one. */
export const nearbyStates = (state) => (STATES[state]?.near || []).filter(s => STATES[s]);

/**
 * Who a promotion reaches: { cities: [typed city names], states: [state names] }. A person is in
 * it when their city matches one of the cities (matchCity decides, e.g. isCampaignCityMatch) or
 * lies in one of the states.
 */
export const inArea = (area, personCity, matchCity) => {
    if (!personCity) return false;
    const cities = (area?.cities || []).filter(Boolean);
    const states = new Set((area?.states || []).filter(Boolean));
    if (cities.some(c => matchCity(c, personCity))) return true;
    return states.size > 0 && states.has(stateOfCity(personCity));
};

/** Cleans an area sent by the admin. */
export const cleanArea = (raw, fallbackCity) => {
    const cities = [...new Set((Array.isArray(raw?.cities) ? raw.cities : []).map(c => String(c || '').trim().slice(0, 60)).filter(Boolean))].slice(0, 30);
    const states = [...new Set((Array.isArray(raw?.states) ? raw.states : []).filter(s => STATES[s]))];
    if (!cities.length && !states.length && fallbackCity) cities.push(String(fallbackCity).trim());
    return { cities, states };
};
