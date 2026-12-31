// The engine: develops the photo on the graphics card, at whatever size and place is on show

import source from './develop.glsl?raw';
import shapeSource from './mask.glsl?raw';
import { bendOf, type Bend } from './bend.ts';
import { BARE, inkOf, matOf } from './border.ts';
import { CRYSTAL, PATCH, TONE_STEPS } from './grain.ts';
import { depthOf, reliefOf } from './clarity.ts';
import { sideOf, tableOf } from './films.ts';
import { framed, photoBox, type Frame, type Size } from './frame.ts';
import {
    floorOf,
    gather,
    glowInk,
    HALVES,
    LIGHT,
    lightSize,
    spreadOf,
} from './halation.ts';
import { isLit, isPicture, MOST_LAYERS, type Layer } from './layers.ts';
import { shown } from './light.ts';
import { gradeOf } from './grade.ts';
import {
    type Format,
    type Look,
    type Swatch,
    balanceOf,
    START,
} from './look.ts';
import { hazeOf } from './haze.ts';
import { fadeOf, pictureOf, type Grey } from './masks.ts';
import { flareOf } from './flare.ts';
import { glassOf } from './glass.ts';
import { leakOf } from './leak.ts';
import { rampOf, type Levels } from './preview.ts';
import { halved, type Deep } from './raw.ts';
import { MOST, pack } from './recolour.ts';
import { splitOf, splitReach, SPLITS } from './split.ts';
import { streakOf } from './streak.ts';
import { canHold } from './room.ts';
import { AMONG, APART, rimOf, turnOf } from './solarise.ts';
import {
    dayOn,
    drawDate,
    FACES,
    placeOf,
    tallFor,
    wordsOf,
    type Drawn,
} from './stamp.ts';
import { ORIGINAL, ownLight, styleOf } from './styles.ts';
import type { Day } from './taken.ts';

/** the part of the framed picture on show */
export interface View {
    /** its top left corner, in picture pixels */
    x: number;
    y: number;
    /** picture pixels to each one drawn */
    scale: number;
    /** the size to draw at */
    width: number;
    height: number;
    /** leaves off the border, to see the photo under it */
    bare?: boolean;
}

export interface Subject {
    /** the photo's true size, whatever the copies are */
    width: number;
    height: number;
    full: ImageBitmap | HTMLCanvasElement;
    /** drawn in place of `full`, as it holds more light */
    deep?: Deep | null;
    /** a smaller copy, for when the whole photo is on show */
    stage: HTMLCanvasElement;
    /** drawn in place of both while it's there, and changes all the time */
    live: HTMLCanvasElement | null;
    levels: Levels;
    /** when it was taken, for its date stamp */
    day?: Day | null;
}

export interface Engine {
    /** a look of null shows the photo untouched; `only` greys all but the colours a swatch reaches; `red` is a layer to show in red, by its id */
    draw(
        subject: Subject,
        frame: Frame,
        view: View,
        look: Look | null,
        back: [number, number, number],
        only: Swatch | null,
        red: number | null,
    ): void;
    /** the framed picture `long` pixels on its long side, a piece at a time; `onPart` hears 0-1 */
    /** a canvas for each page, left to right */
    print(
        subject: Subject,
        frame: Frame,
        look: Look,
        long: number,
        onPart: (done: number) => void,
    ): Promise<HTMLCanvasElement[]>;
    /** true while a look's effects are left out, as the shader for them is still being built */
    waitsFor(look: Look | null): boolean;
    /** hands over the grain once it has grown */
    load(grain: Uint8Array<ArrayBuffer>): void;
}

/** how much coarser each film looks than 35mm once enlarged to the same size */
const ENLARGED: Record<Format, number> = {
    '16mm': 2.2,
    '35mm': 1,
    '120': 0.55,
};

