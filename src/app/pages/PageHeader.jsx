import React from 'react';
import { isPresent } from '../../lib/present';
import Headline from './Headline';

/*
 * The title of a page that isn't about you: `title` in grey, `highlight` as the green
 * sticker under it, and one supporting line. Same look as the tabs (Headline.jsx).
 */
const PageHeader = ({ title, highlight, subtitle }) => (
    <div>
        <Headline before={title} word={highlight} />
        {isPresent(subtitle) && <p className="mt-2 max-w-2xl text-[15px] text-gray-600 dark:text-zinc-400 lg:mt-3 lg:text-[17px]">{subtitle}</p>}
    </div>
);

/* Standard page width and padding: one column on phones, wide on desktop. */
export const PageBody = ({ children }) => (
    <div className="mx-auto w-full max-w-6xl space-y-7 px-4 py-6 sm:px-6 sm:py-8 lg:space-y-10 lg:px-8 lg:py-12">{children}</div>
);

export default PageHeader;
