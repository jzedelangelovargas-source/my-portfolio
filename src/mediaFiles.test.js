import assert from "node:assert/strict";
import test from "node:test";
import { formatFileSize, getSupportedContentType } from "./mediaFiles.js";

test("accepts photo and video MIME types reported by mobile browsers", () => {
  assert.equal(
    getSupportedContentType({ name: "photo.jpg", type: "image/jpeg" }),
    "image/jpeg"
  );
  assert.equal(
    getSupportedContentType({ name: "clip.mov", type: "video/quicktime" }),
    "video/quicktime"
  );
});

test("detects common phone photo and video formats when MIME is missing or generic", () => {
  assert.equal(
    getSupportedContentType({ name: "photo.HEIC", type: "" }),
    "image/heic"
  );
  assert.equal(
    getSupportedContentType({ name: "photo.jpg", type: "application/octet-stream" }),
    "image/jpeg"
  );
  assert.equal(
    getSupportedContentType({ name: "clip.MOV", type: "" }),
    "video/quicktime"
  );
  assert.equal(
    getSupportedContentType({ name: "scan.pdf", type: "" }),
    "application/pdf"
  );
});

test("does not infer an allowed file type from an unrelated non-generic MIME type", () => {
  assert.equal(
    getSupportedContentType({ name: "script.jpg", type: "text/html" }),
    ""
  );
});

test("formats selected file sizes for the mobile picker hint", () => {
  assert.equal(formatFileSize(2048), "2 KB");
  assert.equal(formatFileSize(3 * 1024 * 1024), "3.0 MB");
});
