import { describe, expect, it } from "vitest";
import { MANUAL_VIEW_GRACE_MS, TimelineModel } from "./timelineModel";

function makeModel(duration = 3600) {
  let clock = 10_000;
  const m = new TimelineModel();
  m.now = () => clock;
  m.setTracks([{ key: "t1", slot: 0, duration, offset: 0, lanes: [{ peaks: null, color: "--sp1" }] }], [{ start: 0, end: duration }]);
  return {
    m,
    advance: (ms: number) => {
      clock += ms;
    },
  };
}

describe("TimelineModel playhead follow", () => {
  it("pages forward when the playhead crosses past the right edge of the view", () => {
    const { m, advance } = makeModel();
    m.setView(60, 60);
    m.seek(119.5);
    advance(MANUAL_VIEW_GRACE_MS + 100);
    m.setPlayhead(120.2, true);
    expect(m.viewStart).toBeCloseTo(120.2 - 60 * 0.05);
    expect(m.viewSpan).toBe(60);
  });

  it("never snaps back to the playhead after the user scrolls or zooms elsewhere during playback", () => {
    const { m, advance } = makeModel();
    m.setView(0, 60);
    m.seek(15);
    // User drags overview window / scrolls far ahead to inspect 35:00 while audio plays at 00:15.
    m.setView(2100, 120);
    // Even long after the grace period, playback frames at 00:15..00:25 must leave the view at 35:00.
    advance(MANUAL_VIEW_GRACE_MS + 10_000);
    for (let t = 15.1; t <= 25; t += 0.5) {
      m.setPlayhead(t, true);
      expect(m.viewStart).toBe(2100);
    }
    // Once the user clicks in the new view to seek, auto-paging resumes seamlessly.
    m.seek(2219.5);
    m.setPlayhead(2220.2, true);
    expect(m.viewStart).toBeCloseTo(2220.2 - 120 * 0.05);
  });

  it("pauses edge paging briefly right after manual zoom/pan near the playhead", () => {
    const { m, advance } = makeModel();
    m.seek(119.5);
    m.setView(60, 60); // starts grace period
    // 500 ms later the playhead crosses 120: view stays steady while user just zoomed/panned.
    advance(500);
    m.setPlayhead(120.2, true);
    expect(m.viewStart).toBe(60);
    // Once grace passes, playhead is already outside the view so it still does not snap unexpectedly.
    advance(MANUAL_VIEW_GRACE_MS);
    m.setPlayhead(123.0, true);
    expect(m.viewStart).toBe(60);
  });

  it("reveals an off-screen playhead once when starting playback", () => {
    const { m } = makeModel();
    m.seek(30);
    m.setView(2000, 100);
    m.revealPlayhead();
    expect(m.viewStart).toBeCloseTo(30 - 100 * 0.05);
    expect(m.playhead).toBeGreaterThanOrEqual(m.viewStart);
    expect(m.playhead).toBeLessThanOrEqual(m.viewStart + m.viewSpan);
  });
});
