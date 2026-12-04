import { CREDIT, type Licence } from './licences';

/**
 * The licence a buyer downloads next to their beat: one A4 page, made here
 * by hand (plain PDF with the built-in Helvetica, no library needed).
 */
export interface LicenceDetails {
    licence: Licence;
    title: string;
    tempo: number;
    buyer: string;
    email: string;
    date: Date;
    reference: string;
    price: string;
}

type Line = { text: string; size: number; bold?: boolean; gap?: number };

// Helvetica in a PDF speaks WinAnsi: Latin-1 plus a few extras like €.
function encode(text: string) {
    let out = '';
    for (const ch of text) {
        const code = ch.codePointAt(0) ?? 63;
        if (ch === '€') out += '\\200';
        else if (ch === '·') out += '\\267';
        else if (ch === '(' || ch === ')' || ch === '\\') out += `\\${ch}`;
        else if (code >= 32 && code < 127) out += ch;
        else if (code >= 160 && code < 256) out += `\\${code.toString(8)}`;
        else out += '?';
    }
    return out;
}

export function licencePdf(d: LicenceDetails): Uint8Array {
    const date = d.date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    const lines: Line[] = [
        { text: 'southsidedinero', size: 11, bold: true },
        { text: 'beat licence', size: 26, bold: true, gap: 34 },
        { text: `${d.title} · ${d.tempo} bpm · prod. su00ki`, size: 14, gap: 30 },
        { text: `licence: ${d.licence.name}`, size: 12, bold: true, gap: 34 },
        { text: `licensed to: ${d.buyer || d.email}`, size: 11, gap: 20 },
        ...(d.buyer && d.email ? [{ text: `email: ${d.email}`, size: 11, gap: 16 }] : []),
        { text: `date: ${date}`, size: 11, gap: 16 },
        { text: `paid: ${d.price}`, size: 11, gap: 16 },
        { text: `reference: ${d.reference}`, size: 11, gap: 16 },
        { text: 'what you get', size: 12, bold: true, gap: 34 },
        ...d.licence.points.map((p, i) => ({ text: `- ${p}`, size: 11, gap: i === 0 ? 20 : 16 })),
        { text: CREDIT, size: 14, bold: true, gap: 34 },
        { text: 'full terms: southsidedinero.com/licence', size: 9, gap: 40 },
    ];

    let y = 780;
    let stream = '';
    for (const line of lines) {
        y -= line.gap ?? 0;
        stream += `BT /${line.bold ? 'F2' : 'F1'} ${line.size} Tf 60 ${y} Td (${encode(line.text)}) Tj ET\n`;
    }

    const objects = [
        '<< /Type /Catalog /Pages 2 0 R >>',
        '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>',
        '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
        '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
        `<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}endstream`,
    ];

    let pdf = '%PDF-1.4\n';
    const offsets: number[] = [];
    objects.forEach((body, i) => {
        offsets.push(Buffer.byteLength(pdf, 'latin1'));
        pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
    });
    const xref = Buffer.byteLength(pdf, 'latin1');
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    pdf += offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;

    return new Uint8Array(Buffer.from(pdf, 'latin1'));
}
