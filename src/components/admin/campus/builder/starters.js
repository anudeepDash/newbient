import Award from '../../../../icons/award';
import BriefcaseBusiness from '../../../../icons/briefcase-business';
import Camera from '../../../../icons/camera';
import Megaphone from '../../../../icons/megaphone';
import PartyPopper from '../../../../icons/party-popper';
import PenLine from '../../../../icons/pen-line';
import Plus from '../../../../icons/plus';
import Gift from '../../../../icons/gift';
import Ticket from '../../../../icons/ticket';
import { NEEDS } from '../../../../lib/campusProfile';

/*
 * What a new task or programme starts from. The words are a first draft to change.
 * Points, pay and dates are never filled in: those are the team's to decide.
 */
export const TASK_STARTS = [
    { id: 'share', icon: Megaphone, color: 'bg-[#ffd83d]', title: 'Spread the word', hint: 'Share a show in their groups', form: { kind: 'show', title: 'Share this show in your class group', steps: ['Open the show page with the button below.', 'Share it in a group you’re in.', 'Send us a screenshot of your message.'], proof: 'photo' } },
    { id: 'try', icon: Gift, color: 'bg-[#6fdcff]', title: 'Try a product', hint: 'Use it, then say what they think', form: { kind: 'brand', title: 'Try it and tell us what you think', steps: ['Try the product.', 'Take a photo with it.', 'Send it here with a line on what you liked or didn’t.'], proof: 'photo' } },
    { id: 'post', icon: Camera, color: 'bg-[#ff9ed2]', title: 'Post about it', hint: 'A reel or post for a brand', form: { kind: 'brand', title: 'Post about it on Instagram', steps: ['Make a reel or a post about it.', 'Mark it as an ad.', 'Paste the link here.'], proof: 'link' } },
    { id: 'help', icon: PartyPopper, color: 'bg-[#c4b0ff]', title: 'Help at a fest', hint: 'An hour or a day on the ground', form: { kind: 'fest', title: 'Help out at the fest', steps: ['Tell us which day suits you.', 'Come to the help desk when you arrive.'], proof: 'text' } },
    { id: 'write', icon: PenLine, color: 'bg-[#7df0a9]', title: 'Write something', hint: 'A guide, a list or a review', form: { kind: 'newbi', title: 'Write a guide to your city', steps: ['Pick five places students should know.', 'Say what each one is good for.', 'Paste the link here.'], proof: 'link' } },
    { id: 'blank', icon: Plus, color: 'bg-white ring-1 ring-black/10', title: 'Something else', hint: 'Start with an empty task', form: {} },
];

const need = (...ids) => NEEDS.filter(id => ids.includes(id));
export const PROGRAM_STARTS = [
    { id: 'ambassador', icon: Award, color: 'bg-[#6fdcff]', title: 'Brand ambassadors', hint: 'Students who represent a brand at their college', form: { kind: 'ambassador', work: ['Tell people on campus about the brand.', 'Post about it once a week.', 'Tell us what students say.'], needs: NEEDS } },
    { id: 'internship', icon: BriefcaseBusiness, color: 'bg-[#ffd83d]', title: 'An internship', hint: 'A role at Newbi or with a brand', form: { kind: 'internship', needs: need('whatsapp', 'course', 'year', 'linkedin') } },
    { id: 'crew', icon: Ticket, color: 'bg-[#c4b0ff]', title: 'Event crew', hint: 'People to work at a show or a fest', form: { kind: 'crew', place: 'venue', work: ['Check passes at the gate.', 'Help people find their way.'], needs: need('whatsapp', 'course', 'year') } },
];
export const ROLES = {
    internship: ['Social media intern', 'Design intern', 'Events intern', 'Video editing intern', 'Marketing intern', 'Content writing intern'],
    crew: ['Gate crew', 'Stage crew', 'Help desk', 'Artist helper', 'Photo and video crew'],
};
