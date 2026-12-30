import { Link } from 'react-router-dom';
import Instagram from 'lucide-react/dist/esm/icons/instagram';
import Linkedin from 'lucide-react/dist/esm/icons/linkedin';
import Mail from 'lucide-react/dist/esm/icons/mail';
import Logo from './Logo';
import { usePublicFeed } from '../feed';
import { ADMIN_URL } from '../links';
import LangToggle from '../../i18n/LangToggle';
import { useT } from '../../i18n';
import { openConsentSettings } from '../../lib/consent';

const col = 'flex flex-col';
const item = 'inline-flex items-center min-h-[44px] text-sm text-gray-600 dark:text-zinc-400 hover:text-gray-950 dark:hover:text-white transition-colors';
const heading = 'font-mono text-[11px] font-bold uppercase tracking-[0.28em] text-gray-500 dark:text-zinc-500 mb-1';

export default function LandingFooter() {
    const t = useT();
    const feed = usePublicFeed();
    const contact = feed?.contact || {};
    const email = contact.email || 'partnership@newbi.live';

    return (
        <footer className="border-t border-gray-950/10 dark:border-white/10 bg-[#F4F2EC] dark:bg-[#050505]" style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
                <div className="space-y-4">
                    <Logo height={34} />
                    <p className="text-sm text-gray-600 dark:text-zinc-400 max-w-xs leading-relaxed">
                        {t('Events end to end, artists, campus and brand activations, influencer campaigns and PR across India.')}
                    </p>
                    <div className="flex items-center gap-1 -ml-3">
                        {contact.instagram && (
                            <a href={contact.instagram} target="_blank" rel="noopener noreferrer" aria-label={t('Newbi on Instagram')} className="w-11 h-11 inline-flex items-center justify-center rounded-xl text-gray-600 dark:text-zinc-400 hover:text-gray-950 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10">
                                <Instagram size={19} aria-hidden="true" />
                            </a>
                        )}
                        {contact.linkedin && (
                            <a href={contact.linkedin} target="_blank" rel="noopener noreferrer" aria-label={t('Newbi on LinkedIn')} className="w-11 h-11 inline-flex items-center justify-center rounded-xl text-gray-600 dark:text-zinc-400 hover:text-gray-950 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10">
                                <Linkedin size={19} aria-hidden="true" />
                            </a>
                        )}
                        <a href={`mailto:${email}`} aria-label={t('Email {email}', { email })} className="w-11 h-11 inline-flex items-center justify-center rounded-xl text-gray-600 dark:text-zinc-400 hover:text-gray-950 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10">
                            <Mail size={19} aria-hidden="true" />
                        </a>
                    </div>
                </div>

                <nav aria-label="Newbi" className={col}>
                    <p className={heading}>Newbi</p>
                    <Link to="/#about" className={item}>{t('About')}</Link>
                    <Link to="/work" className={item}>{t('Work')}</Link>
                    <Link to="/what-we-do" className={item}>{t('What we do')}</Link>
                    <Link to="/services" className={item}>{t('Services')}</Link>
                    <Link to="/#enquire" className={item}>{t('Work with us')}</Link>
                    <Link to="/contact" className={item}>{t('Contact')}</Link>
                </nav>

                <nav aria-label={t('Join in')} className={col}>
                    <p className={heading}>{t('Join in')}</p>
                    <Link to="/creator" className={item}>{t('Creators')}</Link>
                    <Link to="/community" className={item}>{t('Community')}</Link>
                    <a href="/concertzone" className={item}>ConcertZone</a>
                    <a href="https://artistant.in" target="_blank" rel="noopener noreferrer" className={item}>Artistant</a>
                </nav>

                <nav aria-label={t('Legal')} className={col}>
                    <p className={heading}>{t('Legal')}</p>
                    <Link to="/terms" className={item}>{t('Terms')}</Link>
                    <Link to="/privacy" className={item}>{t('Privacy')}</Link>
                    <Link to="/refund-policy" className={item}>{t('Refunds')}</Link>
                    <button type="button" onClick={openConsentSettings} className={`${item} text-left`}>{t('Cookie settings')}</button>
                </nav>
            </div>
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 border-t border-black/[0.06] dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs text-gray-500 dark:text-zinc-500">
                {/* Legal line, kept in English on purpose: it names the entity behind the site. */}
                <div className="space-y-0.5">
                    <p>© <span suppressHydrationWarning>{new Date().getFullYear()}</span> newbi.live. All rights reserved.</p>
                    <p>newbi.live is owned and operated by Newbi Entertainment &amp; Marketing LLP.</p>
                </div>
                <LangToggle up />
                {/* Staff only, kept quiet: same size as the copyright, fainter until hovered. */}
                <a href={ADMIN_URL} rel="nofollow" className="-my-3 inline-flex min-h-[44px] items-center px-2 -mr-2 font-mono text-[11px] uppercase tracking-[0.2em] text-gray-400/70 dark:text-zinc-600 hover:text-gray-700 dark:hover:text-zinc-300 transition-colors">
                    {t('Team')}
                </a>
            </div>
        </footer>
    );
}
