<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { audio } from '../../lib/audio';
	import { Store } from '../../lib/store';
	import Reader from '../../lib/components/Reader.svelte';
	import Studio from '../../lib/components/Studio.svelte';
	import { PRESETS, seedBooks, type Book } from '../../lib/types';

	let books = $state<Book[]>(seedBooks());
	let previewBook = $state<Book | null>(null);
	let archiveReady = $state(false);
	let loadError = $state('');
	let dark = $state(false);

	const theme = $derived(previewBook?.theme || PRESETS.MONO);

	onMount(() => {
		dark = matchMedia('(prefers-color-scheme: dark)').matches;
		void Store.load(true)
			.then((loaded) => {
				books = loaded?.length ? loaded : seedBooks();
			})
			.catch((error: unknown) => {
				console.error('Unable to initialize author archive.', error);
				loadError = '[ ARCHIVE LOAD FAILED // LOCAL SHELF LOADED ]';
				books = seedBooks();
			})
			.finally(() => {
				archiveReady = true;
			});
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

	async function saveBooks(nextBooks: Book[]) {
		books = nextBooks;
		return Store.save(nextBooks);
	}

	async function backToArchive() {
		await goto('/');
	}

	function preview(book: Book) {
		audio.play('click');
		previewBook = book;
	}
</script>

<svelte:head>
	<title>AUTHOR STUDIO // RII ARCHIVE</title>
</svelte:head>

<main class="studio-route">
	{#if archiveReady}
		<Studio
			{books}
			save={saveBooks}
			close={backToArchive}
			onPreview={preview}
			previewing={previewBook !== null}
		/>
	{:else}
		<div class="studio-loading">[ INITIALIZING AUTHOR ARCHIVE ]</div>
	{/if}

	{#if previewBook}
		<Reader book={previewBook} jump={0} onClose={() => (previewBook = null)} />
	{/if}
	{#if loadError}<div class="load-error">{loadError}</div>{/if}
</main>

<style>
	.studio-route {
		min-height: 100vh;
	}

	.studio-loading {
		position: fixed;
		inset: 0;
		display: grid;
		place-items: center;
		color: var(--mut);
		font:
			11px Oxanium,
			sans-serif;
		letter-spacing: 0.14em;
	}
</style>
