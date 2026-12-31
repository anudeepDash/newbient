import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { forgetScrollPlace } from '../hooks/useBodyScrollLock';

/*
 * A new page starts at the top. A card opened over its list (the app's sheets,
 * state.backgroundLocation) is not a new page: the list stays where it was
 * while the sheet slides up, and closing the sheet comes back to the same
 * place. Scrolling to the top there made the list jump as the sheet opened.
 */
const ScrollToTop = () => {
    const location = useLocation();
    const previous = useRef(null);

    useEffect(() => {
        const was = previous.current;
        previous.current = location;
        if (location.state?.backgroundLocation) return;
        if (was?.state?.backgroundLocation?.pathname === location.pathname) return;
        forgetScrollPlace();
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    }, [location.pathname]); // eslint-disable-line react-hooks/exhaustive-deps

    return null;
};

export default ScrollToTop;
