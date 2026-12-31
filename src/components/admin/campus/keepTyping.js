import { askConfirm } from '../../ui/askConfirm';

/* Before a form closes: true when nothing was typed, or they say to throw it away. */
export const keepTyping = async (start, now) => JSON.stringify(start) === JSON.stringify(now)
    || askConfirm({ title: 'Leave without saving?', body: 'What you changed here will be lost.', confirmLabel: 'Leave', cancelLabel: 'Keep editing', danger: true });
