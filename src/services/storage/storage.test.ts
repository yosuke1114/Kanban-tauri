import { beforeEach, describe, expect, it, vi } from "vitest";
import { invoke } from "@tauri-apps/api/tauri";
import { TauriStorage } from "./storage";
import { MAX_IMPORT_BYTES, readBackupFile } from "./backupFile";

vi.mock("@tauri-apps/api/tauri", () => ({ invoke: vi.fn() }));
const invokeMock = vi.mocked(invoke);

describe("TauriStorage", () => {
  beforeEach(() => invokeMock.mockReset());

  it("書き込み中の保存は最新の内容だけにまとめ、順番に実行する", async () => {
    let finishFirst = () => {};
    invokeMock
      .mockImplementationOnce(() => new Promise<void>((resolve) => (finishFirst = resolve)))
      .mockResolvedValue(undefined);

    const storage = new TauriStorage();
    const first = storage.save("1");
    await vi.waitFor(() => expect(invokeMock).toHaveBeenCalledTimes(1));
    const rest = [storage.save("2"), storage.save("3")];
    expect(invokeMock).toHaveBeenCalledTimes(1);

    finishFirst();
    await Promise.all([first, ...rest]);
    expect(invokeMock.mock.calls.map(([, args]) => (args as { data: string }).data)).toEqual([
      "1",
      "3",
    ]);
  });

  it("保存に失敗したら呼び出し元に伝え、次の保存は実行できる", async () => {
    invokeMock.mockRejectedValueOnce(new Error("disk full")).mockResolvedValue(undefined);
    const storage = new TauriStorage();
    await expect(storage.save("1")).rejects.toThrow("disk full");
    await expect(storage.save("2")).resolves.toBeUndefined();
  });
});

describe("readBackupFile", () => {
  it("大きすぎるファイルを拒否する", async () => {
    const file = { size: MAX_IMPORT_BYTES + 1, text: vi.fn() } as unknown as File;
    await expect(readBackupFile(file)).rejects.toThrow("大きすぎます");
    expect(file.text).not.toHaveBeenCalled();
  });
});
