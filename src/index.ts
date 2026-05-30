import { definePlugin, PluginKind, type Subject, type SubjectBackend, type SubjectListParams, type SubjectStatus } from "@launchapp-dev/animus-plugin-sdk";

const NAME = "animus-subject-epa-echo-facilities";
const VERSION = "0.1.0";
const SUBJECT_KIND = "epa.echo_facility";
const DEFAULT_API_URL = "https://echodata.epa.gov/echo";

interface Config {
  apiUrl: string;
  state?: string;
  region?: string;
  active?: string;
  major?: string;
  name?: string;
  naics?: string;
  localQuery?: string;
  limit: number;
}

interface EchoQueryResults {
  Message?: string;
  Version?: string;
  QueryRows?: string;
  QueryID?: string;
  BadSystemIDs?: string | null;
}

interface EchoFacility {
  RegistryID?: string;
  FacName?: string;
  FacStreet?: string | null;
  FacCity?: string | null;
  FacState?: string | null;
  FacZip?: string | null;
  FacCounty?: string | null;
  FacFederalFlg?: string | null;
  FacSICCodes?: string | null;
  FacNAICSCodes?: string | null;
  FacLat?: string | null;
  FacSNCFlg?: string | null;
  FacQtrsWithNC?: string | null;
  FacComplianceStatus?: string | null;
  CAAComplianceStatus?: string | null;
  CWAComplianceStatus?: string | null;
  RCRAComplianceStatus?: string | null;
  SDWAComplianceStatus?: string | null;
  FacInspectionCount?: string | null;
  FacDaysLastInspection?: string | null;
  FacDateLastInspection?: string | null;
  CAAEvaluationCount?: string | null;
  CWAInspectionCount?: string | null;
  RCRAInspectionCount?: string | null;
  FacDateLastFormalAction?: string | null;
  FacPenaltyCount?: string | null;
  FacDateLastPenalty?: string | null;
  CAAPenalties?: string | null;
  TRIReleasesTransfers?: string | null;
  TRIOnSiteReleases?: string | null;
  FacDerivedRadWBDHu8?: string | null;
  FacDerivedRadWBDHu8Name?: string | null;
  FacDerivedWBD?: string | null;
  FacDerivedRadWBDHu12Name?: string | null;
  FacFIPSCode?: string | null;
  FacMapIcon?: string | null;
  FacActiveFlag?: string | null;
  AIRFlag?: string | null;
  TRIFlag?: string | null;
  CAAHpvFlag?: string | null;
  CWAComplianceTracking?: string | null;
  CWADateLastFormalAction?: string | null;
  CWA13qtrsEfflntExceedances?: string | null;
  GHGIDs?: string | null;
  SDWASystemTypes?: string | null;
}

interface EchoQidResults extends EchoQueryResults {
  PageNo?: string;
  Facilities?: EchoFacility[];
}

interface EchoResponse<T extends EchoQueryResults> {
  Results?: T;
}

function optionalEnv(name: string): string | undefined {
  const raw = process.env[name]?.trim();
  return raw === "" ? undefined : raw;
}

function normalizeBaseUrl(raw: string | undefined, fallback: string): string {
  return (raw ?? fallback).replace(/\/+$/, "");
}

function readPositiveInt(raw: string | undefined, fallback: number, max: number): number {
  if (!raw) return fallback;
  const value = Number.parseInt(raw, 10);
  if (!Number.isFinite(value) || value < 1) return fallback;
  return Math.min(value, max);
}

function readOptionalFilter(name: string): string | undefined {
  const value = optionalEnv(name);
  if (!value) return undefined;
  if (["*", "all", "any"].includes(value.toLowerCase())) return undefined;
  return value;
}

function readYesNo(name: string, fallback?: string): string | undefined {
  const value = readOptionalFilter(name)?.toUpperCase();
  if (value === "Y" || value === "N") return value;
  return fallback;
}

