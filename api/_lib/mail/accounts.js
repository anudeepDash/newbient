/**
 * Who mail is sent as, and with which Gmail login.
 *
 * Credentials and the From address are looked up per service key from env:
 *   SMTP_USER_<KEY> / SMTP_PASS_<KEY>   (or <KEY>_SMTP_USER / <KEY>_SMTP_PASS)
 *   SMTP_FROM_<KEY>="Name <alias@newbi.live>"
 * and fall back to SMTP_USER / SMTP_PASS. Each From alias must be set up as
 * "Send mail as" on the login it goes through, or Gmail rewrites it.
 *
 * A sender on another domain (Ghumi Ghumi India: ghumighumiindia.com) needs its own
 * mailbox login, SMTP_USER_GHUMI / SMTP_PASS_GHUMI, and, when that mailbox isn't on
 * Gmail, SMTP_HOST_GHUMI / SMTP_PORT_GHUMI / SMTP_SECURE_GHUMI. A Newbi login can't
 * send as that domain (its SPF and DKIM wouldn't match and the mail would be marked
 * as spam or rewritten), so until the login is set its mail goes out through the
 * sender named in `fallback`, under its own name, with replies going to its address.
 */

const unquote = (value) => {
    let v = String(value || '').trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1).trim();
    return v;
};

/** "Name <email>" or "email" → { name, email }. */
export const parseAlias = (fromStr) => {
    if (!fromStr) return {};
    const match = String(fromStr).match(/^(?:"?([^"]*)"?\s)?<?([^>]+)>?$/);
    if (match) return { name: match[1]?.trim() || null, email: match[2]?.trim() || null };
    return { email: String(fromStr).trim() };
};

/** SMTP login and sender alias for a service key (moved here from api/mail.js). */
export const getEmailConfig = (serviceKey, defaultName, defaultEmail) => {
    const key = String(serviceKey || 'OFFICIAL').toUpperCase();
    let smtpUser = process.env[`SMTP_USER_${key}`] || process.env[`${key}_SMTP_USER`] || process.env.SMTP_USER;
    let smtpPass = process.env[`SMTP_PASS_${key}`] || process.env[`${key}_SMTP_PASS`] || process.env.SMTP_PASS;
    if (key === 'WEEKLY') {
        smtpUser = process.env.WEEKLY_SMTP_USER || smtpUser;
        smtpPass = process.env.WEEKLY_SMTP_PASS || smtpPass;
    }

    let fromDisplayName = defaultName;
    let fromEmailAddress = defaultEmail;
    // The plain SMTP_FROM is not read: it once renamed every general email after the old newsletter. Use SMTP_FROM_OFFICIAL.
    const envFrom = process.env[`SMTP_FROM_${key}`] || process.env[`${key}_SMTP_FROM`];
    if (envFrom) {
        const parsed = parseAlias(envFrom);
        if (parsed.name) fromDisplayName = parsed.name;
        if (parsed.email) fromEmailAddress = parsed.email;
    }

    // A mailbox that isn't on the default server (Gmail) names its own.
    const smtpHost = unquote(process.env[`SMTP_HOST_${key}`] || '') || null;
    const smtpPort = parseInt(process.env[`SMTP_PORT_${key}`] || '', 10) || null;
    const secureEnv = process.env[`SMTP_SECURE_${key}`];
    const smtpSecure = secureEnv === undefined ? null : unquote(secureEnv) === 'true';

    return { smtpUser: unquote(smtpUser), smtpPass: unquote(smtpPass), fromDisplayName, fromEmailAddress, smtpHost, smtpPort, smtpSecure };
};

/** True when this service key has a mailbox login of its own (not the shared SMTP_USER / SMTP_PASS). */
export const hasOwnLogin = (serviceKey) => {
    const key = String(serviceKey || '').toUpperCase();
    return Boolean(unquote(process.env[`SMTP_USER_${key}`] || process.env[`${key}_SMTP_USER`]) && unquote(process.env[`SMTP_PASS_${key}`] || process.env[`${key}_SMTP_PASS`]));
};

/**
 * Named senders used by server templates. `key` picks the env overrides.
 * Ticket mail keeps going out as booking@ (what guests already receive) until
 * the owner sets SMTP_FROM_TICKETS to a tickets@ alias.
 */
