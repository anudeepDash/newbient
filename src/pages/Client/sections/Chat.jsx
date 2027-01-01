import React from 'react';
import { Avatar } from '../../../components/admin/ui';
import { Conversation } from './Messages';

const link = 'flex h-11 items-center rounded-full bg-black/[0.05] px-4 text-[14px] font-bold hover:bg-black/[0.08] dark:bg-white/[0.08] dark:hover:bg-white/[0.12]';

export const ContactButtons = ({ contact: { phone = '', email } }) => {
    const digits = phone.replace(/\D/g, '');
    return (
        <div className="flex gap-2">
            {digits && <a className={link} href={`tel:${phone.replace(/\s/g, '')}`}>Call</a>}
            {digits.length >= 10 && <a className={link} href={`https://wa.me/${digits.length === 10 ? `91${digits}` : digits}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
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
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
                    <div className="flex min-w-0 items-center gap-3">
                        <Avatar name={name || 'Newbi'} size={48} />
                        <div className="min-w-0"><h1 className="break-words text-[18px] font-extrabold leading-tight tracking-[-0.02em]">{name || 'Newbi team'}</h1><p className="text-[14px] text-gray-500 dark:text-zinc-400">{name ? 'Your contact at Newbi' : 'We reply here and by email'}</p></div>
                    </div>
                    <ContactButtons contact={view.contact} />
                </div>
            )}
        />
    );
};

export default Chat;
