import { describe, expect, it } from "vitest";
import { humanizeEnum, isClosed } from "../src/core/derive";


describe("isClosed", () => {
  it("treats CLOSED and the COMPLETE family as closed", () => {
    for (const s of ["CLOSED", "COMPLETE", "COMPLETE_RESOLVED", "COMPLETE_NA", "COMPLETE_DUPLICATE"]) expect(isClosed(s)).toBe(true);
  });
  it("treats everything else as open", () => {
    for (const s of ["NEW", "REVIEW_REPRO", "DEVELOP_DUPLICATE", "PRE_RELEASE", "DRAFT", null]) expect(isClosed(s)).toBe(false);
  });
});

describe("humanizeEnum", () => {
  it("formats stage and reason", () => {
    expect(humanizeEnum("COMPLETE_DUPLICATE")).toBe("Complete · Duplicate");
    expect(humanizeEnum("REVIEW_REPRO")).toBe("Review / Repro");
    expect(humanizeEnum("REVIEW_REPRO_DUPLICATE")).toBe("Review / Repro · Duplicate");
    expect(humanizeEnum("PRE_RELEASE")).toBe("Pre-release");
    expect(humanizeEnum("COMPLETE_NA")).toBe("Complete · N/A");
  });
  it("keeps short connecting words lower-case", () => {
    expect(humanizeEnum("ELEVATION_OF_PRIVILEGE")).toBe("Elevation of Privilege");
    expect(humanizeEnum("SECURITY_FEATURE_BYPASS")).toBe("Security Feature Bypass");
  });
  it("title-cases unknown values and handles empty", () => {
    expect(humanizeEnum("SOME_NEW_THING")).toBe("Some New Thing");
    expect(humanizeEnum(null)).toBe("");
  });
});

import { feedbackUrl as _feedbackUrl, messageTopics as _messageTopics } from "../src/core/derive";

describe("messageTopics", () => {
  it("uses the portal's names and leaves the template marker to isAutomatic", () => {
    expect(_messageTopics({ raw: { topicList: ["AutoNotification", "CaseStatus", "EmailCommunication", "CaseStatus"] } })).toEqual(["Case status", "Email communication"]);
    expect(_messageTopics({ raw: { topicList: ["SomethingNew", 7] } })).toEqual(["Something New"]);
    expect(_messageTopics({ raw: {} })).toEqual([]);
  });
});

describe("feedbackUrl", () => {
  const c = (link: unknown) => ({ list: { raw: { csatSurveyLink: link } }, detail: null });
  it("offers MSRC's survey only while it is active, on https and a Microsoft host", () => {
    expect(_feedbackUrl(c({ state: "Active", url: "https://customervoice.microsoft.com/Pages/ResponsePage.aspx?id=abc" }))).toBe("https://customervoice.microsoft.com/Pages/ResponsePage.aspx?id=abc");
    expect(_feedbackUrl(c({ state: "Expired", url: null }))).toBeNull();
    expect(_feedbackUrl(c({ state: "Active", url: "http://customervoice.microsoft.com/x" }))).toBeNull();
    expect(_feedbackUrl(c({ state: "Active", url: "https://evilmicrosoft.com/x" }))).toBeNull();
    expect(_feedbackUrl(c({ state: "Active", url: "javascript:alert(1)" }))).toBeNull();
    expect(_feedbackUrl(c(null))).toBeNull();
  });
  it("uses the detail survey only when the list omits the field", () => {
    const active = { state: "Active", url: "https://customervoice.microsoft.com/survey" };
    const detail = { csatSurveyLink: active };
    expect(_feedbackUrl({ list: { raw: {} }, detail })).toBe(active.url);
    expect(_feedbackUrl({ ...c(null), detail })).toBeNull();
    expect(_feedbackUrl({ ...c({ ...active, state: "Expired" }), detail })).toBeNull();
  });
});
