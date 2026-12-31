/** The code that proves a college address is yours. data: { code, college } */
export default (data = {}) => ({
    sender: 'security',
    kind: 'transactional',
    subject: `${data.code} is your Newbi Campus code`,
    preheader: 'It works for 10 minutes.',
    eyebrow: 'Newbi Campus',
    title: `Your code is ${data.code}`,
    blocks: [
        { p: 'Type it in the Newbi app to verify your college. It works for 10 minutes.' },
        { note: 'If you didn’t ask for this, ignore this email. Nobody can use your address without the code.' },
    ],
    reason: 'Someone asked to verify this address as a student on Newbi.',
});
