import fs from 'node:fs';
import path from 'node:path';
import { backendFetch, hasBackend } from './backend.server';
import { LICENCES, type BeatFileKey, type LicenceKey } from './licences';

/** What the radio needs per beat. Safe to send to the browser. */
export interface Beat {
    /** Admin id; empty for the local fallback beats, which can't be bought. */
    id: string;
    title: string;
    tempo: number;
    /** For the radio's year filter; null when not filled in. */
    year: number | null;
    /** Shown verbatim in the queue list. */
    file: string;
    mp3Url: string;
    /** Exclusive bought: stays on the radio with a SOLD tag. */
    sold: boolean;
    /** The licences on offer, with their price. Empty = not for sale. */
    offers: { key: LicenceKey; price: number }[];
}

/** Server-side only: where the bought files are, for the download route. */
export interface BeatFile {
    filename: string;
    filesize: number;
    /** Set for the preview: a public link (Bunny CDN) instead of a private file in the admin. */
    url?: string;
}
export interface BeatWithFiles extends Beat {
    files: Partial<Record<BeatFileKey, BeatFile>>;
}

interface PayloadFile {
    url?: string | null;
    filename?: string | null;
    filesize?: number | null;
}
interface PayloadBeat {
    id: string;
    title: string;
    tempo: number;
    year?: number | null;
    sold?: boolean | null;
    previewIsMp3?: boolean | null;
    preview?: PayloadFile | string | null;
    mp3?: PayloadFile | string | null;
    wav?: PayloadFile | string | null;
    extra?: PayloadFile | string | null;
}
type Prices = Record<LicenceKey, number>;

const DEFAULT_PRICES: Prices = { mp3: 25, wav: 45, exclusive: 250 };

/** One choice under "bpm ▼" in the radio (admin: Shop instellingen → Radio: bpm-filter). */
export interface BpmFilter {
    label: string;
    min: number | null;
    max: number | null;
}

// Until they're saved in the admin. 140 gets its own choice: most beats sit there.
export const DEFAULT_BPM_FILTERS: BpmFilter[] = [
    { label: '<130', min: null, max: 129 },
    { label: '130–139', min: 130, max: 139 },
    { label: '140', min: 140, max: 140 },
    { label: '141–149', min: 141, max: 149 },
    { label: '150+', min: 150, max: null },
];

interface Settings {
    prices: Prices;
    bpmFilters: BpmFilter[];
}

const asFile = (f: PayloadFile | string | null | undefined): BeatFile | undefined =>
    typeof f === 'object' && f?.filename ? { filename: f.filename, filesize: f.filesize ?? 0 } : undefined;

const backendBase = () => process.env.BACKEND_ENDPOINT?.replace(/\/$/, '') || '';

function toBeat(doc: PayloadBeat, prices: Prices): BeatWithFiles {
    const files: BeatWithFiles['files'] = {};
    for (const key of ['mp3', 'wav', 'extra'] as const) {
        const file = asFile(doc[key]);
        if (file) files[key] = file;
    }
    const sold = Boolean(doc.sold);
    const preview = typeof doc.preview === 'object' ? doc.preview : null;
    // On Bunny the preview's url is its CDN link; without Bunny (local dev)
    // it's a path on the admin.
    const raw = preview?.url ?? '';
    const url = raw.startsWith('/') ? `${backendBase()}${raw}` : raw;
    // "De preview is ook de mp3": buyers get the preview file as their mp3.
    // A beat without that setting gets it only when it has no mp3 of its own.
    if (doc.previewIsMp3 === true || (doc.previewIsMp3 == null && !files.mp3)) {
        delete files.mp3;
        if (preview?.filename && url) files.mp3 = { filename: preview.filename, filesize: preview.filesize ?? 0, url };
    }
    return {
        id: String(doc.id),
        title: doc.title,
        tempo: doc.tempo,
        year: doc.year ?? null,
        file: `${doc.title} _ @su00ki ${doc.tempo}.mp3`,
        mp3Url: url,
        sold,
        offers: sold ? [] : LICENCES.filter((l) => files[l.needs]).map((l) => ({ key: l.key, price: prices[l.key] })),
        files,
    };
}

async function loadSettings(): Promise<Settings> {
    const res = await backendFetch('/api/globals/shop-settings');
    if (!res.ok) throw new Error(`Backend answered ${res.status} for the settings`);
    const data = (await res.json()) as {
        beatPrices?: Partial<Record<'mp3Lease' | 'wavLease' | 'exclusive', number | null>>;
        bpmFilters?: { label?: string | null; min?: number | null; max?: number | null }[] | null;
    };
    const p = data.beatPrices ?? {};
    const filters = (data.bpmFilters ?? []).filter((f) => f.label).map((f) => ({ label: f.label!, min: f.min ?? null, max: f.max ?? null }));
    return {
        prices: {
            mp3: p.mp3Lease ?? DEFAULT_PRICES.mp3,
            wav: p.wavLease ?? DEFAULT_PRICES.wav,
            exclusive: p.exclusive ?? DEFAULT_PRICES.exclusive,
        },
        bpmFilters: filters.length ? filters : DEFAULT_BPM_FILTERS,
    };
}
const loadPrices = async () => (await loadSettings()).prices;