function readConfig(): Config {
  return {
    apiUrl: normalizeBaseUrl(optionalEnv("EPA_ECHO_FACILITIES_API_URL"), DEFAULT_API_URL),
    state: readOptionalFilter("EPA_ECHO_FACILITIES_STATE"),
    region: readOptionalFilter("EPA_ECHO_FACILITIES_REGION"),
    active: readYesNo("EPA_ECHO_FACILITIES_ACTIVE", "Y"),
    major: readYesNo("EPA_ECHO_FACILITIES_MAJOR"),
    name: readOptionalFilter("EPA_ECHO_FACILITIES_NAME"),
    naics: readOptionalFilter("EPA_ECHO_FACILITIES_NAICS"),
    localQuery: optionalEnv("EPA_ECHO_FACILITIES_LOCAL_QUERY"),
    limit: readPositiveInt(optionalEnv("EPA_ECHO_FACILITIES_LIMIT"), 100, 500),
  };
}

function encodePart(value: string): string {
  return encodeURIComponent(value);
}

function decodePart(value: string): string {
  return decodeURIComponent(value);
}

function normalized(value: string | number | undefined | null, maxLength = 64): string | undefined {
  const trimmed = value === undefined || value === null ? undefined : String(value).trim();
  if (!trimmed) return undefined;
  const slug = trimmed.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return slug.slice(0, maxLength).replace(/-+$/g, "") || undefined;
}

function compact(value: string | undefined | null): string | undefined {
  return value?.replace(/\s+/g, " ").trim() || undefined;
}

