<script lang="ts">
	import { onMount } from 'svelte';
	import { audio } from '../lib/audio';
	import { Store } from '../lib/store';
	import { pad, PRESETS, seedBooks, type Book } from '../lib/types';
	import { bmPage, chPage, getFontSize, paginate, readBm } from '../lib/paginate';
	import Gallery from '../lib/components/Gallery.svelte';
	import Loader from '../lib/components/Loader.svelte';
	import Radar from '../lib/components/Radar.svelte';
	import Reader from '../lib/components/Reader.svelte';

	let books = $state<Book[] | null>(null);
	let index = $state(0);
	let zoom = $state(1);
	let inspect = $state(false);
	let flipCover = $state(false);
	let monoLock = $state(false);
	let dark = $state(false);
	let sfx = $state(true);
	let panel = $state(false);
	let reader = $state<{ id: string; jump: number } | null>(null);
	let statusBook = $state<Book | null>(null);
	let archiveReady = $state(false);
	let introComplete = $state(false);
	let loadError = $state('');
	let bookmarks = $state<Record<string, number>>({});

	const booksList = $derived(books || []);
	const loading = $derived(!archiveReady || !introComplete);
	const active = $derived(booksList[index]);
	const readerBook = $derived(
		reader ? booksList.find((book) => book.id === reader?.id) : undefined
	);
	const theme = $derived(
		monoLock
			? PRESETS.MONO
			: readerBook?.theme || (inspect && active?.published ? active.theme : PRESETS.MONO)
	);
	const sealedCount = $derived(booksList.filter((book) => book.published).length);
	const resumePage = $derived(active?.published ? bookmarks[active.id] || 0 : 0);

	onMount(() => {
		dark = matchMedia('(prefers-color-scheme: dark)').matches;
		let cancelled = false;
		void Store.load()
			.then((loaded) => {
				if (cancelled) return;
				const library = loaded?.length ? loaded : seedBooks();
				books = library;
				if (!loaded?.length && Store.on()) loadError = 'ARCHIVE UNAVAILABLE // LOCAL SHELF LOADED';
				library.forEach((book) => {
					const mark = readBm(book.id);
					if (mark) bookmarks[book.id] = bmPage(paginate(book, getFontSize()), mark);
				});
				const match = location.hash.match(/vol[-=](\d+)(?:[-&]ch[-=](\d+))?/);
				if (match) {
					const foundIndex = library.findIndex((book) => book.slot === Number(match[1]));
					if (foundIndex >= 0) {
						index = foundIndex;
						const book = library[foundIndex];
						if (book.published)
							reader = { id: book.id, jump: match[2] ? chPage(book, Number(match[2])) : 0 };
					}
				}
				archiveReady = true;
			})
			.catch((error: unknown) => {
				console.error('Unable to initialize RII Archive.', error);
				books = seedBooks();
				loadError = 'ARCHIVE LOAD FAILED // LOCAL SHELF LOADED';
				archiveReady = true;
			});
		const handleKeys = (event: KeyboardEvent) => {
			if (
				reader ||
				statusBook ||
				/INPUT|TEXTAREA|SELECT/.test((event.target as HTMLElement)?.tagName || '')
			)
				return;
			if (event.key === 'Escape') {
				if (inspect) inspect = false;
				else panel = false;
			} else if (event.key === '+' || event.key === '=') zoom = Math.min(2.2, zoom + 0.2);
			else if (event.key === '-') zoom = Math.max(0.7, zoom - 0.2);
			else if (event.key === 'ArrowRight') move(1);
			else if (event.key === 'ArrowLeft') move(-1);
			else if (event.key === 'Enter' && active) openBook(active);
		};
		addEventListener('keydown', handleKeys);
		return () => {
			cancelled = true;
			removeEventListener('keydown', handleKeys);
		};
	});

	$effect(() => {
		if (typeof document === 'undefined') return;
		const root = document.documentElement;
		root.dataset.p = dark ? 'dark' : 'light';
		root.dataset.vibe = theme.vibe;
		root.style.setProperty('--accent', theme.accent);
		root.style.setProperty('--tint', theme.tint);
		root.style.setProperty('--paper', theme.paper);
	});

	function move(delta: number) {
		index = Math.max(0, Math.min(booksList.length - 1, index + delta));
		inspect = false;
		flipCover = false;
		if (sfx) audio.play('tick');
	}

	function chooseIndex(next: number) {
		index = Math.max(0, Math.min(booksList.length - 1, next));
		inspect = false;
		flipCover = false;
	}

	function openBook(book: Book, jump = 0) {
		const slotIndex = booksList.findIndex((entry) => entry.id === book.id);
		if (slotIndex >= 0) index = slotIndex;
		if (!book.published) {
			statusBook = book;
			return;
		}
		panel = false;
		reader = { id: book.id, jump };
	}

	function inspectBook(book: Book) {
		if (!book.published) {
			statusBook = book;
			return;
		}
		inspect = !inspect;
	}

	function toggleSfx() {
		sfx = !sfx;
		audio.on = sfx;
		if (sfx) audio.play('tick');
	}

	function resume(book: Book) {
		const mark = readBm(book.id);
		if (mark) {
			const page = bmPage(paginate(book, getFontSize()), mark);
			bookmarks[book.id] = page;
			openBook(book, page);
		}
	}
