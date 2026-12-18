/**
 * The object the upload Web Worker exposes over Comlink (PRD M2, ROADMAP 3.6, ADR-054).
 * One upload session per worker: the file's rows stay here until `finish`, and the worker
 * is terminated when the user finishes or cancels. Nothing here touches the network.
 */
import type {
  ColumnMapping,
  TemplateKind,
  UploadKind,
} from "@/data/upload/columns";
import type { DistrictRef } from "@/data/upload/district-match";
import { createUploadSession, type UploadSession } from "@/data/upload/session";

export function createUploadApi() {
  let session: UploadSession | null = null;
  const current = () => {
    if (!session) throw new Error("Upload not started");
    return session;
  };
  return {
    start(districts: DistrictRef[]): void {
      session = createUploadSession(districts);
    },
    load(fileName: string, data: ArrayBuffer, expected?: TemplateKind) {
      return current().load(fileName, data, expected);
    },
    remap(kind: TemplateKind) {
      return current().remap(kind);
    },
    validate(kind: UploadKind, mapping: ColumnMapping) {
      return current().validate(kind, mapping);
    },
    validateDpd(mapping: ColumnMapping) {
      return current().validateDpd(mapping);
    },
    finishDpd() {
      return current().finishDpd();
    },
    finish(confirmations: Record<string, string | null>) {
      return current().finish(confirmations);
    },
    clear(): void {
      session?.clear();
    },
  };
}

export type UploadApi = ReturnType<typeof createUploadApi>;
