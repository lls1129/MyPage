import test from "node:test";
import assert from "node:assert/strict";
import { dateChangeFromForm, dateInputValue, photoDateLabel, photoDay, storedDateFromInput } from "../../lib/photo-date.ts";

test("a day typed by hand comes back as the same day", () => {
  for (const day of ["2026-12-20", "2024-02-29", "1999-01-01", "2026-03-08", "2026-11-01"]) {
    assert.equal(dateInputValue(storedDateFromInput(day)), day);
  }
  assert.equal(photoDateLabel(storedDateFromInput("2026-12-20")), "December 20, 2026");
});

test("days that don't exist are refused", () => {
  for (const day of ["2026-02-31", "2026-13-01", "2025-02-29", "yesterday", "", "2026-1-5"]) {
    assert.equal(storedDateFromInput(day), null, day);
  }
});

test("a camera's date is read in the site's home time zone", () => {
  // 7:30 pm in California is already the next day in UTC.
  assert.equal(photoDateLabel("2026-05-24T02:30:00+00:00"), "May 23, 2026");
  assert.deepEqual(photoDay("2026-05-24T02:30:00+00:00"), { y: 2026, m: 5, d: 23 });
});

test("older dates stored as midnight UTC keep the day that was typed", () => {
  assert.equal(photoDateLabel("2026-04-15T00:00:00+00:00"), "April 15, 2026");
  assert.equal(dateInputValue("2026-04-15T00:00:00+00:00"), "2026-04-15");
});

test("missing or broken dates give nothing instead of an error", () => {
  for (const v of [null, undefined, "", "not a date"]) {
    assert.equal(photoDateLabel(v), null);
    assert.equal(dateInputValue(v), "");
  }
});

test("saving a form only changes the date when it was changed", () => {
  assert.deepEqual(dateChangeFromForm(null, null), { ok: true, date: undefined });
  assert.deepEqual(dateChangeFromForm("2026-05-23", "2026-05-23"), { ok: true, date: undefined });
  assert.deepEqual(dateChangeFromForm("", ""), { ok: true, date: undefined });
  assert.deepEqual(dateChangeFromForm("", "2026-05-23"), { ok: true, date: null });
  assert.deepEqual(dateChangeFromForm("2026-05-24", "2026-05-23"), { ok: true, date: "2026-05-24T12:00:00.000Z" });
  assert.equal(dateChangeFromForm("someday", "").ok, false);
});
