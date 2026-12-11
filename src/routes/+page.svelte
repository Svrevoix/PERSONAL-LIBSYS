<script lang="ts">
	import { onMount } from 'svelte';

	type Book = {
		id: string;
		slot: number;
		code: string;
		title: string;
		synopsis: string;
		published: boolean;
		cover?: string;
		status: string;
		theme: { accent: string; tint: string; paper: string; vibe: string };
		tags: string[];
		chapters: { title: string; text: string }[];
		frames: { url: string; caption: string }[];
	};

	const pad = (n: number) => String(n).padStart(2, '0');
	const themes = {
		MONO: { accent: '#71717A', tint: '#52525B', paper: '#F4F4F5', vibe: 'mono' },
		STEEL: { accent: '#4F86B5', tint: '#1E3A5F', paper: '#E6EDF3', vibe: 'steel' },
		CRIMSON: { accent: '#DC2626', tint: '#7F1D1D', paper: '#F3E4E2', vibe: 'pulse' }
	};
	const books: Book[] = [
		{ id: 'mono-1', slot: 1, code: 'VOL.00', title: '', synopsis: '', published: false, status: 'OUTLINING', theme: { ...themes.MONO }, tags: [], chapters: [{ title: '', text: '' }], frames: [] },
		{ id: 'steel-2', slot: 2, code: 'VOL.01', title: 'THE GLASS HORIZON', synopsis: 'A survey team follows a signal beyond the last mapped coast, where every horizon remembers a different sky.', published: true, status: 'ONGOING', theme: { ...themes.STEEL }, tags: ['SCI-FI', 'MYSTERY'], chapters: [{ title: 'THE FIRST LIGHT', text: 'The station appeared at the edge of the glass sea, impossible in every coordinate the machine could record.\n\nNo one in the expedition spoke as the lights came awake in sequence. Each window held a reflection of a person who had not yet arrived.' }, { title: 'FALSE NORTH', text: 'The compass turned toward a star below the deck.' }], frames: [] },
		{ id: 'mono-3', slot: 3, code: 'VOL.02', title: '', synopsis: '', published: false, status: 'OUTLINING', theme: { ...themes.MONO }, tags: [], chapters: [{ title: '', text: '' }], frames: [] },
		{ id: 'crimson-4', slot: 4, code: 'VOL.03', title: 'RED STATIC', synopsis: 'Three missing broadcasts. One forbidden frequency. A voice that uses the listener’s own name.', published: true, status: 'ONGOING', theme: { ...themes.CRIMSON }, tags: ['THRILLER', 'CRIME'], chapters: [{ title: 'CARRIER TONE', text: 'At 03:17, every receiver in the district opened at once.\n\nThe message contained no words—only a room tone, a breath, and the soft scrape of a chair being pulled away.' }, { title: 'THE SECOND TAPE', text: 'Some tapes are recorded forward. Others remember backward.' }], frames: [] },
		{ id: 'mono-5', slot: 5, code: 'VOL.04', title: '', synopsis: '', published: false, status: 'OUTLINING', theme: { ...themes.MONO }, tags: [], chapters: [{ title: '', text: '' }], frames: [] },
		{ id: 'mono-6', slot: 6, code: 'VOL.05', title: '', synopsis: '', published: false, status: 'OUTLINING', theme: { ...themes.MONO }, tags: [], chapters: [{ title: '', text: '' }], frames: [] }
	];

	let idx = 0;
	let zoom = 1;
	let inspect = false;
	let flipCover = false;
	let panel = false;
	let dark = true;
	let reader = false;
	let page = 0;
	let author = false;
	let passage = '';
	let boot = true;
	let dragX = 0;
	let startIndex = 0;
	let dragDown = false;
	let orb = { x: 0, y: 0 };
	let authPass = '';
	let authError = false;
	let active = books[idx];
	let theme = themes.MONO;
	let readerPages = 2;

	function syncState() {
		active = books[idx];
		theme = inspect && active.published ? active.theme : themes.MONO;
		readerPages = active?.chapters.length ? Math.max(2, active.chapters.length * 2) : 2;
	}

	$effect(() => {
		void idx;
		void inspect;
		syncState();
	});

	onMount(() => {
		dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
		const timer = window.setTimeout(() => (boot = false), 1800);
		return () => window.clearTimeout(timer);
	});
	
	function applyTheme() {
		if (typeof document === 'undefined') return;
		const root = document.documentElement;
		root.dataset.p = dark ? 'dark' : 'light';
		root.style.setProperty('--accent', theme.accent);
		root.style.setProperty('--tint', theme.tint);
		root.style.setProperty('--paper', theme.paper);
		root.dataset.vibe = theme.vibe;
	}
	$effect(() => {
		void theme;
		void dark;
		void inspect;
		applyTheme();
	});

	function go(delta: number) {
		idx = Math.max(0, Math.min(books.length - 1, idx + delta));
		inspect = false;
		flipCover = false;
		syncState();
	}
	function inspectBook() {
		if (active.published) inspect = !inspect;
	}
	function pointerDown(e: PointerEvent) {
		dragDown = true;
		dragX = e.clientX;
		startIndex = idx;
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
	}
	function pointerMove(e: PointerEvent) {
		if (!dragDown) return;
		if ((e.currentTarget as HTMLElement).classList.contains('inspected')) {
			orb = { x: Math.max(-60, Math.min(60, orb.x - (e.movementY || 0) * 0.4)), y: orb.y + (e.movementX || 0) * 0.6 };
		}
	}
	function pointerUp(e: PointerEvent) {
		if (!dragDown) return;
		dragDown = false;
		const dx = e.clientX - dragX;
		if (Math.abs(dx) > 55) idx = Math.max(0, Math.min(books.length - 1, startIndex - Math.round(dx / 200)));
	}
	function wheel(e: WheelEvent) {
		e.preventDefault();
		if (e.shiftKey || e.ctrlKey) {
			zoom = Math.max(0.7, Math.min(2.2, zoom - (e.deltaY || e.deltaX) * 0.003));
			return;
		}
		go((e.deltaY || e.deltaX) > 0 ? 1 : -1);
	}
	function openReader() {
		if (active.published) {
			page = 0;
			reader = true;
			panel = false;
		}
	}
	function authenticate() {
		if (authPass === 'rii-archive') author = false;
		else authError = true;
	}
