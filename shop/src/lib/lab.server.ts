import type { Product } from '../data/products';
import { backendFetch, hasBackend } from './backend.server';

/**
 * The "lab" window on the desktop (components/Lab.astro): folders from the
 * admin (Website → Lab mappen), each with products and/or photos. Products
 * come from the catalogue the page already has, so only published ones show.
 * Without folders in the admin, the lab holds one folder with every product,
 * named like the old drop window.
 */
export type LabFile =
    | { kind: 'product'; id: string; name: string; img: string }
    | { kind: 'photo'; name: string; img: string };

export interface LabFolder {
    name: string;
    files: LabFile[];
}

interface AdminFolder {
    name?: string | null;
    products?: ({ slug?: string | null } | string | null)[] | null;
    photos?: ({ filename?: string | null } | string | null)[] | null;
}

/** "Rojo Hoodie" → rojo_hoodie.jpg, the names the drop window always used. */
export const productFileName = (name: string) => name.toLowerCase().replace(/\s+/g, '_') + '.jpg';

const productFile = (p: Product): LabFile => ({ kind: 'product', id: p.id, name: productFileName(p.name), img: p.photos[0] ?? '' });

let cache: { at: number; data: AdminFolder[] } | null = null;
const CACHE_MS = 10_000;

async function adminFolders(): Promise<AdminFolder[]> {
    if (!hasBackend()) return [];
    if (cache && Date.now() - cache.at < CACHE_MS) return cache.data;
    try {
        const res = await backendFetch('/api/lab-folders?depth=1&sort=order&limit=100');
        if (!res.ok) throw new Error(`Backend answered ${res.status} for the lab folders`);
        const data = ((await res.json()).docs ?? []) as AdminFolder[];
        cache = { at: Date.now(), data };
        return data;
    } catch (error) {
        console.error('[shop] could not load the lab folders from the admin:', error);
        return cache?.data ?? [];
    }
}

/** Never throws. `fallbackName` names the single folder used while the admin has none. */
export async function getLab(products: Product[], fallbackName: string): Promise<LabFolder[]> {
    const folders = await adminFolders();
    if (!folders.length) return [{ name: fallbackName, files: products.map(productFile) }];

    const bySlug = new Map(products.map((p) => [p.id, p]));
    return folders.map((f) => ({
        name: f.name || 'map',
        files: [
            ...(f.products ?? []).flatMap((ref) => {
                const p = ref && typeof ref === 'object' && ref.slug ? bySlug.get(ref.slug) : undefined;
                return p ? [productFile(p)] : [];
            }),
            ...(f.photos ?? []).flatMap((ref): LabFile[] =>
                ref && typeof ref === 'object' && ref.filename ? [{ kind: 'photo', name: ref.filename.toLowerCase(), img: `/shop-img/${ref.filename}` }] : [],
            ),
        ],
    }));
}
