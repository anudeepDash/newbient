import { useEffect } from 'react';
import billboard3d from '../../assets/landing/billboard-3d.webp';
import reel3d from '../../assets/landing/reel-3d.webp';
import campus3d from '../../assets/landing/campus-3d.webp';
import newbiIcon from '../../assets/logo/newbi-icon.svg';
import { sizedImage } from '../links';
import { useT } from '../../i18n';

const day = (iso) => {
    const d = new Date(`${iso}T00:00:00+05:30`);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
};
const edge = 'border-[3px] border-black shadow-[4px_4px_0_#000] dark:shadow-[4px_4px_0_#39FF14]';

// A ticket for the next real event. Without one it is a plain newbi ticket.
function Ticket({ event }) {
    const t = useT();
    return (
        <div className={`w-[176px] overflow-hidden rounded-xl bg-white text-black ${edge}`}>
            <div className="aspect-video bg-black" style={{ backgroundColor: event?.ambientColor || undefined }}>
                {event?.image
                    ? <img key={event.image} src={sizedImage(event.image, 480)} alt="" width="1280" height="720" draggable="false" className="h-full w-full object-contain" />
                    : <img src={newbiIcon} alt="" width="579" height="476" draggable="false" className="mx-auto h-full w-auto p-3" />}
            </div>
            <div className="border-t-[3px] border-dashed border-black px-2.5 py-1.5">
                <p className="truncate font-heading text-[13px] font-extrabold leading-tight tracking-[-0.02em]">{event ? event.title : t('Your next night out')}</p>
                {event && <p className="truncate text-[12px] font-semibold text-black/65">{[day(event.date), event.city || event.location].filter(Boolean).join(', ')}</p>}
            </div>
        </div>
    );
}

// 3D pictures, made in one style: a phone with a show inside, the college, a billboard.
const render = 'max-w-none drop-shadow-[0_14px_16px_rgba(0,0,0,0.4)]';
const Reel = () => <img src={reel3d} alt="" width="339" height="440" draggable="false" className={`-mt-7 mr-2 h-[176px] w-auto ${render}`} />;
const College = () => <img src={campus3d} alt="" width="520" height="435" draggable="false" className={`-mt-6 h-auto w-[176px] min-[390px]:w-[196px] ${render}`} />;
const Billboard = () => <img src={billboard3d} alt="" width="367" height="440" draggable="false" className={`-mt-7 h-[176px] w-auto ${render}`} />;

const ART = { go: Ticket, create: Reel, campus: College, brand: Billboard };

// A small picture of what the hero's card is about, standing out of its top corner.
export default function CardArt({ id, event }) {
    const Art = ART[id];
    // Fetched once the page is up, so a pick shows its picture straight away.
    useEffect(() => { [reel3d, campus3d, billboard3d].forEach((src) => { new Image().src = src; }); }, []);
    return <div aria-hidden="true" className="select-none"><Art event={event} /></div>;
}
