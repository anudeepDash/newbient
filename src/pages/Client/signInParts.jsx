import React, { useState } from 'react';
import { cn } from '../../lib/utils';
import { sizedImage } from '../../lib/image';

/* Shared by the client's sign-in page (SignIn.jsx) and its email pop-up (EmailSheet.jsx). */
export const BUTTON = 'flex h-14 w-full items-center justify-center gap-3 rounded-2xl text-[16px] font-bold transition active:scale-[0.98] disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current';
export const SOLID = 'bg-gray-900 text-white hover:bg-black dark:bg-white dark:text-black dark:hover:bg-zinc-100';

/* Their logo, or the first letter of their name. */
export const Mark = ({ client, className }) => {
    const [failed, setFailed] = useState('');
    const logo = client.logo && failed !== client.logo ? client.logo : '';
    return logo
        ? <img src={sizedImage(logo, 480)} alt="" onError={() => setFailed(logo)} className={cn('shrink-0 border border-black/[0.06] bg-white object-contain dark:border-white/10', className)} />
        : <span aria-hidden="true" className={cn('flex shrink-0 items-center justify-center bg-gray-900 font-extrabold text-white dark:bg-white dark:text-black', className)}>{client.name.charAt(0).toUpperCase()}</span>;
};
