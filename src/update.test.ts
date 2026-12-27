import { beforeEach, describe, expect, it, vi } from "vitest";

const phone = vi.hoisted(() => ({ latest: vi.fn() }));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => true }, registerPlugin: () => phone }));
import { checkUpdate, newer, updateState } from "./update";

const kept = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
vi.stubGlobal("dispatchEvent", () => true);
beforeEach(() => { kept.clear(); phone.latest.mockReset(); });

describe("updates", () => {
  it("compares versions as numbers", () => {
    expect(newer("1.10.0", "1.9.9")).toBe(true);
    expect(newer("2.0.0", "1.99.99")).toBe(true);
    expect(newer("1.6.0", "1.6.0")).toBe(false);
    expect(newer("1.5.9", "1.6.0")).toBe(false);
  });
  it("offers a newer version, and asks only once in half a day", async () => {
    phone.latest.mockResolvedValue({ version: "999.0.0" });
    expect(await checkUpdate()).toBe("new");
    expect(updateState().version).toBe("999.0.0");
    expect(await checkUpdate()).toBe("new");
    expect(phone.latest).toHaveBeenCalledTimes(1);
    await checkUpdate(true);
    expect(phone.latest).toHaveBeenCalledTimes(2);
  });
  it("offers nothing for the same version, no app file or a strange answer", async () => {
    for (const version of [__VERSION__, "0.0.1", "", "latest", "9.9", null]) {
      phone.latest.mockResolvedValue({ version });
      expect(await checkUpdate(true)).toBe("none");
      expect(updateState().version).toBeNull();
    }
  });
  it("says so when a check fails, and asks again next time", async () => {
    phone.latest.mockRejectedValue(new Error("offline"));
    expect(await checkUpdate(true)).toBe("failed");
    expect(await checkUpdate()).toBe("none");
    phone.latest.mockResolvedValue({ version: "999.0.0" });
    expect(await checkUpdate()).toBe("new");
  });
  it("reads what version 1.6.0 left behind", async () => {
    kept.set("upgrade-update", JSON.stringify({ at: Date.now(), release: { version: "999.0.0", url: "x", sha256: "y" } }));
    expect(await checkUpdate()).toBe("none");
  });
});
