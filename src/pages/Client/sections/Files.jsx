import React from 'react';
import ArrowUpRight from '../../../icons/arrow-up-right';
import { Card } from '../../../components/admin/ui';
import { Empty } from '../parts';
import { Tile } from '../icons';

const Files = ({ view }) => (view.drives.length ? (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {view.drives.map(d => (
            <Card key={d.id}><a href={d.url} target="_blank" rel="noopener noreferrer" className="flex h-full min-h-[5.5rem] items-center gap-4 rounded-[1.5rem] p-5 transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.03]">
                <Tile name="files" />
                <span className="min-w-0 flex-1"><span className="block break-words text-[16px] font-bold">{d.title}</span>{d.note && <span className="block whitespace-pre-line text-[14px] text-gray-500 dark:text-zinc-400">{d.note}</span>}</span>
                <ArrowUpRight size={18} className="shrink-0 text-gray-400" />
            </a></Card>
        ))}
    </div>
) : <Empty icon="files" title="No files yet">Folders we share with you will show here.</Empty>);

export default Files;
