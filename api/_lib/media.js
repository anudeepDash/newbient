/*
 * Server-side twin of src/lib/media.js: saves a file under media/<id>/ in the
 * Firebase Storage bucket and returns its public, token-free link (files under
 * media/ are public to read, see storage.rules). saveMedia stores a file as it
 * is; savePicture makes the same sized copies the browser uploader does.
 */
import { randomUUID } from 'node:crypto';
import { getStorage } from 'firebase-admin/storage';
import { MEDIA_EMAIL_WIDTH, MEDIA_MAX_WIDTH, MEDIA_WIDTHS } from '../../src/lib/image.js';

let bucketOverride = null;
export const setMediaBucketForTests = (b) => { bucketOverride = b; };

const bucketName = () => {
    const projectId = (process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || 'newbi-ent-v2').trim();
    return (process.env.FIREBASE_STORAGE_BUCKET || process.env.VITE_FIREBASE_STORAGE_BUCKET || `${projectId}.firebasestorage.app`).trim();
};

const bucket = () => bucketOverride || getStorage().bucket(bucketName());

export const mediaUrl = (path, name = bucketOverride?.name || bucketName()) =>
    `https://firebasestorage.googleapis.com/v0/b/${name}/o/${encodeURIComponent(path)}?alt=media`;

/* Saves `buffer` as media/<id>/<name> and resolves to its link. */
export const saveMedia = async (buffer, { name, contentType, id = randomUUID().replace(/-/g, '') }) => {
    const safe = String(name || 'file').replace(/[^A-Za-z0-9._-]/g, '_').slice(-100) || 'file';
    const path = `media/${id}/${safe}`;
    await bucket().file(path).save(buffer, {
        resumable: false,
        contentType: contentType || 'application/octet-stream',
        metadata: { cacheControl: 'public, max-age=31536000, immutable' },
    });
    return mediaUrl(path);
};

/*
 * Files only the server can open (storage.rules allows nothing outside media/):
 * no link is ever made for them. Used for student ID photos (campus.js).
 */
export const savePrivate = (path, buffer, contentType) => bucket().file(path).save(buffer, { resumable: false, contentType, metadata: { cacheControl: 'private, no-store' } });
export const readPrivate = async (path) => (await bucket().file(path).download())[0];
export const deletePrivate = (path) => bucket().file(path).delete({ ignoreNotFound: true });

/* Saves a picture as media/<id>/w160.webp … w<largest>.webp and email.jpg, and resolves to the largest one's link. Throws if it isn't a picture. */
export const savePicture = async (buffer) => {
    const { default: sharp } = await import('sharp');
    const src = sharp(buffer, { limitInputPixels: 50_000_000 }).rotate();
    const { width } = (await src.metadata()).autoOrient;
    const top = Math.min(width, MEDIA_MAX_WIDTH);
    const id = randomUUID().replace(/-/g, '');
    const [link] = await Promise.all([
        ...[top, ...MEDIA_WIDTHS.filter(w => w < top)].map(async w => saveMedia(await src.clone().resize({ width: w }).webp({ quality: 82 }).toBuffer(), { id, name: `w${w}.webp`, contentType: 'image/webp' })),
        src.clone().resize({ width: Math.min(top, MEDIA_EMAIL_WIDTH) }).flatten({ background: '#ffffff' }).jpeg({ quality: 82 }).toBuffer()
            .then(b => saveMedia(b, { id, name: 'email.jpg', contentType: 'image/jpeg' })),
    ]);
    return link;
};
