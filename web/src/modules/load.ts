import { registerRemotes, loadRemote } from "@module-federation/runtime";
import type { ModuleDef } from "@platform/web-sdk";

export type ModuleInfo = {
  id: string;
  version: string;
};

type Exported = { default: ModuleDef };

const localModules = import.meta.glob<Exported>(
  "../../../modules/*/web/src/index.ts",
);

export async function loadModules(list: ModuleInfo[]): Promise<ModuleDef[]> {
  if (import.meta.env.DEV) {
    const loaded = await Promise.all(
      Object.values(localModules).map(async (loader) => (await loader()).default),
    );
    return loaded;
  }

  if (list.length === 0) return [];

  registerRemotes(
    list.map((m) => ({
      name: m.id,
      type: "module" as const,
      entry: `/modules/${m.id}/remoteEntry.js?v=${m.version}`,
    })),
  );

  const results = await Promise.allSettled(
    list.map(async (m) => {
      const mod = await loadRemote<Exported>(`${m.id}/module`);
      if (!mod?.default) {
        throw new Error(`Module ${m.id} missing default export`);
      }
      return mod.default;
    }),
  );

  return results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
}
