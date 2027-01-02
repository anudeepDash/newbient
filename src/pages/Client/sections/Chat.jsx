import React from 'react';
import MessageCircle from '../../../icons/message-circle';
import Phone from '../../../icons/phone';
import { Avatar } from '../../../components/admin/ui';
import { cn } from '../../../lib/utils';
import { Conversation } from './Messages';

const link = 'flex h-11 items-center justify-center gap-2 rounded-full bg-black/[0.05] px-4 text-[14px] font-bold hover:bg-black/[0.08] dark:bg-white/[0.08] dark:hover:bg-white/[0.12]';

/** `small`: on phones only the icons, so the name beside them keeps its room. */
export const ContactButtons = ({ contact: { phone = '', email }, small }) => {
    const digits = phone.replace(/\D/g, '');
    const cls = cn(link, small && 'max-sm:w-11 max-sm:px-0');
    const word = small ? 'max-sm:sr-only' : '';
    return (
        <div className="flex shrink-0 gap-2">
            {digits && <a className={cls} href={`tel:${phone.replace(/\s/g, '')}`}><Phone size={18} className={small ? 'sm:hidden' : 'hidden'} /><span className={word}>Call</span></a>}
            {digits.length >= 10 && <a className={cls} href={`https://wa.me/${digits.length === 10 ? `91${digits}` : digits}`} target="_blank" rel="noopener noreferrer"><MessageCircle size={18} className={small ? 'sm:hidden' : 'hidden'} /><span className={word}>WhatsApp</span></a>}
            {!digits && email && <a className={link} href={`mailto:${email}`}>Email</a>}
        </div>
    );
};

const Chat = ({ view, act, reload }) => {
    const { name } = view.contact;
    return (
        <Conversation
            tall
            messages={view.messages}
            side="client"
            readOnly={view.me.preview}
            onSend={async (text) => { const ok = await act('client-message', { text }); if (ok) await reload(); return Boolean(ok); }}
            header={(
                <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                        <Avatar name={name || 'Newbi'} size={44} />
                        <div className="min-w-0"><h1 className="break-words text-[18px] font-extrabold leading-tight tracking-[-0.02em]">{name || 'Newbi team'}</h1><p className="text-[14px] text-gray-500 dark:text-zinc-400">{name ? 'Your contact at Newbi' : 'We reply here and by email'}</p></div>
                    </div>
                    <ContactButtons contact={view.contact} small />
                </div>
            )}
        />
    );
};

export default Chat;
