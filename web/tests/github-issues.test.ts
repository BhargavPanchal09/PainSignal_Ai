import { afterEach, expect, test, vi } from "vitest";

import { POST } from "../src/app/api/github/issues/route";
import {
  findSavedIssueCandidates,
  saveRepositoryIssues,
} from "@/lib/github/save-issues";

vi.mock("@/lib/github/save-issues", () => ({
  findSavedIssueCandidates: vi.fn().mockResolvedValue([]),
  saveRepositoryIssues: vi.fn().mockResolvedValue({
    repositoryId: "00000000-0000-4000-8000-000000000001",
    issuesSaved: 0,
    issuesRemoved: 0,
  }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

test("returns a helpful error when GitHub refuses the request", async () => {
  const mockFetch = vi.fn().mockResolvedValue(
    new Response(null, {
      status: 403,
    }),
  );

  vi.stubGlobal("fetch", mockFetch);

  const request = new Request(
    "http://localhost/api/github/issues",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        repositoryUrl: "https://github.com/withastro/starlight",
      }),
    },
  );

  const response = await POST(request);

  expect(response.status).toBe(503);

  const body: unknown = await response.json();

  expect(body).toEqual({
    error:
      "GitHub refused this request. An API limit or access restriction may apply. Try again later.",
  });

  expect(mockFetch).toHaveBeenCalledTimes(1);
});
test("returns an error when the GitHub request times out", async () => {
  const mockFetch = vi.fn().mockRejectedValue(
    new DOMException("The request timed out.", "TimeoutError"),
  );

  vi.stubGlobal("fetch", mockFetch);

  const request = new Request(
    "http://localhost/api/github/issues",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        repositoryUrl: "https://github.com/withastro/starlight",
      }),
    },
  );

  const response = await POST(request);

  expect(response.status).toBe(504);

  const body: unknown = await response.json();

  expect(body).toEqual({
    error:
      "Could not complete the GitHub requests within the time limit. Try again later.",
  });

  expect(mockFetch).toHaveBeenCalledTimes(1);
});
test("does not return partial issues when a later batch fails", async () => {
  // Fictional data used only to test behavior.
  const firstBatch = [
    {
      id: 1,
      number: 1,
      title: "Fictional test report",
      body: "This report exists only inside the automated test.",
      state: "open",
      html_url: "https://github.com/test-owner/test-repo/issues/1",
    },
  ];

  const mockFetch = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json(firstBatch, {
        headers: {
          Link: '<https://api.github.com/repos/test-owner/test-repo/issues?page=2>; rel="next"',
        },
      }),
    )
    .mockResolvedValueOnce(
      new Response(null, {
        status: 500,
      }),
    );

  vi.stubGlobal("fetch", mockFetch);

  const request = new Request(
    "http://localhost/api/github/issues",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        repositoryUrl: "https://github.com/test-owner/test-repo",
      }),
    },
  );

  const response = await POST(request);

  expect(response.status).toBe(502);

  const body: unknown = await response.json();

  expect(body).toEqual({
    error: "GitHub could not complete the request. Try again later.",
  });

  expect(mockFetch).toHaveBeenCalledTimes(2);
});
test("stops after three batches even when another page exists", async () => {
  // Fictional pull requests used only inside this test.
  const pullRequests = Array.from({ length: 30 }, (_, index) => ({
    id: index + 1,
    number: index + 1,
    title: "Fictional test pull request",
    body: null,
    state: "open",
    html_url: `https://github.com/test-owner/test-repo/pull/${index + 1}`,
    pull_request: {},
  }));

  const mockFetch = vi.fn().mockImplementation(() =>
    Promise.resolve(
      Response.json(pullRequests, {
        headers: {
          Link: '<https://api.github.com/repos/test-owner/test-repo/issues?page=2>; rel="next"',
        },
      }),
    ),
  );

  vi.stubGlobal("fetch", mockFetch);

  const request = new Request(
    "http://localhost/api/github/issues",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        repositoryUrl: "https://github.com/test-owner/test-repo",
      }),
    },
  );

  const response = await POST(request);
  const body: unknown = await response.json();

  expect(response.status).toBe(200);

  expect(body).toMatchObject({
    issues: [],
    sample: {
      pagesFetched: 3,
      entriesFetched: 90,
      issuesReturned: 0,
    },
  });

  expect(mockFetch).toHaveBeenCalledTimes(3);
});
test("returns at most twenty issues and stops requesting more batches", async () => {
  // Fictional issues used only inside this test.
  const issues = Array.from({ length: 30 }, (_, index) => ({
    id: index + 1,
    number: index + 1,
    title: `Fictional test issue ${index + 1}`,
    body: null,
    state: "open",
    html_url: `https://github.com/test-owner/test-repo/issues/${index + 1}`,
  }));

  const mockFetch = vi.fn().mockResolvedValue(
    Response.json(issues, {
      headers: {
        Link: '<https://api.github.com/repos/test-owner/test-repo/issues?page=2>; rel="next"',
      },
    }),
  );

  vi.stubGlobal("fetch", mockFetch);

  const request = new Request(
    "http://localhost/api/github/issues",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        repositoryUrl: "https://github.com/test-owner/test-repo",
      }),
    },
  );

  const response = await POST(request);
  const body: unknown = await response.json();

  expect(response.status).toBe(200);

  expect(body).toMatchObject({
    sample: {
      pagesFetched: 1,
      entriesFetched: 30,
      issuesReturned: 20,
    },
    issues: expect.any(Array),
  });

  expect(body).toHaveProperty("issues.length", 20);
  expect(mockFetch).toHaveBeenCalledTimes(1);
});

