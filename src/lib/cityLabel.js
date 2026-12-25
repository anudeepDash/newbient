/*
 * A campaign's cities for a small pill: "Mumbai", "Mumbai, Pune", then "Mumbai +7".
 * city: an array, or one string with the cities separated by commas.
 */
export const cityNames = (city) => (Array.isArray(city) ? city : String(city || '').split(','))
    .map(c => String(c || '').trim())
    .filter(Boolean);

export const shortCityLabel = (city) => {
    const names = cityNames(city);
    if (names.length <= 2) return names.join(', ');
    return `${names[0]} +${names.length - 1}`;
};
