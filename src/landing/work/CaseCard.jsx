import { Link } from 'react-router-dom';
import ArrowRight from 'lucide-react/dist/esm/icons/arrow-right';
import Sticker from '../components/Sticker';
import { useT } from '../../i18n';
import { casePath } from './cases';
import { PHOTOS } from './media';

const FRAME = 'overflow-hidden rounded-[1.75rem] border-2 border-black dark:border-white/70';

// A case with photos: the picture, with its number standing out of the bottom edge.
export function PhotoCase({ item, className = '' }) {
    const t = useT();
    const photo = PHOTOS[item.slug][0];
    return (
        <Link to={casePath(item.slug)} className={`group block ${className}`}>
            <div className={`${FRAME} aspect-[4/5] bg-zinc-900`}>
                <img src={photo.src} alt={t(photo.alt)} width={photo.width} height={photo.height} loading="lazy" decoding="async" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]" />
            </div>
            <p className="relative -mt-[0.62em] pl-4 font-heading text-[5.5rem] font-extrabold leading-none tracking-[-0.05em] sm:pl-6 sm:text-[6.5rem] xl:text-[8.5rem]">
                <Sticker subtle tilt="">{item.big.value}</Sticker>
            </p>
            <p className="mt-1 pl-4 font-heading text-xl font-bold tracking-[-0.02em] text-gray-950 dark:text-white sm:pl-6 sm:text-2xl">{t(item.big.label)}</p>
            <div className="mt-4 flex items-start justify-between gap-4 border-t border-gray-950/15 pt-4 dark:border-white/15 sm:mx-6">
                <div>
                    <h3 className="font-heading text-2xl font-extrabold tracking-[-0.03em] text-gray-950 underline-offset-4 group-hover:underline dark:text-white">{t(item.name)}</h3>
                    <p className="mt-1 max-w-sm text-[16px] leading-snug text-gray-600 dark:text-zinc-400">{t(item.line)}</p>
                </div>
                <ArrowRight size={22} className="mt-1 shrink-0 text-gray-950 transition-transform group-hover:translate-x-1 dark:text-white" aria-hidden="true" />
            </div>
        </Link>
    );
}

// A case with a wide picture: the number stands out of its bottom edge, the words sit beside it.
export function WideCase({ item, photo }) {
    const t = useT();
    return (
        <Link to={casePath(item.slug)} className="group block">
            <div className={`${FRAME} aspect-[2/1] bg-zinc-900 lg:aspect-[5/2]`}>
                <img src={photo.src} alt={t(photo.alt)} width={photo.width} height={photo.height} loading="lazy" decoding="async" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]" />
            </div>
            <div className="lg:flex lg:items-end lg:justify-between lg:gap-16 lg:px-6">
                <div className="pl-4 sm:pl-6 lg:pl-0">
                    <p className="relative -mt-[0.62em] font-heading text-[5.5rem] font-extrabold leading-none tracking-[-0.05em] sm:text-[6.5rem] xl:text-[8.5rem]"><Sticker subtle tilt="">{item.big.value}</Sticker></p>
                    <p className="mt-1 font-heading text-xl font-bold tracking-[-0.02em] text-gray-950 dark:text-white sm:text-2xl">{t(item.big.label)}</p>
                </div>
                <div className="mt-4 flex items-start justify-between gap-4 border-t border-gray-950/15 pt-4 dark:border-white/15 sm:mx-6 lg:mx-0 lg:w-[30rem]">
                    <div>
                        <h3 className="font-heading text-2xl font-extrabold tracking-[-0.03em] text-gray-950 underline-offset-4 group-hover:underline dark:text-white">{t(item.name)}</h3>
                        <p className="mt-1 max-w-sm text-[16px] leading-snug text-gray-600 dark:text-zinc-400">{t(item.line)}</p>
                    </div>
                    <ArrowRight size={22} className="mt-1 shrink-0 text-gray-950 transition-transform group-hover:translate-x-1 dark:text-white" aria-hidden="true" />
                </div>
            </div>
        </Link>
    );
}

// A case without photos: a panel of type, green or black.
export function TypeCase({ item, green = false }) {
    const t = useT();
    return (
        <Link to={casePath(item.slug)} className={`group flex h-full min-h-[22rem] flex-col justify-between rounded-[1.75rem] border-2 border-black p-6 sm:min-h-[26rem] sm:p-9 ${green ? 'bg-neon-green text-black' : 'bg-black text-white dark:border-white/70 dark:bg-[#111]'}`}>
            <div>
                <p className="font-heading text-[6.5rem] font-extrabold leading-[0.85] tracking-[-0.06em] sm:text-[9rem] xl:text-[11rem]">{item.big.value}</p>
                <p className="mt-3 font-heading text-xl font-bold tracking-[-0.02em] sm:text-2xl">{t(item.big.label)}</p>
            </div>
            <div className="mt-10 flex items-end justify-between gap-4">
                <div>
                    <h3 className="font-heading text-2xl font-extrabold tracking-[-0.03em] underline-offset-4 group-hover:underline">{t(item.name)}</h3>
                    <p className={`mt-1 max-w-sm text-[16px] leading-snug ${green ? 'text-black/75' : 'text-zinc-300'}`}>{t(item.line)}</p>
                </div>
                <ArrowRight size={22} className="mb-1 shrink-0 transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </div>
        </Link>
    );
}