test("returns an issue only once when it appears in two batches", async () => {
  // Fictional issues used only inside this test.
  const firstIssue = {
    id: 101,
    number: 1,
    title: "Fictional issue A",
    body: null,
    state: "open",
    html_url: "https://github.com/test-owner/test-repo/issues/1",
  };

  const secondIssue = {
    ...firstIssue,
    id: 102,
    number: 2,
    title: "Fictional issue B",
    html_url: "https://github.com/test-owner/test-repo/issues/2",
  };

  const mockFetch = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json([firstIssue], {
        headers: {
          Link: '<https://api.github.com/repos/test-owner/test-repo/issues?page=2>; rel="next"',
        },
      }),
    )
    .mockResolvedValueOnce(
      Response.json([firstIssue, secondIssue]),
    );

  vi.stubGlobal("fetch", mockFetch);

  const request = new Request(
    "http://localhost/api/github/issues",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        repositoryUrl: "https://github.com/test-owner/test-repo",
      }),
    },
  );

  const response = await POST(request);
  const body: unknown = await response.json();

  expect(response.status).toBe(200);

  expect(body).toMatchObject({
    issues: [firstIssue, secondIssue],
    sample: {
      pagesFetched: 2,
      entriesFetched: 3,
      issuesReturned: 2,
    },
  });

  expect(body).toHaveProperty("issues.length", 2);
  expect(mockFetch).toHaveBeenCalledTimes(2);
});
test("returns an empty issue list when GitHub has no entries", async () => {
  const mockFetch = vi.fn().mockResolvedValue(
    Response.json([]),
  );

  vi.stubGlobal("fetch", mockFetch);

  const request = new Request(
    "http://localhost/api/github/issues",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        repositoryUrl: "https://github.com/test-owner/test-repo",
      }),
    },
  );

  const response = await POST(request);
  const body: unknown = await response.json();

  expect(response.status).toBe(200);

  expect(body).toMatchObject({
    issues: [],
    sample: {
      pagesFetched: 1,
      entriesFetched: 0,
      issuesReturned: 0,
    },
  });

  expect(mockFetch).toHaveBeenCalledTimes(1);
});
test("returns a helpful error when saving issues fails", async () => {
  const mockFetch = vi.fn().mockResolvedValue(Response.json([]));

  vi.stubGlobal("fetch", mockFetch);

  vi.mocked(saveRepositoryIssues).mockRejectedValueOnce(
    new Error("Simulated database failure"),
  );

  const request = new Request(
    "http://localhost/api/github/issues",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        repositoryUrl: "https://github.com/test-owner/test-repo",
      }),
    },
  );

  const response = await POST(request);

  expect(response.status).toBe(503);

  expect(await response.json()).toEqual({
    error:
      "Issues were fetched from GitHub, but could not be saved. Try again later.",
  });
});

