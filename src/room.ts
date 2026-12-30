// How big a canvas can be, as iPhones and iPads leave one blank past a size that depends on the model

import type { Size } from './frame.ts';
import { isApple } from './touch.ts';

/** every one of them manages this many pixels */
const SURE = 4096 * 4096;
/** the most that's been seen to work, and the least that hasn't */
let works = SURE;
let fails = Infinity;

/** whether a canvas this size really draws */
export function canHold({ width, height }: Size): boolean {
    const area = width * height;
    if (area <= works || !isApple()) return true;
    if (area >= fails) return false;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx?.fillRect(width - 1, height - 1, 1, 1);
    let drew = false;
    try {
        drew = !!ctx?.getImageData(width - 1, height - 1, 1, 1).data[3];
    } catch {
        // no room for it at all
    }
    // gives the memory back at once
    canvas.width = canvas.height = 0;
    if (drew) works = area;
    else fails = area;
    return drew;
}

/** the longest side a picture this shape can be saved at; Infinity when all of it fits */
export function longestOf(size: Size): number {
    if (canHold(size)) return Infinity;
    const { width, height } = size;
    // a little under, as both sides get rounded
    const share = Math.sqrt((works * 0.995) / (width * height));
    return Math.floor(Math.max(width, height) * share);
}
