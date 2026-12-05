// storage-adapter-import-placeholder
import { mongooseAdapter } from '@payloadcms/db-mongodb';
import { lexicalEditor } from '@payloadcms/richtext-lexical';
import { s3Storage } from '@payloadcms/storage-s3';
import { cloudStoragePlugin } from '@payloadcms/plugin-cloud-storage';
import path from 'path';
import { buildConfig } from 'payload';
import { fileURLToPath } from 'url';
import sharp from 'sharp';

import { Users } from './collections/Users';
import { Media } from './collections/Media';
import { Products } from './collections/Products';
import { Orders } from './collections/Orders';
import { Subscribers } from './collections/Subscribers';
import { Vault } from './globals/Vault';
import { LabFolders } from './collections/LabFolders';
import { Beats } from './collections/Beats';
import { BeatFiles, BeatPreviews } from './collections/BeatFiles';
import { ShopSettings } from './globals/ShopSettings';
import { SiteContent } from './globals/SiteContent';
import { stripeWebhook } from './stripe/webhook';
import { bunnyAdapter } from './storage/bunny';
import { backfillBeats } from './hooks/backfillBeats';

const filename = fileURLToPath(import.meta.url);
const dirname = path.dirname(filename);

// Same setup as flipmerktop's backend: MongoDB, photos in the Seaweed bucket.
// Without SEAWEED_BUCKET_NAME (local dev) uploads stay on disk in ./media.
const useS3 = Boolean(process.env.SEAWEED_BUCKET_NAME);

// The beats live on Bunny (storage/bunny.ts). Without the Bunny keys (local
// dev) they stay on disk in ./media/beat-*.
const useBunny = Boolean(process.env.BUNNY_BEATS_KEY && process.env.BUNNY_PREVIEW_KEY);

export default buildConfig({
    admin: {
        user: Users.slug,

        importMap: {
            baseDir: path.resolve(dirname),
        },

        meta: {
            titleSuffix: '- southsidedinero',

            icons: [
                {
                    url: '/assets/roermoney.png',
                    rel: 'icon',
                },
            ],
        },

        components: {
            graphics: {
                Logo: '/components/LoginLogo',
                Icon: '/components/BreadcrumbIcon',
            },
        },
    },

    collections: [Products, Orders, Subscribers, Beats, BeatPreviews, BeatFiles, LabFolders, Media, Users],

    globals: [ShopSettings, SiteContent, Vault],

    endpoints: [stripeWebhook],

    // Beats from before the year field: see hooks/backfillBeats.ts.
    onInit: backfillBeats,

    editor: lexicalEditor(),

    secret: process.env.PAYLOAD_SECRET || '',

    typescript: {
        outputFile: path.resolve(dirname, 'payload-types.ts'),
    },

    db: mongooseAdapter({
        url: process.env.DATABASE_URI || '',
    }),

    sharp,

    graphQL: {
        disable: true,
    },

    plugins: [
        cloudStoragePlugin({
            enabled: useBunny,
            collections: {
                'beat-previews': {
                    adapter: bunnyAdapter({
                        zone: process.env.BUNNY_PREVIEW_ZONE || 'ssd-previews',
                        key: process.env.BUNNY_PREVIEW_KEY || '',
                        publicUrl: process.env.BUNNY_PREVIEW_URL || '',
                    }),
                    disableLocalStorage: true,
                    // Links go straight to Bunny's CDN, not through this admin.
                    disablePayloadAccessControl: true,
                },
                'beat-files': {
                    adapter: bunnyAdapter({
                        zone: process.env.BUNNY_BEATS_ZONE || 'ssd-beats',
                        key: process.env.BUNNY_BEATS_KEY || '',
                    }),
                    disableLocalStorage: true,
                },
            },
        }),
        s3Storage({
            enabled: useS3,
            collections: {
                media: true,
            },
            bucket: process.env.SEAWEED_BUCKET_NAME || '',
            config: {
                endpoint: process.env.SEAWEED_ENDPOINT || '',
                region: 'eu-west-1',
                credentials: {
                    accessKeyId: process.env.SEAWEED_ACCESS_KEY || '',
                    secretAccessKey: process.env.SEAWEED_SECRET_KEY || '',
                },
                forcePathStyle: true,
            },
        }),
    ],
});
