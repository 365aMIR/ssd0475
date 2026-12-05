import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { backendFetch, hasBackend } from './backend.server';

/**
 * The vault on the desktop. Server only: nothing in this file is imported by a
 * page or a client script, so neither the pin nor what's inside ever reaches
 * the browser until the right code has been punched in.
 *
 * The pin itself isn't written here either, only its sha256. Set VAULT_PIN in
 * Coolify to change it without touching the code.
 */
const PIN_HASH = '982d3994761cb91e24a4ee16f54db6e5df4d66e9f0c97a4996e59d738810d38e';

export interface VaultContents {
    title: string;
    note: string;
    items: { label: string; href: string }[];
    /** The song player; null when no song is set. `src` carries a pass that expires. */
    song: { name: string; tag: string; src: string } | null;
}

/** Without the admin (or before anything is saved there). */
const FALLBACK: VaultContents = { title: 'kloesoe', note: '', items: [], song: null };

/**
 * What's behind the door, from the admin (Website → Kluis). Only called
 * after a correct code. The song's file name stays here on the server; the
 * browser gets /api/vault-song with a pass instead.
 */
export async function vaultContents(): Promise<VaultContents> {
    if (!hasBackend()) return FALLBACK;
    try {
        const res = await backendFetch('/api/globals/vault?depth=1');
        if (!res.ok) return FALLBACK;
        const v = (await res.json()) as {
            title?: string | null;
            note?: string | null;
            songName?: string | null;
            songTag?: string | null;
            song?: { filename?: string | null } | string | null;
        };
        const file = typeof v.song === 'object' ? v.song?.filename : null;
        return {
            title: v.title || FALLBACK.title,
            note: v.note ?? '',
            items: [],
            song: file ? { name: v.songName || 'kloesoe', tag: v.songTag ?? '', src: `/api/vault-song?pass=${songPass()}` } : null,
        };
    } catch (error) {
        console.error('[vault] could not load the contents from the admin:', error);
        return FALLBACK;
    }
}

/** The song's stored file name, for /api/vault-song. */
export async function vaultSongFile(): Promise<string | null> {
    if (!hasBackend()) return null;
    const res = await backendFetch('/api/globals/vault?depth=1');
    if (!res.ok) return null;
    const song = ((await res.json()) as { song?: { filename?: string | null } | string | null }).song;
    return typeof song === 'object' ? (song?.filename ?? null) : null;
}

/*
 * The pass for the song: an expiry time signed with a key that lives only in
 * this process. Handed out with a correct code, good for PASS_MS; a restart
 * of the shop voids all passes (the visitor just opens the vault again).
 */
const PASS_KEY = randomBytes(32);
const PASS_MS = 6 * 60 * 60 * 1000;
const sign = (until: string) => createHmac('sha256', PASS_KEY).update(until).digest('base64url');

function songPass() {
    const until = String(Date.now() + PASS_MS);
    return `${until}.${sign(until)}`;
}

export function checkSongPass(pass: string): boolean {
    const [until, mac] = pass.split('.');
    if (!until || !mac || !(Number(until) > Date.now())) return false;
    const expected = Buffer.from(sign(until));
    const given = Buffer.from(mac);
    return given.length === expected.length && timingSafeEqual(given, expected);
}

const sha256 = (value: string) => createHash('sha256').update(value).digest();

export function checkPin(pin: string): boolean {
    const expected = process.env.VAULT_PIN ? sha256(process.env.VAULT_PIN) : Buffer.from(PIN_HASH, 'hex');
    return timingSafeEqual(sha256(pin), expected);
}

/**
 * Four digits is only 10,000 options, so wrong guesses are rate limited per
 * visitor: after MAX_TRIES the vault stays shut for LOCK_MS.
 */
const MAX_TRIES = 5;
const LOCK_MS = 60_000;
const tries = new Map<string, { count: number; until: number }>();

/** Milliseconds this visitor still has to wait, 0 when they may try. */
export function lockedFor(ip: string): number {
    const entry = tries.get(ip);
    if (!entry) return 0;
    const left = entry.until - Date.now();
    if (left > 0) return left;
    if (entry.until) tries.delete(ip);
    return 0;
}

export function registerMiss(ip: string): number {
    const entry = tries.get(ip) ?? { count: 0, until: 0 };
    entry.count += 1;
    if (entry.count >= MAX_TRIES) {
        entry.count = 0;
        entry.until = Date.now() + LOCK_MS;
    }
    tries.set(ip, entry);
    return MAX_TRIES - entry.count;
}

export function clearMisses(ip: string) {
    tries.delete(ip);
}
