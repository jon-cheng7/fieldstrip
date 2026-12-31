// The parts we use of a package that doesn't say what's in it

declare module 'libheif-js/libheif-wasm/libheif-bundle.mjs' {
    interface HeifImage {
        get_width(): number;
        get_height(): number;
        display(
            image: { data: Uint8ClampedArray; width: number; height: number },
            done: (image: object | null) => void,
        ): void;
    }
    const libheif: () => {
        HeifDecoder: new () => { decode(file: ArrayBuffer): HeifImage[] };
    };
    export default libheif;
}

declare module '@vladmandic/face-api/dist/face-api.esm.js' {
    interface Tensor {
        dispose(): void;
    }
    interface Found {
        score: number;
        box: { x: number; y: number; width: number; height: number };
    }
    export const env: { setEnv(env: object): void };
    export const tf: {
        setBackend(name: string): Promise<boolean>;
        ready(): Promise<void>;
        tensor3d(
            values: Int32Array,
            shape: [number, number, number],
            type: 'int32',
        ): Tensor;
        io: { decodeWeights(weights: ArrayBuffer, about: object[]): object };
    };
    export const nets: {
        tinyFaceDetector: {
            loadFromWeightMap(weights: object): void;
            locateFaces(
                picture: Tensor,
                options: { inputSize: number; scoreThreshold: number },
            ): Promise<Found[]>;
        };
    };
}

declare module '@vladmandic/face-api/model/*.bin?url' {
    const url: string;
    export default url;
}

declare module '*.task?url' {
    const url: string;
    export default url;
}

declare module '@vladmandic/face-api/model/*.json' {
    const groups: { weights: object[] }[];
    export default groups;
}
