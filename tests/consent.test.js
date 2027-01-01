import { beforeEach, describe, expect, it, vi } from 'vitest';

const load = async (saved, { gpc = false, storageless = true } = {}) => {
    vi.resetModules();
    const raw = saved && JSON.stringify({ at: Date.now(), v: 1, ...saved });
    const store = { getItem: () => raw || null, setItem: () => {}, removeItem: () => {} };
    vi.stubGlobal('window', { localStorage: store, location: { hostname: 'localhost', protocol: 'http:' } });
    vi.stubGlobal('localStorage', store);
    vi.stubGlobal('document', { cookie: '' });
    vi.stubGlobal('navigator', { globalPrivacyControl: gpc });
    vi.stubGlobal('HTMLIFrameElement', storageless ? class { get credentialless() { return false; } } : class {});
    return (await import('../src/lib/consent')).getConsent();
};

describe('Spotify player and saved cookie choices', () => {
    beforeEach(() => vi.unstubAllGlobals());

    it('shows for someone who only ever answered the old videos question', async () => {
        expect(await load({ media: false })).toMatchObject({ media: false, music: true });
    });
    it('stays off for someone who turned Spotify off', async () => {
        expect(await load({ media: true, music: false })).toMatchObject({ media: true, music: false });
        expect(await load({ media: false, music: false }, { gpc: true })).toMatchObject({ music: false });
    });
    it('with Global Privacy Control, shows only in a frame that keeps no cookies, and never turns videos on', async () => {
        expect(await load({ media: true }, { gpc: true })).toMatchObject({ media: false, music: true });
        expect(await load(null, { gpc: true })).toMatchObject({ media: false, music: true });
        expect(await load(null, { gpc: true, storageless: false })).toMatchObject({ music: false });
    });
    it('with Global Privacy Control, their own Spotify switch still wins', async () => {
        expect(await load({ media: false, music: true }, { gpc: true, storageless: false })).toMatchObject({ music: true });
    });
});
