export type ClaimStatus = "snapshot_unverified" | "verified" | "conflict" | "stale" | "withheld";

export type SourceCode = {
  namespace: string;
  value: string | null;
  official: boolean;
} | null;

export type ClaimSource = {
  publisher: string;
  url: string;
  role: string;
  checkedAt: string | null;
  official: boolean;
  trackCode: string | null;
};

export type Claim<T> = {
  value: T;
  code: SourceCode;
  sources: ClaimSource[];
  documentDate: string | null;
  checkedAt: string | null;
  reviewer: string | null;
  evidence: { type: string; recordId: string; field: string; value: unknown } | null;
  status: ClaimStatus;
};

export type VerificationCheck = {
  status: "pending" | "verified" | "conflict" | "stale" | "withheld";
  code: string | null;
  sources: ClaimSource[];
  documentDate: string | null;
  checkedAt: string | null;
  reviewer: string | null;
  evidence: unknown;
};

export type InstitutionEntity = {
  id: string;
  entityType: "institution";
  code: SourceCode;
  claims: {
    name: Claim<string>;
    shortName: Claim<string | null>;
    region: Claim<string | null>;
    address: Claim<string | null>;
  };
  checks: {
    pddiktiInstitution: VerificationCheck;
    accreditationInstitution: VerificationCheck;
  };
};

export type ProgramEntity = {
  id: string;
  entityType: "program";
  institutionId: string;
  code: SourceCode;
  sourceTrackCodes: string[];
  claims: {
    name: Claim<string>;
    level: Claim<string>;
    programTypes: Claim<string[]>;
    learningModes: Claim<string[]>;
  };
  checks: {
    pddiktiProgram: VerificationCheck;
    accreditationProgram: VerificationCheck;
    officialCampusProgram: VerificationCheck;
    officialCampusMethod: VerificationCheck;
    officialCampusIntake: VerificationCheck;
    officialCampusTuition: VerificationCheck;
  };
};

export type CatalogData = {
  metadata: { sourceSystem: string; snapshotDate: string; verificationStatus: string; note: string };
  institutions: InstitutionEntity[];
  programs: ProgramEntity[];
};

export type ProgramView = {
  id: string;
  code: SourceCode;
  name: string;
  level: string;
  programTypes: string[];
  learningModes: string[];
  claims: ProgramEntity["claims"];
  sourceTrackCodes: string[];
};

export type Campus = {
  id: string;
  name: string;
  shortName: string;
  region: string;
  address: string;
  programs: ProgramView[];
  source: { publisher: string; snapshotDate: string; pageUrl: string };
  claims: InstitutionEntity["claims"];
  code: SourceCode;
  checks: InstitutionEntity["checks"];
};

export type IntentHint = "search" | "compare" | "fees" | "sources" | "privacy" | "howto" | "official" | "unknown";

export type Clarification = {
  question: string;
  options: string[];
  allowSkip: boolean;
};

export type ChatEnvelope = {
  intentHint: IntentHint;
  candidateIds: string[];
  selectedIds: string[];
  rotation: number;
};

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  sourceIds: string[];
  createdAt: number;
  clarification?: Clarification;
};

export type ChatReply = {
  text: string;
  sourceIds: string[];
  mode: "kilo" | "local";
  model?: string;
  intent?: IntentHint;
  clarification?: Clarification;
};
