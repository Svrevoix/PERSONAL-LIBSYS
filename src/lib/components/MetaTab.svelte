<script lang="ts">
  import { PRESETS, type Book } from "../types";
  import { img2url } from "../paginate";
  import Cover from "./Cover.svelte";

  type Props = {
    d: Book;
    up: <K extends keyof Book>(key: K, value: Book[K]) => void;
    upT: (key: keyof Book["theme"], value: string) => void;
    setD: (updater: (book: Book) => Book) => void;
  };

  let { d, up, upT, setD }: Props = $props();
  let tagInput = $state("");
  let dragging = $state(false);
  let fileInput = $state<HTMLInputElement | null>(null);
  let uploadError = $state("");

  const statuses = ["OUTLINING", "ONGOING", "COMPLETED"];
  const suggestedTags = [
    "PSYCHOLOGICAL",
    "THRILLER",
    "CRIME",
    "SCI-FI",
    "MYSTERY",
  ];
  const preset = $derived(
    Object.keys(PRESETS).find((key) =>
      (["accent", "tint", "paper", "vibe"] as const).every(
        (field) =>
          String(d.theme[field] || "").toLowerCase() ===
          PRESETS[key][field].toLowerCase(),
      ),
    ),
  );

  function addTag(value: string) {
    const normalized = value.trim().toUpperCase();
    if (normalized) {
      setD((book) =>
        book.tags.some((tag) => tag.toUpperCase() === normalized)
          ? book
          : { ...book, tags: [...book.tags, normalized] },
      );
    }
    tagInput = "";
  }

  async function loadCover(file?: File) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      uploadError = "[ COVER MUST BE AN IMAGE ]";
      return;
    }
    try {
      up("cover", await img2url(file));
      uploadError = "";
    } catch (error) {
      console.error("Unable to upload cover image.", error);
      uploadError = "[ COVER UPLOAD FAILED // TRY ANOTHER IMAGE ]";
    }
  }

  function updateTags(updater: (tags: string[]) => string[]) {
    setD((book) => ({ ...book, tags: updater(book.tags) }));
  }
</script>

