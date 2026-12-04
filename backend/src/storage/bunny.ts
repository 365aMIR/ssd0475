import fs from 'node:fs/promises';
import type { Adapter } from '@payloadcms/plugin-cloud-storage/types';

/**
 * Payload storage adapter for Bunny Storage (bunny.net), for the beats.
 *
 * Two storage zones, both in Coolify's env of the backend:
 * - ssd-previews: what the radio plays. Has a pull zone, so every file gets a
 *   public CDN link (BUNNY_PREVIEW_URL, e.g. https://ssd-previews.b-cdn.net).
 * - ssd-beats: the files people pay for. No pull zone, so no public link:
 *   only this backend reaches it, with the zone's password. The shop fetches
 *   a bought file through /api/beat-files/file/<name> with its API key.
 *
 * BUNNY_STORAGE_HOST is the zone's hostname from "FTP & API Access"
 * (storage.bunnycdn.com for Frankfurt).
 */

export interface BunnyZone {
    zone: string;
    key: string;
    /** Public CDN base of the zone's pull zone; leave out for a private zone. */
    publicUrl?: string;
}

const host = () => (process.env.BUNNY_STORAGE_HOST || 'storage.bunnycdn.com').replace(/^https?:\/\//, '').replace(/\/$/, '');

// Each path segment encoded on its own, so folders keep their slashes.
const encodePath = (p: string) => p.split('/').map(encodeURIComponent).join('/');

const storageUrl = (zone: BunnyZone, filePath: string) => `https://${host()}/${encodeURIComponent(zone.zone)}/${encodePath(filePath)}`;

/** Reads one file from a zone. Passes a Range header on, so audio can seek. */
export function bunnyGet(zone: BunnyZone, filePath: string, range?: string | null) {
    const headers: Record<string, string> = { AccessKey: zone.key };
    if (range) headers.Range = range;
    return fetch(storageUrl(zone, filePath), { headers });
}

export const bunnyAdapter =
    (zone: BunnyZone): Adapter =>
    () => ({
        name: 'bunny',

        handleUpload: async ({ data, file, storageFilePath }) => {
            const body = file.tempFilePath ? await fs.readFile(file.tempFilePath) : file.buffer;
            const res = await fetch(storageUrl(zone, storageFilePath), {
                method: 'PUT',
                headers: { AccessKey: zone.key, 'Content-Type': 'application/octet-stream' },
                body: new Uint8Array(body),
            });
            if (!res.ok) throw new Error(`Bunny upload of ${storageFilePath} failed: ${res.status} ${await res.text()}`);
            return data;
        },

        handleDelete: async ({ storageFilePath }) => {
            const res = await fetch(storageUrl(zone, storageFilePath), { method: 'DELETE', headers: { AccessKey: zone.key } });
            // Already gone is fine.
            if (!res.ok && res.status !== 404) throw new Error(`Bunny delete of ${storageFilePath} failed: ${res.status}`);
        },

        // Only the public zone has links of its own; the private one is served
        // by Payload's /api/<collection>/file/<name>, behind its access rules.
        ...(zone.publicUrl
            ? {
                  generateURL: ({ filename, prefix }: { filename: string; prefix?: string }) =>
                      `${zone.publicUrl!.replace(/\/$/, '')}/${encodePath(prefix ? `${prefix}/${filename}` : filename)}`,
              }
            : {}),

        staticHandler: async (req, { params: { filename, prefix } }) => {
            const res = await bunnyGet(zone, prefix ? `${prefix}/${filename}` : filename, req.headers.get('range'));
            if (!res.ok && res.status !== 206) return new Response('Not found', { status: res.status === 404 ? 404 : 502 });

            const headers = new Headers();
            for (const name of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'etag', 'last-modified']) {
                const value = res.headers.get(name);
                if (value) headers.set(name, value);
            }
            return new Response(res.body, { status: res.status, headers });
        },
    });
