// Pictures and short silent films for the case studies (text is in cases.js).
import omen1 from '../../assets/landing/work/omen-1.webp';
import omen2 from '../../assets/landing/work/omen-2.webp';
import oneplus1 from '../../assets/landing/work/oneplus-1.webp';
import oneplus2 from '../../assets/landing/work/oneplus-2.webp';
import oneplus3 from '../../assets/landing/work/oneplus-3.webp';
import oneplus4 from '../../assets/landing/work/oneplus-4.webp';
import reliance1 from '../../assets/landing/work/reliance-1.webp';
import rivals1 from '../../assets/landing/work/rivals-1.webp';
import stage from '../../assets/landing/work/pinnaca-stage.webp';
import smoke from '../../assets/landing/work/pinnaca-smoke.webp';
import nightCrowd from '../../assets/landing/work/night-crowd.webp';
import nightOrange from '../../assets/landing/work/night-orange.webp';
import nightClose from '../../assets/landing/work/night-close.webp';
import nightBlue from '../../assets/landing/work/night-blue.webp';
import nightViolet from '../../assets/landing/work/night-violet.webp';
import nightMist from '../../assets/landing/work/night-mist.webp';
import supported from '../../assets/landing/work/pinnaca-supported.webp';
import jasmineCover from '../../assets/landing/work/jasmine-cover.webp';
import jasmineChandigarh from '../../assets/landing/work/jasmine-chandigarh.webp';
import jasmineJaipur from '../../assets/landing/work/jasmine-jaipur.webp';
import jasminePune from '../../assets/landing/work/jasmine-pune.webp';
import paperAuto from '../../assets/landing/work/paper-auto.webp';
import paperHorse from '../../assets/landing/work/paper-horse.webp';
import paperRoses from '../../assets/landing/work/paper-roses.webp';
import boardWide from '../../assets/landing/work/board-wide.webp';
import boardRoad from '../../assets/landing/work/board-road.webp';
import boardTall from '../../assets/landing/work/board-tall.webp';
import ledFilm from '../../assets/landing/work/pinnaca-led.mp4';
import ledPoster from '../../assets/landing/work/pinnaca-led.webp';
import ledPhoneFilm from '../../assets/landing/work/pinnaca-led-phone.mp4';
import ledPhonePoster from '../../assets/landing/work/pinnaca-led-phone.webp';
import streetFilm from '../../assets/landing/work/pinnaca-street.mp4';
import streetPoster from '../../assets/landing/work/pinnaca-street.webp';
import mallFilm from '../../assets/landing/work/pinnaca-mall.mp4';
import mallPoster from '../../assets/landing/work/pinnaca-mall.webp';
import chatFilm from '../../assets/landing/work/pinnaca-chat.mp4';
import chatPoster from '../../assets/landing/work/pinnaca-chat.webp';
import ad0 from '../../assets/landing/work/ads/aakash-gupta.webp';
import ad1 from '../../assets/landing/work/ads/aditya-kulshreshtha.webp';
import ad2 from '../../assets/landing/work/ads/curtain-blue.webp';
import ad3 from '../../assets/landing/work/ads/dhanda-nyoliwala.webp';
import ad4 from '../../assets/landing/work/ads/gurleen-pannu.webp';
import ad5 from '../../assets/landing/work/ads/himesh-reshammiya.webp';
import ad6 from '../../assets/landing/work/ads/indian-ocean.webp';
import ad7 from '../../assets/landing/work/ads/jaspreet-singh.webp';
import ad8 from '../../assets/landing/work/ads/kaustubh-agarwal.webp';
import ad9 from '../../assets/landing/work/ads/khosla-raghu.webp';
import ad10 from '../../assets/landing/work/ads/prateek-kuhad.webp';
import ad11 from '../../assets/landing/work/ads/ravi-gupta.webp';
import ad12 from '../../assets/landing/work/ads/sunidhi-chauhan.webp';
import ad13 from '../../assets/landing/work/ads/wish.webp';

