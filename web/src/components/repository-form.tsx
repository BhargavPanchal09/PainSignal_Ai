"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { repositoryReferenceSchema } from "@/lib/github/repository-url";

const issueSchema = z.object({
  id: z.union([z.number().int(), z.uuid()]),
  number: z.number().int(),
  title: z.string(),
  state: z.enum(["open", "closed"]),
  html_url: z.url({
    protocol: /^https$/,
    hostname: /^github\.com$/,
  }),
});

type Issue = z.infer<typeof issueSchema>;

const sampleResponseSchema = z.object({
  issues: z.array(issueSchema),
  sample: z.object({
    pagesFetched: z.number().int().nonnegative(),
    entriesFetched: z.number().int().nonnegative(),
    issuesReturned: z.number().int().nonnegative(),
    issuesRemoved: z.number().int().nonnegative().optional(),
  }),
});

const savedResponseSchema = z.object({
  mode: z.enum(["similarity", "issue-number"]).optional(),
  issues: z.array(issueSchema.extend({ id: z.uuid() })),
});

const errorResponseSchema = z.object({
  error: z.string(),
});

export function RepositoryForm() {
  const [isLoading, setIsLoading] = useState(false);
  const [repositoryUrl, setRepositoryUrl] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchMode, setSearchMode] = useState<"keyword" | "similarity">("keyword");
  const [message, setMessage] = useState("");
  const [issues, setIssues] = useState<Issue[] | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isLoading) {
      return;
    }

    setIssues(null);

    const result = repositoryReferenceSchema.safeParse(repositoryUrl);

    if (!result.success) {
      setMessage(
        result.error.issues[0]?.message ?? "Enter a valid repository URL.",
      );
      return;
    }

    setIsLoading(true);
    setMessage("Fetching and saving issues…");

    try {
      const response = await fetch("/api/github/issues", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ repositoryUrl }),
        signal: AbortSignal.timeout(15_000),
      });

      const data: unknown = await response.json();

      if (!response.ok) {
        const errorResult = errorResponseSchema.safeParse(data);

        setMessage(
          errorResult.success
            ? errorResult.data.error
            : "The server could not complete the request.",
        );
        return;
      }

      const sampleResult = sampleResponseSchema.safeParse(data);

      if (!sampleResult.success) {
        setMessage("The server returned an unexpected response.");
        return;
      }

      const { pagesFetched, entriesFetched, issuesReturned, issuesRemoved = 0 } =
        sampleResult.data.sample;

      const removalMessage = issuesRemoved === 0
        ? ""
        : ` Removed ${issuesRemoved} saved ${issuesRemoved === 1 ? "issue" : "issues"} no longer available in this repository.`;
      setIssues(sampleResult.data.issues);
      setMessage(
        `Saved ${issuesReturned} issues after checking ${entriesFetched} entries across ${pagesFetched} batches. Limits: 20 issues or 3 batches. Additional issues may be omitted.${removalMessage}`,
      );
    } catch {
      setMessage(
        "Could not complete the request. Check your connection and try again.",
      );
    } finally {
      setIsLoading(false);
    }
  }

  async function handleLoadSaved(searchText?: string) {
    if (isLoading) {
      return;
    }

    setIssues(null);

    const result = repositoryReferenceSchema.safeParse(repositoryUrl);

    if (!result.success) {
      setMessage(
        result.error.issues[0]?.message ?? "Enter a valid repository URL.",
      );
      return;
    }

    const query = searchText?.trim();

    if (query !== undefined && (query.length < 2 || query.length > 200)) {
      setMessage("Enter between 2 and 200 characters to search.");
      return;
    }

    const isSearch = query !== undefined;
    const isSimilarity = isSearch && searchMode === "similarity";
    const failureMessage = isSearch
      ? "Could not search saved issues. Try again later."
      : "Could not load saved issues. Try again later.";

    setIsLoading(true);
    setMessage(isSearch ? "Searching saved issues…" : "Loading saved issues…");

    try {
      const parameters = new URLSearchParams({
        repositoryUrl: repositoryUrl.trim(),
      });

      const endpoint = isSearch
        ? "/api/repositories/search"
        : "/api/repositories/issues";

      if (query !== undefined) {
        parameters.set("query", query);
        parameters.set("mode", searchMode);
      }

      const response = await fetch(`${endpoint}?${parameters.toString()}`, {
        cache: "no-store",
        signal: AbortSignal.timeout(isSimilarity ? 90_000 : 15_000),
      });

      const data: unknown = await response.json();

      if (!response.ok) {
        const errorResult = errorResponseSchema.safeParse(data);
        setMessage(errorResult.success ? errorResult.data.error : failureMessage);
        return;
      }

      const savedResult = savedResponseSchema.safeParse(data);

      if (!savedResult.success) {
        setMessage("The server returned an unexpected response.");
        return;
      }

      const savedIssues = savedResult.data.issues;

      setIssues(savedIssues);
      if (savedResult.data.mode === "issue-number") {
        setMessage(
          savedIssues.length > 0
            ? `Found saved issue #${savedIssues[0].number}.`
            : `Issue ${query} is not saved for this repository.`,
        );
      } else if (isSimilarity) {
        setMessage(
          savedIssues.length === 0
            ? `No close matches among recent saved issues for “${query}”.`
            : `Showing close matches for “${query}” (${savedIssues.length}). Check the original reports to judge relevance.`,
        );
      } else if (isSearch) {
        setMessage(`Found ${savedIssues.length} saved issues matching “${query}”.`);
      } else {
        setMessage(`Loaded ${savedIssues.length} saved issues, up to 20. Saved data may be older than GitHub.`);
      }
    } catch {
      setMessage(failureMessage);
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-8 space-y-3">
      <label htmlFor="repository-url" className="block text-sm font-medium">
        GitHub repository URL
      </label>

      <input
        id="repository-url"
        name="repositoryUrl"
        type="text"
        value={repositoryUrl}
        onChange={(event) => {
          setRepositoryUrl(event.target.value);
          setMessage("");
          setIssues(null);
        }}
        disabled={isLoading}
        placeholder="https://github.com/owner/repository"
        autoCapitalize="none"
        spellCheck={false}
        aria-describedby="repository-help repository-message"
        className="min-h-12 w-full rounded-md border border-input bg-background px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      />

      <p id="repository-help" className="text-sm text-gray-600">
        Use the repository homepage URL.
      </p>

      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={isLoading}>
          Analyze repository
        </Button>

        <Button
          type="button"
          variant="outline"
          disabled={isLoading}
          onClick={() => void handleLoadSaved()}
        >
          Load saved issues
        </Button>
      </div>

      <div className="space-y-2">
        <label htmlFor="issue-search" className="block text-sm font-medium">
          Search saved issues
        </label>

        <input
          id="issue-search"
          type="search"
          value={searchQuery}
          onChange={(event) => {
            setSearchQuery(event.target.value);
            setMessage("");
            setIssues(null);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) {
              event.preventDefault();
              void handleLoadSaved(searchQuery);
            }
          }}
          disabled={isLoading}
          maxLength={200}
          aria-describedby="repository-message"
          placeholder={searchMode === "similarity" ? "e.g. dark mode breaks" : "e.g. theme"}
          className="min-h-12 w-full rounded-md border border-input bg-background px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        />

        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="search-mode" className="text-sm font-medium">
            Search by
          </label>
          <select
            id="search-mode"
            value={searchMode}
            onChange={(event) => {
              setSearchMode(event.target.value === "similarity" ? "similarity" : "keyword");
              setMessage("");
              setIssues(null);
            }}
            disabled={isLoading}
            className="min-h-9 rounded-md border border-input bg-background px-2 text-sm"
          >
            <option value="keyword">Keyword</option>
            <option value="similarity">Similarity</option>
          </select>
          <Button
            type="button"
            variant="outline"
            disabled={isLoading}
            onClick={() => void handleLoadSaved(searchQuery)}
          >
            Search
          </Button>
        </div>
      </div>

      <p
        id="repository-message"
        aria-live="polite"
        className="text-sm text-gray-700"
      >
        {message}
      </p>

      {issues !== null && (
        <section aria-labelledby="issues-heading" className="pt-6">
          <h2 id="issues-heading" className="text-xl font-semibold">
            Issue results
          </h2>

          {issues.length === 0 ? (
            <p className="mt-3 text-sm text-gray-600">
              No issues were returned for this request.
            </p>
          ) : (
            <ul className="mt-4 space-y-4">
              {issues.map((issue) => (
                <li
                  key={issue.id}
                  className="rounded-lg border border-border p-4"
                >
                  <p className="text-sm text-gray-600">
                    #{issue.number} · {issue.state}
                  </p>

                  <h3 className="mt-2 break-words font-semibold">
                    {issue.title}
                  </h3>

                  <a
                    href={issue.html_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-block rounded-sm underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    View on GitHub ↗
                    <span className="sr-only">
                      {" "}issue #{issue.number}, opens in a new tab
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </form>
  );
}