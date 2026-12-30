/*
 * The eight services on newbi.live/what-we-do, in the order the stage is built.
 * `sound` names the layer each one adds to the beat (same order as beat.js).
 */
export const SERVICES = [
    { id: 'events', name: 'Event support', sound: 'Kick', text: 'Concerts, fests, launches and club nights. Venue, permits, stage, sound and lights, planned and built by one team.' },
    { id: 'ground', name: 'On-ground crew', sound: 'Hi-hat', text: 'The gate, the queue, backstage and everything that happens on the day. Trained people who know the plan.' },
    { id: 'artists', name: 'Artists', sound: 'Bass', text: 'The right act for your crowd. We handle the booking, contract, travel, riders and soundcheck.' },
    { id: 'campus', name: 'Campus', sound: 'Clap', text: 'Fests, sponsorships and brand days, run with students who know how their college works.' },
    { id: 'brands', name: 'Brand activations', sound: 'Chords', text: 'Pop-ups, sampling and launches that get people to stop, try it and talk about it.' },
    { id: 'creators', name: 'Creator campaigns', sound: 'Pluck', text: 'Creators matched by city, niche and audience. We brief them, check the posts and send you the links.' },
    { id: 'pr', name: 'PR and media', sound: 'Crash', text: 'Press releases, media invites and interviews, so people hear about it before the day.' },
    { id: 'social', name: 'Digital and social', sound: 'Lead', text: 'Launch campaigns, daily social and content from the night itself, with a report at the end.' },
];
