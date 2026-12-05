import type { GlobalConfig } from 'payload';
import { authenticated } from '@/hooks/authenticated';

// What's behind the vault door (kloesoe) on the desktop. Only reaches a
// visitor after the right code: the shop asks for it then, with its API key.
// The song is stored with the beat files (private on Bunny), so it has no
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
            name: 'song',
            label: 'Liedje (mp3)',
            type: 'upload',
            relationTo: 'beat-files',
            admin: { description: 'Speelt in de kluis na de juiste code. Leeg = geen speler.' },
        },
        {
            type: 'row',
            fields: [
                { name: 'songName', label: 'Naam in de speler', type: 'text', defaultValue: 'kloesoe', admin: { width: '50%' } },
                {
                    name: 'songTag',
                    label: 'Label ernaast',
                    type: 'text',
                    defaultValue: 'unreleased',
                    admin: { width: '50%', description: 'Het gele labeltje. Leeg = geen label.' },
                },
            ],
        },
    ],
};
