import type { Payload } from 'payload';

/**
 * Runs once at every start of the admin (payload.config.ts → onInit) and
 * only touches beats saved before the "Jaar" and "preview is ook de mp3"
 * fields existed:
 * - a year in the title, like "flight [2024]", moves to the Jaar field and
 *   leaves the title as "flight";
 * - "preview is ook de mp3" goes on when the beat has no mp3 of its own.
 * Beats that already have both fields are left alone, so it does nothing
 * after the first run.
 */
export async function backfillBeats(payload: Payload) {
    try {
        const { docs } = await payload.find({
            collection: 'beats',
            where: { or: [{ year: { exists: false } }, { previewIsMp3: { exists: false } }] },
            depth: 0,
            limit: 1000,
            pagination: false,
            overrideAccess: true,
        });

        for (const beat of docs) {
            const data: { year?: number; title?: string; previewIsMp3?: boolean } = {};

            if (beat.year == null) {
                const match = beat.title.match(/\s*[[(](\d{4})[\])]\s*/);
                if (match) {
                    data.year = Number(match[1]);
                    data.title = beat.title.replace(match[0], ' ').trim();
                }
            }
            if (beat.previewIsMp3 == null) data.previewIsMp3 = !beat.mp3;

            if (!Object.keys(data).length) continue;
            try {
                await payload.update({ collection: 'beats', id: beat.id, data, overrideAccess: true, depth: 0 });
            } catch (error) {
                payload.logger.error(`Beats backfill: could not update "${beat.title}": ${String(error)}`);
            }
        }
        if (docs.length) payload.logger.info(`Beats: filled in year / preview-as-mp3 on ${docs.length} older beats`);
    } catch (error) {
        payload.logger.error(`Beats backfill failed: ${String(error)}`);
    }
}
