/** A request the app has sent, which waits until the test answers it. */
export type HeldRequest = {
    method: string;
    /** What follows `/api/v1/characters/`. Only the query for a list, such as `?sort=level`. */
    path: string;
    /** The parsed JSON body, or undefined for a GET. */
    body: unknown;
    /** Answers with a status and a JSON body, then lets the app take it in. */
    respond: (status: number, body: object) => Promise<void>;
    /** Fails as a lost connection does, then lets the app take it in. */
    drop: () => Promise<void>;
};

/** Puts back what `holdRequests` replaced. */
let restore = () => {};

/**
 * Starts a fake API that answers nothing by itself, and a fake clock, for tests of what happens
 * between a request and its reply. Call `stopHoldingRequests` after each test.
 *
 * @returns Every request sent so far, oldest first. New ones are added to it.
 */
export function holdRequests(): HeldRequest[] {
    jest.useFakeTimers();
    const { fetch } = globalThis;
    restore = () => {
        globalThis.fetch = fetch;
    };
    process.env.EXPO_PUBLIC_API_URL = 'http://api.test';
    process.env.EXPO_PUBLIC_API_TOKEN = 'test-token';

    const requests: HeldRequest[] = [];
    globalThis.fetch = jest.fn(
        (url: RequestInfo | URL, init?: RequestInit) =>
            new Promise<Response>((resolve, reject) => {
                init?.signal?.addEventListener('abort', () =>
                    reject(new DOMException('Aborted', 'AbortError')),
                );
                requests.push({
                    method: init?.method ?? 'GET',
                    path: String(url).replace(/^.*\/api\/v1\/characters\/?/, ''),
                    body: init?.body ? JSON.parse(String(init.body)) : undefined,
                    respond: async (status, body) => {
                        resolve({
                            ok: status === 200,
                            status,
                            json: async () => body,
                            text: async () => JSON.stringify(body),
                        } as Response);
                        await jest.advanceTimersByTimeAsync(0);
                    },
                    drop: async () => {
                        reject(new TypeError('Network request failed'));
                        await jest.advanceTimersByTimeAsync(0);
                    },
                });
            }),
    );
    return requests;
}

/** Undoes `holdRequests`. */
export function stopHoldingRequests() {
    jest.useRealTimers();
    delete process.env.EXPO_PUBLIC_API_URL;
    delete process.env.EXPO_PUBLIC_API_TOKEN;
    restore();
}
