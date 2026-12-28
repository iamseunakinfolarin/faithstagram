import { describe, expect, it } from "vitest";
import {
  ageOn,
  birthDateProblem,
  emailMatchesWebsite,
  handleProblem,
  normalizeHandle,
  normalizeWebsite,
  safeNext,
  suggestHandle,
} from "./accounts";

const today = new Date(Date.UTC(2026, 11, 28));

describe("handles", () => {
  it("normalizes to lower case with underscores", () => {
    expect(normalizeHandle("  @Grace Church-Lagos! ")).toBe("grace_church_lagos");
  });
  it("suggests a handle from a name", () => {
    expect(suggestHandle("Grace O. Ade")).toBe("grace_o_ade");
  });
  it("explains bad handles", () => {
    expect(handleProblem("ab")).toMatch(/at least 3/);
    expect(handleProblem("ok_handle")).toBeNull();
  });
});

describe("date of birth", () => {
  it("counts whole years, before and after the birthday", () => {
    expect(ageOn("2013-12-28", today)).toBe(13);
    expect(ageOn("2013-12-29", today)).toBe(12);
  });
  it("rejects impossible or future dates", () => {
    expect(ageOn("2010-02-30", today)).toBeNull();
    expect(ageOn("2030-01-01", today)).toBeNull();
    expect(ageOn("not a date", today)).toBeNull();
  });
  it("needs 13 or older", () => {
    expect(birthDateProblem("2014-01-01", today)).toMatch(/13 or older/);
    expect(birthDateProblem("2000-01-01", today)).toBeNull();
  });
});

describe("websites and claims", () => {
  it("adds https and trims the trailing slash", () => {
    expect(normalizeWebsite("gracechurch.org/")).toBe("https://gracechurch.org");
    expect(normalizeWebsite("")).toBeNull();
    expect(() => normalizeWebsite("localhost")).toThrow();
  });
  it("matches an email at the ministry's domain", () => {
    expect(emailMatchesWebsite("pastor@gracechurch.org", "https://www.gracechurch.org")).toBe(true);
    expect(emailMatchesWebsite("pastor@lagos.gracechurch.org", "https://gracechurch.org")).toBe(true);
    expect(emailMatchesWebsite("pastor@gmail.com", "https://gracechurch.org")).toBe(false);
    expect(emailMatchesWebsite("pastor@notgracechurch.org", "https://gracechurch.org")).toBe(false);
  });
});

describe("safeNext", () => {
  it("allows same-site paths only", () => {
    expect(safeNext("/claim/derekprince")).toBe("/claim/derekprince");
    expect(safeNext("//evil.com")).toBe("/account");
    expect(safeNext("https://evil.com")).toBe("/account");
    expect(safeNext(null)).toBe("/account");
  });
});
