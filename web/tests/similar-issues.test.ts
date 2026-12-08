import { expect, test, vi } from "vitest";

import { loadRepositoryIssues } from "@/lib/github/load-issues";
import { findSimilarRepositoryIssues } from "@/lib/github/similar-issues";

const { embed } = vi.hoisted(() => ({ embed: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/github/load-issues", () => ({ loadRepositoryIssues: vi.fn() }));
vi.mock("@huggingface/transformers", () => ({
  env: {},
  pipeline: vi.fn().mockResolvedValue(embed),
}));

test("similarity omits weak reports and can return no matches", async () => {
  vi.mocked(loadRepositoryIssues).mockResolvedValue([
    {
      id: "strong",
      number: 1,
      title: "Theme fails",
      body: null,
      state: "open",
      html_url: "https://github.com/example/example/issues/1",
      imported_at: new Date(0),
    },
    {
      id: "weak",
      number: 2,
      title: "Unrelated report",
      body: null,
      state: "open",
      html_url: "https://github.com/example/example/issues/2",
      imported_at: new Date(0),
    },
  ]);
  embed.mockImplementation(async (texts: string[]) => ({
    tolist: () => texts.map((text) => {
      if (text === "Theme fails" || text === "dark mode breaks") return [1, 0, 0];
      if (text === "Unrelated report") return [0.2, Math.sqrt(0.96), 0];
      return [0, 0, 1];
    }),
  }));

  const matches = await findSimilarRepositoryIssues("example", "example", "dark mode breaks");
  expect(matches.map(({ number }) => number)).toEqual([1]);
  await expect(
    findSimilarRepositoryIssues("example", "example", "an unrelated search"),
  ).resolves.toEqual([]);
});