function truncate(value: string | undefined, maxLength: number): string | undefined {
  const text = compact(value);
  if (!text) return undefined;
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength - 3).trimEnd()}...`;
}

function numberFrom(value: string | undefined | null): number | undefined {
  if (!value) return undefined;
  const cleaned = value.replace(/[$,]/g, "").trim();
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function parseEchoDate(value: string | undefined | null): string | undefined {
  const text = compact(value);
  if (!text) return undefined;
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  if (match) {
    const [, month, day, year] = match;
    return new Date(Date.UTC(Number(year), Number(month) - 1, Number(day))).toISOString();
  }
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

function dateOrFallback(value: string | undefined | null, fallback: string): string {
  return parseEchoDate(value) ?? fallback;
}

function facilityKey(facility: EchoFacility): string {
  const key = facility.RegistryID?.trim();
  if (!key) throw new Error("EPA ECHO facility row is missing RegistryID");
  return key;
}

function facilitySubjectId(facility: EchoFacility): string {
  return `${SUBJECT_KIND}:${encodePart(facilityKey(facility))}`;
}

function parseFacilitySubjectId(id: string): string {
  const raw = id.startsWith(`${SUBJECT_KIND}:`) ? id.slice(`${SUBJECT_KIND}:`.length) : id;
  const facilityId = decodePart(raw).trim();
  if (!facilityId) throw new Error(`expected id '${SUBJECT_KIND}:<frs-registry-id>', got '${id}'`);
  return facilityId;
}

function complianceText(facility: EchoFacility): string {
  return compact(facility.FacComplianceStatus) ?? "Compliance status unavailable";
}

function nativeStatus(facility: EchoFacility): string {
  const status = normalized(complianceText(facility), 80);
  return status ? `compliance:${status}` : "facility";
}

function statusFromRecord(_facility: EchoFacility): SubjectStatus {
  return "ready";
}

function priorityFromRecord(facility: EchoFacility): number {
  const status = complianceText(facility).toLowerCase();
  const qtrsWithNc = numberFrom(facility.FacQtrsWithNC) ?? 0;
  if (status.includes("no violation") && qtrsWithNc === 0 && facility.FacSNCFlg !== "Y") return 3;
  if (facility.FacSNCFlg === "Y" || status.includes("significant") || status.includes("serious") || qtrsWithNc >= 8) return 1;
  if (status.includes("violation") || status.includes("noncompliance") || qtrsWithNc > 0) return 2;
  return 3;
}

function titleFromRecord(facility: EchoFacility): string {
  return `${compact(facility.FacName) ?? facilityKey(facility)} (${facilityKey(facility)})`;
}

function facilityLocation(facility: EchoFacility): string | undefined {
  const parts = [facility.FacCity, facility.FacCounty ? `${facility.FacCounty} County` : undefined, facility.FacState, facility.FacZip]
    .map((part) => compact(part))
    .filter((part): part is string => Boolean(part));
  return parts.join(", ") || undefined;
}

function activePrograms(facility: EchoFacility): string[] {
  const programs: string[] = [];
  if (facility.AIRFlag === "Y") programs.push("CAA");
  if (facility.CWAComplianceStatus || facility.CWAInspectionCount || facility.CWAComplianceTracking) programs.push("CWA");
  if (facility.RCRAComplianceStatus || facility.RCRAInspectionCount) programs.push("RCRA");
  if (facility.SDWAComplianceStatus || facility.SDWASystemTypes) programs.push("SDWA");
  if (facility.TRIFlag === "Y") programs.push("TRI");
  if (facility.GHGIDs) programs.push("GHG");
  return [...new Set(programs)];
}

function descriptionFromRecord(facility: EchoFacility): string {
  const programs = activePrograms(facility);
  const parts = [
    compact(facility.FacStreet) ? `Address: ${facility.FacStreet}` : undefined,
    facilityLocation(facility) ? `Location: ${facilityLocation(facility)}` : undefined,
    `Compliance: ${complianceText(facility)}`,
    facility.FacQtrsWithNC ? `Quarters with noncompliance: ${facility.FacQtrsWithNC}` : undefined,
    facility.FacInspectionCount ? `Inspections: ${facility.FacInspectionCount}` : undefined,
    facility.FacDateLastInspection ? `Last inspection: ${facility.FacDateLastInspection}` : undefined,
    facility.FacDateLastFormalAction ? `Last formal action: ${facility.FacDateLastFormalAction}` : undefined,
    facility.FacDateLastPenalty ? `Last penalty: ${facility.FacDateLastPenalty}` : undefined,
    programs.length > 0 ? `Programs: ${programs.join(", ")}` : undefined,
    facility.FacDerivedRadWBDHu8Name ? `Watershed: ${facility.FacDerivedRadWBDHu8Name}` : undefined,
  ].filter((value): value is string => Boolean(value && value.trim()));
  return truncate(parts.join(". "), 900) ?? `EPA ECHO facility ${facilityKey(facility)}`;
}

function labelsFromRecord(config: Config, facility: EchoFacility): string[] {
  const labels = new Set<string>(["epa", "echo", "facility", `registry:${facilityKey(facility)}`]);
  const entries: Array<[string, string | number | undefined | null]> = [
    ["state", facility.FacState],
    ["county", facility.FacCounty],
    ["city", facility.FacCity],
    ["zip", facility.FacZip],
    ["fips", facility.FacFIPSCode],
    ["active", facility.FacActiveFlag],
    ["federal", facility.FacFederalFlg],
    ["compliance", complianceText(facility)],
    ["snc", facility.FacSNCFlg],
    ["huc8", facility.FacDerivedRadWBDHu8],
    ["huc8-name", facility.FacDerivedRadWBDHu8Name],
    ["huc12", facility.FacDerivedWBD],
    ["sic", facility.FacSICCodes],
    ["naics", facility.FacNAICSCodes],
  ];
  for (const [prefix, value] of entries) {
    const label = normalized(value, 80);
    if (label) labels.add(`${prefix}:${label}`);
  }
  for (const program of activePrograms(facility)) labels.add(`program:${program.toLowerCase()}`);
  if (config.state) labels.add(`query-state:${normalized(config.state, 32) ?? config.state}`);
  if (config.region) labels.add(`query-region:${normalized(config.region, 32) ?? config.region}`);
  if (config.active) labels.add(`query-active:${normalized(config.active, 32) ?? config.active}`);
  if (config.major) labels.add(`query-major:${normalized(config.major, 32) ?? config.major}`);
  return [...labels];
}

function facilityUrl(facility: EchoFacility): string {
  return `https://echo.epa.gov/detailed-facility-report?fid=${encodePart(facilityKey(facility))}`;
}

