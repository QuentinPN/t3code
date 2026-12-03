import { describe, expect, it } from "vite-plus/test";

import { MAX_VISITORS, pickVisit, visitRollBetween, type Host } from "./visitors.ts";

const HOUR = 3_600_000;
const FRAME = 1000 / 12;
const FREE = ["ada", "bob", "cyd"];
const HOSTS: readonly Host[] = [
  { roomKey: "env:p1", key: "env:t1" },
  { roomKey: "env:p1", key: "env:t2" },
  { roomKey: "env:p2", key: "env:t3" },
];

/** The rolls due over `forMs` from `from`, looked at every frame. */
function rollsOver(from: number, forMs: number) {
  const rolls: number[] = [];
  for (let time = from; time < from + forMs; time += FRAME) {
    const roll = visitRollBetween(time, time + FRAME);
    if (roll !== null) rolls.push(roll);
  }
  return rolls;
}

describe("visitRollBetween", () => {
  // Visits every few seconds would crowd the rooms; none for an hour, a dead office.
  it("rolls a visit about every two minutes, once per slot however the frames fall", () => {
    const rolls = rollsOver(0, HOUR);
    expect(rolls.length).toBeGreaterThanOrEqual(15);
    expect(rolls.length).toBeLessThanOrEqual(45);
    expect(rollsOver(7, HOUR)).toEqual(rolls);
  });
});

describe("pickVisit", () => {
  const rolls = rollsOver(0, 2 * HOUR);

  it("sends a free member to someone at their desk, in that one's room", () => {
    const visits = rolls.map((roll) => pickVisit(roll, FREE, HOSTS, []));
    for (const visit of visits) {
      expect(FREE).toContain(visit?.memberId);
      const host = HOSTS.find(({ key }) => key === visit?.hostKey);
      expect(visit?.roomKey).toBe(host?.roomKey);
    }
    expect(new Set(visits.map((visit) => visit?.memberId)).size).toBeGreaterThan(1);
    expect(new Set(visits.map((visit) => visit?.hostKey)).size).toBeGreaterThan(1);
  });

  it("never sends a member already on a visit, nor to a host already visited", () => {
    const visiting = [{ memberId: "ada", hostKey: "env:t1" }];
    for (const roll of rolls) {
      const visit = pickVisit(roll, FREE, HOSTS, visiting);
      expect(visit?.memberId).not.toBe("ada");
      expect(visit?.hostKey).not.toBe("env:t1");
    }
  });

  it("sends nobody once MAX_VISITORS are in, nor without a free member or a host", () => {
    const full = Array.from({ length: MAX_VISITORS }, (_, index) => ({
      memberId: `m${index}`,
      hostKey: `h${index}`,
    }));
    for (const roll of rolls) {
      expect(pickVisit(roll, FREE, HOSTS, full)).toBeNull();
      expect(pickVisit(roll, [], HOSTS, [])).toBeNull();
      expect(pickVisit(roll, FREE, [], [])).toBeNull();
    }
  });
});
