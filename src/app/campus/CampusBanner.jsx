import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import X from '../../icons/x';
import Sticker from '../../components/brand/Sticker';
import { Button } from '../../components/app';
import { hasCapability, useAppStore } from '../../lib/store/appStore';
import { appPath } from '../host';
import { useT } from '../../i18n';
import { useCampusOn } from './launch';
import { CampusPanel } from './parts';

/*
 * Campus on Home, for anyone who isn't a verified student yet: verify, or reach
 * students. Once verified the Campus tab takes over. Closing it keeps it closed on
 * this phone; Campus is still reachable from a show with a student price.
 */
const KEY = 'nb-campus-banner';
const closed = () => { try { return localStorage.getItem(KEY) === 'closed'; } catch { return false; } };

const CampusBanner = () => {
    const t = useT();
    const on = useCampusOn();
    const isStudent = useAppStore(s => hasCapability(s, 'campus'));
    // Wait for the profile, so a verified student never sees it flash by.
    const known = useAppStore(s => !s.authUser || s.profileLoaded);
    const [hidden, setHidden] = useState(closed);
    if (!on || isStudent || !known || hidden) return null;
    const close = () => { try { localStorage.setItem(KEY, 'closed'); } catch { /* blocked: closed for now */ } setHidden(true); };
    return (
        <CampusPanel className="pt-8 sm:pt-6" artClass="right-3 top-0 w-[136px] sm:right-16 sm:w-[210px] lg:w-[240px]">
            <div className="max-w-[calc(100%-7.5rem)] space-y-1.5 sm:max-w-[60%]">
                <h2 className="font-heading text-[24px] font-extrabold leading-[1.08] tracking-[-0.035em] sm:text-[30px]">{t('In college?')} <Sticker subtle>{t('Get Campus.')}</Sticker></h2>
                <p className="text-[14.5px] text-gray-700 dark:text-zinc-300 sm:text-[16px]">{t('Student prices on shows, and tasks that earn NB points.')}</p>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
                <Button to={appPath('/campus/verify')}>{t('I’m a student')}</Button>
                <Link to={appPath('/campus/reach')} className="flex h-11 items-center text-[14px] font-semibold underline decoration-neon-green decoration-2 underline-offset-4">{t('I want to reach students')}</Link>
            </div>
            <button type="button" onClick={close} aria-label={t('Close')} className="absolute -bottom-3 -right-3 flex h-11 w-11 items-center justify-center rounded-full text-gray-500 hover:text-gray-900 dark:text-zinc-400 dark:hover:text-white"><X size={17} /></button>
        </CampusPanel>
    );
};

export default CampusBanner;
