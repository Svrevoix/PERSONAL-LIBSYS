<script lang="ts">
  import { onMount } from "svelte";
  import { Store } from "../store";
  import {
    blankBook,
    normalizeBook,
    pad,
    PRESETS,
    type Book,
    type CastEntry,
    type Chapter,
    type Frame,
  } from "../types";
  import { img2url } from "../paginate";
  import Bible from "./Bible.svelte";
  import Cover from "./Cover.svelte";
  import MetaTab from "./MetaTab.svelte";
  import Plot from "./Plot.svelte";

  type Tab = "meta" | "plot" | "cast" | "chap";
  type ImportPanel = { mode: "import" | "export"; text: string };
  type StudioProps = {
    books: Book[];
    save: (books: Book[]) => Promise<string>;
    close: () => void;
    onPreview: (book: Book) => void;
    previewing: boolean;
  };

  let { books: initialBooks, save, close, onPreview, previewing }: StudioProps = $props();
  let books = $state<Book[]>([]);
  let authenticated = $state(false);
  let email = $state("");
  let password = $state("");
  let authError = $state("");
  let busy = $state(false);
  let selected = $state(0);
  let book = $state<Book | null>(null);
  let message = $state("");
  let tab = $state<Tab>("meta");
  let io = $state<ImportPanel | null>(null);
  let view = $state<"list" | "board">("list");
  let biblePinned = $state(false);
  let caret = $state<{ id: string; chapter: number } | null>(null);
  let passwordInput = $state<HTMLInputElement | undefined>();

  const tabs: [Tab, string][] = [
    ["meta", "META & THEME"],
    ["plot", "PLOT & SCENES"],
    ["cast", "CAST & WORLD"],
    ["chap", "CHAPTERS & FILM"],
  ];
  const authUsesStore = $derived(Store.on());
  const totalWords = $derived(
    book?.chapters.reduce(
      (sum, chapter) => sum + wordCount(chapter.text || ""),
      0,
    ) || 0,
  );
  const activeCaret = $derived(
    book && caret?.id === book.id && caret.chapter < book.chapters.length
      ? caret
      : null,
  );
  const bibleTarget = $derived(
    activeCaret?.chapter ?? (book ? book.chapters.length - 1 : -1),
  );

  function wordCount(text: string) {
    return text.trim() ? text.trim().split(/\s+/).length : 0;
  }

  function currentBooks() {
    const current = book;
    if (!current) return books;
    return books.map((entry) =>
      entry.id === current.id
        ? {
            ...current,
            published: books[selected]?.published ?? current.published,
          }
        : entry,
    );
  }

  function isDirty() {
    return Boolean(
      book &&
      books[selected] &&
      JSON.stringify(book) !== JSON.stringify(normalizeBook(books[selected])),
    );
  }

  async function persist(next: Book[]) {
    books = next;
    return save(next);
  }

  async function authenticate() {
    if (busy) return;
    busy = true;
    authError = "";
    try {
      const accepted = authUsesStore
        ? await Store.signIn(email, password)
        : password === "rii-archive";
      if (!accepted) {
        authError = "[ ACCESS DENIED ]";
        return;
      }
      authenticated = true;
      try {
        const loaded = await Store.load(true);
        if (loaded?.length) books = loaded.map(normalizeBook);
      } catch (error) {
        console.error("Unable to load author archive.", error);
        message = "[ ARCHIVE LOAD FAILED // CURRENT SHELF RETAINED ]";
      }
    } catch (error) {
      console.error("Author authentication failed.", error);
      authError = error instanceof Error ? error.message : String(error);
    } finally {
      busy = false;
    }
  }

  async function switchBook(index: number) {
    if (isDirty()) {
      try {
        await persist(currentBooks());
        message = `AUTOSAVED DRAFT // SLOT ${pad(book?.slot ?? 0)}`;
      } catch (error) {
        console.error("Unable to autosave draft.", error);
        message = "[ AUTOSAVE FAILED // TRY AGAIN ]";
        return;
      }
    }
    selected = index;
  }

  async function exitStudio() {
    if (authenticated && isDirty()) {
      try {
        await persist(currentBooks());
      } catch (error) {
        console.error("Unable to save draft before closing.", error);
        message = "[ SAVE FAILED // CLOSING STUDIO ]";
      }
    }
    close();
  }

  onMount(() => {
    books = initialBooks.map(normalizeBook);
    passwordInput?.focus();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !previewing) close();
    };
    addEventListener("keydown", handleKey);
    return () => removeEventListener("keydown", handleKey);
  });

  $effect(() => {
    if (authenticated && books.length) {
      selected = Math.min(selected, books.length - 1);
      book = normalizeBook(books[selected]);
    }
  });

  function update<K extends keyof Book>(key: K, value: Book[K]) {
    if (book) book = { ...book, [key]: value };
  }

  function updateTheme(key: keyof Book["theme"], value: string) {
    if (book) book = { ...book, theme: { ...book.theme, [key]: value } };
  }

  function updateEntry<K extends "cast" | "chapters" | "frames">(
    key: K,
    index: number,
    field: string,
    value: string,
  ) {
    if (!book) return;
    const entries = [...book[key]] as (CastEntry | Chapter | Frame)[];
    entries[index] = { ...entries[index], [field]: value };
    book = { ...book, [key]: entries } as Book;
  }

  function removeEntry(key: "cast" | "chapters" | "frames", index: number) {
    if (!book) return;
    book = {
      ...book,
      [key]: book[key].filter((_, itemIndex) => itemIndex !== index),
    };
  }

  function addEntry(
    key: "cast" | "chapters" | "frames",
    entry: CastEntry | Chapter | Frame,
  ) {
    if (!book) return;
    book = { ...book, [key]: [...book[key], entry] } as Book;
  }

  async function commit(published: boolean) {
    const current = book;
    if (!current) return;
    if (
      published &&
      (!current.title.trim() ||
        !current.chapters.some((chapter) => chapter.text.trim()))
    ) {
      message = "[ ERROR // TITLE AND AT LEAST ONE CHAPTER REQUIRED ]";
      return;
    }
    busy = true;
    try {
      const next = books.map((entry) =>
        entry.id === current.id ? { ...current, published } : entry,
      );
      const result = await persist(next);
      book = { ...current, published };
      message = `${published ? "SEALED & PUBLISHED // " : ""}${result}`;
    } catch (error) {
      console.error("Unable to save archive.", error);
      message = "[ SAVE FAILED // LOCAL CHANGES RETAINED ]";
    } finally {
      busy = false;
    }
  }

  function isEmpty(entry: Book) {
    return (
      !entry.published &&
      !entry.title &&
      !entry.subtitle &&
      !entry.author &&
      !entry.acknowledgement &&
      !entry.synopsis &&
      !entry.cover &&
      !entry.frames.length &&
      !entry.outline.length &&
      !entry.cast.length &&
      !entry.chapters.some((chapter) => chapter.text || chapter.title)
    );
  }

  function validImport(
    value: unknown,
  ): value is Partial<Book> & { title: string; chapters: Chapter[] } {
    if (!value || typeof value !== "object") return false;
    const candidate = value as Record<string, unknown>;
    return (
      typeof candidate.title === "string" &&
      Array.isArray(candidate.chapters) &&
      ["frames", "outline", "cast", "tags", "dossier"].every(
        (key) => candidate[key] == null || Array.isArray(candidate[key]),
      )
    );
  }

  async function applyImport() {
    if (!io || !book) return;
    try {
      const parsed: unknown = JSON.parse(io.text);
      const data = parsed as { books?: unknown; book?: unknown };
      const incoming = Array.isArray(data?.books)
        ? data.books
        : [data?.book || parsed];
      if (!incoming.length || !incoming.every(validImport))
        throw new Error("Invalid archive backup");
      const next = isDirty() ? currentBooks() : [...books];
      const incomingIds = new Set(incoming.map((entry) => entry.id));
      for (const imported of incoming) {
        const normalized = normalizeBook({
          ...blankBook(next.length + 1),
          ...imported,
          theme: { ...PRESETS.MONO, ...imported.theme },
        });
        let index = next.findIndex((entry) => entry.id === normalized.id);
        if (index < 0) {
          index = next.findIndex(
            (entry) =>
              entry.slot === imported.slot &&
              isEmpty(entry) &&
              !incomingIds.has(entry.id),
          );
        }
        if (index >= 0) next[index] = { ...normalized, slot: next[index].slot };
        else {
          const slot = Math.max(0, ...next.map((entry) => entry.slot)) + 1;
          next.push({ ...normalized, slot });
        }
      }
      const result = await persist(next);
      selected = Math.min(selected, next.length - 1);
      book = normalizeBook(next[selected]);
      io = null;
      message = `RESTORED ${incoming.length} // ${result}`;
    } catch (error) {
      console.error("Unable to import archive backup.", error);
      message = "[ IMPORT FAILED // NOT A VALID BACKUP ]";
    }
  }

  function exportJson() {
    if (!book) return;
    const text = JSON.stringify(
      { rii: 1, books: isDirty() ? currentBooks() : books },
      null,
      1,
    );
    io = { mode: "export", text };
    try {
      const url = URL.createObjectURL(
        new Blob([text], { type: "application/json" }),
      );
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `rii-archive-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      console.error("Unable to download archive backup.", error);
    }
    message = "EXPORT // IF NO FILE DOWNLOADS, COPY BELOW";
  }

  async function uploadImage(
    file: File,
    setter: (url: string) => void,
    max = 900,
  ) {
    try {
      setter(await img2url(file, max));
    } catch (error) {
      console.error("Unable to read image file.", error);
      message = "[ IMAGE UPLOAD FAILED // TRY ANOTHER FILE ]";
    }
  }

  function redact(chapterIndex: number) {
    if (!book) return;
    const element = document.getElementById(
      `ch${chapterIndex}`,
    ) as HTMLTextAreaElement | null;
    const text = book.chapters[chapterIndex].text || "";
    const start = element?.selectionStart ?? text.length;
    const end = element?.selectionEnd ?? text.length;
    const replacement = text.slice(start, end) || "secret text";
    updateEntry(
      "chapters",
      chapterIndex,
      "text",
      `${text.slice(0, start)}[REDACTED: ${replacement}]${text.slice(end)}`,
    );
  }

  function noteCaret(chapterIndex: number) {
    if (book) caret = { id: book.id, chapter: chapterIndex };
  }

  function focusChapter(chapterIndex: number, position?: number) {
    setTimeout(() => {
      const element = document.getElementById(
        `ch${chapterIndex}`,
      ) as HTMLTextAreaElement | null;
      if (!element) return;
      element.focus({ preventScroll: position != null });
      if (position != null) element.setSelectionRange(position, position);
    }, 30);
  }

  function insertEntity(name: string) {
    if (!book || bibleTarget < 0) {
      message = "[ ADD A CHAPTER FIRST ]";
      return;
    }
    const chapter = book.chapters[bibleTarget];
    const text = chapter.text || "";
    const element =
      activeCaret && document.getElementById(`ch${bibleTarget}`)
        ? (document.getElementById(`ch${bibleTarget}`) as HTMLTextAreaElement)
        : null;
    const start = element?.selectionStart ?? text.length;
    const end = element?.selectionEnd ?? text.length;
    updateEntry(
      "chapters",
      bibleTarget,
      "text",
      `${text.slice(0, start)}${name}${text.slice(end)}`,
    );
    caret = { id: book.id, chapter: bibleTarget };
    message = `INSERTED // CH.${pad(bibleTarget + 1)}`;
    focusChapter(bibleTarget, start + name.length);
  }

  function compileScenes(scenes: Book["outline"]) {
    const current = book;
    if (!current || !scenes.length) return;
    const grouped = new Map<string, Book["outline"]>();
    scenes.forEach((scene) => {
      const part = (scene.act || "").trim() || "ACT";
      grouped.set(part, [...(grouped.get(part) || []), scene]);
    });
    const chapters: Chapter[] = [...grouped].map(([part, partScenes], groupIndex) => ({
      part,
      title:
        partScenes.length === 1
          ? partScenes[0].title || `CHAPTER ${pad(current.chapters.length + groupIndex + 1)}`
          : `CHAPTER ${pad(current.chapters.length + groupIndex + 1)}`,
      text: partScenes
        .map((scene, index) =>
          [
            `§ ${scene.title || `SCENE ${index + 1}`}`,
            scene.stamp ? `// ${scene.stamp}` : null,
            "",
            scene.beat || "[ write this scene ]",
          ]
            .filter((line): line is string => line !== null)
            .join("\n"),
        )
        .join("\n\n* * *\n\n"),
    }));
    const replaceEmpty =
      current.chapters.length === 1 &&
      !current.chapters[0].title &&
      !current.chapters[0].text;
    const chapterIndex = replaceEmpty ? 0 : current.chapters.length;
    book = {
      ...current,
      chapters: replaceEmpty
        ? chapters
        : [...current.chapters, ...chapters],
    };
    tab = "chap";
    const lastChapterIndex = chapterIndex + chapters.length - 1;
    message = `COMPILED ${scenes.length} SCENE${scenes.length === 1 ? "" : "S"} → CH.${pad(chapterIndex + 1)}${lastChapterIndex > chapterIndex ? `-${pad(lastChapterIndex + 1)}` : ""}`;
    focusChapter(chapterIndex);
  }

  async function createVolume() {
    const slot = Math.max(0, ...books.map((entry) => entry.slot)) + 1;
    const next = [...(isDirty() ? currentBooks() : books), blankBook(slot)];
    try {
      await persist(next);
      selected = next.length - 1;
    } catch (error) {
      console.error("Unable to create volume.", error);
      message = "[ NEW VOLUME FAILED TO SAVE ]";
    }
  }

  async function deleteVolume() {
    if (!book || books.length <= 1) return;
    try {
      const next = books.filter((entry) => entry.id !== book?.id);
      await persist(next);
      selected = 0;
      message = "[ SLOT DELETED ]";
    } catch (error) {
      console.error("Unable to delete volume.", error);
      message = "[ DELETE FAILED // TRY AGAIN ]";
    }
  }
</script>

{#if !authenticated}
  <div class="mod" role="presentation">
    <div
      class="box"
      role="dialog"
      aria-modal="true"
      aria-labelledby="studio-auth-title"
    >
      <div id="studio-auth-title" class="logo">AUTHOR // ACCESS</div>
      {#if authUsesStore}
        <label class="lb" for="studio-email">EMAIL</label>
        <input
          id="studio-email"
          class="in"
          type="email"
          autocomplete="username"
          bind:value={email}
        />
      {/if}
      <label class="lb" for="studio-password">
        {authUsesStore ? "PASSWORD" : "PASSPHRASE"}
      </label>
      <input
        id="studio-password"
        class="in"
        type="password"
        autocomplete="current-password"
        bind:this={passwordInput}
        bind:value={password}
        onkeydown={(event) => event.key === "Enter" && authenticate()}
      />
      {#if authError}<p class="mut" style="color:#DC2626">{authError}</p>{/if}
      <div class="flex gap-2 mt-4">
        <button class="hb" disabled={busy} onclick={authenticate}>
          [ AUTHENTICATE ]
        </button>
        <a class="hb" href="/" onclick={(event) => {
          event.preventDefault();
          close();
        }}>[ ← BACK TO ARCHIVE ]</a>
      </div>
    </div>
  </div>
{:else if book}
  <div
    class="mod studio-modal fullscreen"
    class:previewing
    style="align-items:stretch"
  >
    <div
      class="box studio-box fullscreen"
      style={`max-width:${biblePinned && tab === "chap" ? 1280 : 1000}px`}
      role="dialog"
      aria-modal="true"
      aria-label="Author Studio"
    >
      <div class="flex items-center gap-2 studio-header">
        <b class="logo">AUTHOR STUDIO</b>
        <span class="mut studio-message" role="status">{message}</span>
        <button class="hb" onclick={() => book && onPreview(book)}>[ PREVIEW VOLUME ]</button>
        <a
          class="hb"
          href="/"
          onclick={(event) => {
            event.preventDefault();
            void exitStudio();
          }}
        >[ ← BACK TO ARCHIVE ]</a>
      </div>
      <div
        class="flex gap-3 overflow-hidden flex-1 min-h-0 flex-col md:flex-row studio-body"
      >
        <nav
          class="studio-slots md:w-48 flex md:flex-col gap-1 overflow-auto shrink-0"
          aria-label="Volumes"
        >
          {#each books as entry, index (entry.id)}
            <button
              class:on={index === selected}
              class="hb text-left"
              onclick={() => switchBook(index)}
            >
              {pad(entry.slot)}
              {entry.published ? entry.title || "UNTITLED" : "UNSEALED"}
            </button>
          {/each}
          <button class="hb" onclick={createVolume}>[ + NEW VOLUME ]</button>
        </nav>
        <div class="overflow-auto flex-1 pr-2 min-w-0 studio-content">
          <div
            class="flex gap-1 flex-wrap mb-2"
            role="tablist"
            aria-label="Studio sections"
          >
            {#each tabs as [key, label] (key)}
              <button
                class:on={tab === key}
                class="hb"
                role="tab"
                aria-selected={tab === key}
                onclick={() => (tab = key)}
              >
                [ {label} ]
              </button>
            {/each}
          </div>
          {#if tab === "meta"}
            <MetaTab
              d={book}
              up={update}
              upT={updateTheme}
              setD={(updater) => (book = updater(book!))}
            />
          {:else if tab === "plot"}
            <Plot
              d={book}
              {view}
              setView={(nextView) => (view = nextView)}
              setOutline={(updater) =>
                update("outline", updater(book!.outline))}
              compile={compileScenes}
            />
          {:else if tab === "cast"}
            <div>
              <p class="mut">
                Entities fill the Case Dossier on the inside front cover.
              </p>
              {#each book.cast as entity, index (`${book.id}-cast-${index}`)}
                <div class="row">
                  <div class="flex gap-2 studio-cast-fields">
                    <select
                      class="in"
                      style="width:34%"
                      aria-label="Entity type"
                      value={entity.type}
                      onchange={(event) =>
                        updateEntry(
                          "cast",
                          index,
                          "type",
                          event.currentTarget.value,
                        )}
                    >
                      {#each ["CHARACTER", "LOCATION", "CLUE / ITEM", "TIMELINE"] as type (type)}
                        <option>{type}</option>
                      {/each}
                    </select>
                    <input
                      class="in"
                      placeholder="Name"
                      aria-label="Name"
                      value={entity.name}
                      oninput={(event) =>
                        updateEntry(
                          "cast",
                          index,
                          "name",
                          event.currentTarget.value,
                        )}
                    />
                    <input
                      class="in"
                      placeholder="Role / tag"
                      aria-label="Role or tag"
                      value={entity.role}
                      oninput={(event) =>
                        updateEntry(
                          "cast",
                          index,
                          "role",
                          event.currentTarget.value,
                        )}
                    />
                    <button
                      class="hb"
                      aria-label="Remove entity"
                      onclick={() => removeEntry("cast", index)}
                    >
                      ×
                    </button>
                  </div>
                  <textarea
                    class="in"
                    style="min-height:60px;margin-top:6px"
                    placeholder="Notes"
                    value={entity.notes}
                    oninput={(event) =>
                      updateEntry(
                        "cast",
                        index,
                        "notes",
                        event.currentTarget.value,
                      )}></textarea>
                  <input
                    class="in"
                    style="margin-top:6px"
                    placeholder="Connections, e.g. Poom, Exhibit C"
                    aria-label="Connections"
                    value={entity.connections}
                    oninput={(event) =>
                      updateEntry(
                        "cast",
                        index,
                        "connections",
                        event.currentTarget.value,
                      )}
                  />
                  {#if entity.connections.trim()}
                    <span class="cx">
                      {#each entity.connections
                        .replace(/^\s*linked to:\s*/i, "")
                        .split(",")
                        .map((name) => name.trim())
                        .filter(Boolean) as connection, connectionIndex (`${connection}-${connectionIndex}`)}
                        <i>↔ {connection}</i>
                      {/each}
                    </span>
                  {/if}
                  <div
                    class="flex gap-2 items-center flex-wrap"
                    style="margin-top:6px"
                  >
                    {#if entity.image}<img
                        src={entity.image}
                        alt=""
                        style="width:44px;height:44px;object-fit:cover"
                      />{/if}
                    <input
                      class="in"
                      style="flex:1;min-width:140px"
                      placeholder="Image URL (optional)"
                      aria-label="Image URL"
                      value={entity.image.startsWith("data:")
                        ? "(uploaded image)"
                        : entity.image}
                      oninput={(event) =>
                        updateEntry(
                          "cast",
                          index,
                          "image",
                          event.currentTarget.value,
                        )}
                    />
                    <input
                      type="file"
                      accept="image/*"
                      aria-label="Upload thumbnail"
                      class="text-xs"
                      onchange={(event) => {
                        const file = event.currentTarget.files?.[0];
                        if (file)
                          void uploadImage(
                            file,
                            (url) => updateEntry("cast", index, "image", url),
                            240,
                          );
                      }}
                    />
                    {#if entity.image}
                      <button
                        class="hb"
                        onclick={() => updateEntry("cast", index, "image", "")}
                      >
                        REMOVE IMAGE
                      </button>
                    {/if}
                  </div>
                </div>
              {/each}
              <button
                class="hb"
                onclick={() =>
                  addEntry("cast", {
                    type: "CHARACTER",
                    name: "",
                    role: "",
                    notes: "",
                    connections: "",
                    image: "",
                  })}
              >
                [ + ENTITY CARD ]
              </button>
            </div>
          {:else}
            <div class:on={biblePinned} class="split">
              <div class="main">
                <div class="flex justify-between items-center">
                  <p class="mut">
                    {book.chapters.length} CH // {totalWords} WORDS
                  </p>
                  <button
                    class:on={biblePinned}
                    class="hb"
                    aria-pressed={biblePinned}
                    onclick={() => (biblePinned = !biblePinned)}
                  >
                    [ BIBLE PIN ]
                  </button>
                </div>
                {#each book.chapters as chapter, index (`${book.id}-chapter-${index}`)}
                  <div class="row">
                    <div class="flex gap-2 items-center">
                      <input
                        class="in"
                        placeholder={`Chapter ${index + 1} title`}
                        aria-label={`Chapter ${index + 1} title`}
                        value={chapter.title}
                        oninput={(event) =>
                          updateEntry(
                            "chapters",
                            index,
                            "title",
                            event.currentTarget.value,
                          )}
                      />
                      <input
                        class="in"
                        placeholder="Part / act (optional)"
                        aria-label={`Chapter ${index + 1} part or act`}
                        value={chapter.part}
                        oninput={(event) =>
                          updateEntry(
                            "chapters",
                            index,
                            "part",
                            event.currentTarget.value,
                          )}
                      />
                      <span class="mut" style="white-space:nowrap">
                        {wordCount(chapter.text || "")} W
                      </span>
                      <button class="hb" onclick={() => redact(index)}>
                        [ + REDACTED ]
                      </button>
                      <button
                        class="hb"
                        aria-label="Remove chapter"
                        onclick={() => {
                          caret = null;
                          removeEntry("chapters", index);
                        }}
                      >
                        ×
                      </button>
                    </div>
                    <textarea
                      id={`ch${index}`}
                      class="in"
                      value={chapter.text}
                      aria-label={`Chapter ${index + 1} text`}
                      oninput={(event) => {
                        noteCaret(index);
                        updateEntry(
                          "chapters",
                          index,
                          "text",
                          event.currentTarget.value,
                        );
                      }}
                      onfocus={() => noteCaret(index)}></textarea>
                  </div>
                {/each}
                <button
                  class="hb"
                  onclick={() =>
                    addEntry("chapters", { title: "", text: "", part: "" })}
                >
                  [ + CHAPTER ]
                </button>
                <div class="lb">35MM FILMSTRIP FRAMES</div>
                {#each book.frames as frame, index (`${book.id}-frame-${index}`)}
                  <div class="row flex gap-2 items-center flex-wrap">
                    <input
                      class="in"
                      style="width:30%"
                      placeholder="Image URL"
                      aria-label="Frame image URL"
                      value={frame.url.startsWith("data:")
                        ? "(uploaded)"
                        : frame.url}
                      oninput={(event) =>
                        updateEntry(
                          "frames",
                          index,
                          "url",
                          event.currentTarget.value,
                        )}
                    />
                    <input
                      type="file"
                      accept="image/*"
                      aria-label="Upload frame image"
                      class="text-xs"
                      onchange={(event) => {
                        const file = event.currentTarget.files?.[0];
                        if (file)
                          void uploadImage(file, (url) =>
                            updateEntry("frames", index, "url", url),
                          );
                      }}
                    />
                    <input
                      class="in"
                      style="flex:1"
                      placeholder="Caption"
                      aria-label="Frame caption"
                      value={frame.caption}
                      oninput={(event) =>
                        updateEntry(
                          "frames",
                          index,
                          "caption",
                          event.currentTarget.value,
                        )}
                    />
                    <button
                      class="hb"
                      aria-label="Remove frame"
                      onclick={() => removeEntry("frames", index)}
                    >
                      ×
                    </button>
                  </div>
                {/each}
                <button
                  class="hb"
                  onclick={() => addEntry("frames", { url: "", caption: "" })}
                >
                  [ + FRAME ]
                </button>
              </div>
              {#if biblePinned}
                <Bible
                  d={book}
                  insert={insertEntity}
                  target={Math.max(0, bibleTarget)}
                />
              {/if}
            </div>
          {/if}
        </div>
      </div>
      <div class="flex gap-2 flex-wrap studio-actions">
        <button class="hb on" disabled={busy} onclick={() => commit(true)}>
          [ SEAL &amp; PUBLISH ]
        </button>
        <button class="hb" disabled={busy} onclick={() => commit(false)}>
          [ SAVE DRAFT // UNSEAL ]
        </button>
        <button class="hb" onclick={exportJson}>[ EXPORT JSON ]</button>
        <button class="hb" onclick={() => (io = { mode: "import", text: "" })}>
          [ IMPORT JSON ]
        </button>
        {#if io}
          <div class="studio-io">
            <textarea
              class="in"
              style="min-height:120px;font-family:monospace;font-size:11px"
              readonly={io.mode === "export"}
              bind:value={io.text}
              placeholder="Paste exported JSON here"
              onfocus={(event) =>
                io?.mode === "export" && event.currentTarget.select()}
            ></textarea>
            <div class="flex gap-2 mt-2 items-center">
              {#if io.mode === "export"}
                <button
                  class="hb on"
                  onclick={async () => {
                    try {
                      await navigator.clipboard.writeText(io!.text);
                      message = "COPIED // OR SELECT & COPY";
                    } catch (error) {
                      console.error("Unable to copy backup.", error);
                      message = "COPY UNAVAILABLE // SELECT & COPY";
                    }
                  }}
                >
                  [ COPY ]
                </button>
              {:else}
                <button class="hb on" disabled={busy} onclick={applyImport}>
                  [ APPLY IMPORT ]
                </button>
                <input
                  type="file"
                  accept=".json,application/json"
                  class="text-xs"
                  aria-label="Choose JSON backup"
                  onchange={async (event) => {
                    const file = event.currentTarget.files?.[0];
                    if (file) {
                      try {
                        io = { mode: "import", text: await file.text() };
                      } catch (error) {
                        console.error("Unable to read backup file.", error);
                        message = "[ BACKUP FILE COULD NOT BE READ ]";
                      }
                    }
                  }}
                />
              {/if}
              <button class="hb" onclick={() => (io = null)}>
                [ CLOSE PANEL ]
              </button>
            </div>
          </div>
        {/if}
        {#if books.length > 1}
          <button class="hb" disabled={busy} onclick={deleteVolume}>
            [ DELETE SLOT ]
          </button>
        {/if}
      </div>
    </div>
  </div>
{/if}

<style>
  .studio-modal {
    z-index: 45;
  }
  .studio-modal.fullscreen {
    padding: 0;
  }
  .studio-modal.previewing {
    display: none;
  }
  .studio-box {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 12px;
    max-height: 100%;
    min-height: 0;
    transition: max-width 0.2s ease;
  }
  .studio-box.fullscreen {
    width: 100%;
    height: 100%;
    max-width: none !important;
    max-height: none;
    border: 0;
    padding: 20px;
  }
  .studio-header {
    flex: none;
  }
  .studio-message {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .studio-body {
    flex: 1;
  }
  .studio-slots {
    max-height: 100%;
  }
  .studio-content {
    min-height: 0;
  }
  .studio-actions {
    flex: none;
  }
  .studio-io {
    flex-basis: 100%;
  }
  .studio-cast-fields > input {
    min-width: 0;
  }
  @media (max-width: 767px) {
    .studio-box,
    .studio-box.fullscreen {
      padding: 14px;
    }
    .studio-slots {
      max-height: 92px;
    }
    .studio-cast-fields {
      flex-wrap: wrap;
    }
    .studio-cast-fields > input {
      flex: 1 1 35%;
    }
  }
</style>
