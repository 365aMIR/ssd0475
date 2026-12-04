import type { APIRoute } from 'astro';
import Stripe from 'stripe';
import { backendFetch } from '../../lib/backend.server';
import { getBeatForSale } from '../../lib/beats';
import { euro, licenceByKey, type BeatFileKey } from '../../lib/licences';
import { licencePdf } from '../../lib/licence-pdf';

export const prerender = false;

// GET /api/beat-download?session_id=cs_…&file=wav|mp3|extra|licence
//
// The download buttons on /beats/thanks. The Stripe session is the buyer's
// proof: it has to be paid and for a beat, and the licence on it decides
// which files it opens. The file itself comes from the admin (Bunny's private
// ssd-beats zone), fetched with the shop's API key and passed straight on.

const FILES = ['mp3', 'wav', 'extra', 'licence'] as const;
type FileParam = (typeof FILES)[number];

const attachment = (name: string) => `attachment; filename="${name.replace(/[^\x20-\x7e]|"/g, '_')}"; filename*=UTF-8''${encodeURIComponent(name)}`;

export const GET: APIRoute = async ({ url }) => {
    const key = process.env.STRIPE_SECRET_KEY;
    const sessionId = url.searchParams.get('session_id') ?? '';
    const file = url.searchParams.get('file') as FileParam;
    if (!key || !sessionId.startsWith('cs_') || !FILES.includes(file)) return new Response('Not found', { status: 404 });

    let session: Stripe.Checkout.Session;
    try {
        session = await new Stripe(key).checkout.sessions.retrieve(sessionId);
    } catch {
        return new Response('Not found', { status: 404 });
    }
    if (session.payment_status !== 'paid' || session.metadata?.kind !== 'beat') return new Response('Not paid', { status: 403 });

    const licence = licenceByKey(session.metadata.licence ?? '');
    const beat = await getBeatForSale(session.metadata.beat ?? '');
    if (!licence || !beat) return new Response('Not found', { status: 404 });

    const base = `${beat.title} _ su00ki ${beat.tempo}`;

    if (file === 'licence') {
        const buyer = session.custom_fields?.find((f) => f.key === 'artist')?.text?.value || session.customer_details?.name || '';
        const pdf = licencePdf({
            licence,
            title: beat.title,
            tempo: beat.tempo,
            buyer,
            email: session.customer_details?.email ?? '',
            date: new Date(session.created * 1000),
            reference: session.id.slice(-12),
            price: euro((session.amount_total ?? 0) / 100),
        });
        return new Response(pdf, {
            headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': attachment(`licence ${base} ${licence.name}.pdf`) },
        });
    }

    if (!licence.files.includes(file as BeatFileKey)) return new Response('Not in your licence', { status: 403 });
    const stored = beat.files[file as BeatFileKey];
    if (!stored) return new Response('Not found', { status: 404 });

    // The preview (public, on the CDN) or a private file from the admin.
    const res = stored.url ? await fetch(stored.url) : await backendFetch(`/api/beat-files/file/${encodeURIComponent(stored.filename)}`);
    if (!res.ok || !res.body) {
        console.error(`[beat-download] admin answered ${res.status} for ${stored.filename}`);
        return new Response('Download failed, try again in a minute.', { status: 502 });
    }

    const ext = stored.filename.split('.').pop() ?? file;
    const headers = new Headers({
        'Content-Type': res.headers.get('content-type') || 'application/octet-stream',
        'Content-Disposition': attachment(file === 'extra' ? `${base} extra.${ext}` : `${base}.${ext}`),
        'Cache-Control': 'private, no-store',
    });
    const length = res.headers.get('content-length');
    if (length) headers.set('Content-Length', length);
    return new Response(res.body, { headers });
};
