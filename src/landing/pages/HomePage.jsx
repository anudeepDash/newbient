import { useEffect, useState } from 'react';
import Mail from 'lucide-react/dist/esm/icons/mail';
import Phone from 'lucide-react/dist/esm/icons/phone';
import Hero from '../home/Hero';
import Proof from '../home/Proof';
import CaseStudies from '../home/CaseStudies';
import Upcoming from '../home/Upcoming';
import ForCreators from '../home/ForCreators';
import ForBrands from '../home/ForBrands';
import Wordmark from '../home/Wordmark';
import EnquiryForm from '../components/EnquiryForm';
import SectionHeading from '../components/SectionHeading';
import { usePublicFeed, isOff } from '../feed';
import { APP_LINKS } from '../links';
import { useT } from '../../i18n';

// Old share links on "/" (?event=, ?gl=, ?gig=, ?form=, ?campaign=) now live in the app.
function useLegacyQueryRedirect() {
    useEffect(() => {
        const p = new URLSearchParams(window.location.search);
        const go = (url) => window.location.replace(url);
        if (p.get('event')) go(APP_LINKS.event(p.get('event')));
        else if (p.get('gl')) go(APP_LINKS.event(p.get('gl')));
        else if (p.get('campaign')) go(APP_LINKS.campaign(p.get('campaign')));
        else if (p.get('gig')) go(APP_LINKS.gig(p.get('gig')));
        else if (p.get('form')) go(`/forms/${encodeURIComponent(p.get('form'))}`);
    }, []);
}

export default function HomePage() {
    const t = useT();
    useLegacyQueryRedirect();
    const feed = usePublicFeed();
    const [audience, setAudience] = useState('');
    const off = (section) => isOff(feed, { section });
    const contact = feed?.contact || {};

    return (
        <div>
            {/* The admin's Creators switch (home_creators) takes that sticker away. */}
            <Hero onChooseAudience={setAudience} hide={off('home_creators') ? 'create' : ''} />
            {!off('home_upcoming') && <Upcoming events={feed?.events || []} />}
            {!off('home_creators') && <ForCreators campaigns={feed?.campaigns} groups={feed?.creatorGroups} />}
            {!off('home_portfolio') && <CaseStudies items={feed?.caseStudies} />}
            {!off('home_clients') && <Proof clients={feed?.clients} stats={feed?.settings?.stats} />}
            <ForBrands onChooseAudience={setAudience} />

            <section id="enquire" aria-labelledby="enquire-title" className="scroll-mt-20 py-14 md:py-20 border-t border-gray-950/10 dark:border-white/10">
                <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10 grid gap-12 lg:grid-cols-[0.9fr_1.1fr]">
                    <div className="lg:sticky lg:top-28 self-start">
                        <SectionHeading
                            id="enquire-title"
                            title="What are you"
                            highlight="planning?"
                            text="A fest, a show or a campaign. Tell us the idea and the team replies by email."
                        />
                        {(contact.email || contact.phone) && (
                            <div className="nb-reveal mt-10 space-y-1">
                                <p className="font-mono text-[11px] font-bold uppercase tracking-[0.28em] text-gray-500 dark:text-zinc-500 mb-3">{t('Or reach us directly')}</p>
                                {contact.email && (
                                    <a href={`mailto:${contact.email}`} className="flex items-center gap-3 min-h-[44px] font-heading text-xl font-extrabold text-gray-950 dark:text-white hover:text-emerald-700 dark:hover:text-neon-green">
                                        <Mail size={18} aria-hidden="true" /> {contact.email}
                                    </a>
                                )}
                                {contact.phone && (
                                    <a href={`tel:${contact.phone.replace(/[^+\d]/g, '')}`} className="flex items-center gap-3 min-h-[44px] font-heading text-xl font-extrabold text-gray-950 dark:text-white hover:text-emerald-700 dark:hover:text-neon-green">
                                        <Phone size={18} aria-hidden="true" /> {contact.phone}
                                    </a>
                                )}
                            </div>
                        )}
                    </div>
                    <div className="nb-reveal"><EnquiryForm audience={audience} onAudienceChange={setAudience} page="home" /></div>
                </div>
            </section>

            <Wordmark />
        </div>
    );
}
