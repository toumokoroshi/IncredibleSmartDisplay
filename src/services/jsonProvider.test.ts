import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { fetchJsonProvider, fetchStaticJson } from "./jsonProvider";

const testSchema = z.object({ ok: z.literal(true) });

describe("jsonProvider", () => {
  beforeEach(() => {
    vi.mocked(fetch).mockReset();
  });

  it("fetches and validates JSON through the low-level provider", async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      json: async () => ({ ok: true }),
      ok: true,
      status: 200,
    } as Response);

    await expect(
      fetchJsonProvider({
        failureMessagePrefix: "Failed test JSON",
        invalidMessage: "Invalid test JSON",
        init: { method: "POST" },
        url: "/api/test",
        schema: testSchema,
      }),
    ).resolves.toEqual({ ok: true });

    expect(fetch).toHaveBeenCalledWith("/api/test", { method: "POST" });
  });

  it("keeps static JSON as a public asset wrapper with cache busting", async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      json: async () => ({ ok: true }),
      ok: true,
      status: 200,
    } as Response);

    await fetchStaticJson({
      cacheBusterIntervalSec: 300,
      failureMessagePrefix: "Failed static JSON",
      invalidMessage: "Invalid static JSON",
      url: "/data/test.json",
      schema: testSchema,
    });

    expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/^\/data\/test\.json\?v=\d+$/));
  });

  it("returns only fields defined by the contract schema", async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      json: async () => ({ ok: true, providerInternal: "should not reach widgets" }),
      ok: true,
      status: 200,
    } as Response);

    await expect(
      fetchJsonProvider({
        failureMessagePrefix: "Failed test JSON",
        invalidMessage: "Invalid test JSON",
        schema: testSchema,
        url: "/api/test",
      }),
    ).resolves.toEqual({ ok: true });
  });

  it("normalizes invalid JSON data", async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      json: async () => ({ ok: false }),
      ok: true,
      status: 200,
    } as Response);

    await expect(
      fetchJsonProvider({
        failureMessagePrefix: "Failed test JSON",
        invalidMessage: "Invalid test JSON",
        url: "/api/test",
        schema: testSchema,
      }),
    ).rejects.toMatchObject({ code: "DATA_INVALID", message: "Invalid test JSON", retryable: false });
  });

  it("normalizes structured server errors", async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      json: async () => ({ error: { code: "API_RATE_LIMIT", message: "Generator rate limited", retryable: false } }),
      ok: false,
      status: 429,
    } as Response);

    await expect(
      fetchStaticJson({
        failureMessagePrefix: "Failed static JSON",
        invalidMessage: "Invalid static JSON",
        url: "/data/test.json",
        schema: testSchema,
      }),
    ).rejects.toMatchObject({
      code: "API_RATE_LIMIT",
      message: "Generator rate limited",
      retryable: false,
    });
  });

  it("falls back to HTTP status when an error payload has an unknown code", async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      json: async () => ({ error: { code: "GOOGLE_CALENDAR_DOWN", message: "Provider failed" } }),
      ok: false,
      status: 503,
    } as Response);

    await expect(
      fetchStaticJson({
        failureMessagePrefix: "Failed static JSON",
        invalidMessage: "Invalid static JSON",
        url: "/data/test.json",
        schema: testSchema,
      }),
    ).rejects.toMatchObject({
      code: "NETWORK_ERROR",
      message: "Failed static JSON: 503",
      retryable: true,
    });
  });

  it("normalizes access failures without exposing login page content", async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      json: async () => {
        throw new Error("Unexpected token < in JSON");
      },
      ok: false,
      status: 401,
    } as unknown as Response);

    await expect(
      fetchStaticJson({
        failureMessagePrefix: "Failed static JSON",
        invalidMessage: "Invalid static JSON",
        url: "/data/test.json",
        schema: testSchema,
      }),
    ).rejects.toMatchObject({
      code: "AUTH_ERROR",
      message: "Reauthentication required",
      retryable: false,
    });
  });
});
