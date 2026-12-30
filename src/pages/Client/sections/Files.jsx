import React from 'react';
import ArrowUpRight from 'lucide-react/dist/esm/icons/arrow-up-right';
import { Card } from '../../../components/admin/ui';
import { Empty } from '../parts';
import { Tile } from '../icons';

const Files = ({ view }) => (view.drives.length ? (
    <Card className="divide-y divide-black/[0.05] overflow-hidden dark:divide-white/[0.06]">
        {view.drives.map(d => (
            <a key={d.id} href={d.url} target="_blank" rel="noopener noreferrer" className="flex min-h-[4.75rem] items-center gap-3.5 px-4 py-3 transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.03]">
                <Tile name="files" />
                <span className="min-w-0 flex-1"><span className="block break-words text-[16px] font-bold">{d.title}</span>{d.note && <span className="block whitespace-pre-line text-[14px] text-gray-500 dark:text-zinc-400">{d.note}</span>}</span>
                <ArrowUpRight size={18} className="shrink-0 text-gray-400" />
            </a>
        ))}
    </Card>
) : <Empty icon="files" title="No files yet">Folders we share with you will show here.</Empty>);

export default Files;
