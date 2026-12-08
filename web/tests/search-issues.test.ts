import { beforeEach, expect, test, vi } from "vitest";

import { GET } from "../src/app/api/repositories/search/route";
import { findSimilarRepositoryIssues } from "@/lib/github/similar-issues";
import { findSavedIssueByNumber, searchRepositoryIssues } from "@/lib/github/search-issues";

vi.mock("@/lib/github/search-issues", () => ({
  findSavedIssueByNumber: vi.fn(),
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

test.each(["keyword", "similarity"])(
  "looks up a saved issue number directly in %s mode",
  async (mode) => {
    const issue = {
      id: "20b4b698-1fdc-43be-9a55-d3295eb55b74",
      number: 4448,
      title: "Theme selection fails",
      state: "open" as const,
      html_url: "https://github.com/test-owner/test-repo/issues/4448",
    };
    vi.mocked(findSavedIssueByNumber).mockResolvedValueOnce([issue]);

    const parameters = new URLSearchParams({
      repositoryUrl: "https://github.com/test-owner/test-repo",
      query: " #4448 ",
      mode,
    });
    const response = await GET(
      new Request(`http://localhost/api/repositories/search?${parameters}`),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      mode: "issue-number",
      issues: [issue],
      limit: 1,
    });
    expect(findSavedIssueByNumber).toHaveBeenCalledWith("test-owner", "test-repo", 4448);
    expect(searchRepositoryIssues).not.toHaveBeenCalled();
    expect(findSimilarRepositoryIssues).not.toHaveBeenCalled();
  },
);
