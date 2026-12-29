// The photo being edited: the original, and smaller copies for whatever doesn't need all of it

import { el, pen } from './dom.ts';
import { levelsOf, type Levels } from './preview.ts';

const STAGE = 2560;
const SAMPLE = 320;
const THUMB = 240;

export interface Photo {
    name: string;
    /** null for the test card */
    file: File | null;
    /** the original's size in pixels */
    width: number;
    height: number;
    full: ImageBitmap | HTMLCanvasElement;
    /** for when the whole photo is on show */
    stage: HTMLCanvasElement;
    /** for measuring tones */
    sample: ImageData;
    thumb: ImageData;
    levels: Levels;
}

function shrink(
    from: ImageBitmap | HTMLCanvasElement,
    longest: number,
): HTMLCanvasElement {
    const scale = Math.min(1, longest / Math.max(from.width, from.height));
    const canvas = el('canvas');
    canvas.width = Math.max(1, Math.round(from.width * scale));
    canvas.height = Math.max(1, Math.round(from.height * scale));
    const ctx = pen(canvas);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(from, 0, 0, canvas.width, canvas.height);
    return canvas;
}

const pixelsOf = (canvas: HTMLCanvasElement): ImageData =>
    pen(canvas).getImageData(0, 0, canvas.width, canvas.height);

function photoOf(
    from: ImageBitmap | HTMLCanvasElement,
    name: string,
    file: File | null,
): Photo {
    const stage = shrink(from, STAGE);
    const sample = pixelsOf(shrink(stage, SAMPLE));
    return {
        name,
        file,
        width: from.width,
        height: from.height,
        full: from,
        stage,
        sample,
        thumb: pixelsOf(shrink(stage, THUMB)),
        levels: levelsOf(sample),
    };
}

/** throws when the browser can't read the file */
export async function openPhoto(file: File): Promise<Photo> {
    return photoOf(await createImageBitmap(file), file.name, file);
}

/** a made-up evening on the water, so there is something to play with at once */
export function testCard(): Photo {
    const canvas = el('canvas');
    canvas.width = 3000;
    canvas.height = 2000;
    const ctx = pen(canvas);
    ctx.scale(2, 2);
    const fade = (top: number, end: number, ...colours: string[]): void => {
        const wash = ctx.createLinearGradient(0, top, 0, end);
        colours.forEach((c, i) =>
            wash.addColorStop(i / (colours.length - 1), c),
        );
        ctx.fillStyle = wash;
        ctx.fillRect(0, top, 1500, end - top);
    };
    const ridge = (base: number, tall: number, colour: string): void => {
        ctx.fillStyle = colour;
        ctx.beginPath();
        ctx.moveTo(0, 560);
        for (let x = 0; x <= 1500; x += 6) {
            const y =
                Math.sin(x / 210 + tall) * 0.5 +
                Math.sin(x / 83 + tall * 2) * 0.3 +
                Math.sin(x / 19) * 0.06;
            ctx.lineTo(x, base - y * tall);
        }
        ctx.lineTo(1500, 560);
        ctx.fill();
    };

    fade(0, 560, '#33506e', '#8c8ca0', '#f0b47c');
    const glow = ctx.createRadialGradient(1010, 390, 30, 1010, 390, 460);
    glow.addColorStop(0, '#fff4d8');
    glow.addColorStop(0.14, '#ffd89ccc');
    glow.addColorStop(1, '#ffb06000');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 1500, 560);
    ridge(450, 90, '#6c6c80');
    ridge(510, 60, '#3a4456');
    fade(560, 1000, '#c8987c', '#54687c', '#1c2c3c');

    for (let i = 0; i < 2600; i++) {
        const deep = Math.random() ** 1.4;
        const y = 562 + deep * 438;
        const spread = 90 + deep * 520;
        const x = 1010 + (Math.random() + Math.random() - 1) * spread * 1.6;
        const long = 6 + deep * 60 * Math.random();
        ctx.fillStyle =
            Math.random() < 0.62
                ? `rgb(255 ${200 + Math.random() * 50} 150 / 0.75)`
                : 'rgb(20 34 50 / 0.5)';
        ctx.beginPath();
        ctx.ellipse(x, y, long, 1 + deep * 4, 0, 0, Math.PI * 2);
        ctx.fill();
    }

    // a little red boat and its rower
    ctx.fillStyle = '#0a0c10';
    ctx.beginPath();
    ctx.ellipse(500, 784, 190, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#b8201c';
    ctx.beginPath();
    ctx.moveTo(300, 712);
    ctx.quadraticCurveTo(500, 750, 710, 706);
    ctx.quadraticCurveTo(660, 786, 590, 786);
    ctx.lineTo(400, 786);
    ctx.quadraticCurveTo(330, 780, 300, 712);
    ctx.fill();
    ctx.fillStyle = '#0a0c10';
    ctx.beginPath();
    ctx.arc(498, 572, 27, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(446, 732);
    ctx.quadraticCurveTo(450, 604, 498, 602);
    ctx.quadraticCurveTo(552, 606, 556, 732);
    ctx.fill();
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(500, 660);
    ctx.lineTo(790, 800);
    ctx.stroke();

    return photoOf(canvas, 'Test card', null);
}
