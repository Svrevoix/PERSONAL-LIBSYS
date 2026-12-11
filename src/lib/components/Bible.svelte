<script lang="ts">
  import { pad, type Book, type OutlineEntry } from "../types";

  type Props = {
    d: Book;
    insert: (name: string) => void;
    target: number;
  };

  let { d, insert, target }: Props = $props();
  let tab = $state<"cast" | "plot">("cast");

  function byAct(outline: OutlineEntry[]) {
    const grouped = new Map<string, OutlineEntry[]>();
    for (const scene of outline) {
      const act = scene.act.trim() || "ACT";
      if (!grouped.has(act)) grouped.set(act, []);
      grouped.get(act)?.push(scene);
    }
    return [...grouped.entries()];
  }

  function connections(value: string) {
    return value
      .replace(/^\s*linked to:\s*/i, "")
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean);
  }
</script>

<aside class="bible" aria-label="Story bible">
  <div class="flex gap-1">
    <button class:on={tab === "cast"} class="hb" onclick={() => (tab = "cast")}>
      CAST / ITEMS
    </button>
    <button class:on={tab === "plot"} class="hb" onclick={() => (tab = "plot")}>
      SCENES
    </button>
  </div>
  <p class="mut">
    {tab === "cast"
      ? `CLICK A NAME TO INSERT // CH.${pad(target + 1)}`
      : "OUTLINE FOR REFERENCE"}
  </p>
  {#if tab === "cast"}
    {#if d.cast.length}
      {#each d.cast as entity, index (`${d.id}-bible-cast-${index}`)}
        <div class="row">
          <div class="ent">
            {#if entity.image}<img src={entity.image} alt="" />{/if}
            <span>
              {#if entity.name}
                <button
                  class="hb"
                  title="Insert at cursor"
                  onmousedown={(event) => event.preventDefault()}
                  onclick={() => insert(entity.name)}
                >
                  + {entity.name}
                </button>
              {:else}
                <b>UNNAMED</b>
              {/if}
              <div class="mut">
                {entity.type}{entity.role ? ` // ${entity.role}` : ""}
              </div>
            </span>
          </div>
          {#if entity.notes}<p style="margin:6px 0 0;white-space:pre-wrap">
              {entity.notes}
            </p>{/if}
          {#if connections(entity.connections).length}
            <span class="cx">
              {#each connections(entity.connections) as connection, connectionIndex (`${connection}-${connectionIndex}`)}
                <i>↔ {connection}</i>
              {/each}
            </span>
          {/if}
        </div>
      {/each}
    {:else}
      <p class="mut">[ NO ENTITY CARDS YET ]</p>
    {/if}
  {:else if d.outline.length}
    {#each byAct(d.outline) as [act, scenes] (act)}
      <div>
        <b>{act}</b>
        {#each scenes as scene (scene.id)}
          <div class="row">
            <div class="flex gap-2 items-center justify-between">
              <b>{scene.title || "SCENE"}</b>
              <span class={`pill ${scene.status}`}>{scene.status}</span>
            </div>
            {#if scene.stamp}<div class="mut">{scene.stamp}</div>{/if}
            <p style="margin:4px 0 0;white-space:pre-wrap">{scene.beat}</p>
          </div>
        {/each}
      </div>
    {/each}
  {:else}
    <p class="mut">[ NO OUTLINE FILED ]</p>
  {/if}
</aside>