test("explains that a redirected repository needs its current URL", async () => {
  const fetchMock = vi.fn().mockResolvedValue(new Response(null, {
    status: 301,
    headers: { Location: "https://api.github.com/repositories/1/issues" },
  }));
  vi.stubGlobal("fetch", fetchMock);

  const response = await POST(new Request("http://localhost/api/github/issues", {
    method: "POST",
    body: JSON.stringify({ repositoryUrl: "https://github.com/example/older-name" }),
  }));

  expect(response.status).toBe(409);
  expect(await response.json()).toEqual({
    error: "GitHub redirected this repository. Open it on GitHub and paste its current homepage URL.",
  });
  expect(fetchMock).toHaveBeenCalledExactlyOnceWith(expect.any(URL), expect.objectContaining({
    redirect: "manual",
  }));
});

test("reports a connection failure separately from a timeout", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));

  const response = await POST(new Request("http://localhost/api/github/issues", {
    method: "POST",
    body: JSON.stringify({ repositoryUrl: "https://github.com/example/example" }),
  }));

  expect(response.status).toBe(502);
  expect(await response.json()).toEqual({
    error: "Could not reach GitHub to fetch issues. Try again later.",
  });
});


test.each([301, 404, 410])("cleans up an older issue when GitHub returns %i", async (status) => {
  const candidate = {
    id: "00000000-0000-4000-8000-000000000001",
    github_id: "10",
    number: 3,
    imported_at: "2026-01-01 00:00:00.123456+00",
  };
  vi.mocked(findSavedIssueCandidates).mockResolvedValueOnce([candidate]);
  vi.mocked(saveRepositoryIssues).mockResolvedValueOnce({
    repositoryId: "00000000-0000-4000-8000-000000000002",
    issuesSaved: 0,
    issuesRemoved: 1,
  });
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(Response.json([]))
    .mockResolvedValueOnce(new Response(null, { status }));
  vi.stubGlobal("fetch", fetchMock);

  const response = await POST(new Request("http://localhost/api/github/issues", {
    method: "POST",
    body: JSON.stringify({ repositoryUrl: "https://github.com/example/example" }),
  }));

  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ sample: { issuesRemoved: 1 } });
  expect(fetchMock).toHaveBeenNthCalledWith(
    2,
    new URL("https://api.github.com/repos/example/example/issues/3"),
    expect.objectContaining({ redirect: "manual" }),
  );
  expect(vi.mocked(saveRepositoryIssues).mock.lastCall?.[2]).toEqual([
    { candidate, issue: null },
  ]);
});

test("keeps older issues that still exist or could not be verified", async () => {
  const candidates = [3, 2, 1].map((number) => ({
    id: String(number),
    github_id: String(number + 100),
    number,
    imported_at: "2026-01-01 00:00:00+00",
  }));
  const freshIssue = {
    id: 103,
    number: 3,
    title: "Older issue with an updated title",
    body: null,
    state: "closed",
    html_url: "https://github.com/example/example/issues/3",
  };
  vi.mocked(findSavedIssueCandidates).mockResolvedValueOnce(candidates);
  vi.stubGlobal("fetch", vi.fn()
    .mockResolvedValueOnce(Response.json([]))
    .mockResolvedValueOnce(Response.json(freshIssue))
    .mockResolvedValueOnce(new Response(null, { status: 429 }))
    .mockRejectedValueOnce(new DOMException("Timed out", "TimeoutError")));

  const response = await POST(new Request("http://localhost/api/github/issues", {
    method: "POST",
    body: JSON.stringify({ repositoryUrl: "https://github.com/example/example" }),
  }));

  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ sample: { issuesRemoved: 0 } });
  expect(vi.mocked(saveRepositoryIssues).mock.lastCall?.[2]).toEqual([
    { candidate: candidates[0], issue: freshIssue },
  ]);
});
