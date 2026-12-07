import { z } from "zod";

import { repositoryReferenceSchema } from "@/lib/github/repository-url";
import { searchRepositoryIssues } from "@/lib/github/search-issues";

const searchRequestSchema = z.object({
  repositoryUrl: repositoryReferenceSchema,
  mode: z.enum(["keyword", "similarity"]).default("keyword"),
  query: z
    .string()
    .trim()
    .min(2, "Enter at least 2 characters to search.")
    .max(200, "Search text must be 200 characters or fewer."),
});

export async function GET(request: Request) {
  const url = new URL(request.url);

  const result = searchRequestSchema.safeParse({
    repositoryUrl: url.searchParams.get("repositoryUrl") ?? "",
    query: url.searchParams.get("query") ?? "",
    mode: url.searchParams.get("mode") ?? undefined,
  });

  if (!result.success) {
    return Response.json(
      {
        error:
          result.error.issues[0]?.message ??
          "Enter a valid repository URL and search text.",
      },
      { status: 400 },
    );
  }

  const { owner, repository } = result.data.repositoryUrl;
  const { query, mode } = result.data;

  try {
    if (mode === "similarity") {
      const { findSimilarRepositoryIssues, SIMILAR_ISSUE_LIMIT } =
        await import("@/lib/github/similar-issues");
      const issues = await findSimilarRepositoryIssues(owner, repository, query);
      return Response.json({
        repository: { owner, repository },
        query,
        mode,
        issues,
        limit: SIMILAR_ISSUE_LIMIT,
      });
    }

    const issues = await searchRepositoryIssues(owner, repository, query);

    return Response.json({
      repository: { owner, repository },
      query,
      issues,
      limit: 20,
      note: "Text matches in saved titles and descriptions only. GitHub was not contacted.",
    });
  } catch {
    return Response.json(
      { error: "Could not search saved issues. Try again later." },
      { status: 503 },
    );
  }
}