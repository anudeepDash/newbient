import { useEffect, useMemo, useState } from 'react';
import WorkPoster from '../components/WorkPoster';
import SectionHeading from '../components/SectionHeading';
import { ARCHIVE_URL } from '../links';
import { useT } from '../../i18n';

const FIRST = 8;

// One fetch of the (edge-cached) archive per page load.
function useArchive() {
    const [items, setItems] = useState(null);
    useEffect(() => {
        let alive = true;
        fetch(ARCHIVE_URL, { headers: { Accept: 'application/json' } })
            .then((r) => (r.ok ? r.json() : null))
            .then((j) => { if (alive) setItems(j?.success ? j.items || [] : []); })
            .catch(() => { if (alive) setItems([]); });
        return () => { alive = false; };
    }, []);
    return items;
}

const keyOf = (s) => String(s || '').normalize('NFD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

// The same night is sometimes saved twice (once by hand, once when its event ended): show it once.
// Pinnaca has its own case study above.
function tidy(items) {
    const seen = new Set();
    return items.filter((i) => {
        const key = keyOf(i.title);
        if (!key || key.startsWith('pinnaca') || seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}

// Every show in the admin's portfolio, as posters.
export default function ShowArchive() {
    const t = useT();
    const items = useArchive();
    const [all, setAll] = useState(false);
    const shows = useMemo(() => tidy(items || []), [items]);
    if (items && !shows.length) return null;
    const shown = all ? shows : shows.slice(0, FIRST);
    const grid = 'mt-10 grid grid-cols-2 gap-x-4 gap-y-8 md:mt-14 md:grid-cols-3 md:gap-x-6 lg:grid-cols-4';
    return (
        <section aria-labelledby="shows-title" className="border-t border-gray-950/10 bg-black py-14 text-white dark:border-white/10 md:py-24">
            <div className="dark mx-auto max-w-[1600px] px-4 sm:px-6 lg:px-10">
                <SectionHeading id="shows-title" title="Shows we’ve" highlight="worked on." text="Tours, fests and club nights. The green button plays the reel." />
                {items === null ? (
                    <ul className={grid} aria-hidden="true">
                        {Array.from({ length: 4 }).map((_, i) => <li key={i} className="aspect-[4/5] animate-pulse rounded-[1.5rem] bg-white/[0.06]" />)}
                    </ul>
                ) : (
                    <>
                        <ul className={grid}>{shown.map((item) => <li key={item.id}><WorkPoster item={item} /></li>)}</ul>
                        {shows.length > shown.length && (
                            <button type="button" onClick={() => setAll(true)} className="mt-10 inline-flex h-14 items-center rounded-full border-2 border-white/40 px-8 font-heading font-extrabold transition-colors hover:border-neon-green">
                                {t('Show all {n}', { n: shows.length })}
                            </button>
                        )}
                    </>
                )}
            </div>
        </section>
    );
}