function subjectFromRecord(config: Config, facility: EchoFacility, fetchedAt = new Date().toISOString()): Subject {
  return {
    id: facilitySubjectId(facility),
    kind: SUBJECT_KIND,
    title: titleFromRecord(facility),
    description: descriptionFromRecord(facility),
    status: statusFromRecord(facility),
    created_at: fetchedAt,
    updated_at: dateOrFallback(facility.FacDateLastInspection ?? facility.FacDateLastFormalAction ?? facility.FacDateLastPenalty, fetchedAt),
    labels: labelsFromRecord(config, facility),
    assignee: compact(facility.FacState) ?? "EPA ECHO",
    url: facilityUrl(facility),
    native_status: nativeStatus(facility),
    priority: priorityFromRecord(facility),
    custom: {
      registry_id: facilityKey(facility),
      name: facility.FacName,
      street: facility.FacStreet,
      city: facility.FacCity,
      state: facility.FacState,
      zip: facility.FacZip,
      county: facility.FacCounty,
      federal: facility.FacFederalFlg,
      active: facility.FacActiveFlag,
      latitude: numberFrom(facility.FacLat),
      compliance_status: facility.FacComplianceStatus,
      snc_flag: facility.FacSNCFlg,
      quarters_with_noncompliance: numberFrom(facility.FacQtrsWithNC),
      inspection_count: numberFrom(facility.FacInspectionCount),
      days_since_last_inspection: numberFrom(facility.FacDaysLastInspection),
      last_inspection_date: facility.FacDateLastInspection,
      last_formal_action_date: facility.FacDateLastFormalAction,
      last_penalty_date: facility.FacDateLastPenalty,
      penalty_count: numberFrom(facility.FacPenaltyCount),
      caa_compliance_status: facility.CAAComplianceStatus,
      cwa_compliance_status: facility.CWAComplianceStatus,
      rcra_compliance_status: facility.RCRAComplianceStatus,
      sdwa_compliance_status: facility.SDWAComplianceStatus,
      programs: activePrograms(facility),
      huc8: facility.FacDerivedRadWBDHu8,
      huc8_name: facility.FacDerivedRadWBDHu8Name,
      huc12: facility.FacDerivedWBD,
      huc12_name: facility.FacDerivedRadWBDHu12Name,
      raw: facility,
    },
  };
}

function matchesConfiguredFilters(config: Config, facility: EchoFacility): boolean {
  if (!facility.RegistryID) return false;
  if (config.state && !(config.state.split(",").map((value) => value.trim().toUpperCase()).includes((facility.FacState ?? "").toUpperCase()))) return false;
  if (config.active && config.active !== facility.FacActiveFlag) return false;
  if (!config.localQuery) return true;
  const needle = config.localQuery.toLowerCase();
  const haystack = [
    facility.RegistryID,
    facility.FacName,
    facility.FacStreet,
    facility.FacCity,
    facility.FacCounty,
    facility.FacState,
    facility.FacZip,
    facility.FacComplianceStatus,
    facility.CAAComplianceStatus,
    facility.CWAComplianceStatus,
    facility.RCRAComplianceStatus,
    facility.SDWAComplianceStatus,
    facility.FacDerivedRadWBDHu8,
    facility.FacDerivedRadWBDHu8Name,
    facility.FacDerivedWBD,
    facility.FacDerivedRadWBDHu12Name,
    activePrograms(facility).join(" "),
  ].join(" ").toLowerCase();
  return haystack.includes(needle);
}

