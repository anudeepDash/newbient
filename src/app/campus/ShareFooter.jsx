import React from 'react';
import Share2 from '../../icons/share-2';
import { Button } from '../../components/app';
import { useT } from '../../i18n';

/* The foot of a Campus sheet: Share, beside what the sheet is for when there's something to do (its icon alone on phones, so that button keeps its words on one line). */
const ShareFooter = ({ onShare, children }) => {
    const t = useT();
    if (!onShare) return children || null;
    return (
        <div className="flex gap-3">
            <Button size="lg" variant="secondary" icon={Share2} className={children ? 'shrink-0 max-sm:gap-0 max-sm:px-5' : 'w-full'} onClick={onShare}><span className={children ? 'max-sm:sr-only' : undefined}>{t('Share')}</span></Button>
            {children && <div className="min-w-0 flex-1">{children}</div>}
        </div>
    );
};

export default ShareFooter;
