// The pseudonymisation rules for what belongs to a whole study.

import { mergeRules } from "./anonymize";
import { api, errorMessage } from "./api";
import type { AnonymizeRule, Project, Study } from "./types";

const ofStudy = async (study: Study, projects?: Project[]) => (projects ?? (await api.listProjects())).filter((p) => p.studyId === study.id);

/**
 * Every interview's rules and the study's together, for what belongs to the whole study (its name,
 * codebook, tags, participants, research context) and can name someone from any interview. Also of
 * the interviews an export leaves out, and those that are being transcribed again: their people
 * are in the codebook all the same. Fails when an interview's rules cannot be read: without them
 * its people's names would show in a file that says it is pseudonymised. `projects`: the
 * interviews, when the caller has them.
 */
export async function loadStudyRules(study: Study, projects?: Project[]): Promise<AnonymizeRule[]> {
  const own = await ofStudy(study, projects);
  const lists = await Promise.all(
    own.map((p) =>
      api.loadExtras(p.id).then(
        (e) => e.anonymize ?? [],
        (e) => {
          throw new Error(`${p.name}: ${errorMessage(e)}`);
        },
      ),
    ),
  );
  return mergeRules(lists.flat(), study.pseudonyms);
}

/** The same for a view, which shows what can be read: the rules, and the interviews whose rules are missing. */
export async function readStudyRules(study: Study, projects: Project[]): Promise<{ rules: AnonymizeRule[]; missing: Project[] }> {
  const missing: Project[] = [];
  const lists = await Promise.all(
    (await ofStudy(study, projects)).map((p) =>
      api.loadExtras(p.id).then(
        (e) => e.anonymize ?? [],
        () => {
          missing.push(p);
          return [];
        },
      ),
    ),
  );
  return { rules: mergeRules(lists.flat(), study.pseudonyms), missing };
}
