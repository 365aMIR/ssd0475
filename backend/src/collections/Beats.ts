import type { CollectionConfig } from 'payload';
import { authenticated } from '@/hooks/authenticated';

// The radio. Each beat plays its preview; the licences on offer follow from
// the files you upload: an mp3 (or the preview, with "preview is ook de mp3")
// makes the mp3 lease buyable, a wav the wav lease and the exclusive. Prices are the same for every beat, under
// Shop instellingen → Beat prijzen.
//
// After an exclusive is bought the Stripe webhook ticks "Verkocht": the beat
// stays on the radio with a SOLD tag and can't be bought any more.
export const Beats: CollectionConfig = {
    slug: 'beats',
    labels: { singular: 'Beat', plural: 'Beats' },
    admin: {
        useAsTitle: 'title',
        defaultColumns: ['title', 'tempo', 'sold', 'hidden', 'order'],
        group: 'Radio',
    },
    defaultSort: 'order',
    access: {
        read: authenticated,
        create: authenticated,
        update: authenticated,
        delete: authenticated,
    },
    fields: [
        {
            type: 'row',
            fields: [
                { name: 'title', label: 'Titel', type: 'text', required: true, admin: { width: '40%', description: 'Zoals op de kaart, bijv. ROJO' } },
                { name: 'tempo', label: 'Tempo (bpm)', type: 'number', required: true, min: 1, admin: { width: '20%' } },
                {
                    name: 'year',
                    label: 'Jaar',
                    type: 'number',
                    min: 2000,
                    max: 2100,
                    defaultValue: () => new Date().getFullYear(),
                    admin: { width: '20%', description: 'Voor het filter in de radio.' },
                },
                {
                    name: 'order',
                    label: 'Volgorde',
                    type: 'number',
                    defaultValue: 0,
                    admin: { width: '20%', description: 'Laag eerst in de radio.' },
                },
            ],
        },
        {
            name: 'preview',
            label: 'Preview (speelt in de radio)',
            type: 'upload',
            relationTo: 'beat-previews',
            required: true,
            admin: {
                description: 'Openbaar: iedereen kan deze afspelen en dus ook opslaan. Wil je dat niet, upload dan een kortere of lagere-kwaliteit versie.',
            },
        },
        {
            name: 'previewIsMp3',
            label: 'De preview is ook de mp3 die kopers krijgen',
            type: 'checkbox',
            defaultValue: true,
            admin: {
                description: 'Aan: geen aparte mp3 uploaden, de mp3 lease (en de mp3 bij wav lease en exclusive) is het preview-bestand. Uit: upload hieronder een eigen mp3.',
            },
        },
        {
            type: 'row',
            fields: [
                {
                    name: 'mp3',
                    label: 'mp3 (voor mp3 lease)',
                    type: 'upload',
                    relationTo: 'beat-files',
                    admin: { width: '50%', condition: (data) => !data?.previewIsMp3 },
                },
                {
                    name: 'wav',
                    label: 'wav (voor wav lease en exclusive)',
                    type: 'upload',
                    relationTo: 'beat-files',
                    admin: { width: '50%' },
                },
            ],
        },
        {
            name: 'extra',
            label: 'Extra bij exclusive (bijv. stems als .zip)',
            type: 'upload',
            relationTo: 'beat-files',
            admin: { description: 'Optioneel. Alleen een exclusive koper kan dit downloaden.' },
        },
        {
            name: 'sold',
            label: 'Verkocht (exclusive)',
            type: 'checkbox',
            defaultValue: false,
            admin: {
                position: 'sidebar',
                description: 'Gaat vanzelf aan na een exclusive. Blijft in de radio met SOLD, niet meer te koop.',
            },
        },
        {
            name: 'soldTo',
            label: 'Exclusive verkocht aan',
            type: 'text',
            admin: { position: 'sidebar', readOnly: true, condition: (data) => Boolean(data?.sold) },
        },
        {
            name: 'hidden',
            label: 'Niet in de radio',
            type: 'checkbox',
            defaultValue: false,
            admin: { position: 'sidebar' },
        },
    ],
};