function matchesFilters(config: Config, facility: EchoFacility, params: SubjectListParams): boolean {
  if (!matchesConfiguredFilters(config, facility)) return false;
  const subject = subjectFromRecord(config, facility);
  if (params.status && params.status.length > 0 && !params.status.includes(subject.status)) return false;
  if (params.assignee && params.assignee.length > 0 && (!subject.assignee || !params.assignee.includes(subject.assignee))) return false;
  const labels = new Set(subject.labels ?? []);
  if (params.labels_all && !params.labels_all.every((label) => labels.has(label))) return false;
  if (params.labels_any && params.labels_any.length > 0 && !params.labels_any.some((label) => labels.has(label))) return false;
  if (params.updated_since && new Date(subject.updated_at) < new Date(params.updated_since)) return false;
  return true;
}

class EpaEchoFacilitiesClient {
  constructor(private readonly config: Config) {}

  async requestJson<T extends EchoQueryResults>(path: string, query: Record<string, string | number | undefined> = {}): Promise<T> {
    const url = new URL(`${this.config.apiUrl}${path}`);
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) url.searchParams.set(key, String(value));
    }
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": `${NAME}/${VERSION} (https://github.com/launchapp-dev/${NAME}; mailto:opensource@launchapp.dev)`,
      },
    });
    const text = await response.text();
    if (!response.ok) throw new Error(`EPA ECHO API ${response.status} ${response.statusText}: ${text.slice(0, 500)}`);
    const body = JSON.parse(text) as EchoResponse<T>;
    const results = body.Results;
    if (!results) throw new Error("EPA ECHO API response is missing Results");
    if (results.Message && !["Success", "Working"].includes(results.Message)) throw new Error(results.Message);
    return results;
  }

  async createQuery(overrides: Partial<Pick<Config, "name">> = {}): Promise<string> {
    const results = await this.requestJson<EchoQueryResults>("/echo_rest_services.get_facilities", {
      output: "json",
      p_st: this.config.state,
      p_reg: this.config.region,
      p_act: this.config.active,
      p_maj: this.config.major,
      p_fn: overrides.name ?? this.config.name,
      p_ncs: this.config.naics,
    });
    if (!results.QueryID) throw new Error("EPA ECHO get_facilities response is missing QueryID");
    return results.QueryID;
  }

  async facilitiesForQuery(queryId: string, limit = this.config.limit): Promise<EchoFacility[]> {
    const results = await this.requestJson<EchoQidResults>("/echo_rest_services.get_qid", {
      output: "json",
      qid: queryId,
      responseset: limit,
    });
    return results.Facilities ?? [];
  }

  async list(limit = this.config.limit): Promise<EchoFacility[]> {
    return this.facilitiesForQuery(await this.createQuery(), limit);
  }

  async get(registryId: string): Promise<EchoFacility> {
    const results = await this.requestJson<EchoQueryResults>("/echo_rest_services.get_facilities", {
      output: "json",
      p_sfs: registryId,
    });
    if (!results.QueryID) throw new Error(`EPA ECHO facility not found: ${registryId}`);
    const facilities = await this.facilitiesForQuery(results.QueryID, 1);
    const facility = facilities.find((item) => item.RegistryID === registryId) ?? facilities[0];
    if (!facility) throw new Error(`EPA ECHO facility not found: ${registryId}`);
    return facility;
  }
}