const VERTEX = `#version 300 es
void main() {
    vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
    gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

const KINDS = { film: 1, speckle: 2, dither: 3 } as const;
const WAYS = { light: 1, ink: 2, video: 3 } as const;

/** the glow's near and far parts, in thousandths of the picture's long side */
const GLOW = [5, 20] as const;
/** a texture, and the picture in it now */
interface Held {
    texture: WebGLTexture;
    image: Subject['full'] | null;
    /** how wide it really is, once made to fit */
    width: number;
}

/** the shader, whole or without its slow effects */
interface Build {
    program: WebGLProgram;
    places: Map<string, WebGLUniformLocation | null>;
    ready: boolean;
}

type Settings = Record<string, number | [number, number]>;

/** which texture each of the shader's pictures is in, in order */
const UNITS = [
    'uPhoto',
    'uRamp',
    'uGrain',
    'uLight',
    'uFilm',
    'uRelief',
    'uVeil',
    'uHeld',
    'uLights',
    'uStamp',
    'uMasks',
];
/** where a mask's picture goes while it's drawn */
const PICTURE_UNIT = UNITS.length;
/** the long side the masks are drawn at */
const MASKS = 1024;
const SHAPES = { linear: 1, radial: 2, alpha: 3, subject: 3 } as const;
/** how often to see whether a shader is built, in ms */
const LOOK_AGAIN = 50;
/** the long side a swirl's lights are gathered at */
const LIGHTS = 1536;
/** the biggest drawing held between passes, in pixels a side */
const MOST_HELD = 8192;
/** pieces this big, in pixels, when saving */
const PIECE = 2048;

/** true when a look has an effect that only the whole shader can draw */
const needsWhole = (look: Look | null): boolean =>
    look !== null &&
    (look.halationOn ||
        look.streak > 0 ||
        look.split > 0 ||
        look.flareOn ||
        look.oilOn ||
        look.prismOn ||
        look.diopterOn ||
        look.ribsOn ||
        look.leakOn ||
        !!styleOf(look.style).solar);

/** every number the shader needs for a look, by its name there */
export function settingsOf(
    { width, height }: Size,
    levels: Levels,
    look: Look | null,
): Settings {
    const style = look ? styleOf(look.style) : ORIGINAL;
    const long = Math.max(width, height);
    const film = look?.grain === 'film';
    // thousandths of the picture's long side, so every size of it matches
    const share =
        0.1 *
        10 ** ((look?.size ?? 0) / 100) *
        (film ? ENLARGED[look.format] : 1);
    const crystal = Math.max(0.5, (share * long) / 1000);
    return {
        uRange: levels.range,
        uGain: levels.range * 2 ** ((look?.exposure ?? 0) / 50 / 2.2),
        uContrast: 1 + (look?.contrast ?? 0) / 100,
        uLift: (look?.shadows ?? 0) / 200,
        uPull: (look?.highlights ?? 0) / 200,
        uDehaze: (look?.dehaze ?? 0) / 100,
        uDepth:
            depthOf(look?.clarity ?? 0) *
            levels.range *
            2 ** ((look?.exposure ?? 0) / 50 / 2.2),
        uBend: 2 ** (-(look?.midtones ?? 0) / 50) - 1,
        uSharpen: (look?.sharpen ?? 0) / 100,
        uMore: (look?.saturation ?? 0) / 100,
        uLevels: [levels.low, levels.high],
        uFilmLevels: ownLight(style) ? [0, 1] : [levels.low, levels.high],
        uShift: (look?.shift ?? 0) / 200,
        uStrength: (look?.strength ?? 0) / 100,
        uKeep: style.keep,
        uKeepReds: style.keepReds,
        uIsFilm: style.film ? 1 : 0,
        uRim:
            look && style.solar
                ? [rimOf(look), turnOf(look, levels.middle)]
                : [0, 0],
        uApart: long * APART,
        uAmong: style.solar ? long * AMONG : 0,
        uAmount: (look?.amount ?? 0) / 100,
        uRough: film ? look.roughness / 100 : 0,
        uStray: film && !style.oneLayer ? look.colour / 160 : 0,
        uTexels: CRYSTAL / crystal,
        uCrystal: crystal,
        uCell: Math.max(
            1,
            Math.round(((1 + (look?.size ?? 0) / 20) * long) / 1000),
        ),
    };
}

/** what each layer does, as the shader has it; a hidden one does nothing */
function packLayers(layers: readonly Layer[]): {
    light: Float32Array;
    rest: Float32Array;
    white: Float32Array;
    mask: Int32Array;
    count: number;
} {
    const [light, rest, white] = [0, 1, 2].map(
        () => new Float32Array(MOST_LAYERS * 4),
    ) as [Float32Array, Float32Array, Float32Array];
    const mask = new Int32Array(MOST_LAYERS);
    let count = 0;
    layers.forEach((layer, at) => {
        const { edits } = layer;
        // the rest would only slow it down
        if (layer.hidden || (!isLit(layer) && edits.filter === 100)) return;
        const i = count++;
        mask[i] = at;
        const gain = 2 ** (edits.exposure / 50 / 2.2);
        light.set(
            [
                gain,
                1 + edits.contrast / 100,
                edits.shadows / 200,
                edits.highlights / 200,
            ],
            i * 4,
        );
        rest.set(
            [
                2 ** (-edits.midtones / 50) - 1,
                edits.saturation / 100,
                depthOf(edits.clarity) * gain,
                edits.filter / 100,
            ],
            i * 4,
        );
        white.set([...balanceOf(edits), isLit(layer) ? 1 : 0], i * 4);
    });
    return { light, rest, white, mask, count };
}

/** null when the browser has no WebGL 2; `onReady` asks for a fresh drawing */
export function buildEngine(
    canvas: HTMLCanvasElement,
    onReady: () => void,
): Engine | null {
    const found = canvas.getContext('webgl2', {
        alpha: false,
        antialias: false,
        depth: false,
    });
    if (!found) return null;
    const gl = found;

    let grain: Uint8Array<ArrayBuffer> | null = null;
    // the quick one is built first, as the whole one can take many seconds
    let quick: Build;
    let whole: Build | null;
    /** the one that's drawing */
    let using: Build;
    /** lets shaders be built without holding up the page */
    let aside: KHR_parallel_shader_compile | null;
    /** true once a look has needed the whole one */
    let wanted = false;
    /** what shows past the photo's edges */
    let behind: [number, number, number] = [0, 0, 0];
    /** the whole photo and its smaller copy, so going up close is instant */
    let photos: Record<'full' | 'stage', Held>;
    let rampTexture: WebGLTexture;
    let grainTexture: WebGLTexture;
    /** the bright light in a photo, only gathered once something glows */
    let light: {
        texture: WebGLTexture;
        image: Subject['full'] | null;
        pixels: ImageData | null;
        /** the settings it was gathered with */
        as: string;
    };
    let heldRamp: Float32Array | null = null;
    let filmTexture: WebGLTexture;
    let heldFilm: Uint8Array | null = null;
    let relief: { texture: WebGLTexture; image: Subject['full'] | null };
    let veil: typeof relief;
    let hasGrain = false;
    /** the date as it was last written */
    let date: { texture: WebGLTexture; as: string; drawn: Drawn | null };
    /** the photo with its colours done, for the effects that move it */
    let heldColours: {
        texture: WebGLTexture;
        target: WebGLFramebuffer;
        as: string;
    };
    /** the photo's lights as each copy in a swirl has them, already streaked */
    let lights: {
        /** as they were found, before they streak */
        plain: { texture: WebGLTexture; target: WebGLFramebuffer };
        texture: WebGLTexture;
        target: WebGLFramebuffer;
        size: string;
        subject: Subject['full'] | null;
        as: string;
    };
    /** how much of each layer falls on each place, a layer to a channel */
    let masks: {
        texture: WebGLTexture;
        target: WebGLFramebuffer;
        /** built once a layer needs it */
        program: WebGLProgram | null;
        places: Map<string, WebGLUniformLocation | null>;
        size: string;
        stage: HTMLCanvasElement | null;
        /** each channel as it was last drawn */
        as: string[];
        picture: { texture: WebGLTexture; image: Grey | null };
    };
    /** half floats keep smooth skies smooth, where they can be drawn to */
    let deep = false;

    const place = (name: string): WebGLUniformLocation | null => {
        const { program, places } = using;
        if (!places.has(name))
            places.set(name, gl.getUniformLocation(program, name));
        return places.get(name)!;
    };
    const flat = (unit: number, texture: WebGLTexture): void => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, texture);
    };

    function compile(kind: number, text: string): WebGLShader {
        const shader = gl.createShader(kind)!;
        gl.shaderSource(shader, text);
        gl.compileShader(shader);
        if (
            !gl.getShaderParameter(shader, gl.COMPILE_STATUS) &&
            !gl.isContextLost()
        )
            throw new Error(gl.getShaderInfoLog(shader) ?? 'bad shader');
        return shader;
    }

    /** starts building the shader; asking anything of it before it's ready would hold up the page */
    function begin(all: boolean): Build {
        const program = gl.createProgram();
        gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
        gl.attachShader(
            program,
            compile(
                gl.FRAGMENT_SHADER,
                source
                    .replace('MOST_SWATCHES', `${MOST}`)
                    .replace('MOST_LAYERS', `${MOST_LAYERS}`)
                    .replace('IS_WHOLE', `${all}`),
            ),
        );
        gl.linkProgram(program);
        return { program, places: new Map(), ready: false };
    }

    const isReady = (build: Build): boolean =>
        (build.ready ||=
            !aside ||
            !!gl.getProgramParameter(
                build.program,
                aside.COMPLETION_STATUS_KHR,
            ));

    /** the shader a look is drawn with, for now or once everything is built; null when there's none yet */
    function buildFor(look: Look | null, patient = false): Build | null {
        if (needsWhole(look)) {
            if (whole && isReady(whole)) return whole;
            if (!wanted) {
                wanted = true;
                if (!aside) setTimeout(watch, LOOK_AGAIN);
            }
            if (patient) return null;
        }
        return isReady(quick) ? quick : null;
    }

    function use(build: Build): void {
        gl.useProgram(build.program);
        using = build;
        if (build.places.size) return;
        UNITS.forEach((name, unit) => gl.uniform1i(place(name), unit));
    }

    /**
     * builds the whole shader once the quick one is done, and asks for a fresh drawing after each.
     * Where it can't be built aside, as in Firefox, it waits until it's wanted, or the page would freeze on opening
     */
    function watch(): void {
        if (gl.isContextLost()) return;
        if (!whole && isReady(quick)) {
            if (aside || wanted) whole = begin(true);
            onReady();
            if (!whole) return;
        }
        if (whole && isReady(whole)) return onReady();
        setTimeout(watch, LOOK_AGAIN);
    }

    function setUp(): void {
        aside = gl.getExtension('KHR_parallel_shader_compile');
        quick = begin(false);
        whole = null;
        wanted = false;
        setTimeout(watch);
        photos = {
            full: { texture: gl.createTexture(), image: null, width: 1 },
            stage: { texture: gl.createTexture(), image: null, width: 1 },
        };
        rampTexture = gl.createTexture();
        grainTexture = gl.createTexture();
        light = {
            texture: gl.createTexture(),
            image: null,
            pixels: null,
            as: '',
        };
        heldRamp = null;
        filmTexture = gl.createTexture();
        heldFilm = null;
        relief = { texture: gl.createTexture(), image: null };
        veil = { texture: gl.createTexture(), image: null };
        date = { texture: gl.createTexture(), as: '', drawn: null };
        heldColours = {
            texture: gl.createTexture(),
            target: gl.createFramebuffer(),
            as: '',
        };
        lights = {
            plain: {
                texture: gl.createTexture(),
                target: gl.createFramebuffer(),
            },
            texture: gl.createTexture(),
            target: gl.createFramebuffer(),
            size: '',
            subject: null,
            as: '',
        };
        masks = {
            texture: gl.createTexture(),
            target: gl.createFramebuffer(),
            program: null,
            places: new Map(),
            size: '',
            stage: null,
            as: [],
            picture: { texture: gl.createTexture(), image: null },
        };
        deep =
            gl.getExtension('EXT_color_buffer_float') !== null ||
            gl.getExtension('EXT_color_buffer_half_float') !== null;
        hasGrain = false;

        for (const texture of [
            photos.full.texture,
            photos.stage.texture,
            rampTexture,
            light.texture,
            relief.texture,
            veil.texture,
            heldColours.texture,
            lights.texture,
            lights.plain.texture,
            date.texture,
            masks.picture.texture,
        ]) {
            flat(0, texture);
            for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
                gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        }
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        sowGrain();
    }

    /** the date in the picture's corner, or on its border */
    function holdDate(
        subject: Subject,
        frame: Frame,
        view: View,
        shows: boolean,
        printing: boolean,
    ): void {
        const { stamp } = frame;
        const day = shows ? dayOn(stamp, subject.day ?? null) : null;
        // a crop's drag hides the border, and the date on it
        const hidden = view.bare && !!FACES[stamp.face].card;
        gl.uniform1i(
            place('uStampAs'),
            day && !hidden ? WAYS[FACES[stamp.face].as] : 0,
        );
        if (!day || hidden) return;
        const words = wordsOf(stamp.face, stamp.order, day);
        const picture = framed(subject, frame);
        const mat = matOf(
            picture,
            view.bare ? BARE : frame.border,
            frame.pages,
        );
        const at = placeOf(stamp, words, picture, mat);
        const as = `${stamp.face} ${words}`;
        const tall = tallFor(at.height / view.scale, printing);
        flat(UNITS.indexOf('uStamp'), date.texture);
        if (date.as !== as || !date.drawn || date.drawn.tall < tall) {
            date.drawn = drawDate(stamp.face, words, tall);
            date.as = as;
            gl.texImage2D(
                gl.TEXTURE_2D,
                0,
                gl.RG8,
                date.drawn.width,
                date.drawn.height,
                0,
                gl.RG,
                gl.UNSIGNED_BYTE,
                date.drawn.data,
            );
            gl.generateMipmap(gl.TEXTURE_2D);
            gl.texParameteri(
                gl.TEXTURE_2D,
                gl.TEXTURE_MIN_FILTER,
                gl.LINEAR_MIPMAP_LINEAR,
            );
        }
        const { drawn } = date;
        const each = at.height / drawn.tall;
        const { colour, halo = [0, 0] } = FACES[stamp.face];
        gl.uniform4f(
            place('uStampAt'),
            at.left - drawn.pad * each,
            at.top - drawn.pad * each,
            drawn.width * each,
            drawn.height * each,
        );
        gl.uniform3f(place('uStampInk'), ...colour);
        gl.uniform2f(place('uStampHalo'), 1 + halo[0], halo[1] * 1.6);
    }

    function sowGrain(): void {
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, grainTexture);
        if (!grain) return;
        gl.texStorage3D(
            gl.TEXTURE_2D_ARRAY,
            Math.log2(PATCH) + 1,
            gl.RG8,
            PATCH,
            PATCH,
            TONE_STEPS,
        );
        gl.texSubImage3D(
            gl.TEXTURE_2D_ARRAY,
            0,
            0,
            0,
            0,
            PATCH,
            PATCH,
            TONE_STEPS,
            gl.RG,
            gl.UNSIGNED_BYTE,
            grain,
        );
        // smaller copies average the grain, just as shrinking the photo would
        gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
        gl.texParameteri(
            gl.TEXTURE_2D_ARRAY,
            gl.TEXTURE_MIN_FILTER,
            gl.LINEAR_MIPMAP_LINEAR,
        );
        hasGrain = true;
    }

    function holdPhoto(
        which: keyof typeof photos,
        image: Subject['full'],
        changing: boolean,
        deep: Deep | null = null,
    ): void {
        const held = photos[which];
        flat(0, held.texture);
        if (held.image === image && !changing) return;
        const most = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
        if (deep) {
            let fits = deep;
            while (Math.max(fits.width, fits.height) > most)
                fits = halved(fits);
            gl.texImage2D(
                gl.TEXTURE_2D,
                0,
                gl.RGB10_A2,
                fits.width,
                fits.height,
                0,
                gl.RGBA,
                gl.UNSIGNED_INT_2_10_10_10_REV,
                fits.data,
            );
            readyHeld(held, image, fits.width);
            return;
        }
        let over = Math.max(image.width, image.height) / most;
        while (
            over > 1 &&
            !canHold({
                width: Math.floor(image.width / over),
                height: Math.floor(image.height / over),
            })
        )
            over *= 1.25;
        let fits: Subject['full'] = image;
        if (over > 1) {
            fits = document.createElement('canvas');
            fits.width = Math.floor(image.width / over);
            fits.height = Math.floor(image.height / over);
            fits.getContext('2d')?.drawImage(
                image,
                0,
                0,
                fits.width,
                fits.height,
            );
        }
        gl.texImage2D(
            gl.TEXTURE_2D,
            0,
            gl.RGBA,
            gl.RGBA,
            gl.UNSIGNED_BYTE,
            fits,
        );
        readyHeld(held, image, fits.width);
    }

    function readyHeld(held: Held, image: Subject['full'], width: number) {
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(
            gl.TEXTURE_2D,
            gl.TEXTURE_MIN_FILTER,
            gl.LINEAR_MIPMAP_LINEAR,
        );
        held.width = width;
        held.image = image;
    }

    function holdLight(
        image: HTMLCanvasElement,
        range: number,
        look: Look,
    ): void {
        flat(3, light.texture);
        const { own } = look;
        const as = `${look.threshold} ${own}`;
        if (light.image === image && light.as === as) return;
        if (light.image !== image) {
            const small = document.createElement('canvas');
            const { width, height } = lightSize(image);
            small.width = width;
            small.height = height;
            const ctx = small.getContext('2d', { willReadFrequently: true });
            if (!ctx) return;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(image, 0, 0, width, height);
            const pixels = ctx.getImageData(0, 0, width, height);
            light.pixels = range > 1 ? shown(pixels, range) : pixels;
            light.image = image;
        }
        light.as = as;
        const { width, height, sizes } = gather(
            light.pixels!,
            floorOf(look),
            own,
        );
        sizes.forEach((size, n) =>
            gl.texImage2D(
                gl.TEXTURE_2D,
                n,
                own ? gl.RGB16F : gl.R16F,
                width >> n,
                height >> n,
                0,
                own ? gl.RGB : gl.RED,
                gl.FLOAT,
                size,
            ),
        );
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, sizes.length - 1);
        gl.texParameteri(
            gl.TEXTURE_2D,
            gl.TEXTURE_MIN_FILTER,
            gl.LINEAR_MIPMAP_NEAREST,
        );
    }

    function holdRelief(image: HTMLCanvasElement): void {
        flat(5, relief.texture);
        if (relief.image === image) return;
        const { width, height, data, broad } = reliefOf(image);
        const both = new Float32Array(data.length * 2);
        for (let i = 0; i < data.length; i++) {
            both[i * 2] = data[i]!;
            both[i * 2 + 1] = broad[i]!;
        }
        gl.texImage2D(
            gl.TEXTURE_2D,
            0,
            gl.RG16F,
            width,
            height,
            0,
            gl.RG,
            gl.FLOAT,
            both,
        );
        relief.image = image;
    }

    function holdPicture(picture: Grey): void {
        flat(PICTURE_UNIT, masks.picture.texture);
        if (masks.picture.image === picture) return;
        gl.texImage2D(
            gl.TEXTURE_2D,
            0,
            gl.R8,
            picture.width,
            picture.height,
            0,
            gl.RED,
            gl.UNSIGNED_BYTE,
            picture.data,
        );
        masks.picture.image = picture;
    }

    /** draws whichever masks have changed. It leaves another shader in use */
    function holdMasks(subject: Subject, look: Look, bend: Bend | null): void {
        const layers = look.layers.slice(0, MOST_LAYERS);
        if (!layers.length) return;
        const long = Math.max(subject.width, subject.height);
        const sides = [subject.width / long, subject.height / long] as const;
        const most = Math.min(MASKS, long);
        const [width, height] = sides.map((v) =>
            Math.max(1, Math.round(v * most)),
        ) as [number, number];
        const sheets = Math.ceil(layers.length / 4);
        const size = `${width} ${height} ${sheets}`;
        gl.activeTexture(gl.TEXTURE0 + UNITS.indexOf('uMasks'));
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, masks.texture);
        if (masks.size !== size) {
            gl.texImage3D(
                gl.TEXTURE_2D_ARRAY,
                0,
                gl.RGBA8,
                width,
                height,
                sheets,
                0,
                gl.RGBA,
                gl.UNSIGNED_BYTE,
                null,
            );
            for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
                gl.texParameteri(gl.TEXTURE_2D_ARRAY, side, gl.CLAMP_TO_EDGE);
            gl.texParameteri(
                gl.TEXTURE_2D_ARRAY,
                gl.TEXTURE_MIN_FILTER,
                gl.LINEAR,
            );
            masks.size = size;
            masks.as = [];
        }
        if (masks.stage !== subject.stage) masks.as = [];
        masks.stage = subject.stage;
        const now = layers.map(({ shapes, invert }) =>
            JSON.stringify([
                shapes,
                invert,
                shapes.some(({ kind }) => isPicture(kind)) && bend?.to,
            ]),
        );
        if (now.every((as, i) => masks.as[i] === as)) return;

        if (!masks.program) {
            const program = gl.createProgram();
            gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
            gl.attachShader(program, compile(gl.FRAGMENT_SHADER, shapeSource));
            gl.linkProgram(program);
            masks.program = program;
        }
        const { program, places: known } = masks;
        // asking the graphics card holds everything up, so only once
        const at = (name: string): WebGLUniformLocation | null => {
            if (!known.has(name))
                known.set(name, gl.getUniformLocation(program, name));
            return known.get(name)!;
        };
        gl.useProgram(program);
        gl.uniform1i(at('uPicture'), PICTURE_UNIT);
        gl.uniform2f(at('uSpan'), width, height);
        gl.uniform2f(at('uSides'), ...sides);
        gl.uniform1i(at('uBent'), bend ? 1 : 0);
        if (bend) gl.uniformMatrix3fv(at('uStraight'), false, bend.to);
        const places = {
            kind: at('uKind'),
            at: at('uAt'),
            round: at('uRound'),
            way: at('uWay'),
        };

        const before = gl.getParameter(
            gl.FRAMEBUFFER_BINDING,
        ) as WebGLFramebuffer | null;
        gl.bindFramebuffer(gl.FRAMEBUFFER, masks.target);
        gl.viewport(0, 0, width, height);
        gl.enable(gl.BLEND);
        layers.forEach(({ shapes, invert }, i) => {
            if (masks.as[i] === now[i]) return;
            gl.framebufferTextureLayer(
                gl.FRAMEBUFFER,
                gl.COLOR_ATTACHMENT0,
                masks.texture,
                0,
                Math.floor(i / 4),
            );
            const [r, g, b, a] = [0, 1, 2, 3].map((c) => c === i % 4) as [
                boolean,
                boolean,
                boolean,
                boolean,
            ];
            gl.colorMask(r, g, b, a);
            const start = shapes[0]?.cut ? 1 : 0;
            gl.clearColor(start, start, start, start);
            gl.clear(gl.COLOR_BUFFER_BIT);
            for (const shape of shapes) {
                if (isPicture(shape.kind)) {
                    const picture = pictureOf(shape, subject);
                    if (!picture) continue;
                    holdPicture(picture);
                }
                const turn = (shape.turn * Math.PI) / 180;
                gl.uniform1i(places.kind, SHAPES[shape.kind]);
                gl.uniform4f(
                    places.at,
                    shape.x * sides[0],
                    shape.y * sides[1],
                    shape.bx * sides[0],
                    shape.by * sides[1],
                );
                gl.uniform3f(places.round, shape.rx, shape.ry, fadeOf(shape));
                gl.uniform2f(places.way, Math.cos(turn), Math.sin(turn));
                gl.blendEquation(shape.cut ? gl.FUNC_ADD : gl.MAX);
                gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_COLOR);
                gl.drawArrays(gl.TRIANGLES, 0, 3);
            }
            if (!invert) return;
            gl.uniform1i(places.kind, 0);
            gl.blendEquation(gl.FUNC_ADD);
            gl.blendFunc(gl.ONE_MINUS_DST_COLOR, gl.ZERO);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
        });
        gl.disable(gl.BLEND);
        gl.colorMask(true, true, true, true);
        gl.bindFramebuffer(gl.FRAMEBUFFER, before);
        masks.as = now;
    }

    function holdHaze(image: HTMLCanvasElement): void {
        flat(6, veil.texture);
        const haze = hazeOf(image);
        gl.uniform3f(place('uAir'), ...haze.air);
        if (veil.image === image) return;
        gl.texImage2D(
            gl.TEXTURE_2D,
            0,
            gl.RG16F,
            haze.width,
            haze.height,
            0,
            gl.RG,
            gl.FLOAT,
            haze.veil,
        );
        veil.image = image;
    }

    function holdRamp(look: Look | null, middle: number): void {
        flat(1, rampTexture);
        const style = look ? styleOf(look.style) : ORIGINAL;
        const ramp = rampOf(style, look ?? START, middle);
        if (heldRamp === ramp) return;
        const inks = Uint8Array.from(ramp, (v) => Math.round(v * 255));
        gl.texImage2D(
            gl.TEXTURE_2D,
            0,
            gl.RGB,
            256,
            1,
            0,
            gl.RGB,
            gl.UNSIGNED_BYTE,
            inks,
        );
        heldRamp = ramp;
    }

    function holdFilm(table: Uint8Array<ArrayBuffer>): void {
        gl.activeTexture(gl.TEXTURE4);
        gl.bindTexture(gl.TEXTURE_3D, filmTexture);
        if (heldFilm === table) return;
        const side = sideOf(table);
        gl.texImage3D(
            gl.TEXTURE_3D,
            0,
            gl.RGB8,
            side,
            side,
            side,
            0,
            gl.RGB,
            gl.UNSIGNED_BYTE,
            table,
        );
        for (const edge of [
            gl.TEXTURE_WRAP_S,
            gl.TEXTURE_WRAP_T,
            gl.TEXTURE_WRAP_R,
        ])
            gl.texParameteri(gl.TEXTURE_3D, edge, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        heldFilm = table;
    }

    const put = (settings: Settings): void => {
        for (const [name, value] of Object.entries(settings))
            if (typeof value === 'number') gl.uniform1f(place(name), value);
            else gl.uniform2f(place(name), ...value);
    };

    /** in steps of 32, so pieces saved side by side shrink the same way through the glass */
    const evened = (v: number): number => Math.ceil(v / 32 - 1e-6) * 32;

    /** a texture to draw on, ready for the size given */
    function drawOnto(
        unit: number,
        {
            texture,
            target,
        }: { texture: WebGLTexture; target: WebGLFramebuffer },
        width: number,
        height: number,
        fresh: boolean,
        pass: number,
    ): void {
        flat(unit, texture);
        if (fresh)
            gl.texImage2D(
                gl.TEXTURE_2D,
                0,
                deep ? gl.RGBA16F : gl.RGBA8,
                width,
                height,
                0,
                gl.RGBA,
                deep ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE,
                null,
            );
        gl.texParameteri(
            gl.TEXTURE_2D,
            gl.TEXTURE_MIN_FILTER,
            gl.LINEAR_MIPMAP_LINEAR,
        );
        // it can't be read while it's drawn to
        gl.bindTexture(gl.TEXTURE_2D, null);
        const before = gl.getParameter(
            gl.FRAMEBUFFER_BINDING,
        ) as WebGLFramebuffer | null;
        gl.bindFramebuffer(gl.FRAMEBUFFER, target);
        gl.framebufferTexture2D(
            gl.FRAMEBUFFER,
            gl.COLOR_ATTACHMENT0,
            gl.TEXTURE_2D,
            texture,
            0,
        );
        gl.viewport(0, 0, width, height);
        gl.uniform1i(place('uPass'), pass);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindFramebuffer(gl.FRAMEBUFFER, before);
        flat(unit, texture);
        gl.generateMipmap(gl.TEXTURE_2D);
    }

    /** gathers the whole picture's lights, the same whatever part of it is on show */
    function holdLights(
        subject: Subject,
        frame: Frame,
        look: Look,
        lodAt: (scale: number) => number,
    ): void {
        const image = subject.live ?? subject.full;
        const as = JSON.stringify([look, frame]);
        if (!subject.live && lights.subject === image && lights.as === as) {
            flat(8, lights.texture);
            return;
        }
        const picture = framed(subject, frame);
        const step = Math.max(
            1,
            Math.max(picture.width, picture.height) / LIGHTS,
        );
        const width = Math.ceil(picture.width / step);
        const height = Math.ceil(picture.height / step);
        const size = `${width} ${height}`;
        put({
            uCorner: [0, 0],
            uScale: step,
            uHigh: 0,
            uUp: 1,
            uPhotoLod: lodAt(step),
            uHeldFrom: [0, 0],
            uHeldSpan: [width * step, height * step],
            uHeldScale: step,
        });
        const fresh = lights.size !== size;
        drawOnto(7, heldColours, width, height, heldColours.as !== size, 1);
        heldColours.as = size;
        drawOnto(8, lights.plain, width, height, fresh, 4);
        drawOnto(7, lights, width, height, fresh, 3);
        flat(8, lights.texture);
        lights.size = size;
        lights.subject = image;
        lights.as = as;
    }

    /** draws the colours alone, as far round the view as anything moves. Every other setting must be in place */
    function holdColours(
        subject: Subject,
        frame: Frame,
        view: View,
        reach: [number, number],
        lodAt: (scale: number) => number,
    ): void {
        const picture = framed(subject, frame);
        const all = photoBox(subject, frame);
        // zoomed right in, the photo's own pixels are all there is to hold
        const scale = Math.max(1, view.scale);
        const right = view.x + view.width * view.scale;
        const low = view.y + view.height * view.scale;
        const [midX, midY] = [picture.width / 2, picture.height / 2];
        // whole pixels out from the view, so what doesn't move stays sharp, but no further than the photo goes
        const out = (far: number, room: number): number =>
            evened(Math.max(0, Math.min(far, room) / scale) + 4) * scale;
        let x = view.x - out(reach[0], view.x - midX - all.left);
        let y = view.y - out(reach[1], view.y - midY - all.top);
        if (view.scale < 1) [x, y] = [Math.floor(x), Math.floor(y)];
        const wide =
            evened(
                (right + out(reach[0], all.right + midX - right) - x) / scale,
            ) * scale;
        const high =
            evened((low + out(reach[1], all.bottom + midY - low) - y) / scale) *
            scale;
        const most = Math.min(
            MOST_HELD,
            gl.getParameter(gl.MAX_TEXTURE_SIZE) as number,
        );
        const step = Math.max(scale, wide / most, high / most);
        const width = Math.min(most, Math.ceil(wide / step));
        const height = Math.min(most, Math.ceil(high / step));

        const as = `${width} ${height}`;
        put({
            uCorner: [x, y],
            uScale: step,
            uHigh: 0,
            uUp: 1,
            uPhotoLod: lodAt(step),
        });
        drawOnto(7, heldColours, width, height, heldColours.as !== as, 1);
        heldColours.as = as;
        gl.uniform1i(place('uPass'), 2);
        put({
            uHeldFrom: [x, y],
            uHeldSpan: [width * step, height * step],
            uHeldScale: step,
        });
    }

    /** draws to whatever is bound; `up` is false when rows should run downwards */
    function develop(
        subject: Subject,
        frame: Frame,
        view: View,
        look: Look | null,
        up: boolean,
        only: Swatch | null = null,
        red: number | null = null,
    ): void {
        const build = buildFor(look);
        if (!build) return;
        const bend = bendOf(frame.tip, subject);
        if (look) holdMasks(subject, look, bend);
        use(build);
        gl.uniform3f(place('uBack'), ...behind);
        const picture = framed(subject, frame);
        const border = view.bare ? BARE : frame.border;
        const mat = matOf(picture, border, frame.pages);
        gl.uniform4f(
            place('uMat'),
            mat.left,
            mat.top,
            mat.left + mat.width,
            mat.top + mat.height,
        );
        gl.uniform3f(place('uMatInk'), ...inkOf(border));
        holdDate(subject, frame, view, look !== null && !only, !up);
        // the smaller copy will do until we need more detail than it has
        const which =
            !subject.live &&
            // a RAW's smaller copy is too coarse to be brightened much
            (subject.deep ||
                view.scale <
                    (subject.width / subject.stage.width) * (bend?.most ?? 1))
                ? 'full'
                : 'stage';
        holdPhoto(
            which,
            subject.live ?? subject[which],
            !!subject.live,
            subject.live ? null : (subject.deep ?? null),
        );
        holdRamp(look, subject.levels.middle);
        const film = look && styleOf(look.style).film;
        if (film) holdFilm(tableOf(film, look));
        const oily = look !== null && !only && look.oilOn && look.oil > 0;
        const layers = look?.layers.slice(0, MOST_LAYERS) ?? [];
        // the grey view is for judging what a swatch reaches
        const { light, rest, white, mask, count } = packLayers(layers);
        gl.uniform1i(place('uLayers'), only ? 0 : count);
        gl.uniform1i(place('uSheets'), Math.ceil(layers.length / 4));
        if (count) {
            gl.uniform1iv(place('uLayerMask'), mask);
            gl.uniform4fv(place('uLayerLight'), light);
            gl.uniform4fv(place('uLayerRest'), rest);
            gl.uniform4fv(place('uLayerWhite'), white);
        }
        const indexOf = (id: number | null | undefined): number =>
            layers.findIndex((layer) => layer.id === id);
        gl.uniform1i(place('uReddened'), indexOf(red));
        gl.uniform1i(place('uSubject'), indexOf(look?.subject));
        gl.uniform1i(place('uSubjectOnly'), look?.subjectOnly ? 1 : 0);
        const shaped = layers.some((l) => !l.hidden && l.edits.clarity);
        if (look?.clarity || oily || shaped) holdRelief(subject.stage);
        gl.uniform3f(
            place('uOil'),
            oily ? look.oil / 100 : 0,
            (look?.oilBands ?? 0) / 100,
            (look?.oilHue ?? 0) / 100,
        );
        if (look?.dehaze) holdHaze(subject.stage);

        gl.uniform3f(place('uWhite'), ...balanceOf(look ?? START));
        const swatches = look ? (only ? [only] : look.swatches) : [];
        gl.uniform1i(place('uSwatches'), Math.min(MOST, swatches.length));
        gl.uniform1i(place('uOnly'), only ? 1 : 0);
        if (swatches.length) {
            const { picks, tweaks } = pack(swatches);
            gl.uniform4fv(place('uPicks'), picks);
            gl.uniform3fv(place('uTweaks'), tweaks);
        }

        const grade = look && !only ? gradeOf(look) : null;
        gl.uniform1i(place('uGraded'), grade ? 1 : 0);
        if (grade) {
            gl.uniform3fv(place('uTints'), grade.tints);
            gl.uniform3f(
                place('uRegions'),
                grade.middle,
                grade.soft,
                grade.vivid,
            );
        }

        const kind =
            look?.grainOn &&
            look.amount > 0 &&
            (hasGrain || look.grain === 'dither')
                ? KINDS[look.grain]
                : 0;
        gl.uniform1i(place('uKind'), kind);
        const glows =
            look !== null && look.halationOn && look.halation + look.mist > 0;
        if (glows) {
            holdLight(subject.stage, subject.levels.range, look);
            gl.uniform3f(place('uGlowTint'), ...glowInk(look));
        }
        // small film is enlarged more, and its glow with it
        const spread =
            ((glows ? spreadOf(look) : 1) *
                (look?.grain === 'film' ? ENLARGED[look.format] : 1) *
                Math.max(picture.width, picture.height) *
                LIGHT) /
            Math.max(subject.width, subject.height) /
            1000;
        // smoothed, each size of the light spreads about 0.76 of its own pixels
        const size = (share: number): number =>
            Math.min(HALVES, Math.max(0, Math.log2((share * spread) / 0.76)));
        gl.uniformMatrix2fv(place('uTurn'), false, picture.turn);
        if (bend) gl.uniformMatrix3fv(place('uStraight'), false, bend.to);
        const flare = look && !only ? flareOf(look, subject, frame) : null;
        gl.uniform1i(place('uFlares'), flare?.kind ?? 0);
        if (flare) {
            gl.uniform2f(place('uFlareAt'), ...flare.at);
            gl.uniform4f(
                place('uFlare'),
                flare.bright,
                flare.size,
                flare.hue,
                flare.vivid,
            );
            gl.uniform3f(place('uFlareInk'), ...flare.ink);
        }
        const leak = look && !only ? leakOf(look, picture) : null;
        gl.uniform1i(place('uLeaks'), leak ? 1 : 0);
        if (leak) {
            gl.uniform4f(place('uLeak'), ...leak.side, leak.edge, leak.reach);
            gl.uniform2f(place('uLeakKind'), leak.light, leak.shape);
            gl.uniform3f(place('uLeakInk'), ...leak.ink);
        }
        const long = Math.max(picture.width, picture.height);
        const split = look ? splitOf(look, long) : ([0, 0] as [number, number]);
        const streak = look
            ? streakOf(look, long)
            : ([0, 0] as [number, number]);
        const lodAt = (scale: number): number =>
            Math.max(
                0,
                Math.log2((scale * photos[which].width) / subject.width),
            );
        const glass = look && !only ? glassOf(look, subject, frame) : null;
        gl.uniform4f(place('uPrism'), ...(glass?.prism ?? [0, 0, 1, 0]));
        gl.uniform3f(place('uSlices'), ...(glass?.slices ?? [0, 0, 0]));
        gl.uniform4f(place('uDiopter'), ...(glass?.diopter ?? [1, 0, 0, 1]));
        gl.uniform2f(place('uCloser'), ...(glass?.closer ?? [0, 0]));
        gl.uniform4f(place('uRibs'), ...(glass?.ribs ?? [1, 0, 1, 0]));
        gl.uniform1i(place('uSplitKind'), SPLITS[look?.splitKind ?? 'shift']);
        gl.uniform4f(place('uSwirl'), ...(glass?.swirl ?? [0, 1, 0, 0]));
        const bends = (glass?.reach ?? 0) * long;
        const parted = look ? splitReach(look, long) : [0, 0];
        const settings: Settings = {
            uPicture: [picture.width, picture.height],
            uVignette: look?.vignetteOn && !only ? look.vignette / 100 : 0,
            uVignetteFrom: 0.9 - (look?.vignetteSize ?? 0) * 0.009,
            uVignetteSoft: 0.15 + (look?.vignetteSoft ?? 0) * 0.0085,
            uSplit: split,
            uStreak: streak,
            ...settingsOf(picture, subject.levels, look),
            uSize: [subject.width, subject.height],
            uFrom: picture.from,
            uStraightArea: bend?.area ?? 0,
            uGlow: glows ? (look.halation / 100) * 8 : 0,
            uMist: glows ? look.mist / 100 : 0,
            uGlowOwn: look?.own ? 1 : 0,
            uThreshold: glows ? floorOf(look) : 0.5,
            uGlowSizes: [size(GLOW[0]), size(GLOW[1])],
        };
        put(settings);
        if (look && glass?.swirl[0]) {
            const wide = framed(subject, frame);
            const step = Math.max(1, long / LIGHTS);
            put({
                uLightsSpan: [
                    Math.ceil(wide.width / step) * step,
                    Math.ceil(wide.height / step) * step,
                ],
                uLightsScale: step,
            });
            holdLights(subject, frame, look, lodAt);
        }
        // the shutter's effects come after the colours
        if (look && (look.streak || look.split || glass?.deep))
            holdColours(
                subject,
                frame,
                view,
                [
                    Math.abs(streak[0]) + parted[0]! + bends,
                    Math.abs(streak[1]) + parted[1]! + bends,
                ],
                lodAt,
            );
        else gl.uniform1i(place('uPass'), 0);
        gl.viewport(0, 0, view.width, view.height);
        put({
            uCorner: [view.x, view.y],
            uScale: view.scale,
            uHigh: up ? view.height : 0,
            uUp: up ? -1 : 1,
            uPhotoLod: lodAt(view.scale),
        });
        gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
    canvas.addEventListener('webglcontextrestored', () => {
        setUp();
        onReady();
    });
    setUp();

    return {
        waitsFor: (look) => needsWhole(look) && !buildFor(look, true),
        load: (grown) => {
            grain = grown;
            if (gl.isContextLost()) return;
            sowGrain();
            onReady();
        },
        draw: (subject, frame, view, look, back, only, red) => {
            if (gl.isContextLost()) return;
            if (canvas.width !== view.width) canvas.width = view.width;
            if (canvas.height !== view.height) canvas.height = view.height;
            behind = back;
            develop(subject, frame, view, look, true, only, red);
        },
        print: async (subject, frame, look, long, onPart) => {
            while (!buildFor(look, true)) {
                if (gl.isContextLost()) throw new Error('lost the engine');
                await new Promise((next) => setTimeout(next, LOOK_AGAIN));
            }
            const whole = matOf(
                framed(subject, frame),
                frame.border,
                frame.pages,
            );
            const page = whole.width / frame.pages;
            const scale = Math.max(1, Math.max(page, whole.height) / long);
            const wide = Math.max(1, Math.round(page / scale));
            const high = Math.max(1, Math.round(whole.height / scale));
            // each page starts exactly where the last one stops
            const left =
                whole.left + (whole.width - wide * frame.pages * scale) / 2;
            const papers = Array.from({ length: frame.pages }, () => {
                const paper = document.createElement('canvas');
                paper.width = wide;
                paper.height = high;
                return paper;
            });
            const across = Math.ceil(wide / PIECE);
            const down = Math.ceil(high / PIECE);
            const each = across * down;
            for (let n = 0; n < each * frame.pages; n++) {
                const on = Math.floor(n / each);
                const ctx = papers[on]!.getContext('2d');
                if (!ctx) throw new Error('no paper');
                const i = n % each;
                if (gl.isContextLost()) throw new Error('lost the engine');
                const x = (i % across) * PIECE;
                const y = Math.floor(i / across) * PIECE;
                const width = Math.min(PIECE, wide - x);
                const height = Math.min(PIECE, high - y);
                const piece = new ImageData(width, height);

                const target = gl.createFramebuffer();
                const store = gl.createRenderbuffer();
                gl.bindFramebuffer(gl.FRAMEBUFFER, target);
                gl.bindRenderbuffer(gl.RENDERBUFFER, store);
                gl.renderbufferStorage(
                    gl.RENDERBUFFER,
                    gl.RGBA8,
                    width,
                    height,
                );
                gl.framebufferRenderbuffer(
                    gl.FRAMEBUFFER,
                    gl.COLOR_ATTACHMENT0,
                    gl.RENDERBUFFER,
                    store,
                );
                develop(
                    subject,
                    frame,
                    {
                        x: left + (on * wide + x) * scale,
                        y: whole.top + y * scale,
                        scale,
                        width,
                        height,
                    },
                    look,
                    false,
                );
                gl.readPixels(
                    0,
                    0,
                    width,
                    height,
                    gl.RGBA,
                    gl.UNSIGNED_BYTE,
                    new Uint8Array(piece.data.buffer),
                );
                gl.bindFramebuffer(gl.FRAMEBUFFER, null);
                gl.deleteFramebuffer(target);
                gl.deleteRenderbuffer(store);

                ctx.putImageData(piece, x, y);
                onPart((n + 1) / (each * frame.pages));
                // lets the page breathe between pieces
                await new Promise((next) => setTimeout(next));
            }
            return papers;
        },
    };
}
