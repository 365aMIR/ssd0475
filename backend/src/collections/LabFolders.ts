import type { CollectionConfig } from 'payload';
import { authenticated } from '@/hooks/authenticated';

// The "lab" window on the desktop: one folder per entry here, in this order.
// A folder holds products (they open in the product popup, as in drop_001)
// and/or photos (they open large in a photo viewer). Photos are private like
// the product photos: the shop serves them itself, and not while it's locked.
export const LabFolders: CollectionConfig = {
    slug: 'lab-folders',
    labels: { singular: 'Lab map', plural: 'Lab mappen' },
    admin: {
        useAsTitle: 'name',
        defaultColumns: ['name', 'order'],
        group: 'Website',
        description: 'De mappen in het "lab"-venster op de site. Zolang hier niets staat, toont het lab één map drop_001 met alle producten.',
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
                {
                    name: 'name',
                    label: 'Mapnaam',
                    type: 'text',
                    required: true,
                    admin: { width: '70%', description: 'Zoals hij in het lab staat, bijv. drop_001 of rojo_shoot.' },
                },
                { name: 'order', label: 'Volgorde', type: 'number', defaultValue: 0, admin: { width: '30%', description: 'Laag eerst.' } },
            ],
        },
        {
            name: 'products',
            label: 'Producten',
            type: 'relationship',
            relationTo: 'products',
            hasMany: true,
            admin: { description: 'Openen in de product-popup. Alleen gepubliceerde producten verschijnen.' },
        },
        {
            name: 'photos',
            label: "Foto's",
            type: 'upload',
            relationTo: 'media',
            hasMany: true,
            admin: { description: "Openen groot in een fotoviewer. Komen na de producten, in deze volgorde." },
        },
    ],
};
