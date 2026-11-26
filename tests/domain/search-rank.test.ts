import { matchScore, rankMatches } from "@/lib/search";

describe("matchScore", () => {
  it("ranks exact < prefix < word prefix < substring", () => {
    expect(matchScore("Lace", "lace")).toBe(0);
    expect(matchScore("Lace fabrics", "lac")).toBe(1);
    expect(matchScore("Ivory Corded Lace", "lac")).toBe(2);
    expect(matchScore("Necklace", "lac")).toBe(3);
  });

  it("needs every word to match, in any order", () => {
    // "blush" starts the text (1) + "chiffon" starts a word (2)
    expect(matchScore("Blush Silk Chiffon", "chiffon blush")).toBe(3);
    expect(matchScore("Blush Silk Chiffon", "chiffon red")).toBeNull();
  });

  it("ignores case, accents and surrounding space", () => {
    expect(matchScore("Crème Linen", "  CREME ")).toBe(1);
    expect(matchScore("Lace", "")).toBeNull();
  });
});

describe("rankMatches", () => {
  it("puts the closest matches first and respects the limit", () => {
    const items = ["Necklace trim", "Ivory Corded Lace", "Lace", "Linen"];
    expect(rankMatches(items, "lace", (s) => s, 2)).toEqual(["Lace", "Ivory Corded Lace"]);
  });
});
