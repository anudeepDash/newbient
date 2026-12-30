import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useStore } from '../lib/store';
import { useStoreSnapshot } from './useStoreSubscription';

const SOURCES = ['campaigns', 'upcomingEvents'];
const NONE = [];

/**
 * True once the campaign or event something is being started from can be read.
 * Gives up waiting after a few seconds: the new
 * item then opens without the details carried over, but still linked.
 */
export const useLinkSources = (needed) => {
    useStoreSnapshot(needed ? SOURCES : NONE);
    const loaded = useStore(s => SOURCES.every(k => s.subscriptionsLoaded?.[k]));
    const [waitedEnough, setWaitedEnough] = useState(false);
    const ready = !needed || loaded || waitedEnough;
    useEffect(() => {
        if (ready) return undefined;
        const t = setTimeout(() => setWaitedEnough(true), 6000);
        return () => clearTimeout(t);
    }, [ready]);
    return ready;
};

/** For an editor that reads "?campaign=" or "?event=" as it opens. */
export const withLinkSources = (Editor) => {
    const Started = (props) => {
        const params = new URLSearchParams(useLocation().search);
        const ready = useLinkSources(params.has('campaign') || params.has('event'));
        return ready ? <Editor {...props} /> : <p role="status" className="p-10 text-center text-[14px] text-gray-500">Getting the details…</p>;
    };
    return Started;
};
