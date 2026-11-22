import { describe, expect, it, vi } from "vitest";
import { isModuleLoadError, recoverModuleLoad } from "./module-recovery";

describe("stale module recovery", () => {
  it("recovers missing preview module factories once per minute", () => {
    const values = new Map<string, string>();
    const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } };
    const reload = vi.fn();
    const error = new Error("No factory registered for module src/lib/house-policy/context.tsx");
    expect(recoverModuleLoad(error, storage, reload, 100_000)).toBe(true);
    expect(recoverModuleLoad(error, storage, reload, 100_001)).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });
  it("recognizes the reported missing export", () => {
    expect(isModuleLoadError(new SyntaxError("Importing binding name 'P' is not found."))).toBe(true);
  });
  it("recovers the exact stale React dispatcher failure without a reload loop", () => {
    const values = new Map<string, string>();
    const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } };
    const reload = vi.fn();
    const error = new TypeError("null is not an object (evaluating 'resolveDispatcher().useState')");
    expect(recoverModuleLoad(error, storage, reload, 100_000)).toBe(true);
    expect(recoverModuleLoad(error, storage, reload, 100_001)).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(isModuleLoadError(new Error("Invalid hook call"))).toBe(false);
  });

  it("reloads a stale module graph only once within a minute", () => {
    const values = new Map<string, string>();
    const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } };
    const reload = vi.fn();
    const error = new SyntaxError("Importing binding name 'P' is not found.");
    expect(recoverModuleLoad(error, storage, reload, 100_000)).toBe(true);
    expect(recoverModuleLoad(error, storage, reload, 100_001)).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("does not reload ordinary application or hydration errors", () => {
    const reload = vi.fn();
    const storage = { getItem: vi.fn(), setItem: vi.fn() };
    expect(recoverModuleLoad(new Error("There was an error while hydrating"), storage, reload)).toBe(false);
    expect(recoverModuleLoad(new Error("Unable to read analysis progress"), storage, reload)).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });

  it("keeps manual recovery available when storage is disabled", () => {
    const reload = vi.fn();
    const storage = { getItem: () => { throw new Error("Storage disabled"); }, setItem: vi.fn() };
    expect(recoverModuleLoad("Importing binding name 'P' is not found.", storage, reload)).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});