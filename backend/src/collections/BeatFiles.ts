import type { CollectionConfig } from 'payload';
import path from 'node:path';
import { authenticated } from '@/hooks/authenticated';

const noSpaces = async ({ data }: { data: Record<string, unknown> }) => {
    if (typeof data?.filename === 'string') data.filename = data.filename.replace(/\s+/g, '-');
    return data;
};

const audio = ['audio/*', 'application/zip', 'application/x-zip-compressed'];

// What the radio plays. Public: the files sit in Bunny's ssd-previews zone,
// behind its CDN (see storage/bunny.ts and payload.config.ts).
export const BeatPreviews: CollectionConfig = {
    slug: 'beat-previews',
    labels: { singular: 'Preview', plural: 'Previews' },
    admin: { group: 'Radio' },
    access: {
        read: () => true,
        create: authenticated,
        update: authenticated,
        delete: authenticated,
    },
    fields: [],
    hooks: { beforeChange: [noSpaces] },
    upload: {
        staticDir: path.resolve(process.cwd(), 'media', 'beat-previews'),
        mimeTypes: ['audio/*'],
    },
};

// What people pay for: mp3, wav and the extras of an exclusive. Private, in
// Bunny's ssd-beats zone without a public link. Only logged-in users (you,
// and the shop with its API key after checking the payment) can fetch them.
export const BeatFiles: CollectionConfig = {
    slug: 'beat-files',
    labels: { singular: 'Beat bestand', plural: 'Beat bestanden' },
    admin: { group: 'Radio' },
    access: {
        read: authenticated,
        create: authenticated,
        update: authenticated,
        delete: authenticated,
    },
    fields: [],
    hooks: { beforeChange: [noSpaces] },
    upload: {
        staticDir: path.resolve(process.cwd(), 'media', 'beat-files'),
        mimeTypes: audio,
    },
};
