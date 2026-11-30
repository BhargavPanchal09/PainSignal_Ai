import { beforeEach, expect, test, vi } from "vitest";

import { GET } from "../src/app/api/repositories/search/route";
import { searchRepositoryIssues } from "@/lib/github/search-issues";

vi.mock("@/lib/github/search-issues", () => ({
  searchRepositoryIssues: vi.fn(),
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