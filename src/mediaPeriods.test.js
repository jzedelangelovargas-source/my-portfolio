import assert from "node:assert/strict";
import test from "node:test";
import {
  academicPeriods,
  getMediaForPeriod,
  isAcademicPeriod,
  isConfiguredOwner,
} from "./mediaPeriods.js";

test("groups media under each of the four academic periods", () => {
  const media = academicPeriods.map((academic_period, index) => ({
    id: index,
    academic_period,
    content_type: ["image/jpeg", "video/mp4", "application/pdf", "image/png"][index],
  }));

  for (const [index, period] of academicPeriods.entries()) {
    assert.deepEqual(getMediaForPeriod(media, period), [media[index]]);
  }
});

test("moving an activity updates its period grouping", () => {
  const activity = { id: 1, academic_period: "Prelim" };
  const media = [activity];

  assert.deepEqual(getMediaForPeriod(media, "Prelim"), [activity]);
  activity.academic_period = "Final";
  assert.deepEqual(getMediaForPeriod(media, "Prelim"), []);
  assert.deepEqual(getMediaForPeriod(media, "Final"), [activity]);
});

test("assigns existing records without a period to Final", () => {
  const legacyActivity = { id: 1 };

  assert.deepEqual(getMediaForPeriod([legacyActivity], "Final"), [legacyActivity]);
  assert.equal(isAcademicPeriod("Pre-Final"), true);
  assert.equal(isAcademicPeriod("pre-final"), false);
});

test("only the configured authenticated user is recognized as the owner", () => {
  const ownerUid = "owner-user-id";

  assert.equal(isConfiguredOwner({ id: ownerUid }, ownerUid), true);
  assert.equal(isConfiguredOwner({ id: "visitor-user-id" }, ownerUid), false);
  assert.equal(isConfiguredOwner(null, ownerUid), false);
  assert.equal(isConfiguredOwner({ id: ownerUid }, undefined), false);
});
