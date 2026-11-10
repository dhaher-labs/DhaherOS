const DISPLAYABLE = new Set(["snapshot_unverified", "verified"]);

export function claimIsDisplayable(claim) {
  if (!claim || !DISPLAYABLE.has(claim.status) || claim.value === null || claim.value === undefined || claim.value === "") return false;
  if (!Array.isArray(claim.sources) || claim.sources.length === 0) return false;
  if (!claim.checkedAt) return false;
  if (claim.status === "verified") {
    return Boolean(claim.reviewer && claim.documentDate && claim.sources.some((source) => source.official === true));
  }
  return true;
}

export function flattenCatalog(catalog) {
  const programsByInstitution = new Map();
  for (const program of catalog?.programs ?? []) {
    if (!programsByInstitution.has(program.institutionId)) programsByInstitution.set(program.institutionId, []);
    programsByInstitution.get(program.institutionId).push(program);
  }

  return (catalog?.institutions ?? []).flatMap((institution) => {
    const claims = institution.claims ?? {};
    if (!claimIsDisplayable(claims.name)) return [];
    const institutionPrograms = (programsByInstitution.get(institution.id) ?? []).flatMap((program) => {
      const c = program.claims ?? {};
      if (!claimIsDisplayable(c.name) || !claimIsDisplayable(c.level)) return [];
      return [{
        id: program.id,
        code: program.code ?? null,
        sourceTrackCodes: program.sourceTrackCodes ?? [],
        name: c.name.value,
        level: c.level.value,
        programTypes: claimIsDisplayable(c.programTypes) ? c.programTypes.value : [],
        learningModes: claimIsDisplayable(c.learningModes) ? c.learningModes.value : [],
        claims: c
      }];
    });
    const firstSource = claims.name.sources[0];
    return [{
      id: institution.id,
      name: claims.name.value,
      shortName: claimIsDisplayable(claims.shortName) ? claims.shortName.value ?? "" : "",
      region: claimIsDisplayable(claims.region) ? claims.region.value ?? "" : "",
      address: claimIsDisplayable(claims.address) ? claims.address.value ?? "" : "",
      programs: institutionPrograms,
      code: institution.code ?? null,
      claims,
      checks: institution.checks,
      source: {
        publisher: firstSource?.publisher ?? "",
        snapshotDate: claims.name.checkedAt,
        pageUrl: firstSource?.url ?? ""
      }
    }];
  });
}

export function claimCitations(claim, label) {
  if (!claimIsDisplayable(claim)) return [];
  return (claim.sources ?? []).map((source, index) => ({
    key: `${label}-${index}-${source.url}`,
    label,
    publisher: source.publisher,
    url: source.url,
    checkedAt: claim.checkedAt,
    documentDate: claim.documentDate,
    status: claim.status
  }));
}
