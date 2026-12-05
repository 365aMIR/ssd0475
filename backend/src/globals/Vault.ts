import type { GlobalConfig } from 'payload';
import { authenticated } from '@/hooks/authenticated';

// What's behind the vault door (kloesoe) on the desktop. Only reaches a
// visitor after the right code: the shop asks for it then, with its API key.
// The songs are stored with the beat files (private on Bunny), so it has no
// public link; the shop plays it through /api/vault-song with a pass it only
// hands out with a correct code.
export const Vault: GlobalConfig = {
    slug: 'vault',
    label: 'Kluis',
    admin: { group: 'Website' },
    access: {
        read: authenticated,
        update: authenticated,
    },
    fields: [
        { name: 'title', label: 'Titel', type: 'text', defaultValue: 'kloesoe' },
        {
            name: 'note',
            label: 'Tekst onder de titel',
            type: 'textarea',
            admin: { description: 'Optioneel. Leeg = geen tekst.' },
        },
        {
            name: 'songs',
            label: 'Liedjes',
            labels: { singular: 'Liedje', plural: 'Liedjes' },
            type: 'array',
            admin: {
                description: 'Spelen in de kluis na de juiste code, in deze volgorde (sleep om te ordenen). Geen liedjes = geen speler.',
            },
            fields: [
                { name: 'file', label: 'mp3', type: 'upload', relationTo: 'beat-files', required: true },
                {
                    type: 'row',
                    fields: [
                        { name: 'name', label: 'Naam in de speler', type: 'text', required: true, admin: { width: '50%' } },
                        {
                            name: 'tag',
                            label: 'Label ernaast',
                            type: 'text',
                            defaultValue: 'unreleased',
                            admin: { width: '50%', description: 'Het gele labeltje. Leeg = geen label.' },
                        },
                    ],
                },
            ],
        },
        // The single song from before the list. Still played (as the only
        // song) while the list is empty; hidden from the form.
        { name: 'song', type: 'upload', relationTo: 'beat-files', admin: { hidden: true } },
        { name: 'songName', type: 'text', admin: { hidden: true } },
        { name: 'songTag', type: 'text', admin: { hidden: true } },
    ],
};
