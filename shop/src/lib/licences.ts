/**
 * The three ways to buy a beat from the radio. Shared by the buy popup
 * (components/BeatModal.astro), the checkout (pages/api/beat-checkout.ts),
 * the downloads (pages/api/beat-download.ts, lib/licence-pdf.ts) and the
 * licence terms page (pages/licence.astro). Prices come from the admin
 * (Shop instellingen → Beat prijzen).
 */
export type LicenceKey = 'mp3' | 'wav' | 'exclusive';
export type BeatFileKey = 'mp3' | 'wav' | 'extra';

export interface Licence {
    key: LicenceKey;
    name: string;
    /** The lines under the licence in the popup and on the licence PDF. */
    points: string[];
    /** Files the buyer can download, in this order, when the beat has them. */
    files: BeatFileKey[];
    /** Needs this file on the beat to be on offer at all. */
    needs: BeatFileKey;
}

export const LICENCES: Licence[] = [
    {
        key: 'mp3',
        name: 'mp3 lease',
        points: ['mp3 (tagged)', 'for 1 release', 'beat stays available to others'],
        files: ['mp3'],
        needs: 'mp3',
    },
    {
        key: 'wav',
        name: 'wav lease',
        points: ['wav + mp3 (tagged)', 'for 1 release', 'beat stays available to others'],
        files: ['wav', 'mp3'],
        needs: 'wav',
    },
    {
        key: 'exclusive',
        name: 'exclusive',
        points: ['wav + mp3', 'nobody can buy it after you', 'beat comes off the market: SOLD'],
        files: ['wav', 'mp3', 'extra'],
        needs: 'wav',
    },
];

export const CREDIT = 'always credit @su00ki';

export const licenceByKey = (key: string) => LICENCES.find((l) => l.key === key);

/** €25, or €24,50 when there are cents. */
export const euro = (price: number) => (Number.isInteger(price) ? `€${price}` : `€${price.toFixed(2).replace('.', ',')}`);
