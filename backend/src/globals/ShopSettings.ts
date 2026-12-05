import type { GlobalConfig } from 'payload';
import { authenticated } from '@/hooks/authenticated';

// The lock before a drop, the beat prices, and the shipping zones shown on the receipt. The
// visitor picks a zone before paying; Stripe then only accepts an address in
// that zone's countries and charges that zone's price.
export const ShopSettings: GlobalConfig = {
    slug: 'shop-settings',
    label: 'Shop instellingen',
    admin: {
        group: 'Shop',
    },
    access: {
        read: authenticated,
        update: authenticated,
    },
    fields: [
        {
            name: 'siteLocked',
            label: 'Site op slot',
            type: 'checkbox',
            defaultValue: true,
            admin: {
                description:
                    'Aan: bezoekers zien het inlogscherm en alleen wie het wachtwoord heeft ziet de producten. Uit: de drop is live en iedereen ziet de shop. De shop neemt het binnen 10 seconden over.',
            },
        },
        {
            name: 'bpmFilters',
            label: 'Radio: bpm-filter',
            labels: { singular: 'Keuze', plural: 'Keuzes' },
            type: 'array',
            admin: {
                description:
                    'De keuzes onder "bpm ▼" in de radio, in deze volgorde. Van en tot tellen allebei mee; laat er één leeg voor "en lager" of "en hoger". Voor één tempo vul je bij allebei hetzelfde in. Keuzes zonder beats worden niet getoond.',
                initCollapsed: true,
            },
            defaultValue: [
                { label: '<130', max: 129 },
                { label: '130–139', min: 130, max: 139 },
                { label: '140', min: 140, max: 140 },
                { label: '141–149', min: 141, max: 149 },
                { label: '150+', min: 150 },
            ],
            fields: [
                {
                    type: 'row',
                    fields: [
                        { name: 'label', label: 'Tekst', type: 'text', required: true, admin: { width: '40%', placeholder: 'bijv. 140 of 130–139' } },
                        { name: 'min', label: 'Van (bpm)', type: 'number', min: 0, admin: { width: '30%' } },
                        { name: 'max', label: 'Tot en met (bpm)', type: 'number', min: 0, admin: { width: '30%' } },
                    ],
                },
            ],
        },
        {
            name: 'beatPrices',
            label: 'Beat prijzen',
            type: 'group',
            admin: { description: 'Voor elke beat in de radio hetzelfde.' },
            fields: [
                {
                    type: 'row',
                    fields: [
                        { name: 'mp3Lease', label: 'mp3 lease (€)', type: 'number', required: true, min: 1, defaultValue: 25, admin: { width: '33%', step: 0.01 } },
                        { name: 'wavLease', label: 'wav lease (€)', type: 'number', required: true, min: 1, defaultValue: 45, admin: { width: '33%', step: 0.01 } },
                        { name: 'exclusive', label: 'exclusive (€)', type: 'number', required: true, min: 1, defaultValue: 250, admin: { width: '33%', step: 0.01 } },
                    ],
                },
            ],
        },
        {
            name: 'shippingZones',
            label: 'Verzendzones',
            type: 'array',
            minRows: 1,
            labels: { singular: 'Zone', plural: 'Zones' },
            defaultValue: [{ name: 'Nederland', countries: 'NL', price: 0 }],
            fields: [
                {
                    type: 'row',
                    fields: [
                        { name: 'name', label: 'Naam op het bonnetje', type: 'text', required: true, admin: { width: '40%' } },
                        {
                            name: 'countries',
                            label: 'Landcodes',
                            type: 'text',
                            required: true,
                            admin: { width: '40%', description: 'Met komma, bijv. BE,DE,FR' },
                        },
                        { name: 'price', label: 'Prijs (€)', type: 'number', required: true, min: 0, admin: { width: '20%', step: 0.01 } },
                    ],
                },
            ],
        },
    ],
};
