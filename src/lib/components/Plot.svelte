<script lang="ts">
  import { audio } from "../audio";
  import type { Book, OutlineEntry } from "../types";

  type Props = {
    d: Book;
    view: "list" | "board";
    setView: (view: "list" | "board") => void;
    setOutline: (updater: (outline: OutlineEntry[]) => OutlineEntry[]) => void;
    compile: (scenes: OutlineEntry[]) => void;
  };

  let { d, view, setView, setOutline, compile }: Props = $props();
  let selectedIds = $state<string[]>([]);
  let over = $state<string | null>(null);
  let draggingId = $state<string | null>(null);

  const statuses: OutlineEntry["status"][] = ["IDEA", "DRAFT", "REVISED"];
  const groups = $derived(byAct(d.outline));
  const ordered = $derived(
    view === "board" ? groups.flatMap(([, scenes]) => scenes) : d.outline,
  );
  const selectedScenes = $derived(
    ordered.filter((scene) => selectedIds.includes(scene.id)),
  );

  function actOf(scene: OutlineEntry) {
    return scene.act.trim() || "ACT";
  }

  function byAct(outline: OutlineEntry[]) {
    const grouped = new Map<string, OutlineEntry[]>();
    outline.forEach((scene) => {
      const act = actOf(scene);
      if (!grouped.has(act)) grouped.set(act, []);
      grouped.get(act)?.push(scene);
    });
    return [...grouped.entries()];
  }

  function replaceOutline(
    updater: (outline: OutlineEntry[]) => OutlineEntry[],
  ) {
    setOutline(updater);
  }

  function edit(id: string, key: keyof OutlineEntry, value: string) {
    replaceOutline((outline) =>
      outline.map((scene) =>
        scene.id === id ? { ...scene, [key]: value } : scene,
      ),
    );
  }

  function remove(id: string) {
    replaceOutline((outline) => outline.filter((scene) => scene.id !== id));
    selectedIds = selectedIds.filter((sceneId) => sceneId !== id);
  }

  function swap(items: OutlineEntry[], first: number, second: number) {
    const copy = [...items];
    [copy[first], copy[second]] = [copy[second], copy[first]];
    return copy;
  }

  function move(id: string, direction: -1 | 1) {
    replaceOutline((outline) => {
      if (view === "list") {
        const index = outline.findIndex((scene) => scene.id === id);
        const next = index + direction;
        return index < 0 || next < 0 || next >= outline.length
          ? outline
          : swap(outline, index, next);
      }
      return byAct(outline).flatMap(([, scenes]) => {
        const index = scenes.findIndex((scene) => scene.id === id);
        const next = index + direction;
        return index < 0 || next < 0 || next >= scenes.length
          ? scenes
          : swap(scenes, index, next);
      });
    });
  }

  function makeScene(act: string): OutlineEntry {
    return {
      id: `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      act,
      title: "",
      stamp: "",
      beat: "",
      status: "IDEA",
    };
  }

  function addScene(act: string) {
    replaceOutline((outline) => [...outline, makeScene(act)]);
  }

  function addAct() {
    replaceOutline((outline) => {
      const used = new Set(outline.map(actOf));
      const roman = [
        "I",
        "II",
        "III",
        "IV",
        "V",
        "VI",
        "VII",
        "VIII",
        "IX",
        "X",
      ];
      let number = 1;
      while (used.has(`ACT ${roman[number - 1] || number}`)) number++;
      return [...outline, makeScene(`ACT ${roman[number - 1] || number}`)];
    });
  }

  function toggleSelection(id: string, checked: boolean) {
    selectedIds = checked
      ? selectedIds.includes(id)
        ? selectedIds
        : [...selectedIds, id]
      : selectedIds.filter((entry) => entry !== id);
  }

  function drop(event: DragEvent, act: string, targetId: string | null) {
    event.preventDefault();
    event.stopPropagation();
    over = null;
    const movedId = draggingId;
    draggingId = null;
    if (!movedId || movedId === targetId) return;
    audio.play("tick");
    replaceOutline((outline) => {
      const flattened = byAct(outline).flatMap(([, scenes]) => scenes);
      const from = flattened.findIndex((scene) => scene.id === movedId);
      if (from < 0) return outline;
      const moved = flattened[from];
      const targetIndex = flattened.findIndex((scene) => scene.id === targetId);
      const rest = flattened.filter((scene) => scene.id !== movedId);
      let insertion: number;
      if (targetId) {
        insertion = rest.findIndex((scene) => scene.id === targetId);
        if (actOf(moved) === act && from < targetIndex) insertion++;
      } else {
        insertion = rest.reduce(
          (position, scene, index) =>
            actOf(scene) === act ? index + 1 : position,
          rest.length,
        );
      }
      rest.splice(insertion, 0, { ...moved, act });
      return rest;
    });
  }

  function dropOnScene(event: DragEvent, act: string, id: string) {
    drop(event, act, id);
  }
</script>

<div>
  <div class="flex gap-2 flex-wrap items-center">
    <button
      class:on={view === "list"}
      class="hb"
      onclick={() => setView("list")}
    >
      [ LIST ]
    </button>
    <button
      class:on={view === "board"}
      class="hb"
      onclick={() => setView("board")}
    >
      [ CORKBOARD ]
    </button>
    <span style="margin-left:auto"></span>
    <button
      class="hb"
      disabled={!d.outline.length}
      style={!d.outline.length ? "opacity:.4" : ""}
      onclick={() => {
        compile(selectedScenes.length ? selectedScenes : ordered);
        selectedIds = [];
      }}
    >
      [ COMPILE {selectedScenes.length
        ? `${selectedScenes.length} SELECTED`
        : "ALL"} SCENES → NEW CHAPTER ]
    </button>
  </div>
  <p class="mut">
    Tick scenes to compile only those.
    {view === "board"
      ? "Drag the grip to reorder or move between acts."
      : "The outline also appears inside the front cover."}
  </p>
  {#if view === "list"}
    {#each d.outline as scene (scene.id)}
      <div class="row">
        <div class="flex gap-2 items-center">
          <input
            type="checkbox"
            aria-label="Select scene for compile"
            checked={selectedIds.includes(scene.id)}
            onchange={(event) =>
              toggleSelection(scene.id, event.currentTarget.checked)}
          />
          <button
            class={`pill ${scene.status}`}
            title="Change status"
            onclick={() =>
              edit(
                scene.id,
                "status",
                statuses[
                  (statuses.indexOf(scene.status) + 1) % statuses.length
                ],
              )}
          >
            {scene.status}
          </button>
          <span style="margin-left:auto"></span>
          <button
            class="hb"
            aria-label="Move earlier"
            onclick={() => move(scene.id, -1)}
          >
            ↑
          </button>
          <button
            class="hb"
            aria-label="Move later"
            onclick={() => move(scene.id, 1)}
          >
            ↓
          </button>
          <button
            class="hb"
            aria-label="Delete scene"
            onclick={() => remove(scene.id)}
          >
            ×
          </button>
        </div>
        <div class="flex gap-2" style="margin-top:6px">
          <input
            class="in"
            style="width:32%"
            placeholder="Act / Loop"
            aria-label="Act or loop"
            value={scene.act}
            oninput={(event) =>
              edit(scene.id, "act", event.currentTarget.value)}
          />
          <input
            class="in"
            placeholder="Scene title"
            aria-label="Scene title"
            value={scene.title}
            oninput={(event) =>
              edit(scene.id, "title", event.currentTarget.value)}
          />
        </div>
        <div style="margin-top:6px">
          <input
            class="in"
            placeholder="Time / location stamp"
            aria-label="Time or location stamp"
            value={scene.stamp}
            oninput={(event) =>
              edit(scene.id, "stamp", event.currentTarget.value)}
          />
        </div>
        <div style="margin-top:6px">
          <textarea
            class="in"
            style="min-height:60px"
            placeholder="Beat summary"
            aria-label="Beat summary"
            value={scene.beat}
            oninput={(event) =>
              edit(scene.id, "beat", event.currentTarget.value)}></textarea>
        </div>
      </div>
    {/each}
  {:else}
    {#each groups as [act, scenes] (act)}
      <section
        class:over={over === act}
        class="act"
        role="group"
        aria-label={`${act} scenes`}
        ondragover={(event) => {
          if (!draggingId) return;
          event.preventDefault();
          event.stopPropagation();
          over = act;
        }}
        ondrop={(event) => drop(event, act, null)}
      >
        <div class="flex gap-2 items-center">
          <b>{act}</b>
          <span class="mut">
            {scenes.length} SCENE{scenes.length === 1 ? "" : "S"}
          </span>
        </div>
        <div class="board">
          {#each scenes as scene (scene.id)}
            <article
              class:over={over === scene.id}
              class="sc-card"
              ondragover={(event) => {
                if (!draggingId) return;
                event.preventDefault();
                event.stopPropagation();
                over = scene.id;
              }}
              ondrop={(event) => dropOnScene(event, act, scene.id)}
            >
              <div class="flex gap-1 items-center">
                <button
                  class="grip"
                  type="button"
                  draggable="true"
                  title="Drag to reorder"
                  aria-label="Drag to reorder scene"
                  ondragstart={(event) => {
                    draggingId = scene.id;
                    event.dataTransfer!.effectAllowed = "move";
                    event.dataTransfer!.setData("text/plain", scene.id);
                    const card = event.currentTarget.closest("article");
                    if (card) event.dataTransfer!.setDragImage(card, 12, 12);
                  }}
                  ondragend={() => {
                    draggingId = null;
                    over = null;
                  }}
                >
                  ⠿
                </button>
                <input
                  type="checkbox"
                  aria-label="Select scene for compile"
                  checked={selectedIds.includes(scene.id)}
                  onchange={(event) =>
                    toggleSelection(scene.id, event.currentTarget.checked)}
                />
                <button
                  class={`pill ${scene.status}`}
                  title="Change status"
                  onclick={() =>
                    edit(
                      scene.id,
                      "status",
                      statuses[
                        (statuses.indexOf(scene.status) + 1) % statuses.length
                      ],
                    )}
                >
                  {scene.status}
                </button>
                <span style="margin-left:auto"></span>
                <button
                  class="hb"
                  aria-label="Move earlier"
                  onclick={() => move(scene.id, -1)}
                >
                  ↑
                </button>
                <button
                  class="hb"
                  aria-label="Move later"
                  onclick={() => move(scene.id, 1)}
                >
                  ↓
                </button>
                <button
                  class="hb"
                  aria-label="Delete scene"
                  onclick={() => remove(scene.id)}
                >
                  ×
                </button>
              </div>
              <input
                class="in"
                placeholder="Scene title"
                aria-label="Scene title"
                value={scene.title}
                oninput={(event) =>
                  edit(scene.id, "title", event.currentTarget.value)}
              />
              <input
                class="in"
                placeholder="Time / location stamp"
                aria-label="Time or location stamp"
                value={scene.stamp}
                oninput={(event) =>
                  edit(scene.id, "stamp", event.currentTarget.value)}
              />
              <textarea
                class="in"
                style="min-height:60px"
                placeholder="Beat summary"
                aria-label="Beat summary"
                value={scene.beat}
                oninput={(event) =>
                  edit(scene.id, "beat", event.currentTarget.value)}></textarea>
            </article>
          {/each}
        </div>
        <button class="hb" onclick={() => addScene(act === "ACT" ? "" : act)}>
          [ + SCENE IN {act} ]
        </button>
      </section>
    {/each}
  {/if}
  <div class="flex gap-2 mt-3">
    <button
      class="hb"
      onclick={() =>
        replaceOutline((outline) => [
          ...outline,
          makeScene(outline.length ? outline[outline.length - 1].act : "ACT I"),
        ])}
    >
      [ + SCENE CARD ]
    </button>
    {#if view === "board"}<button class="hb" onclick={addAct}>
        [ + ACT ]
      </button>{/if}
  </div>
</div>
