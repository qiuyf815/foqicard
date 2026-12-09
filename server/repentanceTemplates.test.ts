import { describe, expect, it } from "vitest";
import {
  getRepentanceTemplateAsset,
  isRepentanceTemplateId,
  repentanceCardTemplates,
  selectRandomRepentanceTemplateId,
} from "../client/src/features/portal/repentanceTemplates";
import { getVerticalRecipientNameLayout } from "../client/src/features/portal/cardDownload";

describe("repentance three-template selection", () => {
  it.each([
    [0, "repentance"], [0.32, "repentance"], [0.34, "gratitude"],
    [0.66, "gratitude"], [0.67, "vow"], [0.999, "vow"],
    [1, "vow"], [-1, "repentance"], [Number.NaN, "repentance"],
  ] as const)("selects %s as %s", (sample, expected) => {
    expect(selectRandomRepentanceTemplateId(() => sample)).toBe(expected);
  });

  it("recognizes only the three available templates", () => {
    for (const id of ["repentance", "gratitude", "vow"]) expect(isRepentanceTemplateId(id)).toBe(true);
    for (const id of ["HB01-01", "health", undefined, ""]) expect(isRepentanceTemplateId(id)).toBe(false);
  });

  it("keeps the selected asset, original aspect and card-specific text color", () => {
    expect(repentanceCardTemplates).toHaveLength(3);
    expect(repentanceCardTemplates.map((item) => item.nameColor)).toEqual(["#595959", "#34533e", "#44136b"]);
    for (const template of repentanceCardTemplates) {
      expect(getRepentanceTemplateAsset(template.id)).toBe(template);
      expect(template.url).toMatch(/^\/manus-storage\//);
      expect(template.fallbackUrl).toMatch(/^\/cards\/repentance-templates\//);
      expect([template.width, template.height]).toEqual([3508, 2480]);
      expect(template.nameField.orientation).toBe("vertical");
      expect(getVerticalRecipientNameLayout("王小明", template.nameField.width, template.nameField.height).columns).toEqual(["王小明"]);
    }
    expect(getRepentanceTemplateAsset("repentance").nameField.x).not.toBe(getRepentanceTemplateAsset("gratitude").nameField.x);
  });
});