async function loadRadio(): Promise<Radio> {
    const [res, settings] = await Promise.all([backendFetch('/api/beats?where[hidden][not_equals]=true&depth=1&sort=order&limit=200'), loadSettings()]);
    if (!res.ok) throw new Error(`Backend answered ${res.status} for the beats (403 = wrong BACKEND_API_KEY)`);
    const beats = ((await res.json()).docs as PayloadBeat[]).map((doc) => strip(toBeat(doc, settings.prices)));
    return { beats, bpmFilters: settings.bpmFilters };
}

/** One beat with its files, also a hidden or sold one (for its buyer's downloads). Null when unknown. */
export async function getBeatForSale(id: string): Promise<BeatWithFiles | null> {
    if (!hasBackend() || !/^[a-zA-Z0-9_-]+$/.test(id)) return null;
    const [res, prices] = await Promise.all([backendFetch(`/api/beats/${id}?depth=1`), loadPrices()]);
    if (!res.ok) return null;
    return toBeat((await res.json()) as PayloadBeat, prices);
}

function strip({ files: _files, ...beat }: BeatWithFiles): Beat {
    return beat;
}

/** Everything the radio shows: its beats and the bpm filter choices. */
export interface Radio {
    beats: Beat[];
    bpmFilters: BpmFilter[];
}

// Same few seconds of cache as the catalogue (backend.server.ts).
let cache: { at: number; data: Radio } | null = null;
const CACHE_MS = 10_000;

const local = (): Radio => ({ beats: getLocalBeats(), bpmFilters: DEFAULT_BPM_FILTERS });

/**
 * The radio's beats from the admin (Radio → Beats). Never throws: without
 * the admin, or with no beats in it yet, the radio plays the mp3s in
 * public/beats like before (not for sale).
 */
export async function getRadio(): Promise<Radio> {
    if (!hasBackend()) return local();
    if (cache && Date.now() - cache.at < CACHE_MS) return cache.data;
    try {
        const data = await loadRadio();
        cache = { at: Date.now(), data };
        return data.beats.length ? data : { ...local(), bpmFilters: data.bpmFilters };
    } catch (error) {
        console.error('[shop] could not load the beats from the admin:', error);
        return cache?.data.beats.length ? cache.data : local();
    }
}

/* ---------- Fallback: the mp3s in public/beats ---------- */

let localCache: Beat[] | null = null;

/**
 * Where the mp3s live depends on how we are running: `astro dev` and
 * `astro preview` serve them straight out of public/, but a built server has
 * had public/ folded into the client output and public/ itself is not shipped.
 */
const BEAT_DIRS = [path.join(process.cwd(), 'dist', 'client', 'beats'), path.join(process.cwd(), 'client', 'beats'), path.join(process.cwd(), 'public', 'beats')];

/**
 * Reads the beats directory and pulls title + tempo out of the filenames,
 * which look like "GLORIFIED _ @su00ki 140.mp3": everything before the @ is
 * the title, the trailing number is the tempo.
 */
export function getLocalBeats(): Beat[] {
    if (localCache) return localCache;

    const beatsDir = BEAT_DIRS.find((dir) => fs.existsSync(dir));
    if (!beatsDir) return [];

    try {
        const beats: Beat[] = fs
            .readdirSync(beatsDir)
            .filter((file: string) => file.toLowerCase().endsWith('.mp3'))
            .map((file: string) => {
                const name = file.replace(/\.mp3$/i, '');
                const parts = name.split(' ');

                const parsed = parseInt(parts[parts.length - 1], 10);
                const tempo = Number.isNaN(parsed) ? 0 : parsed;

                let title = name;
                if (name.includes('@')) {
                    title = name.split('@')[0].replace(/_/g, '').trim();
                }

                // encodeURI, not encodeURIComponent: the dev server matches the path
                // segment as the browser sends it, and over-encoding "@" 404s.
                const href = encodeURI(file).replace(/#/g, '%23').replace(/\?/g, '%3F');

                return { id: '', title, tempo, year: null, file, mp3Url: `/beats/${href}`, sold: false, offers: [] };
            });
        localCache = beats;
        return beats;
    } catch (error) {
        console.error(`Error reading beats directory ${beatsDir}:`, error);
        return [];
    }
}