export const SENDERS = {
    official: { key: 'OFFICIAL', name: 'newbi.live', email: 'partnership@newbi.live' },
    tickets: { key: 'TICKETS', name: 'Newbi Tickets', email: 'booking@newbi.live' },
    creators: { key: 'CREATORS', name: 'Newbi Creators', email: 'creators@newbi.live' },
    security: { key: 'SECURITY', name: 'Newbi Security', email: 'noreply@newbi.live' },
    noreply: { key: 'NOREPLY', name: 'Newbi', email: 'noreply@newbi.live' },
    campus: { key: 'CAMPUS', name: 'Newbi Campus', email: 'noreply@newbi.live', replyTo: 'partnership@newbi.live' },
    support: { key: 'SUPPORT', name: 'Newbi', email: 'noreply@newbi.live', replyTo: 'partnership@newbi.live' },
    finance: { key: 'BILLING', name: 'Newbi Finance', email: 'partnership@newbi.live' },
    partnerships: { key: 'PARTNERSHIP', name: 'Newbi Partnerships', email: 'partnership@newbi.live' },
    legal: { key: 'LEGAL', name: 'Newbi Legal', email: 'partnership@newbi.live' },
    weekly: { key: 'WEEKLY', name: 'Newbi Weekly', email: 'weekly@newbi.live' },
    // Ghumi Ghumi India's trip bookings: from its own domain once SMTP_USER_GHUMI / SMTP_PASS_GHUMI are set
    // (SMTP_FROM_GHUMI changes the address). Until then: through the ticket sender, named Ghumi Ghumi India,
    // with replies going to its address.
    // Sent from booking@, an alias of the hello@ mailbox that SMTP_USER_GHUMI signs in as.
    ghumi: { key: 'GHUMI', name: 'Ghumi Ghumi India', email: 'booking@ghumighumiindia.com', ownLogin: true, fallback: 'tickets' },
};

/** A resolved account: credentials, the From header, and a quota id per Gmail login. */
export const resolveSender = (senderName = 'official', { fromName, fromEmail, credentialKey } = {}) => {
    const sender = SENDERS[senderName] || SENDERS.official;
    if (sender.ownLogin && !hasOwnLogin(sender.key)) {
        // No mailbox on its domain yet: the fallback sender's address and login, this sender's name, replies to its own address.
        const via = SENDERS[sender.fallback] || SENDERS.official;
        const out = resolveSender(sender.fallback, { fromName: fromName || sender.name, fromEmail: getEmailConfig(via.key, via.name, via.email).fromEmailAddress, credentialKey });
        return { ...out, senderName, replyTo: getEmailConfig(sender.key, sender.name, sender.email).fromEmailAddress, viaFallback: true };
    }
    const from = getEmailConfig(sender.key, fromName || sender.name, fromEmail || sender.email);
    const creds = credentialKey ? getEmailConfig(credentialKey, from.fromDisplayName, from.fromEmailAddress) : from;
    // Bulk mail uses its own login when SMTP_USER_NEWSLETTER is set, else the sender's.
    const useCreds = creds.smtpUser && creds.smtpPass ? creds : from;
    return {
        senderName,
        serviceKey: sender.key,
        smtpUser: useCreds.smtpUser,
        smtpPass: useCreds.smtpPass,
        smtpHost: useCreds.smtpHost || null,
        smtpPort: useCreds.smtpPort || null,
        smtpSecure: useCreds.smtpSecure ?? null,
        fromName: from.fromDisplayName,
        fromEmail: from.fromEmailAddress,
        from: `"${String(from.fromDisplayName || '').replace(/["\r\n]/g, '')}" <${from.fromEmailAddress}>`,
        replyTo: sender.replyTo || undefined,
        quotaId: quotaIdFor(useCreds.smtpUser),
    };
};

/**
 * The sender for an arbitrary staff choice (the old /api/mail rules): an
 * accountType of weekly/creators, or a From address on one of our aliases.
 */
export const senderForStaffChoice = ({ accountType = 'official', fromEmail = '' } = {}) => {
    if (accountType === 'weekly') return 'weekly';
    if (accountType === 'creators' || accountType === 'creator') return 'creators';
    const e = String(fromEmail || '').toLowerCase();
    if (!e) return 'official';
    if (e.includes('creator')) return 'creators';
    if (e.includes('tickets') || e.includes('booking')) return 'tickets';
    if (e.includes('billing')) return 'finance';
    if (e.includes('legal')) return 'legal';
    if (e.includes('partnership')) return 'partnerships';
    if (e.includes('security')) return 'security';
    if (e.includes('weekly')) return 'weekly';
    if (e.includes('noreply')) return 'noreply';
    return 'official';
};

export const quotaIdFor = (smtpUser) => String(smtpUser || 'default').toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 80) || 'default';
