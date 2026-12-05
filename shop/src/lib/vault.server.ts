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

export interface VaultSong {
    name: string;
    tag: string;
    /** /api/vault-song with the song's number and a pass that expires. */
    src: string;
}

export interface VaultContents {
    title: string;
    note: string;
    items: { label: string; href: string }[];
    /** The tracklist; empty = no player. */
    songs: VaultSong[];
}

/** Without the admin (or before anything is saved there). */
const FALLBACK: VaultContents = { title: 'kloesoe', note: '', items: [], songs: [] };

type FileRef = { filename?: string | null } | string | null | undefined;
interface AdminVault {
    title?: string | null;
    note?: string | null;
    songs?: { file?: FileRef; name?: string | null; tag?: string | null }[] | null;
    song?: FileRef;
    songName?: string | null;
    songTag?: string | null;
}

const fileOf = (ref: FileRef) => (ref && typeof ref === 'object' ? (ref.filename ?? null) : null);

/** The songs with their stored file name, in order. Falls back to the single song from before the list. */
function songsOf(v: AdminVault) {
    const list = (v.songs ?? []).flatMap((s) => {
        const file = fileOf(s.file);
        return file ? [{ file, name: s.name || 'kloesoe', tag: s.tag ?? '' }] : [];
    });
    if (list.length) return list;
    const file = fileOf(v.song);
    return file ? [{ file, name: v.songName || 'kloesoe', tag: v.songTag ?? '' }] : [];
}

async function loadVault(): Promise<AdminVault | null> {
    if (!hasBackend()) return null;
    const res = await backendFetch('/api/globals/vault?depth=1');
    return res.ok ? ((await res.json()) as AdminVault) : null;
}

/**
 * What's behind the door, from the admin (Website → Kluis). Only called
 * after a correct code. The songs' file names stay here on the server; the
 * browser gets /api/vault-song links with a pass instead.
 */
export async function vaultContents(): Promise<VaultContents> {
    try {
        const v = await loadVault();
        if (!v) return FALLBACK;
        const pass = songPass();
        return {
            title: v.title || FALLBACK.title,
            note: v.note ?? '',
            items: [],
            songs: songsOf(v).map((s, i) => ({ name: s.name, tag: s.tag, src: `/api/vault-song?n=${i}&pass=${pass}` })),
        };
    } catch (error) {
        console.error('[vault] could not load the contents from the admin:', error);
        return FALLBACK;
    }
}

/** The stored file name of song number n, for /api/vault-song. */
export async function vaultSongFile(n: number): Promise<string | null> {
    const v = await loadVault();
    return v ? (songsOf(v)[n]?.file ?? null) : null;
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
