import React from 'react';
import { cn } from '../../lib/utils';
import { useAccent } from './theme';
import DateInput from '../ui/DateInput';

/* The admin's date and time field: the shared picker with the chosen day in the current section's accent. */
const ThemedDate = React.forwardRef((props, ref) => {
    const a = useAccent();
    return <DateInput ref={ref} picked={cn(a.soft, a.text)} {...props} />;
});
ThemedDate.displayName = 'ThemedDate';

export default ThemedDate;
