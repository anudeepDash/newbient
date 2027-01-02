import React, { useMemo } from 'react';
import { cn } from '../../lib/utils';
import { useT } from '../../i18n';
import { openAsk, useAsk } from './askStore';
import { seenMoves, useBrief } from './useBrief';
import { TalkingN } from './AskParts';

/*
 * The way into Ask Newbi: the talking N. (owner-approved, Jan 2027). Beside the tab
 * bar on phones, in the bottom corner on a computer. Its bubble says "Ask"; when
 * something new is waiting on the person it takes turns with a small pink "2 new".
 */
const AskButton = ({ size = 56, className }) => {
    const t = useT();
    const open = useAsk(s => s.open);
    const { moves } = useBrief(true);
    // Counted again each time the chat closes: what it showed is no longer new.
    const fresh = useMemo(() => { const seen = seenMoves(); return moves.filter(m => !seen.has(m.key)).length; }, [moves, open]); // eslint-disable-line react-hooks/exhaustive-deps
    return (
        <button
            type="button"
            onClick={openAsk}
            aria-label={fresh ? t('Ask Newbi. {n} new for you', { n: fresh }) : t('Ask Newbi')}
            aria-haspopup="dialog"
            style={{ WebkitTapHighlightColor: 'transparent' }}
            className={cn('nb-ask pointer-events-auto relative shrink-0 rounded-full transition-transform duration-200 active:scale-95', className)}
        >
            <TalkingN size={size} count={fresh} />
        </button>
    );
};

export default AskButton;
