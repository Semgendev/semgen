import { describe, expect, it } from "vitest";

import { applyCase } from "@/features/captions/motion";

describe("applyCase", () => {
  it("drops Greek accents in capitals", () => {
    expect(applyCase("Καλημέρα", "upper")).toBe("ΚΑΛΗΜΕΡΑ");
    expect(applyCase("είναι", "upper")).toBe("ΕΙΝΑΙ");
    expect(applyCase("τέλος", "upper")).toBe("ΤΕΛΟΣ");
  });

  it("keeps the dialytika and adds one to break an accented diphthong", () => {
    expect(applyCase("προϊόν", "upper")).toBe("ΠΡΟΪΟΝ");
    expect(applyCase("διϋλιστήριο", "upper")).toBe("ΔΙΫΛΙΣΤΗΡΙΟ");
    expect(applyCase("κέικ", "upper")).toBe("ΚΕΪΚ");
    expect(applyCase("κορόιδο", "upper")).toBe("ΚΟΡΟΪΔΟ");
    expect(applyCase("ΐ", "upper")).toBe("Ϊ");
  });

  it("leaves other scripts as before", () => {
    expect(applyCase("été", "upper")).toBe("ÉTÉ");
    expect(applyCase("Привет", "upper")).toBe("ПРИВЕТ");
    expect(applyCase("ẹ̀kọ́", "upper")).toBe("ẹ̀kọ́".toLocaleUpperCase());
    expect(applyCase("Καλημέρα", "none")).toBe("Καλημέρα");
    expect(applyCase("ΚΑΛΗΜΈΡΑ", "lower")).toBe("καλημέρα");
  });
});
