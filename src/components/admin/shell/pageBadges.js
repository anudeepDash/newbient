import { createContext, useContext, useEffect } from 'react';

/* Counts a page puts beside names in the row of pages (creators waiting, say): { [page id]: number }. */
export const PageBadgesContext = createContext(() => {});

export const usePageBadges = (badges) => {
    const set = useContext(PageBadgesContext);
    const key = JSON.stringify(badges || {});
    useEffect(() => {
        set(JSON.parse(key));
        return () => set({});
    }, [set, key]);
};
