import { describe, expect, it } from "vitest";
import { newer, readRelease } from "./update";

const url = "https://github.com/SunzidAshraf/upgrade/releases/download/v1.6.0/UpGrade.apk", sha = "a".repeat(64);
const answer = (x: object = {}, tag = "v1.6.0") => ({ tag_name: tag, assets: [{ name: "notes.txt" }, { name: "UpGrade.apk", browser_download_url: url, digest: `sha256:${sha}`, ...x }] });

describe("updates", () => {
  it("compares versions as numbers", () => {
    expect(newer("1.10.0", "1.9.9")).toBe(true);
    expect(newer("2.0.0", "1.99.99")).toBe(true);
    expect(newer("1.6.0", "1.6.0")).toBe(false);
    expect(newer("1.5.9", "1.6.0")).toBe(false);
  });
  it("reads the release", () => expect(readRelease(answer())).toEqual({ version: "1.6.0", url, sha256: sha }));
  it("refuses a file from elsewhere, without a fingerprint, or with a strange version", () => {
    expect(readRelease(answer({ browser_download_url: "https://example.com/UpGrade.apk" }))).toBeNull();
    expect(readRelease(answer({ digest: null }))).toBeNull();
    expect(readRelease(answer({}, "latest"))).toBeNull();
    for (const x of [null, "", [], {}, { assets: [null] }, { message: "rate limit" }]) expect(readRelease(x)).toBeNull();
  });
});
