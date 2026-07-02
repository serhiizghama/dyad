import { describe, it, expect, vi, beforeEach } from "vitest";
import { IpcMainInvokeEvent } from "electron";

vi.mock("@/ipc/utils/git_utils", () => ({
  gitSetRemoteUrl: vi.fn(),
  gitPull: vi.fn(),
  gitPush: vi.fn(),
  isGitStatusClean: vi.fn(),
}));

vi.mock("@/paths/paths", () => ({
  getDyadAppPath: vi.fn((p: string) => `/mock/apps/${p}`),
}));

vi.mock("@/db", () => ({
  db: {
    query: {
      apps: {
        findFirst: vi.fn(),
      },
    },
  },
}));

vi.mock("@/db/schema", () => ({
  apps: { id: "id" },
}));

vi.mock("drizzle-orm", async (importOriginal) => {
  const actual = await importOriginal<typeof import("drizzle-orm")>();
  return { ...actual, eq: vi.fn() };
});

vi.mock("electron-log", () => ({
  default: {
    scope: () => ({ info: vi.fn(), warn: vi.fn(), debug: vi.fn() }),
  },
}));

vi.mock("@/ipc/handlers/base", () => ({
  createTypedHandler: vi.fn(),
}));

vi.mock("@/ipc/types/github", () => ({
  githubContracts: {},
  gitContracts: {},
}));

vi.mock("@/main/settings", () => ({
  readSettings: vi.fn(() => ({
    githubAccessToken: { value: "token" },
  })),
}));

import { handlePushToGithub } from "@/ipc/handlers/github_handlers";
import { gitPush, isGitStatusClean } from "@/ipc/utils/git_utils";
import { db } from "@/db";

const mockEvent = {} as IpcMainInvokeEvent;

const mockApp = {
  id: 1,
  path: "test-app",
  githubOrg: "test-org",
  githubRepo: "test-repo",
  githubBranch: "main",
};

describe("handlePushToGithub", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(db.query.apps.findFirst).mockResolvedValue(mockApp as any);
  });

  it("refuses to push and does not report success when the tree is dirty", async () => {
    vi.mocked(isGitStatusClean).mockResolvedValue(false);

    await expect(handlePushToGithub(mockEvent, { appId: 1 })).rejects.toThrow(
      /uncommitted changes/i,
    );

    // Nothing is pushed, so the sync can't falsely succeed.
    expect(gitPush).not.toHaveBeenCalled();
  });

  it("pushes when the working tree is clean", async () => {
    vi.mocked(isGitStatusClean).mockResolvedValue(true);
    vi.mocked(gitPush).mockResolvedValue(undefined as any);

    await handlePushToGithub(mockEvent, { appId: 1, force: true });

    expect(gitPush).toHaveBeenCalledWith(
      expect.objectContaining({
        path: "/mock/apps/test-app",
        branch: "main",
        force: true,
      }),
    );
  });
});
