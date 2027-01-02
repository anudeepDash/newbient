import React from 'react';
import Sticker from '../components/brand/Sticker';
import newbiIcon from '../assets/logo/newbi-icon.svg';
import { cn } from '../lib/utils';
import './tour.css';

/* 'The flame is your *streak.*' → the starred words are the green sticker. */
export const Sentence = ({ text }) => String(text).split('*').map((part, n) => (n % 2 ? <Sticker key={n} subtle>{part}</Sticker> : <React.Fragment key={n}>{part}</React.Fragment>));

/* The N. itself: the same mark as the Ask Newbi button, without its "Ask" bubble. `landed` rings once as it touches down. */
export const Newbi = ({ talking, landed }) => (
    <span aria-hidden="true" className="relative block h-full w-full">
        {landed != null && <span key={landed} className="nb-tour-thud absolute inset-0 rounded-full border-2 border-neon-green" />}
        <span className="absolute inset-0 rounded-full bg-[#08090b]" style={{ border: '2.5px solid #fff', boxShadow: '0 0 0 2px #000, 0 10px 26px -4px rgba(0,0,0,0.7)' }} />
        <span className={cn('absolute inset-0 rounded-full border-2 border-neon-green', talking ? 'nb-tour-ping' : 'opacity-0')} />
        <img src={newbiIcon} alt="" className="absolute left-1/2 top-[51%] h-auto w-[56%] -translate-x-1/2 -translate-y-1/2" />
    </span>
);
