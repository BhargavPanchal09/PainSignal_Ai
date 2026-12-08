import "server-only";

import { getDatabasePool } from "@/lib/db";

type SearchIssue = {
  id: string;
  number: number;
  title: string;
  state: "open" | "closed";
  html_url: string;
};

export async function searchRepositoryIssues(
  owner: string,
  repository: string,
  query: string,
) {
  const result = await getDatabasePool().query<SearchIssue>(
    `
      SELECT
        i.id,
        i.number,
        i.title,
        i.state,
        i.html_url
      FROM issues AS i
      JOIN repositories AS r ON r.id = i.repository_id
      WHERE lower(r.owner) = lower($1)
        AND lower(r.name) = lower($2)
        AND (
          strpos(lower(i.title), lower($3)) > 0
          OR strpos(lower(COALESCE(i.body, '')), lower($3)) > 0
        )
      ORDER BY i.number DESC
      LIMIT 20
    `,
    [owner, repository, query],
  );

  return result.rows;
}
export async function findSavedIssueByNumber(
  owner: string,
  repository: string,
  issueNumber: number,
) {
  // The issues table uses positive PostgreSQL INTEGER values.
  if (issueNumber < 1 || issueNumber > 2_147_483_647) {
    return [];
  }

  const result = await getDatabasePool().query<SearchIssue>(
    `
      SELECT i.id, i.number, i.title, i.state, i.html_url
      FROM issues AS i
      JOIN repositories AS r ON r.id = i.repository_id
      WHERE lower(r.owner) = lower($1)
        AND lower(r.name) = lower($2)
        AND i.number = $3
    `,
    [owner, repository, issueNumber],
  );

  return result.rows;
}
