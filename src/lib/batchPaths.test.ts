import { describe, expect, it } from "vitest";
import { comparePaths, numbered, outputPath, planOutputs, stemOf, subfolderOf, videoCopyPath, withoutVideoCopies } from "./batchPaths";

const beside = { destination: "source" as const, folder: null };

describe("batch output paths", () => {
  it("puts the text next to the recording, with its name", () => {
    expect(outputPath({ path: "D:\\Colleges\\week 1.mp4", root: "D:\\Colleges" }, "txt", beside)).toBe("D:\\Colleges\\week 1.txt");
    expect(outputPath({ path: "/Users/a/les.v2.m4a", root: null }, "srt", beside)).toBe("/Users/a/les.v2.srt");
  });

  it("keeps the subfolders in one output folder", () => {
    const place = { destination: "folder" as const, folder: "E:\\Tekst\\" };
    expect(outputPath({ path: "D:\\Colleges\\Blok 2\\week 5.mkv", root: "D:\\Colleges" }, "docx", place)).toBe("E:\\Tekst\\Blok 2\\week 5.docx");
    expect(outputPath({ path: "D:\\Colleges\\week 1.mp4", root: "D:\\Colleges\\" }, "txt", place)).toBe("E:\\Tekst\\week 1.txt");
    // A file chosen on its own has no subfolder.
    expect(outputPath({ path: "D:\\Elders\\los.mp3", root: null }, "txt", place)).toBe("E:\\Tekst\\los.txt");
  });

  it("falls back to beside the recording while no folder is chosen", () => {
    expect(outputPath({ path: "D:\\a\\b.mp4", root: null }, "txt", { destination: "folder", folder: null })).toBe("D:\\a\\b.txt");
  });

  it("finds subfolders regardless of case and trailing separators", () => {
    expect(subfolderOf({ path: "d:\\colleges\\x\\y\\z.mp4", root: "D:\\Colleges\\" })).toBe("x\\y");
    expect(subfolderOf({ path: "D:\\Other\\z.mp4", root: "D:\\Colleges" })).toBe("");
  });

  it("numbers a name before its extension", () => {
    expect(numbered("D:\\a\\week 1.txt", 2)).toBe("D:\\a\\week 1 (2).txt");
    expect(numbered("/a.b/c", 3)).toBe("/a.b/c (3)");
  });

  it("names and sorts like a person would", () => {
    expect(stemOf("C:\\x\\.hidden")).toBe(".hidden");
    expect(["week 10.mp4", "week 2.mp4", "Week 1.mp4"].sort(comparePaths)).toEqual(["Week 1.mp4", "week 2.mp4", "week 10.mp4"]);
  });

  it("names the copy of a video with subtitles, and knows it again", () => {
    expect(videoCopyPath({ path: "D:\\Colleges\\week 1.v2.MP4", root: null }, beside, "ondertiteld")).toBe("D:\\Colleges\\week 1.v2 (ondertiteld).mp4");
    expect(videoCopyPath({ path: "/a/les.webm", root: "/a" }, { destination: "folder", folder: "/uit" }, "subtitled")).toBe("/uit/les (subtitled).mkv");
    expect(videoCopyPath({ path: "/a/les.mov", root: null }, beside, "subtitled")).toBe("/a/les (subtitled).mov");
    const left = (...paths: string[]) => withoutVideoCopies(paths.map((path) => ({ path, root: "/a" }))).map((f) => f.path);
    expect(left("/a/les.webm", "/a/les (ondertiteld).mkv", "/a/les (subtitled) (2).mkv")).toEqual(["/a/les.webm"]);
    // Someone's own video with such a name, and one from another folder.
    expect(left("/a/les (subtitled).mp4", "/a/sub/les.mp4", "/a/les 2.mp4")).toHaveLength(3);
    expect(withoutVideoCopies([{ path: "/a/les.mp4", root: null }, { path: "/a/les (subtitled).mp4", root: null }])).toHaveLength(2);
  });

  it("plans a copy after the formats, only for the videos", () => {
    const files = ["/a/x.mp4", "/a/x.mkv", "/a/y.m4a"].map((path) => ({ path, root: null }));
    const { planned } = planOutputs(files, ["srt"], beside, (f) => (/m4a$/.test(f.path) ? null : videoCopyPath(f, beside, "subtitled")));
    expect(planned.get("/a/x.mkv")).toEqual(["/a/x.srt", "/a/x (subtitled).mkv"]);
    expect(planned.get("/a/x.mp4")).toEqual(["/a/x (2).srt", "/a/x (subtitled).mp4"]);
    expect(planned.get("/a/y.m4a")).toEqual(["/a/y.srt"]);
  });

  it("never plans a copy over a recording of the same run", () => {
    const files = ["/a/x.mp4", "/a/x (subtitled).mp4"].map((path) => ({ path, root: null }));
    const { planned } = planOutputs(files, ["srt"], beside, (f) => videoCopyPath(f, beside, "subtitled"));
    expect(planned.get("/a/x.mp4")![1]).toBe("/a/x (subtitled) (2).mp4");
  });

  it("handles root-level files and sibling folders with shared prefixes", () => {
    expect(outputPath({ path: "/foo.mp4", root: null }, "txt", beside)).toBe("/foo.txt");
    expect(subfolderOf({ path: "/ab/c.mp4", root: "/a" })).toBe("");
    expect(subfolderOf({ path: "/a/b/c.mp4", root: "/a" })).toBe("b");
  });
});
