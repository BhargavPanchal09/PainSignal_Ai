import { beforeEach, expect, test, vi } from "vitest";

import { GET } from "../src/app/api/repositories/search/route";
import { findSimilarRepositoryIssues } from "@/lib/github/similar-issues";
import { searchRepositoryIssues } from "@/lib/github/search-issues";

vi.mock("@/lib/github/search-issues", () => ({
  searchRepositoryIssues: vi.fn(),
}));

vi.mock("@/lib/github/similar-issues", () => ({
  findSimilarRepositoryIssues: vi.fn(),
  SIMILAR_ISSUE_LIMIT: 5,
}));

beforeEach(() => {
  vi.resetAllMocks();
});

test("rejects search text shorter than two characters", async () => {
  const parameters = new URLSearchParams({
    repositoryUrl: "https://github.com/test-owner/test-repo",
    query: "a",
  });

  const request = new Request(
    `http://localhost/api/repositories/search?${parameters}`,
  );

  const response = await GET(request);

  expect(response.status).toBe(400);

  expect(await response.json()).toEqual({
    error: "Enter at least 2 characters to search.",
  });

  expect(searchRepositoryIssues).not.toHaveBeenCalled();
});

test("returns a helpful error when searching saved issues fails", async () => {
  vi.mocked(searchRepositoryIssues).mockRejectedValueOnce(
    new Error("Simulated database failure"),
  );

  const parameters = new URLSearchParams({
    repositoryUrl: "https://github.com/test-owner/test-repo",
    query: "theme",
  });

  const response = await GET(
    new Request(
      `http://localhost/api/repositories/search?${parameters}`,
    ),
  );

  expect(response.status).toBe(503);

  expect(await response.json()).toEqual({
    error: "Could not search saved issues. Try again later.",
  });

  expect(searchRepositoryIssues).toHaveBeenCalledExactlyOnceWith(
    "test-owner",
    "test-repo",
    "theme",
  );
});

test("routes similarity searches to the ranker and keeps its result order", async () => {
  const matches = [
    {
      id: "e0734cd1-25f4-45b4-a76a-9ec1d635a3b2",
      number: 2,
      title: "Theme selector stops working",
      state: "open",
      html_url: "https://github.com/test-owner/test-repo/issues/2",
    },
    {
      id: "e0734cd1-25f4-45b4-a76a-9ec1d635a3b3",
      number: 10,
      title: "Settings fail to load",
      state: "closed",
      html_url: "https://github.com/test-owner/test-repo/issues/10",
    },
  ] as const;

  vi.mocked(findSimilarRepositoryIssues).mockResolvedValue([...matches]);

  const parameters = new URLSearchParams({
    repositoryUrl: "https://github.com/test-owner/test-repo",
    query: "dark mode",
    mode: "similarity",
  });

  const response = await GET(
    new Request(`http://localhost/api/repositories/search?${parameters}`),
  );

  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({
    mode: "similarity",
    issues: matches,
    limit: 5,
  });
  expect(findSimilarRepositoryIssues).toHaveBeenCalledExactlyOnceWith(
    "test-owner",
    "test-repo",
    "dark mode",
  );
  expect(searchRepositoryIssues).not.toHaveBeenCalled();
});
