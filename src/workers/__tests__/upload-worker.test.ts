// @vitest-environment node
/**
 * Upload worker over Comlink (ROADMAP 3.6): a real round trip over a Node MessageChannel.
 * The file's bytes are transferred (the sender's buffer is emptied), and only headers,
 * counts and messages come back until `finish`.
 */
import { MessageChannel } from "node:worker_threads";
import { expose, releaseProxy } from "comlink";
import type { Endpoint } from "comlink";
import { describe, expect, it } from "vitest";
import { createUploadApi } from "@/workers/upload-api";
import { transferBytes, wrapUpload } from "@/workers/upload-client";

const DISTRICTS = [
  { district_code: "568", district_name: "Chennai", state_name: "Tamil Nadu" },
];

describe("upload worker", () => {
  it("transfers the file, validates in the worker and returns rows only on finish", async () => {
    const { port1, port2 } = new MessageChannel();
    expose(createUploadApi(), port2 as unknown as Endpoint);
    const remote = wrapUpload(port1 as unknown as Endpoint);
    try {
      await remote.start(DISTRICTS);
      const bytes = new TextEncoder().encode(
        "policy_id,entity,segment,district_code,sum_insured_inr\nP1,GI,GI_MOTOR,568,100\n",
      ).buffer as ArrayBuffer;
      const loaded = await remote.load("p.csv", transferBytes(bytes));
      expect(bytes.byteLength).toBe(0);
      expect(loaded).toMatchObject({
        ok: true,
        kind: "policies",
        direct: true,
      });
      if (!loaded.ok) throw new Error("load failed");
      const v = await remote.validate("policies", loaded.mapping!);
      expect(v).toMatchObject({ ok: true, report: { acceptedCount: 1 } });
      expect(JSON.stringify(v)).not.toContain("P1");
      const done = await remote.finish({});
      expect(done.policies).toEqual([
        {
          policy_id: "P1",
          entity: "GI",
          segment: "GI_MOTOR",
          district_code: "568",
          sum_insured_inr: 100,
        },
      ]);
      await remote.clear();
    } finally {
      remote[releaseProxy]();
      port1.close();
      port2.close();
    }
  });

  it("validates a DPD history in the worker and hands the rows over once (4.5.5b)", async () => {
    const { port1, port2 } = new MessageChannel();
    expose(createUploadApi(), port2 as unknown as Endpoint);
    const remote = wrapUpload(port1 as unknown as Endpoint);
    try {
      await remote.start(DISTRICTS);
      const lines = [
        "entity,segment,district_code,month,exposure_inr,dpd30_rate",
      ];
      for (let i = 0; i < 24; i++) {
        const y = 2023 + Math.floor(i / 12);
        const m = String((i % 12) + 1).padStart(2, "0");
        lines.push(`NBFC,NBFC_MSME,568,${y}-${m},100,0.02`);
      }
      const bytes = new TextEncoder().encode(lines.join("\n"))
        .buffer as ArrayBuffer;
      const loaded = await remote.load(
        "d.csv",
        transferBytes(bytes),
        "dpd_history",
      );
      expect(loaded).toMatchObject({ ok: true, kind: "dpd_history" });
      if (!loaded.ok) throw new Error("load failed");
      const v = await remote.validateDpd(loaded.mapping!);
      expect(v).toMatchObject({
        ok: true,
        report: { acceptedCount: 24, usable: true },
      });
      expect(JSON.stringify(v)).not.toContain("2023-01");
      expect(await remote.finishDpd()).toHaveLength(24);
    } finally {
      remote[releaseProxy]();
      port1.close();
      port2.close();
    }
  });

  it("refuses calls before start", () => {
    const api = createUploadApi();
    expect(() => api.remap("loans")).toThrow("Upload not started");
    api.clear();
  });
});
