import React, { useEffect, useState } from 'react';
import AlertTriangle from 'lucide-react/dist/esm/icons/alert-triangle';
import Check from 'lucide-react/dist/esm/icons/check';
import ClipboardPaste from 'lucide-react/dist/esm/icons/clipboard-paste';
import Copy from 'lucide-react/dist/esm/icons/copy';
import Download from 'lucide-react/dist/esm/icons/download';
import Sheet from '../Sheet';
import { Button } from '../ui';
import { areaCls } from '../uploads/UploadKit';
import { cn } from '../../../lib/utils';
import { copyToClipboard } from '../../../lib/clipboard';
import { useStore } from '../../../lib/store';

/*
 * "Fill from a format", for ticket sales and campaigns, the way the Ghumi Ghumi
 * trip builder does it: copy a prompt for Claude (or the blank format), paste
 * the reply, and the editor is filled in. Nothing is saved until the editor is.
 *
 *   parse(text) → { patch, read[], unread[] }     onFill(patch) puts it in the form
 *   needs   what the form still needs, shown after filling
 */

export const FormatFillBar = ({ text, onClick }) => (
    <div className="flex flex-col gap-3 rounded-2xl border border-dashed border-black/15 px-4 py-3 dark:border-white/15 sm:flex-row sm:items-center">
        <p className="min-w-0 flex-1 text-[13px] text-gray-600 dark:text-zinc-300">{text}</p>
        <Button className="h-11" onClick={onClick}><ClipboardPaste size={14} /> Fill from a format</Button>
    </div>
);

const FormatFillSheet = ({ open, onClose, thing, format, example, prompt, fileName, attach, neverMadeUp, leftOut, keeps, parse, onFill, needs = [], onDone }) => {
    const addToast = useStore(s => s.addToast);
    const [text, setText] = useState('');
    const [result, setResult] = useState(null);

    useEffect(() => { if (open) { setText(''); setResult(null); } }, [open]);

    const copy = async (value, what) => {
        if (await copyToClipboard(value)) addToast(`${what} copied.`, 'success');
        else addToast('Use Download instead.', 'warning', { title: 'Couldn’t copy' });
    };
    const download = () => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([`${format}\n\n--- AN EXAMPLE, FILLED IN ---\n\n${example}`], { type: 'text/plain;charset=utf-8' }));
        a.download = fileName;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    };
    const fill = () => {
        const out = parse(text);
        if (out.read.length) onFill(out.patch);
        setResult(out);
    };
    const filled = Boolean(result?.read.length);

    return (
        <Sheet open={open} onClose={onClose} size="lg" zIndex={320} title="Fill from a format" subtitle={`Have Claude fill the ${thing} format from your notes, then paste its reply here`}>
            {filled ? (
                <div className="space-y-4">
                    <p role="status" className="flex items-start gap-2 rounded-2xl bg-emerald-500/10 px-4 py-3 text-[14px] font-bold text-emerald-800 dark:text-emerald-300"><Check size={17} strokeWidth={3} className="mt-0.5 shrink-0" /> <span>Filled in: {result.read.join(', ')}.</span></p>
                    {result.unread.length > 0 && (
                        <div className="rounded-2xl bg-amber-500/[0.1] px-4 py-3">
                            <p className="text-[13.5px] font-bold text-amber-800 dark:text-amber-300">These weren’t understood, so they were left out:</p>
                            <ul className="mt-1.5 space-y-1 text-[13px] text-gray-700 dark:text-zinc-300">{result.unread.map((l, i) => <li key={i} className="break-words font-mono">{l}</li>)}</ul>
                        </div>
                    )}
                    {needs.length > 0 && (
                        <div className="rounded-2xl border border-black/[0.08] px-4 py-3 dark:border-white/[0.1]">
                            <p className="flex items-center gap-2 text-[13.5px] font-bold"><AlertTriangle size={15} className="shrink-0 text-amber-500" /> Still to do before you save</p>
                            <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[13px] text-gray-700 dark:text-zinc-300">{needs.map((l, i) => <li key={i}>{l}</li>)}</ul>
                        </div>
                    )}
                    <p className="text-[13px] text-gray-500">{leftOut} Nothing is saved yet: check it, then save.</p>
                    <Button variant="accent" className="h-12 w-full" onClick={() => { onClose(); onDone?.(); }}>Check the {thing}</Button>
                </div>
            ) : (
                <div className="space-y-4">
                    <div className="space-y-3 rounded-2xl bg-black/[0.03] p-4 dark:bg-white/[0.04]">
                        <p className="text-[14px] font-extrabold">The quick way: let Claude fill it</p>
                        <ol className="list-decimal space-y-1 pl-5 text-[13.5px] text-gray-700 dark:text-zinc-300">
                            <li>Press <b>Copy prompt for Claude</b> and paste it into Claude.</li>
                            <li>Under it, add {attach}. Send.</li>
                            <li>Copy Claude’s whole reply, paste it in the box below, and press <b>Fill the {thing}</b>.</li>
                        </ol>
                        <Button variant="accent" className="h-12 w-full" onClick={() => copy(prompt, 'Prompt')}><Copy size={15} /> Copy prompt for Claude</Button>
                        <p className="text-[12px] text-gray-600 dark:text-zinc-400">Claude is told not to make up {neverMadeUp}, and to list what’s still needed.</p>
                    </div>
                    <p className="text-[13px] text-gray-500">Or fill the format in yourself: leave any line blank to skip it.</p>
                    <div className="flex flex-wrap gap-2">
                        <Button className="h-11" onClick={() => copy(format, 'Blank format')}><Copy size={14} /> Copy blank format</Button>
                        <Button className="h-11" onClick={() => copy(example, 'Example')}><Copy size={14} /> Copy an example</Button>
                        <Button className="h-11" onClick={download}><Download size={14} /> Download</Button>
                    </div>
                    <textarea className={cn(areaCls, 'min-h-[300px] font-mono text-[13px]')} value={text} onChange={(e) => { setText(e.target.value); setResult(null); }} placeholder={example.split('\n').slice(0, 14).join('\n')} aria-label={`Claude’s reply, or the filled-in ${thing} format`} />
                    {result && <p role="alert" className="rounded-xl bg-red-500/10 px-3 py-2 text-[13px] font-semibold text-red-600 dark:text-red-300">Nothing in that could be read. Keep the headings in capitals and write each line as “Label: value”.</p>}
                    <p className="text-[12.5px] text-gray-500">Only what the format gives is changed. {keeps}</p>
                    <Button variant="accent" className="h-12 w-full" onClick={fill} disabled={!text.trim()}>Fill the {thing}</Button>
                </div>
            )}
        </Sheet>
    );
};

export default FormatFillSheet;