<div class="meta">
  <div>
    <div class="grid grid-cols-2 gap-3">
      <div>
        <label class="lb" for="volume-title">TITLE</label>
        <input
          id="volume-title"
          class="in"
          value={d.title}
          oninput={(event) => up("title", event.currentTarget.value)}
        />
      </div>
      <div>
        <label class="lb" for="volume-code">VOLUME CODE</label>
        <input
          id="volume-code"
          class="in"
          value={d.code}
          oninput={(event) => up("code", event.currentTarget.value)}
        />
      </div>
    </div>
    <div class="grid grid-cols-2 gap-3 mt-2">
      <div>
        <label class="lb" for="volume-subtitle">SUBTITLE</label>
        <input
          id="volume-subtitle"
          class="in"
          value={d.subtitle}
          oninput={(event) => up("subtitle", event.currentTarget.value)}
        />
      </div>
      <div>
        <label class="lb" for="volume-author">AUTHOR</label>
        <input
          id="volume-author"
          class="in"
          value={d.author}
          oninput={(event) => up("author", event.currentTarget.value)}
        />
      </div>
    </div>

    <div class="lb">STORY STATUS</div>
    <div class="flex gap-2 flex-wrap">
      {#each statuses as status (status)}
        <button
          class:on={d.status === status}
          class="hb"
          onclick={() => up("status", status)}
        >
          {status}
        </button>
      {/each}
    </div>

    <label class="lb" for="cover-url">COVER IMAGE</label>
    <div class="flex gap-2 flex-wrap items-center">
      <input
        id="cover-url"
        class="in"
        style="flex:1;min-width:140px"
        placeholder="Image URL"
        value={d.cover.startsWith("data:") ? "(uploaded image)" : d.cover}
        oninput={(event) => up("cover", event.currentTarget.value)}
      />
      <button class="hb" onclick={() => fileInput?.click()}>
        [ + UPLOAD COVER ]
      </button>
      {#if d.cover}<button class="hb" onclick={() => up("cover", "")}>
          [ × CLEAR ]
        </button>{/if}
      <input
        bind:this={fileInput}
        type="file"
        accept="image/*"
        hidden
        onchange={(event) => {
          void loadCover(event.currentTarget.files?.[0]);
          event.currentTarget.value = "";
        }}
      />
    </div>
    {#if uploadError}<p class="mut" role="alert">{uploadError}</p>{/if}

    <div class="lb">
      THEME PRESET {#if !preset}<span class="chip" style="margin-left:6px">
          CUSTOM
        </span>{/if}
    </div>
    <div class="flex gap-2 flex-wrap">
      {#each Object.keys(PRESETS) as key (key)}
        <button
          class:on={preset === key}
          class="hb"
          onclick={() =>
            setD((book) => ({ ...book, theme: { ...PRESETS[key] } }))}
        >
          {key}
        </button>
      {/each}
    </div>
    <div class="flex gap-3 flex-wrap items-end mt-3">
      {#each [["accent", "ACCENT"], ["tint", "ATMOSPHERE"], ["paper", "PAPER"]] as [key, label] (key)}
        <label class="sw">
          <span class="lb">{label}</span>
          <span class="swb">
            <i style={`background:${d.theme[key as keyof Book["theme"]]}`}></i>
            <code>
              {String(d.theme[key as keyof Book["theme"]]).toUpperCase()}
            </code>
            <input
              type="color"
              aria-label={`${label} color`}
              value={d.theme[key as keyof Book["theme"]]}
              oninput={(event) =>
                upT(key as keyof Book["theme"], event.currentTarget.value)}
            />
          </span>
        </label>
      {/each}
      <label class="sw">
        <span class="lb">VIBE</span>
        <select
          class="in"
          value={d.theme.vibe}
          onchange={(event) => upT("vibe", event.currentTarget.value)}
        >
          <option value="mono">mono</option>
          <option value="steel">steel</option>
          <option value="pulse">pulse</option>
        </select>
      </label>
    </div>

    <label class="lb" for="volume-tags">TAGS</label>
    <div class="flex gap-1 flex-wrap items-center">
      {#each d.tags as tag (tag)}
        <button
          class="hb on"
          aria-label={`Remove tag ${tag}`}
          onclick={() =>
            updateTags((tags) => tags.filter((entry) => entry !== tag))}
        >
          [ {tag} × ]
        </button>
      {/each}
      <input
        id="volume-tags"
        class="in"
        style="width:160px"
        placeholder="Add tag + Enter"
        bind:value={tagInput}
        oninput={(event) => {
          const value = event.currentTarget.value;
          if (value.includes(",")) value.split(",").forEach(addTag);
        }}
        onkeydown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            addTag(tagInput);
          } else if (event.key === "Backspace" && !tagInput && d.tags.length) {
            updateTags((tags) => tags.slice(0, -1));
          }
        }}
      />
    </div>
    <div class="flex gap-1 flex-wrap mt-1">
      {#each suggestedTags.filter((tag) => !d.tags.some((entry) => entry.toUpperCase() === tag)) as tag (tag)}
        <button class="hb" onclick={() => addTag(tag)}>+ {tag}</button>
      {/each}
    </div>

    <div class="flex justify-between items-end">
      <label class="lb" for="volume-synopsis">SYNOPSIS</label>
      <span class="mut">{d.synopsis.length} CHARS</span>
    </div>
    <textarea
      id="volume-synopsis"
      class="in"
      style="min-height:150px"
      value={d.synopsis}
      oninput={(event) => up("synopsis", event.currentTarget.value)}></textarea>
    <label class="lb" for="volume-acknowledgement">
      ACKNOWLEDGEMENT / DEDICATION (OPTIONAL)
    </label>
    <textarea
      id="volume-acknowledgement"
      class="in"
      style="min-height:110px"
      value={d.acknowledgement}
      oninput={(event) =>
        up("acknowledgement", event.currentTarget.value)}></textarea>
  </div>

  <aside class="pvw">
    <div class="lb">LIVE COVER PREVIEW</div>
    <div
      class:dz={dragging}
      class="pvc"
      role="group"
      aria-label="Cover image preview drop zone"
      ondragover={(event) => {
        event.preventDefault();
        dragging = true;
      }}
      ondragleave={() => (dragging = false)}
      ondrop={(event) => {
        event.preventDefault();
        dragging = false;
        void loadCover(event.dataTransfer?.files[0]);
      }}
    >
      <Cover
        book={{
          ...d,
          published: true,
          code: d.code || "VOL.00",
          title: d.title || "UNTITLED",
        }}
      />
      <span class="dzt">[ DROP IMAGE ]</span>
    </div>
    <p class="mut" style="margin-top:6px">
      {d.cover ? "COVER SET // DRAG TO REPLACE" : "NO COVER // THEME GRADIENT"}
    </p>
  </aside>
</div>
