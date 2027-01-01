/** The code that proves a college address is yours. data: { code, college } */
export default (data = {}) => ({
    sender: 'security',
    kind: 'transactional',
    look: 'poster',
    subject: `${data.code} is your Newbi Campus code`,
    preheader: 'Type it in the Newbi app. It works for 10 minutes.',
    client: 'Campus',
    before: 'Almost in.',
    title: 'Here’s your code.',
    word: 'code',
    blocks: [
        { panel: { color: 'yellow', art: 'top-campus', label: data.college || '', big: data.code, mono: true, line: 'Type it in the Newbi app within 10 minutes' } },
        {
            title: 'What opens next',
            lines: [
                ['Student prices', 'Pay less on shows that have one.'],
                ['Tasks', 'Do them for NB points and badges.'],
                ['Programmes', 'Be a brand ambassador, an intern or event crew.'],
            ],
        },
    ],
    reason: 'Someone asked to verify this address as a student on Newbi. If it wasn’t you, ignore this email. Nobody can use your address without the code.',
});
