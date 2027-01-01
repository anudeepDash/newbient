import React from 'react';
import NewbiLogo from '../../brand/NewbiLogo';
import Sticker from '../../brand/Sticker';

/*
 * The admin's front door: what someone sees before they're in. Signed out, waiting for
 * approval, or not on the team yet. One sentence and one button in the middle of the page;
 * no picture or panel beside it (owner, 2027-01-01). Words and buttons come from AdminGuard.
 */
const AdminDoor = ({ before, title, word, children, actions, note }) => (
    <div className="relative isolate flex min-h-dvh flex-col bg-[#f4f4f1] px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-[calc(1.25rem+env(safe-area-inset-top))] font-heading text-gray-900 dark:bg-[#050608] dark:text-white">
        {/* The app's soft colour wash. */}
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10" style={{ background: 'radial-gradient(60% 45% at 100% 0%, rgba(57,255,20,0.2), transparent 70%), radial-gradient(55% 45% at 0% 100%, rgba(56,189,248,0.14), transparent 70%)' }} />
        <p className="flex items-center justify-center gap-2"><NewbiLogo className="h-8 w-auto" /><span className="text-[14px] font-bold text-gray-600 dark:text-zinc-400">Admin</span></p>
        <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center py-12 text-center">
            <h1 className="text-[33px] font-extrabold leading-[1.18] tracking-[-0.025em] [word-spacing:0.08em] min-[390px]:text-[37px] sm:text-[64px] lg:text-[80px] lg:leading-[1.14]">
                <span className="block text-gray-500 dark:text-zinc-400">{before}</span>{' '}
                <span className="block text-balance">{title} <span className="inline-block whitespace-nowrap"><Sticker subtle>{word}</Sticker></span></span>
            </h1>
            <p className="mt-6 max-w-md text-balance text-[17px] leading-relaxed text-gray-600 dark:text-zinc-400 sm:text-[19px]">{children}</p>
            <div className="mt-9 flex w-full max-w-[20rem] flex-col items-center gap-3">{actions}</div>
        </div>
        {note && <p className="text-center text-[14px] text-gray-600 [overflow-wrap:anywhere] dark:text-zinc-400">{note}</p>}
    </div>
);

export default AdminDoor;
