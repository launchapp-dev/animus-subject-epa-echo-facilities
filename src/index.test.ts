import { describe, expect, it } from "vitest";
import {
  activePrograms,
  complianceText,
  dateOrFallback,
  descriptionFromRecord,
  facilityKey,
  facilityLocation,
  facilitySubjectId,
  labelsFromRecord,
  matchesConfiguredFilters,
  matchesFilters,
  nativeStatus,
  numberFrom,
  parseEchoDate,
  parseFacilitySubjectId,
  priorityFromRecord,
  statusFromRecord,
  subjectFromRecord,
  titleFromRecord,
  truncate,
} from "./index";

const config = {
  apiUrl: "https://echodata.epa.gov/echo",
  state: "MD",
  active: "Y",
  limit: 100,
};

const aberdeen = {
  FacName: "ABERDEEN PROVING GROUND, ABERDEEN AREA WWTP",
  FacStreet: "APGNWWTP BUILDING, 6295 SHARPLESS LOOP",
  FacCity: "ABERDEEN",
  FacState: "MD",
  FacZip: "21005",
  RegistryID: "110064605235",
  FacCounty: "HARFORD",
  FacFederalFlg: "Y",
  FacSICCodes: "9711",
  FacNAICSCodes: null,
  FacLat: "39.470855",
  GHGIDs: null,
  SDWASystemTypes: null,
  FacSNCFlg: "N",
  FacQtrsWithNC: "12",
  FacComplianceStatus: "Violation Identified",
  CAAComplianceStatus: null,
  CWAComplianceStatus: "Violation Identified",
  RCRAComplianceStatus: null,
  SDWAComplianceStatus: null,
  FacInspectionCount: "1",
  FacDaysLastInspection: "249",
  FacDateLastInspection: "09/16/2025",
  CWAInspectionCount: "1",
  FacDateLastFormalAction: "03/04/2021",
  FacPenaltyCount: "2",
  FacDateLastPenalty: "03/04/2021",
  FacDerivedRadWBDHu8: "02060003",
  FacDerivedRadWBDHu8Name: "Gunpowder-Patapsco",
  FacFIPSCode: "24025",
  FacActiveFlag: "Y",
  AIRFlag: "N",
  TRIFlag: "N",
  CWAComplianceTracking: "On",
  CWADateLastFormalAction: "03/04/2021",
  CWA13qtrsEfflntExceedances: "2",
  FacDerivedRadWBDHu12Name: "Mosquito Creek-Chesapeake Bay",
};

const cleanFacility = {
  FacName: "EXAMPLE CLEAN FACILITY",
  FacCity: "BALTIMORE",
  FacState: "MD",
  RegistryID: "110000000001",
  FacCounty: "BALTIMORE",
  FacSNCFlg: "N",
  FacQtrsWithNC: "0",
  FacComplianceStatus: "No Violation Identified",
  FacActiveFlag: "Y",
  AIRFlag: "Y",
  TRIFlag: "Y",
};

describe("EPA ECHO facility helpers", () => {
  it("builds and parses ids", () => {
    expect(facilityKey(aberdeen)).toBe("110064605235");
    expect(facilitySubjectId(aberdeen)).toBe("epa.echo_facility:110064605235");
    expect(parseFacilitySubjectId("epa.echo_facility:110064605235")).toBe("110064605235");
    expect(parseFacilitySubjectId("110064605235")).toBe("110064605235");
  });

  it("maps ECHO rows to subjects", () => {
    const subject = subjectFromRecord(config, aberdeen, "2026-05-30T00:00:00.000Z");
    expect(subject.id).toBe("epa.echo_facility:110064605235");
    expect(subject.kind).toBe("epa.echo_facility");
    expect(subject.title).toBe("ABERDEEN PROVING GROUND, ABERDEEN AREA WWTP (110064605235)");
    expect(subject.status).toBe("ready");
    expect(subject.native_status).toBe("compliance:violation-identified");
    expect(subject.priority).toBe(1);
    expect(subject.assignee).toBe("MD");
    expect(subject.updated_at).toBe("2025-09-16T00:00:00.000Z");
    expect(subject.custom?.programs).toEqual(["CWA"]);
  });

  it("formats status, dates, numbers, and descriptions", () => {
    expect(complianceText(aberdeen)).toBe("Violation Identified");
    expect(nativeStatus(cleanFacility)).toBe("compliance:no-violation-identified");
    expect(statusFromRecord(aberdeen)).toBe("ready");
    expect(priorityFromRecord(cleanFacility)).toBe(3);
    expect(activePrograms(cleanFacility)).toEqual(["CAA", "TRI"]);
    expect(facilityLocation(aberdeen)).toBe("ABERDEEN, HARFORD County, MD, 21005");
    expect(titleFromRecord(aberdeen)).toContain("ABERDEEN PROVING GROUND");
    expect(descriptionFromRecord(aberdeen)).toContain("Compliance: Violation Identified");
    expect(parseEchoDate("03/04/2021")).toBe("2021-03-04T00:00:00.000Z");
    expect(dateOrFallback("not a date", "2026-05-30T00:00:00.000Z")).toBe("2026-05-30T00:00:00.000Z");
    expect(numberFrom("$18,399,334")).toBe(18399334);
    expect(truncate("a ".repeat(300), 20)).toMatch(/\.\.\.$/);
  });

  it("labels and filters ECHO facilities", () => {
    expect(labelsFromRecord(config, aberdeen)).toContain("state:md");
    expect(labelsFromRecord(config, aberdeen)).toContain("program:cwa");
    expect(labelsFromRecord(config, aberdeen)).toContain("compliance:violation-identified");
    expect(matchesConfiguredFilters({ ...config, state: "MD" }, aberdeen)).toBe(true);
    expect(matchesConfiguredFilters({ ...config, state: "VA" }, aberdeen)).toBe(false);
    expect(matchesConfiguredFilters({ ...config, localQuery: "gunpowder" }, aberdeen)).toBe(true);
    expect(matchesFilters(config, aberdeen, { labels_all: ["epa", "program:cwa"] })).toBe(true);
    expect(matchesFilters(config, aberdeen, { status: ["done"] })).toBe(false);
    expect(matchesFilters(config, aberdeen, { updated_since: "2026-01-01T00:00:00.000Z" })).toBe(false);
  });
});
