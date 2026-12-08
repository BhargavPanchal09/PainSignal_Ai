import "server-only";

import { tmpdir } from "node:os";
import { join } from "node:path";

import { env, pipeline, type FeatureExtractionPipeline } from "@huggingface/transformers";

import { loadRepositoryIssues } from "@/lib/github/load-issues";

const MODEL = "Xenova/all-MiniLM-L6-v2";
export const SIMILAR_ISSUE_LIMIT = 5;
// Calibrated against the Starlight and 98.css demo queries.
const MIN_SIMILARITY = 0.32;

let extractorPromise: Promise<FeatureExtractionPipeline> | undefined;

function getExtractor() {
  if (!extractorPromise) {
    env.cacheDir = join(tmpdir(), "painsignal-embedding-models");
    extractorPromise = pipeline("feature-extraction", MODEL, {
      dtype: "q8",
      revision: "751bff37182d3f1213fa05d7196b954e230abad9",
    })
      .catch((error: unknown) => {
        extractorPromise = undefined;
        throw error;
      });
  }
  return extractorPromise;
}

async function embed(texts: string[]) {
  const extractor = await getExtractor();
  const output = await extractor(texts, { pooling: "mean", normalize: true });
  return output.tolist() as number[][];
}

// Cache the most recently searched issue sample. Editing or reimporting with
// different issue text changes the key and rebuilds the vectors.
let cachedSample: { key: string; embeddings: Promise<number[][]> } | undefined;

function getIssueEmbeddings(texts: string[]) {
  const key = JSON.stringify(texts);
  if (cachedSample?.key === key) {
    return cachedSample.embeddings;
  }

  const embeddings = embed(texts).catch((error: unknown) => {
    if (cachedSample?.embeddings === embeddings) {
      cachedSample = undefined;
    }
    throw error;
  });
  cachedSample = { key, embeddings };
  return embeddings;
}

export async function findSimilarRepositoryIssues(
  owner: string,
  repository: string,
  query: string,
) {
  const issues = await loadRepositoryIssues(owner, repository);
  if (issues.length === 0) {
    return [];
  }

  const texts = issues.map(({ title, body }) => {
    // Some GitHub templates put version and environment fields before the report.
    const description = body?.split(
      /^#{1,6}[ \t]+(?:describe the bug|what happened)[ \t]*\r?$/im,
      2,
    )[1] ?? body;
    const excerpt = description?.replace(/\s+/g, " ").trim().slice(0, 800);
    return excerpt ? title + "\n" + excerpt : title;
  });
  const issueEmbeddings = await getIssueEmbeddings(texts);
  const [queryEmbedding] = await embed([query]);

  return issues
    .map(({ id, number, title, state, html_url }, index) => {
      // Normalized vectors have cosine similarity equal to their dot product.
      const score = issueEmbeddings[index].reduce(
        (sum, value, dimension) => sum + value * queryEmbedding[dimension],
        0,
      );
      return { issue: { id, number, title, state, html_url }, score };
    })
    .filter(({ score }) => score >= MIN_SIMILARITY)
    .sort((a, b) => b.score - a.score || b.issue.number - a.issue.number)
    .slice(0, SIMILAR_ISSUE_LIMIT)
    .map(({ issue }) => issue);
}
