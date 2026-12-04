import type { APIRoute } from 'astro';
import Stripe from 'stripe';
import { getBeatForSale } from '../../lib/beats';
import { licenceByKey } from '../../lib/licences';

export const prerender = false;

// The buy popup in the radio (components/BeatModal.astro) posts the beat and
// the licence here. Price and availability are looked up again in the admin,
// then a Stripe Checkout session is made. After paying, Stripe sends the buyer
// to /beats/thanks to download, and the webhook in the admin records the
// order (and marks an exclusive sold).
//
// Open even while the clothing shop is locked: the radio is always on.

const fail = (message: string, status = 400) => Response.json({ error: message }, { status });

export const POST: APIRoute = async ({ request, url }) => {
    const key = process.env.STRIPE_SECRET_KEY;
    if (!key) return fail('Payments are not set up yet.', 503);

    let body: { beat?: string; licence?: string; agree?: boolean };
    try {
        body = await request.json();
    } catch {
        return fail('Something went wrong, try again.');
    }
    if (!body.agree) return fail('Please agree to the licence terms first.');

    const licence = licenceByKey(body.licence ?? '');
    if (!licence) return fail('Choose a licence.');

    let beat;
    try {
        beat = await getBeatForSale(body.beat ?? '');
    } catch (error) {
        console.error('[beat-checkout] could not load the beat from the admin:', error);
        return fail('The radio is out of reach for a moment, try again soon.', 503);
    }
    if (!beat) return fail('This beat is not for sale.');
    if (beat.sold) return fail('This beat was just sold as an exclusive.');
    const offer = beat.offers.find((o) => o.key === licence.key);
    if (!offer) return fail(`This beat has no ${licence.name}.`);

    const origin = process.env.SITE_URL?.replace(/\/$/, '') || (import.meta.env.DEV ? url.origin : 'https://southsidedinero.com');
    const session = await new Stripe(key).checkout.sessions.create({
        mode: 'payment',
        locale: 'en',
        line_items: [
            {
                quantity: 1,
                price_data: {
                    currency: 'eur',
                    unit_amount: Math.round(offer.price * 100),
                    product_data: {
                        name: `${beat.title} · ${licence.name}`,
                        description: `${beat.tempo} bpm · prod. su00ki · ${licence.points.join(' · ')}`,
                    },
                },
            },
        ],
        // The name that goes on the licence PDF.
        custom_fields: [
            {
                key: 'artist',
                label: { type: 'custom', custom: 'Artist name (on your licence)' },
                type: 'text',
                optional: true,
            },
        ],
        metadata: { kind: 'beat', beat: beat.id, licence: licence.key },
        success_url: `${origin}/beats/thanks?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/?beat=cancelled`,
    });

    return Response.json({ url: session.url });
};