</script>

<svelte:head>
	<title>RII // ARCHIVE</title>
</svelte:head>

<div class="app">
	<Radar />
	{#if loading}<Loader done={() => (introComplete = true)} />{/if}

	<header class="hud">
		<span class="logo">RII // ARCHIVE</span>
		<span class="mut mr-2 hidden md:inline">{sealedCount}/{booksList.length} SEALED</span>
		<button class:on={panel} class="hb" onclick={() => (panel = !panel)}>[ INDEX ]</button>
		<button class:on={monoLock} class="hb" onclick={() => (monoLock = !monoLock)}>
			[ MONO LOCK ]
		</button>
		<button class="hb" onclick={toggleSfx}>[ SFX: {sfx ? 'ON' : 'OFF'} ]</button>
		<button class="hb" onclick={() => (dark = !dark)}>
			{dark ? 'DARK // TERMINAL' : 'LIGHT // PAPER'}
		</button>
	</header>

	<aside class="drawer" class:on={panel}>
		<div class="mut" style="margin-bottom:10px">[ ARCHIVE INDEX ]</div>
		{#each booksList as book, i (book.id)}
			<div
				class="row"
				style={`border-color:${i === index ? 'var(--accent)' : 'var(--ln)'};animation-delay:${i * 45}ms`}
			>
				<button
					class="flex w-full items-center justify-between"
					onclick={() => {
						audio.play('tick');
						chooseIndex(i);
					}}
				>
					<b>{pad(book.slot)} {book.published ? book.title : `SLOT_${pad(book.slot)}`}</b>
					<span class="chip" style={`color:${book.published ? book.theme.accent : 'var(--mut)'}`}>
						{book.published ? 'PUBLISHED' : 'UNSEALED'}
					</span>
				</button>
				{#if book.published}
					<div class="mt-2">
						<p style="margin:0 0 6px;opacity:.8">{book.synopsis}</p>
						<p class="mut" style="margin:0 0 6px">
							{book.code} // {book.theme.vibe.toUpperCase()} // {book.chapters.length} CH // {book
								.frames.length} FRM
						</p>
						{#each book.chapters as chapter, chapterIndex}
							<button
								class="hb mb-1 block w-full text-left"
								onclick={() => openBook(book, Math.max(1, chPage(book, chapterIndex)))}
							>
								[ CH.{pad(chapterIndex + 1)} ] {chapter.title || 'UNTITLED'}
							</button>
						{/each}
					</div>
				{:else}
					<p class="mut" style="margin:6px 0 0">[ ARCHIVE UNWRITTEN ]</p>
				{/if}
			</div>
		{/each}
	</aside>

	<div class="spot"></div>
	{#if active}
		<Gallery
			books={booksList}
			{index}
			{inspect}
			{flipCover}
			{zoom}
			ready={!loading}
			onindex={chooseIndex}
			oninspect={inspectBook}
			onuninspect={() => (inspect = false)}
			onzoom={(value: number) => (zoom = value)}
			onmove={move}
		/>
		<div
			class="active-title"
			style="position:fixed;left:0;right:0;bottom:70px;text-align:center;z-index:4;pointer-events:none"
		>
			<div style="font-weight:700;font-size:18px;letter-spacing:.08em">
				{active.published ? active.title : `[ SLOT_${pad(index + 1)} // EMPTY ]`}
			</div>
			<button
				class="hb"
				style="pointer-events:auto;margin-top:8px"
				onclick={() => inspectBook(active)}
			>
				{active.published
					? inspect
						? '[ BACK // SHELF ]'
						: '[ INSPECT // ZOOM ]'
					: '[ ENTER // INSPECT ]'}
			</button>
			{#if inspect}<button
					class="hb"
					style="pointer-events:auto;margin-top:8px;margin-left:8px"
					onclick={() => (flipCover = !flipCover)}
				>
					[ FLIP COVER ]
				</button>{/if}
		</div>

		{#if active.published && !reader}
			<aside class="card" class:on={inspect}>
				<div class="mut" style="--i:0">{active.code} // SLOT_{pad(active.slot)}</div>
				<h2 style="--i:1">{active.title}</h2>
				<div class="tags" style="--i:2">
					{#each active.tags as tag}<span class="chip">{tag}</span>{/each}
				</div>
				<p class="mut" style="--i:3">
					{active.status || 'ONGOING'} // {active.chapters.length} CH // {active.frames.length} FRM //
					{active.theme.vibe.toUpperCase()}
				</p>
				<p class="syn" style="--i:4">{active.synopsis}</p>
				<button style="--i:5" class="hb on" onclick={() => openBook(active)}>
					[ UNSEAL // OPEN VOLUME ]
				</button>
				{#if resumePage > 0}<button style="--i:6" class="hb" onclick={() => resume(active)}>
						[ RESUME P.{pad(resumePage + 1)} ]
					</button>{/if}
			</aside>
		{/if}
	{/if}

	<div class="zm">
		<button class="hb" onclick={() => (zoom = Math.max(0.7, zoom - 0.2))}>[ - ]</button>
		<span class="mut">{Math.round(zoom * 100)}%</span>
		<button class="hb" onclick={() => (zoom = Math.min(2.2, zoom + 0.2))}>[ + ]</button>
	</div>
	<div class="sc">
		{#each booksList as book, i (book.id)}
			<button
				class:on={i === index}
				class:pub={book.published}
				onclick={() => {
					audio.play('tick');
					chooseIndex(i);
				}}
			>
				{pad(i + 1)}
			</button>
		{/each}
	</div>

	{#if statusBook}
		<div
			class="mod"
			role="button"
			tabindex="0"
			aria-label="Close archive status"
			onclick={() => (statusBook = null)}
			onkeydown={(event) => event.key === 'Escape' && (statusBook = null)}
		>
			<div
				class="box"
				role="dialog"
				aria-modal="true"
				tabindex="-1"
				onclick={(event) => event.stopPropagation()}
				onkeydown={(event) => event.stopPropagation()}
			>
				<div class="mut">{statusBook.code} // SLOT_{pad(statusBook.slot)}</div>
				<p style="font-size:15px;font-weight:600;letter-spacing:.06em;margin:14px 0">
					[ STATUS: ARCHIVE UNWRITTEN // AWAITING ENTRY ]
				</p>
				<button class="hb" onclick={() => (statusBook = null)}>[ ACKNOWLEDGE ]</button>
			</div>
		</div>
	{/if}
	{#if readerBook && reader}
		{#key readerBook.id}
			<Reader book={readerBook} jump={reader.jump} onClose={() => (reader = null)} />
		{/key}
	{/if}
	{#if loadError}<div class="load-error">{loadError}</div>{/if}
</div>