function buildBackend(): SubjectBackend {
  let cached: { client: EpaEchoFacilitiesClient; config: Config } | null = null;
  const runtime = (): { client: EpaEchoFacilitiesClient; config: Config } => {
    if (!cached) {
      const config = readConfig();
      cached = { client: new EpaEchoFacilitiesClient(config), config };
    }
    return cached;
  };
  return {
    async list(params) {
      const { client, config } = runtime();
      const records = await client.list();
      return {
        subjects: records.filter((record) => matchesFilters(config, record, params)).map((record) => subjectFromRecord(config, record)),
        next_cursor: null,
        fetched_at: new Date().toISOString(),
      };
    },
    async get(params) {
      const { client, config } = runtime();
      return subjectFromRecord(config, await client.get(parseFacilitySubjectId(params.id)));
    },
    schema() {
      return {
        kinds: [SUBJECT_KIND],
        status_values: ["ready", "in-progress", "blocked", "done", "cancelled"],
        supports_watch: false,
        supports_create: false,
        supports_pagination: false,
        native_status_values: ["facility", "compliance:no-violation-identified", "compliance:violation-identified"],
        status_dispatch_hints: [
          { native_status: "facility", status: "ready" },
          { native_status: "compliance:no-violation-identified", status: "ready" },
          { native_status: "compliance:violation-identified", status: "ready" },
        ],
        custom_fields: [
          "registry_id",
          "name",
          "street",
          "city",
          "state",
          "zip",
          "county",
          "federal",
          "active",
          "latitude",
          "compliance_status",
          "snc_flag",
          "quarters_with_noncompliance",
          "inspection_count",
          "days_since_last_inspection",
          "last_inspection_date",
          "last_formal_action_date",
          "last_penalty_date",
          "penalty_count",
          "caa_compliance_status",
          "cwa_compliance_status",
          "rcra_compliance_status",
          "sdwa_compliance_status",
          "programs",
          "huc8",
          "huc8_name",
          "huc12",
          "huc12_name",
          "raw",
        ],
      };
    },
    async health() {
      try {
        const { client } = runtime();
        await client.list(1);
        return { status: "healthy", uptime_ms: null, memory_usage_bytes: null, last_error: null };
      } catch (err) {
        return { status: "unhealthy", uptime_ms: null, memory_usage_bytes: null, last_error: String(err) };
      }
    },
  };
}

export {
  EpaEchoFacilitiesClient,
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
};

const plugin = definePlugin({
  kind: PluginKind.SubjectBackend,
  name: NAME,
  version: VERSION,
  description: "EPA ECHO regulated facilities subject backend plugin for Animus",
  subject_kinds: [SUBJECT_KIND],
  env_required: [
    { name: "EPA_ECHO_FACILITIES_API_URL", description: `Optional EPA ECHO API base URL. Defaults to ${DEFAULT_API_URL}.`, required: false },
    { name: "EPA_ECHO_FACILITIES_STATE", description: "Optional comma-separated state abbreviation filter, for example MD or MD,VA.", required: false },
    { name: "EPA_ECHO_FACILITIES_REGION", description: "Optional comma-separated EPA region filter, for example 03.", required: false },
    { name: "EPA_ECHO_FACILITIES_ACTIVE", description: "Optional active operating facility filter: Y or N. Defaults to Y.", required: false },
    { name: "EPA_ECHO_FACILITIES_MAJOR", description: "Optional major facility filter: Y or N.", required: false },
    { name: "EPA_ECHO_FACILITIES_NAME", description: "Optional facility name search sent to EPA ECHO.", required: false },
    { name: "EPA_ECHO_FACILITIES_NAICS", description: "Optional comma-separated NAICS code filter.", required: false },
    { name: "EPA_ECHO_FACILITIES_LOCAL_QUERY", description: "Optional local text query applied to ECHO facility rows after fetch.", required: false },
    { name: "EPA_ECHO_FACILITIES_LIMIT", description: "Optional maximum facility count from 1 to 500. Defaults to 100.", required: false },
  ],
  impl: buildBackend(),
});

function isDirectRun(): boolean {
  const entry = process.argv[1] ?? "";
  return entry.endsWith("index.cjs") || entry.endsWith("index.js") || entry.endsWith(NAME);
}

if (isDirectRun()) {
  plugin.run().catch((err) => {
    process.stderr.write(`[${NAME}] fatal: ${String(err)}\n`);
    process.exit(1);
  });
}
