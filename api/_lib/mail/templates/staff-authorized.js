const ROLE_LABELS = {
    content_admin: 'Content admin', gate_manager: 'Ticketing admin', blog_writer: 'Blog writer',
    super_admin: 'Super admin', founder: 'Founder', developer: 'Developer', admin: 'Admin', editor: 'Editor',
};

/** data: { role, adminUrl } */
export default (data = {}) => {
    const role = ROLE_LABELS[data.role] || data.role || 'Staff';
    return {
        sender: 'security',
        kind: 'transactional',
        look: 'client',
        client: 'Newbi Admin',
        subject: 'You now have access to Newbi Admin',
        preheader: `You've been given ${role} access.`,
        before: 'You’re on the team.',
        title: 'Your admin access is ready.',
        blocks: [
            { figure: { label: 'Your role', big: role } },
            { p: 'Sign in with this email address to get started.' },
            { note: 'If you weren’t expecting this, reply and let us know.' },
        ],
        cta: { label: 'Open Newbi Admin', url: data.adminUrl || '/admin' },
        reason: 'Security email from Newbi.',
    };
};
