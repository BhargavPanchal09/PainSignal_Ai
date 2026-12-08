import "server-only";

import { getDatabasePool } from "@/lib/db";

type ImportedIssue = {
  id: number;
  number: number;
  title: string;
  body: string | null;
  state: "open" | "closed";
  html_url: string;
};

type RepositoryReference = {
  owner: string;
  repository: string;
};

export type SavedIssueCandidate = {
  id: string;
  github_id: string;
  number: number;
  imported_at: string;
};

export type CheckedSavedIssue = {
  candidate: SavedIssueCandidate;
  issue: ImportedIssue | null;
};

export async function findSavedIssueCandidates(
  reference: RepositoryReference,
  importedIds: number[],
) {
  const result = await getDatabasePool().query<SavedIssueCandidate>(
    `
      SELECT i.id, i.github_id, i.number, i.imported_at::text AS imported_at
      FROM issues AS i
      JOIN repositories AS r ON r.id = i.repository_id
      WHERE lower(r.owner) = lower($1)
        AND lower(r.name) = lower($2)
        AND NOT (i.github_id = ANY($3::bigint[]))
      ORDER BY i.imported_at, i.number
      LIMIT 3
    `,
    [reference.owner, reference.repository, importedIds],
  );

  return result.rows;
}

export async function saveRepositoryIssues(
  reference: RepositoryReference,
  issues: ImportedIssue[],
  checkedIssues: CheckedSavedIssue[],
) {
  const client = await getDatabasePool().connect();

  try {
    await client.query("BEGIN");

    const repositoryResult = await client.query<{ id: string }>(
      `
        INSERT INTO repositories (owner, name)
        VALUES ($1, $2)
        ON CONFLICT (lower(owner), lower(name))
        DO UPDATE SET
          owner = EXCLUDED.owner,
          name = EXCLUDED.name
        RETURNING id
      `,
      [reference.owner, reference.repository],
    );

    const repositoryId = repositoryResult.rows[0]?.id;

    if (!repositoryId) {
      throw new Error("The repository could not be saved.");
    }

    let issuesRemoved = 0;
    for (const { candidate, issue } of checkedIssues) {
      // Match the checked version so a concurrent import can refresh the row safely.
      const checkedVersion = [repositoryId, candidate.id, candidate.imported_at];
      if (issue === null) {
        const deleted = await client.query(
          `
            DELETE FROM issues
            WHERE repository_id = $1 AND id = $2 AND imported_at = $3
          `,
          checkedVersion,
        );
        issuesRemoved += deleted.rowCount ?? 0;
      } else {
        await client.query(
          `
            UPDATE issues
            SET title = $4, body = $5, state = $6, html_url = $7, imported_at = NOW()
            WHERE repository_id = $1 AND id = $2 AND imported_at = $3
          `,
          [...checkedVersion, issue.title, issue.body, issue.state, issue.html_url],
        );
      }
    }

    for (const issue of issues) {
      await client.query(
        `
          INSERT INTO issues (
            repository_id,
            github_id,
            number,
            title,
            body,
            state,
            html_url
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7)
          ON CONFLICT (github_id)
          DO UPDATE SET
            repository_id = EXCLUDED.repository_id,
            number = EXCLUDED.number,
            title = EXCLUDED.title,
            body = EXCLUDED.body,
            state = EXCLUDED.state,
            html_url = EXCLUDED.html_url,
            imported_at = NOW()
        `,
        [
          repositoryId,
          issue.id,
          issue.number,
          issue.title,
          issue.body,
          issue.state,
          issue.html_url,
        ],
      );
    }

    await client.query("COMMIT");

    return {
      repositoryId,
      issuesSaved: issues.length,
      issuesRemoved,
    };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}