export const PINNACA = {
    led: { src: ledFilm, poster: ledPoster, width: 1600, height: 400, label: 'The Pinnaca line-up film made for a 60 by 15 foot LED screen' },
    // The same film in its 20 by 15 foot cut: the wide one is too small to read on a phone.
    ledPhone: { src: ledPhoneFilm, poster: ledPhonePoster, width: 800, height: 600, label: 'The Pinnaca line-up film made for a 20 by 15 foot LED screen' },
    clips: [
        { src: streetFilm, poster: streetPoster, width: 480, height: 854, label: 'Pinnaca Poochta Hai: two people being asked a question at a Lucknow night market', caption: 'On the street' },
        { src: mallFilm, poster: mallPoster, width: 480, height: 854, label: 'A creator in front of the Pinnaca wall at a Lucknow mall', caption: 'At the mall' },
        { src: chatFilm, poster: chatPoster, width: 480, height: 854, label: 'A group chat where friends decide to go to Pinnaca', caption: 'In the group chat' },
    ],
    ads: [
        { src: ad12, act: 'Sunidhi Chauhan' },
        { src: ad5, act: 'Himesh Reshammiya' },
        { src: ad6, act: 'Indian Ocean' },
        { src: ad10, act: 'Prateek Kuhad' },
        { src: ad13, act: 'W.I.S.H' },
        { src: ad3, act: 'Dhanda Nyoliwala' },
        { src: ad7, act: 'Jaspreet Singh' },
        { src: ad8, act: 'Kaustubh Agarwal' },
        { src: ad2, act: 'Curtain Blue' },
        { src: ad4, act: 'Gurleen Pannu' },
        { src: ad11, act: 'Ravi Gupta' },
        { src: ad9, act: 'Khosla Raghu' },
        { src: ad0, act: 'Aakash Gupta' },
        { src: ad1, act: 'Aditya Kulshreshtha' },
    ],
    stage: { src: stage, width: 1200, height: 1500, alt: 'Dhanda Nyoliwala on stage under orange lights' },
    smoke: { src: smoke, width: 1200, height: 1500, alt: 'Red smoke and lights across the stage' },
    // Dhanda Nyoliwala's set: photos by @kavya.jpeg, edits by @arnavanee.
    crowd: { src: nightCrowd, width: 1200, height: 1584, alt: 'Dhanda Nyoliwala above the crowd at Pinnaca 2026' },
    night: [
        { src: nightOrange, width: 800, height: 1056, alt: 'Dhanda Nyoliwala singing against an orange screen' },
        { src: nightClose, width: 800, height: 1056, alt: 'Dhanda Nyoliwala leaning into the microphone' },
        { src: nightViolet, width: 800, height: 1056, alt: 'Dhanda Nyoliwala with a foot on the speaker, in violet light' },
        { src: nightBlue, width: 800, height: 1056, alt: 'Dhanda Nyoliwala with his arm out to the crowd' },
        { src: nightMist, width: 800, height: 1056, alt: 'Dhanda Nyoliwala lit from behind' },
    ],
    supported: { src: supported, width: 1280, height: 720, alt: 'Pinnaca stage screen: proudly supported by newbi.live' },
    paper: [
        { src: paperAuto, width: 1500, height: 1200, alt: 'Someone reading the Pinnaca front page in an auto at Rumi Darwaza' },
        { src: paperHorse, width: 900, height: 1125, alt: 'The Pinnaca front page held up next to a white tonga horse' },
        { src: paperRoses, width: 900, height: 1125, alt: 'The Pinnaca front page among roses' },
    ],
    // Mockups: the real hoarding artwork (4:1, 2:1 and square) placed on generated street scenes.
    boards: [
        { src: boardWide, width: 1600, height: 900, alt: 'Mockup of the wide Pinnaca LED above a busy road at night' },
        { src: boardRoad, width: 1200, height: 900, alt: 'Mockup of the Pinnaca hoarding beside a city road' },
        { src: boardTall, width: 900, height: 1200, alt: 'Mockup of the square Pinnaca hoarding on a shop front' },
    ],
};

// The first picture is the cover. Cases without photos get a card made of type.
export const PHOTOS = {
    'pinnaca-2026': [PINNACA.stage, PINNACA.smoke],
    'jasmine-sandlas': [
        { src: jasmineCover, width: 640, height: 800, alt: 'Jasmine Sandlas on the Jaipur tour poster' },
        { src: jasmineChandigarh, width: 1280, height: 640, alt: 'The Dream Girl India Tour poster for Chandigarh' },
        { src: jasmineJaipur, width: 1280, height: 640, alt: 'The Dream Girl India Tour poster for Jaipur' },
        { src: jasminePune, width: 1280, height: 720, alt: 'The Dream Girl India Tour poster for Pune' },
    ],
    'hp-omen': [
        { src: omen1, width: 975, height: 1462, alt: 'The HP OMEN stage at NIT Delhi, with students playing in front of it' },
        { src: omen2, width: 605, height: 791, alt: 'Students waiting for their turn at NIT Delhi' },
    ],
    oneplus: [
        { src: oneplus2, width: 605, height: 791, alt: 'A host speaking to students at the OnePlus campus stage' },
        { src: oneplus1, width: 975, height: 1462, alt: 'The golden OnePlus tournament trophy' },
        { src: oneplus3, width: 605, height: 791, alt: 'A student taking a selfie with the trophy on quarter-final day' },
        { src: oneplus4, width: 605, height: 791, alt: 'Players and crew in front of the OnePlus set' },
    ],
    'college-rivals': [{ src: rivals1, width: 963, height: 1462, alt: 'A student on a racing simulator with friends watching' }],
    'reliance-digital': [{ src: reliance1, width: 975, height: 1462, alt: 'The team at a Reliance Digital Copilot workshop' }],
};
