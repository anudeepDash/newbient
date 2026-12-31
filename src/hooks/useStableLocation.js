import { useRef } from 'react';
import { useLocation } from 'react-router-dom';

/*
 * This page's location, the same object for as long as it's the same page. The router makes
 * a new one when a sheet opens or closes over a list, and a list built from it was then
 * worked out from scratch in the middle of the sheet's slide.
 */
export const useStableLocation = () => {
    const location = useLocation();
    const kept = useRef(location);
    const was = kept.current;
    if (was.key !== location.key || was.pathname !== location.pathname || was.search !== location.search || was.hash !== location.hash) kept.current = location;
    return kept.current;
};

export default useStableLocation;
