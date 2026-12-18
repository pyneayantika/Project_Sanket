/**
 * Main-thread side of the upload worker (ROADMAP 3.6, ADR-054). The file's bytes are
 * transferred to the worker, not copied; the worker never makes a network request.
 */
import { transfer, wrap } from "comlink";
import type { Endpoint, Remote } from "comlink";
import type { UploadApi } from "./upload-api";

export type UploadRemote = Remote<UploadApi>;

/** What the upload screen needs: the same calls, sync or async (tests pass the plain api). */
export type UploadRunner = {
  [K in keyof UploadApi]: (
    ...args: Parameters<UploadApi[K]>
  ) => Promise<Awaited<ReturnType<UploadApi[K]>>> | ReturnType<UploadApi[K]>;
};

export function wrapUpload(endpoint: Endpoint): UploadRemote {
  return wrap<UploadApi>(endpoint);
}

/** Hands the buffer over to the worker (zero copy). */
export const transferBytes = (data: ArrayBuffer) => transfer(data, [data]);

export function createUploadWorker(): {
  upload: UploadRunner;
  terminate: () => void;
} {
  const worker = new Worker(new URL("./upload.worker.ts", import.meta.url), {
    type: "module",
    name: "sanket-upload",
  });
  const remote = wrapUpload(worker);
  return {
    upload: {
      start: (d) => remote.start(d),
      load: (name, data, expected) =>
        remote.load(name, transferBytes(data), expected),
      remap: (k) => remote.remap(k),
      validate: (k, m) => remote.validate(k, m),
      validateDpd: (m) => remote.validateDpd(m),
      finishDpd: () => remote.finishDpd(),
      finish: (c) => remote.finish(c),
      clear: () => remote.clear(),
    },
    terminate: () => worker.terminate(),
  };
}
