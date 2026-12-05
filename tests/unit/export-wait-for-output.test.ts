import { describe, expect, it, vi } from "vitest";

import { waitForOutput } from "@/features/export/wait-for-output";

const noSleep = () => Promise.resolve();

describe("waitForOutput", () => {
  it("returns at once when the file is already there", async () => {
    const exists = vi.fn().mockResolvedValue(true);
    const sleep = vi.fn(noSleep);
    await expect(waitForOutput(exists, sleep)).resolves.toBe(true);
    expect(exists).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it("waits while S3 refuses the file (an error counts as not yet)", async () => {
    const exists = vi
      .fn<() => Promise<boolean>>()
      .mockRejectedValueOnce(new Error("Unable to access item"))
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);
    await expect(waitForOutput(exists, noSleep)).resolves.toBe(true);
    expect(exists).toHaveBeenCalledTimes(3);
  });

  it("gives up after the last try without sleeping after it", async () => {
    const exists = vi.fn().mockResolvedValue(false);
    const sleep = vi.fn(noSleep);
    await expect(waitForOutput(exists, sleep, 3, 10)).resolves.toBe(false);
    expect(exists).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledWith(10);
  });
});