</script>

<svelte:head>
	<title>RII // ARCHIVE</title>
	<link rel="preconnect" href="https://fonts.googleapis.com" />
	<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="anonymous" />
	<link href="https://fonts.googleapis.com/css2?family=Oxanium:wght@400;600;700&family=Spectral:ital,wght@0,400;0,600;1,400&display=swap" rel="stylesheet" />
</svelte:head>

<div class="app">
	<div class="radar"></div>
	{#if boot}
		<div class="loader">
			<div class="scan"></div>
			<div class="loader-mark">RII // ARCHIVE</div>
			<div class="mut">INITIALIZING</div>
			<button class="hb" on:click={() => (boot = false)}>[ SKIP ]</button>
		</div>
	{/if}

	<header class="hud">
		<span class="logo">RII // ARCHIVE</span>
		<span class="mut sealed-count">2/6 SEALED</span>
		<button class:on={panel} class="hb" on:click={() => (panel = !panel)}>[ INDEX ]</button>
		<button class:on={!inspect} class="hb" on:click={() => (inspect = false)}>[ MONO LOCK ]</button>
		<button class="hb">[ SFX: ON ]</button>
		<button class="hb" on:click={() => (dark = !dark)}>{dark ? 'DARK // TERMINAL' : 'LIGHT // PAPER'}</button>
		<button class="hb" on:click={() => (passage = 'author')}>[ AUTHOR ]</button>
	</header>

	<aside class="drawer" class:open={panel}>
		<div class="mut drawer-title">[ ARCHIVE INDEX ]</div>
		{#each books as book, i}
			<div class="row" class:selected={i === idx} style={`animation-delay:${i * 45}ms`}>
				<button class="index-row" on:click={() => { idx = i; inspect = false; }}>
					<b>{pad(book.slot)} {book.published ? book.title : `SLOT_${pad(book.slot)}`}</b>
					<span class="chip" style={`color:${book.published ? book.theme.accent : 'var(--mut)'}`}>{book.published ? 'PUBLISHED' : 'UNSEALED'}</span>
				</button>
				{#if book.published}
					<p class="index-synopsis">{book.synopsis}</p>
					{#each book.chapters as chapter, ci}
						<button class="hb chapter-link" on:click={() => { reader = book.published; page = ci * 2; panel = false; }}>{pad(ci + 1)} {chapter.title || 'UNTITLED'}</button>
					{/each}
				{:else}
					<p class="mut">[ ARCHIVE UNWRITTEN ]</p>
				{/if}
			</div>
		{/each}
	</aside>

	<div class="gal" class:inspected={inspect} on:pointerdown={pointerDown} on:pointermove={pointerMove} on:pointerup={pointerUp} on:wheel={wheel}>
		<div class="rig">
			{#each books as book, i}
				{@const off = i - idx}
				<div
					class="sb"
					class:f={i === idx}
					style={`
						transform:translate3d(${off * (inspect ? 215 : 215)}px,0,${-Math.abs(off) * 150 + (inspect && i === idx ? 140 : 0)}px) rotateY(${-off * 34}deg) scale(${inspect && i === idx ? 1.35 : 1});
						opacity:${Math.abs(off) > 3.4 ? 0 : inspect && i !== idx ? 0.3 : 1};
					`}
					on:click={() => { if (i === idx) inspectBook(); else { idx = i; inspect = false; } }}
				>
					<div class="bk" class:float={i === idx && inspect} style={`transform:${i === idx ? `scale(${zoom}) rotateX(${orb.x}deg) rotateY(${orb.y + (flipCover ? 180 : 0)}deg)` : 'none'}`}>
						<div class={'sp ' + (book.published ? 'pb' : i % 2 === 1 ? 'wh' : 'ob')} style={`--a:${book.theme.accent}`}>
							<span class="sbc">{book.code} // CLASS.{pad(book.slot)}</span>
							<i class="bc2"></i>
						</div>
						<div class="pe"></div>
						<div class="tb t"></div>
						<div class="tb b"></div>
						<div class="bf">
							<div class="bkc">
								<span>{book.code} // BACK PLATE</span>
								<p>{book.published ? book.synopsis.slice(0, 150) : '[ ARCHIVE UNWRITTEN // AWAITING ENTRY ]'}</p>
								<span>SLOT_{pad(book.slot)}</span>
								<span>{book.published ? `${book.chapters.length} CH // ${book.frames.length} FRM` : '0 CH // 0 FRM'}</span>
								<em class="stamp">{book.published ? book.status : 'UNSEALED'}</em>
							</div>
						</div>
						<div class="rib"></div>
						<div class="fc">
							{#if book.published}
								<div class="cv pb" style={`--a:${book.theme.accent};${book.cover ? `background-image:linear-gradient(transparent 50%,rgba(0,0,0,.85)),url("${book.cover}")` : ''}`}>
									<i class="rm tl"></i><i class="rm tr"></i><i class="rm bl"></i><i class="rm br"></i>
									<span>{book.code}</span><h3>{book.title}</h3>
								</div>
							{:else}
								<div class={'cv ' + (book.slot % 2 === 0 ? 'wh' : 'ob')}>
									<i class="rm tl"></i><i class="rm tr"></i><i class="rm bl"></i><i class="rm br"></i>
									<i class="tg"></i><span>{book.code} // UNSEALED</span><span class="t2">SLOT_{pad(book.slot)} // EMPTY</span>
								</div>
							{/if}
							<i class="cr"></i>
						</div>
					</div>
				</div>
			{/each}
		</div>
	</div>

	<div class="spot"></div>
	<div class="active-title">
		<div class="title-label">{active.published ? active.title : `[ SLOT_${pad(idx + 1)} // EMPTY ]`}</div>
		<button class="hb title-action" on:click={inspectBook}>{active.published ? (inspect ? '[ BACK // SHELF ]' : '[ INSPECT // ZOOM ]') : '[ ENTER // INSPECT ]'}</button>
		{#if active.published && inspect}<button class="hb title-action" on:click={() => (flipCover = !flipCover)}>[ FLIP COVER ]</button>{/if}
	</div>

	{#if active.published && inspect}
		<aside class="card on">
			<div class="mut">{active.code} // SLOT_{pad(active.slot)}</div>
			<h2>{active.title}</h2>
			<div class="tags">{#each active.tags as tag}<span class="chip">{tag}</span>{/each}</div>
			<p class="mut">{active.status} // {active.chapters.length} CH // {active.frames.length} FRM // {active.theme.vibe.toUpperCase()}</p>
			<p class="syn">{active.synopsis}</p>
			<button class="hb on" on:click={openReader}>[ UNSEAL // OPEN VOLUME ]</button>
		</aside>
	{/if}

	<div class="zm">
		<button class="hb" on:click={() => (zoom = Math.max(0.7, zoom - 0.2))}>[ - ]</button>
		<span class="mut">{Math.round(zoom * 100)}%</span>
		<button class="hb" on:click={() => (zoom = Math.min(2.2, zoom + 0.2))}>[ + ]</button>
	</div>
	<div class="sc">
		{#each books as book, i}<button class:on={i === idx} class:pub={book.published} on:click={() => { idx = i; inspect = false; }}>{pad(i + 1)}</button>{/each}
	</div>

	{#if reader}
		<div class="rd">
			<div class="rhud">
				<b>{active.code} // {active.title}</b>
				<span class="mut">PAGE {pad(page * 2 + 1)}/{pad(readerPages)}</span>
				<button class="hb" on:click={() => (page = Math.max(0, page - 1))}>←</button>
				<button class="hb" on:click={() => (page = Math.min(readerPages / 2 - 1, page + 1))}>→</button>
				<button class="hb">[ SCAN ]</button>
				<button class="hb" on:click={() => (reader = false)}>[ ESC ]</button>
			</div>
			<div class="stage">
				<div class="fit">
					<div class="book open">
						<div class="bcv"></div>
						<div class="sh right-sheet" class:left={page > 0}>
							<div class="pg r">
								<header><span>ARCHIVE RECORD</span><span>P.{pad(page * 2 + 1)}</span></header>
								{#if page === 0}
									<div class="tp"><small>{active.code}</small><h2>{active.title}</h2><p>{active.synopsis}</p></div>
								{:else}
									<h4>{active.chapters[Math.floor(page / 2)]?.title || 'CHAPTER'}</h4>
									<div class="tx">{active.chapters[Math.floor(page / 2)]?.text || ''}</div>
								{/if}
							</div>
							<div class="pg l">
								<header><span>ARCHIVE RECORD</span><span>P.{pad(page * 2 + 2)}</span></header>
								<h4>{active.chapters[Math.min(active.chapters.length - 1, page)]?.title || 'CONTINUED'}</h4>
								<div class="tx">{active.chapters[Math.min(active.chapters.length - 1, page)]?.text || ''}</div>
							</div>
						</div>
						<div class="cov"><div class="cf"><div class="cv pb" style={`--a:${active.theme.accent}`}><span>{active.code}</span><h3>{active.title}</h3></div></div></div>
					</div>
				</div>
			</div>
		</div>
	{/if}

	{#if passage === 'author'}
		<div class="mod" on:click={() => (passage = '')}>
			<div class="box" on:click|stopPropagation>
				<div class="logo">AUTHOR // ACCESS</div>
				<label class="lb">PASSPHRASE</label>
				<input class="in" type="password" bind:value={authPass} on:keydown={(e) => e.key === 'Enter' && authenticate()} />
				{#if authError}<p class="mut denied">[ ACCESS DENIED ]</p>{/if}
				<div class="flex gap-2 mt-4">
					<button class="hb" on:click={authenticate}>[ AUTHENTICATE ]</button>
					<button class="hb" on:click={() => (passage = '')}>[ CANCEL ]</button>
				</div>
			</div>
		</div>
	{/if}
</div>
