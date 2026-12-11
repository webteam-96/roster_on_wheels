import { describe, expect, it } from "vitest";
import { isImageUpload } from "./uploadValidate";

describe("isImageUpload", () => {
  it("accepts pictures, by type or by name when the browser gives no type", () => {
    expect(isImageUpload({ type: "image/png", name: "a.png" })).toBe(true);
    expect(isImageUpload({ type: "", name: "photo.HEIC" })).toBe(true);
  });
  it("refuses a PDF or any other file, even with a picture-like name", () => {
    expect(isImageUpload({ type: "application/pdf", name: "banner.pdf" })).toBe(false);
    expect(isImageUpload({ type: "application/pdf", name: "banner.png" })).toBe(false);
    expect(isImageUpload({ type: "", name: "notes.txt" })).toBe(false);
  });
});
