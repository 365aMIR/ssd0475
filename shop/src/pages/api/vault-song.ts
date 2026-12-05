import type { APIRoute } from 'astro';
import { backendFetch } from '../../lib/backend.server';
import { checkSongPass, vaultSongFile } from '../../lib/vault.server';

export const prerender = false;

// GET /api/vault-song?n=0&pass=… — song number n in the vault (admin: Website → Kluis).
// The pass only comes with a correct code (api/vault.ts). The file itself is
// private on Bunny, fetched from the admin with the shop's API key. Range
// requests are passed on, so the player can skip ahead.
export const GET: APIRoute = async ({ url, request }) => {
    if (!checkSongPass(url.searchParams.get('pass') ?? '')) return new Response('Locked', { status: 403 });

    const n = Number(url.searchParams.get('n') ?? 0);
    const file = Number.isInteger(n) && n >= 0 ? await vaultSongFile(n) : null;
    if (!file) return new Response('Not found', { status: 404 });

    const range = request.headers.get('range');
    const res = await backendFetch(`/api/beat-files/file/${encodeURIComponent(file)}`, range ? { headers: { Range: range } } : {});
    if (!res.ok || !res.body) return new Response('Not found', { status: res.status === 404 ? 404 : 502 });

    const headers = new Headers({ 'Content-Type': 'audio/mpeg', 'Cache-Control': 'private, no-store', 'Accept-Ranges': 'bytes' });
    for (const name of ['content-length', 'content-range']) {
        const value = res.headers.get(name);
        if (value) headers.set(name, value);
    }
    return new Response(res.body, { status: res.status, headers });
};
