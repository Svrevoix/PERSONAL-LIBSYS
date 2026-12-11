<script lang="ts">
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';
	import { audio } from '../audio';
	import {
		bmPage,
		getFontSize,
		installFontVersionListener,
		pageOf,
		paginate,
		prep,
		readBm,
		PAGE_HEIGHT,
		PAGE_WIDTH
	} from '../paginate';
	import { pad, type Book, type Frame, type Page } from '../types';
	import Cover from './Cover.svelte';
	import Inner from './Inner.svelte';
	import Pg from './Pg.svelte';

	type Props = { book: Book; jump: number; onClose: () => void };
	type Bookmark = { ci: number; at: number; page?: number } | null;
	type Hit = { ci: number; page: number; pre: string; word: string; post: string };
	type LightboxFrame = Frame & { i: number; dir?: number };
	type EntityPopover = {
		e: {
			type: string;
			name: string;
			role: string;
			notes: string;
			connections: string;
			image: string;
		};
		x: number;
		y: number;
	};

	let { book, jump, onClose }: Props = $props();
	let fontSize = $state(getFontSize());
	let fontVersion = $state(0);
	let pages = $derived.by(() => {
		fontVersion;
		return paginate(book, fontSize);
	});
	let sheets = $derived(pages.length / 2);
	let bookmark = $state<Bookmark>(null);
	let frameOpen = $state(false);
	let sheet = $state(0);
	let focusPage = $state<number | null>(null);
	let reel = $state(false);
	let lightbox = $state<LightboxFrame | null>(null);
	let scale = $state(1);
	let stage = $state<'pro' | 'read'>('read');
	let erupt = $state(false);
	let revealed = $state<Record<string, boolean>>({});
	let peelRight = $state(false);
	let peelLeft = $state(false);
	let ambient = $state(true);
	let parallax = $state({ x: 0, y: 0 });
	let drift = $state(false);
	let entityPopover = $state<EntityPopover | null>(null);
	let scan = $state(false);
	let query = $state('');
	let progressPreview = $state<number | null>(null);
	let highlight = $state<{ re: string; sheet: number } | null>(null);
	let turn = $state<{ lo: number; hi: number; n: number } | null>(null);
	let scanInput = $state<HTMLInputElement>();
	let previousPages: Page[] | null = null;
	let previousSheet = 0;
	let skipSweep = false;
	let sweepNumber = 0;
	let dragStartX: number | null = null;
	let resizeTimer: ReturnType<typeof setTimeout>;
	let jumpTimer: ReturnType<typeof setTimeout>;
	let viewport = $state({ width: 0, height: 0 });

	const wordCount = (text: string) => (text.trim() ? text.trim().split(/\s+/).length : 0);
	const totalWords = $derived(
		book.chapters.reduce((sum, chapter) => sum + wordCount(chapter.text || ''), 0)
	);
	const visiblePage = $derived.by(() => {
		if (focusPage !== null && Math.ceil(focusPage / 2) === sheet) {
			const focused = pages[focusPage];
			if (focused?.k === 'ch') return focused;
		}
		return [pages[sheet * 2 - 1], pages[sheet * 2]].find(
			(page): page is Extract<Page, { k: 'ch' }> => page?.k === 'ch'
		);
	});
	const chapterIndex = $derived(visiblePage?.ci ?? -1);
	const pattern = $derived(
		query.trim().length > 1
			? query
					.trim()
					.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
					.replace(/\s+/g, '\\s+')
			: ''
	);
	const found = $derived.by((): Hit[] => {
		if (!scan || !pattern) return [];
		const results: Hit[] = [];
		book.chapters.forEach((chapter, ci) => {
			const masked = prep(chapter.text || '').replace(/\[REDACTED:[^\]]*\]/g, (match) =>
				'█'.repeat(match.length)
			);
			const matcher = new RegExp(pattern, 'gi');
			let match: RegExpExecArray | null;
			const clean = (value: string) => value.replace(/█+/g, '▮▮▮').replace(/\s+/g, ' ');
			while ((match = matcher.exec(masked)) && results.length < 200) {
				const page = pageOf(pages, { ci, at: match.index });
				results.push({
					ci,
					page,
					pre: clean(masked.slice(Math.max(0, match.index - 36), match.index)),
					word: clean(match[0]),
					post: clean(
						masked.slice(match.index + match[0].length, match.index + match[0].length + 48)
					)
				});
			}
		});
		return results;
	});
	const prologueFrames = $derived(viewport);

	onMount(() => {
		stage = book.frames.length && !jump ? 'pro' : 'read';
		bookmark = readBm(book.id);
		fontSize = getFontSize();
		const removeFontListener = installFontVersionListener();
		const removeFontRefresh = () => {
			if (document.fonts) document.fonts.removeEventListener('loadingdone', refreshFontVersion);
		};
		function refreshFontVersion() {
			fontVersion++;
		}
		if (document.fonts) document.fonts.addEventListener('loadingdone', refreshFontVersion);
		function resize() {
			viewport = { width: window.innerWidth, height: window.innerHeight };
			scale = Math.max(
				0.3,
				Math.min(
					1.1,
					(window.innerWidth - 16) / (PAGE_WIDTH * 2),
					(window.innerHeight - 278) / PAGE_HEIGHT
				)
			);
		}
		resize();
		window.addEventListener('resize', resize);

		const openTimer = setTimeout(() => {
			frameOpen = true;
			audio.play('thud');
			if (stage === 'pro') {
				resizeTimer = setTimeout(() => {
					erupt = true;
					audio.play('shimmer');
				}, 1100);
			}
			if (jump > 0) {
				jumpTimer = setTimeout(() => {
					const nextSheet = Math.min(pages.length / 2, Math.ceil(jump / 2));
					focusPage = jump;
					sheet = nextSheet;
					remember(nextSheet);
					audio.play('rustle');
				}, 1000);
			}
		}, 250);
		const keydown = (event: KeyboardEvent) => {
			if (/INPUT|TEXTAREA/.test((event.target as HTMLElement)?.tagName || '')) return;
			if (event.key === 'ArrowRight') lightbox ? moveLightbox(1) : flip(1);
			else if (event.key === 'ArrowLeft') lightbox ? moveLightbox(-1) : flip(-1);
			else if (event.key === 'f' || event.key === 'F') toggleReel();
			else if (event.key === 'Enter') enterChapters();
			else if (event.key === 'Escape') {
				if (lightbox) lightbox = null;
				else if (entityPopover) entityPopover = null;
				else if (scan) closeScan();
				else onClose();
			}
		};
		const pointerup = (event: PointerEvent) => stagePointerUp(event);
		window.addEventListener('keydown', keydown);
		window.addEventListener('pointerup', pointerup);
		return () => {
			clearTimeout(openTimer);
			clearTimeout(resizeTimer);
			clearTimeout(jumpTimer);
			window.removeEventListener('resize', resize);
			window.removeEventListener('keydown', keydown);
			window.removeEventListener('pointerup', pointerup);
			removeFontListener();
			removeFontRefresh();
			audio.stop();
			void goto(`${location.pathname}${location.search}`, {
				replace: true,
				shallow: true,
				reset: false
			}).catch((error: unknown) => {
				console.error('Unable to clear the reader URL.', error);
			});
		};
	});

	$effect(() => {
		if (scan) scanInput?.focus();
	});

	$effect(() => {
		drift = false;
		if (!erupt) return;
		const timer = setTimeout(() => (drift = true), 1700);
		return () => clearTimeout(timer);
	});

	$effect(() => {
		if (ambient) audio.ambience(book.theme.vibe);
		else audio.stop();
		return () => audio.stop();
	});

	$effect(() => {
		const currentChapter = chapterIndex;
		if (typeof window === 'undefined') return;
		void goto(`#vol-${book.slot}${currentChapter >= 0 ? `-ch-${currentChapter}` : ''}`, {
			replace: true,
			shallow: true,
			reset: false
		}).catch((error: unknown) => {
			console.error('Unable to synchronize the reader URL.', error);
		});
	});

	$effect(() => {
		const currentPages = pages;
		const oldPages = previousPages;
		if (!oldPages) {
			previousPages = currentPages;
			return;
		}
		if (oldPages === currentPages) return;
		previousPages = currentPages;
		skipSweep = true;
		focusPage = null;
		if (sheet === 0) return;
		sheet =
			sheet >= oldPages.length / 2 || !bookmark
				? sheets
				: Math.ceil(bmPage(currentPages, bookmark) / 2);
	});

	$effect(() => {
		const currentSheet = sheet;
		const previous = previousSheet;
		previousSheet = currentSheet;
		if (skipSweep) {
			skipSweep = false;
			turn = null;
			return;
		}
		if (previous === currentSheet) return;
		const nextTurn = {
			lo: Math.min(previous, currentSheet),
			hi: Math.max(previous, currentSheet),
			n: ++sweepNumber
		};
		turn = nextTurn;
		const timer = setTimeout(() => {
			if (turn?.n === nextTurn.n) turn = null;
		}, 1000);
		return () => clearTimeout(timer);
	});

	function remember(next: number) {
		try {
			if (next === 0) {
				bookmark = null;
				localStorage.removeItem(`rii.bm.${book.id}`);
				return;
			}
			const focused = focusPage !== null && Math.ceil(focusPage / 2) === next
				? pages[focusPage]
				: undefined;
			const chapterPage =
				focused?.k === 'ch'
					? focused
					: [pages[2 * next - 1], pages[2 * next]].find(
							(page): page is Extract<Page, { k: 'ch' }> => page?.k === 'ch'
						);
			if (chapterPage) {
				bookmark = { ci: chapterPage.ci, at: chapterPage.at };
				localStorage.setItem(`rii.bm.${book.id}`, JSON.stringify(bookmark));
			}
		} catch {
			// Bookmarks are optional when storage is disabled.
		}
	}

	function flip(delta: number) {
		if (stage === 'pro') {
			if (delta > 0) enterChapters();
			return;
		}
		const next = Math.max(0, Math.min(sheets, sheet + delta));
		if (next !== sheet) {
			focusPage = null;
			sheet = next;
			audio.play('rustle');
			remember(next);
		}
	}

	function enterChapters() {
		if (stage !== 'pro') return;
		erupt = false;
		stage = 'read';
		reel = true;
		audio.play('rustle');
	}

	function toggleReel() {
		if (!reel) audio.play('whirr');
		reel = !reel;
	}

	function moveLightbox(delta: number) {
		if (!lightbox || !book.frames.length) return;
		const index = (lightbox.i + delta + book.frames.length) % book.frames.length;
		lightbox = { ...book.frames[index], i: index, dir: delta };
	}

	function jumpToChapter(index: number) {
		if (stage !== 'read') return;
		const pageIndex = pages.findIndex((page) => page.k === 'ch' && page.ci === index);
		if (pageIndex >= 0) jumpToPage(pageIndex);
	}

	function jumpToPage(pageIndex: number) {
		const next = Math.min(sheets, Math.max(0, Math.ceil(pageIndex / 2)));
		focusPage = pageIndex;
		sheet = next;
		remember(next);
		audio.play('rustle');
	}

	function goToHit(hit: Hit) {
		if (stage === 'pro') {
			erupt = false;
			stage = 'read';
		}
		frameOpen = true;
		const next = Math.min(sheets, Math.ceil(hit.page / 2));
		jumpToPage(hit.page);
		highlight = { re: pattern, sheet: next };
		if (window.innerWidth < 900) scan = false;
	}

	function progressSheet(event: MouseEvent | PointerEvent) {
		const target = event.currentTarget;
		if (!(target instanceof HTMLElement)) return 0;
		const bounds = target.getBoundingClientRect();
		if (!bounds.width || !sheets) return 0;
		return Math.min(
			sheets,
			Math.max(0, Math.round(((event.clientX - bounds.left) / bounds.width) * sheets))
		);
	}

	function progressLabel(target: number) {
		const spread = [pages[target * 2], pages[target * 2 - 1]];
		const page = spread.find((entry) => entry?.k === 'ch') || spread[0];
		if (!page) return 'END OF VOLUME';
		if (page.k === 'title') return 'TITLE PAGE';
		if (page.k === 'ack') return 'ACKNOWLEDGEMENT';
		if (page.k === 'toc') return 'TABLE OF CONTENTS';
		if (page.k === 'ch')
			return `${page.part ? `${page.part} // ` : ''}CH.${pad(page.ci + 1)} // ${page.title || 'UNTITLED'}`;
		if (page.k === 'end' || target === sheets) return 'END OF VOLUME';
		return 'BLANK PAGE';
	}

	function seekProgress(target: number) {
		progressPreview = null;
		focusPage = null;
		if (stage === 'pro') {
			erupt = false;
			stage = 'read';
		}
		frameOpen = true;
		sheet = Math.min(sheets, Math.max(0, target));
		remember(sheet);
		audio.play('rustle');
	}

	function changeFontSize(next: number) {
		highlight = null;
		focusPage = null;
		skipSweep = true;
		fontSize = next;
		try {
			localStorage.setItem('rii.fs', String(next));
		} catch {
			// Font preference is optional when storage is disabled.
		}
	}

	function closeScan() {
		scan = false;
		highlight = null;
	}

	function stagePointerDown(event: PointerEvent) {
		const target = event.target as HTMLElement;
		if (target.closest('.film') || target.closest('.ff')) return;
		dragStartX = event.clientX;
	}

	function stagePointerUp(event: PointerEvent) {
		if (dragStartX === null) return;
		const delta = event.clientX - dragStartX;
		dragStartX = null;
		if (delta < -60) flip(1);
		else if (delta > 60) flip(-1);
	}

	function moveParallax(event: PointerEvent) {
		if (stage === 'pro') {
			parallax = {
				x: event.clientX / Math.max(1, prologueFrames.width) - 0.5,
				y: event.clientY / Math.max(1, prologueFrames.height) - 0.5
			};
		}
	}

	function revealText(id: string) {
		revealed = { ...revealed, [id]: true };
	}

	function frameLayers(foreground: boolean) {
		return book.frames.map((frame, index) => {
			if ((index % 2 === 0) !== foreground) return null;
			const count = book.frames.length;
			const side = index % 2;
			const position = (index - side) / 2;
			const total = Math.ceil((count - side) / 2);
			const angle = total > 1 ? (position / (total - 1) - 0.5) * 2 : 0;
			const width = prologueFrames.width / 2 - 100;
			const x = Math.max(
				-width,
				Math.min(
					width,
					(side ? -1 : 1) *
						(PAGE_WIDTH * scale +
							105 +
							Math.cos(angle) * 40 +
							(total > 3 && position % 2 ? 185 : 0))
				)
			);
			const y = Math.sin(angle) * PAGE_HEIGHT * scale * 0.42;
			const z = (position % 2) * 30;
			const isOpen = stage === 'pro' && erupt;
			const transform = isOpen
				? `translate3d(${x - parallax.x * (24 + z)}px,${y - parallax.y * (16 + z * 0.7)}px,${z}px) rotateY(${-x / 40}deg) rotateZ(${((index % 3) - 1) * 5}deg)`
				: stage === 'read'
					? `translate3d(0,${prologueFrames.height * 0.38}px,0) scale(.12)`
					: 'translate3d(0,0,-40px) scale(.1)';
			return {
				frame,
				index,
				transform,
				opacity: isOpen ? 1 : 0,
				delay: isOpen && !drift ? `${index * 70}ms` : '0ms',
				z
			};
		});
	}

	const totalPages = $derived(pages.length);
</script>

<div class="rd" style={`--fs:${fontSize}px`}>
	<div class="rhud">
		<b>{book.code} // {book.title}</b>
		<span class="mut">PAGE {pad(Math.min(totalPages, sheet * 2 + 1))}/{pad(totalPages)}</span>
		<button class="hb" onclick={() => fontSize > 13 && changeFontSize(fontSize - 2)}>A-</button>
		<span class="mut">{fontSize}PX</span>
		<button class="hb" onclick={() => fontSize < 17 && changeFontSize(fontSize + 2)}>A+</button>
		<button class="hb" onclick={() => flip(-1)}>←</button>
		<button class="hb" onclick={() => flip(1)}>→</button>
		{#if stage === 'pro'}<button class="hb on" onclick={enterChapters}>
				[ ENTER CHAPTERS // READ ]
			</button>{/if}
		<button
			class:on={scan}
			class="hb"
			onclick={() => {
				scan = !scan;
				highlight = null;
			}}
		>
			[ SCAN ]
		</button>
		<button class:on={reel} class="hb" onclick={toggleReel}>[ REEL // VISUALS ]</button>
		<button class="hb" onclick={() => (ambient = !ambient)}>
			[ AMB: {ambient ? 'ON' : 'OFF'} ]{#if ambient && audio.on}<span class="eq" aria-hidden="true">
					<i></i><i></i><i></i><i></i>
				</span>{/if}
		</button>
		<button class="hb" onclick={onClose}>[ ESC ]</button>
	</div>
	<div
		class="prog"
		role="slider"
		tabindex="0"
		aria-label="Reader progress"
		aria-valuemin="0"
		aria-valuemax={sheets}
		aria-valuenow={progressPreview ?? sheet}
		aria-valuetext={progressLabel(progressPreview ?? sheet)}
		onpointermove={(event) => (progressPreview = progressSheet(event))}
		onpointerleave={() => (progressPreview = null)}
		onclick={(event) => seekProgress(progressSheet(event))}
		onkeydown={(event) => {
			const target = progressPreview ?? sheet;
			if (['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) {
				event.preventDefault();
				event.stopPropagation();
				seekProgress(
					event.key === 'Home'
						? 0
						: event.key === 'End'
							? sheets
							: target + (event.key === 'ArrowRight' ? 1 : -1)
				);
			}
		}}
	>
		<span class="prog-fill" style={`width:${Math.min(1, sheet / sheets) * 100}%`}></span>
		{#if progressPreview !== null}
			<span
				class="prog-tip"
				style={`--tip-x:${(progressPreview / Math.max(1, sheets)) * 100}%`}
			>
				P.{pad(Math.min(totalPages, progressPreview * 2 + 1))} // {progressLabel(progressPreview)}
			</span>
		{/if}
	</div>
	{#if scan}
		<div class="scan-p">
			<input
				class="in"
				bind:this={scanInput}
				aria-label="Search this volume"
				placeholder="Search this volume (2+ letters)"
				bind:value={query}
				oninput={() => (highlight = null)}
				onkeydown={(event) => {
					if (event.key === 'Escape') closeScan();
					else if (event.key === 'Enter' && found[0]) goToHit(found[0]);
				}}
			/>
			<span class="mut" aria-live="polite">
				{!pattern
					? 'AWAITING KEYWORD'
					: found.length
						? `${found.length}${found.length >= 200 ? '+' : ''} MATCHES`
						: 'NO MATCH'}
			</span>
			<div class="hits">
				{#each found as hit, index (index)}
					<button class="hit" onclick={() => goToHit(hit)}>
						<small>CH.{pad(hit.ci + 1)} // P.{pad(hit.page + 1)}</small>…{hit.pre}<mark>
							{hit.word}
						</mark>{hit.post}…
					</button>
				{/each}
			</div>
		</div>
	{/if}
	<div
		class="stage"
		role="application"
		aria-label="Interactive book reader"
		onpointerdown={stagePointerDown}
		onpointermove={moveParallax}
	>
		{#each frameLayers(false) as layer, index (index)}
			{#if layer}
				<div
					class="ff"
					role="button"
					tabindex="0"
					aria-label={`Open frame ${layer.index + 1}`}
					style={`transform:${layer.transform};opacity:${layer.opacity};transition-delay:${layer.delay};pointer-events:${stage === 'pro' && erupt ? 'auto' : 'none'}`}
					onclick={() => (lightbox = { ...layer.frame, i: layer.index })}
					onkeydown={(event) => {
						if (event.key === 'Enter' || event.key === ' ')
							lightbox = { ...layer.frame, i: layer.index };
					}}
				>
					<div class="fi" style={`animation-delay:-${layer.index * 0.7}s`}>
						<img src={layer.frame.url} alt="" /><span>
							<em>FRM_{pad(layer.index + 1)}</em>00:00:{pad(layer.index * 4)}
						</span>
					</div>
				</div>
			{/if}
		{/each}
		{#if stage === 'pro' && erupt}
			<div
				class="mut"
				style="position:absolute;bottom:14px;left:0;right:0;text-align:center;z-index:9"
			>
				[ VISUAL PROLOGUE // CLICK A FRAME TO ENLARGE // ENTER TO READ ]
			</div>
		{/if}
		{#if frameOpen && stage === 'read' && sheet < sheets}
			<div
				class:peel={peelRight}
				class="pz"
				role="button"
				tabindex="0"
				aria-label="Turn to the next page"
				style={`left:calc(50% + ${(PAGE_WIDTH - 26) * scale}px);top:calc(50% - 75px - ${(PAGE_HEIGHT / 2) * scale}px);height:${PAGE_HEIGHT * scale}px;width:26px`}
				onmouseenter={() => (peelRight = true)}
				onmouseleave={() => (peelRight = false)}
				onclick={() => {
					peelRight = false;
					flip(1);
				}}
				onkeydown={(event) => {
					if (event.key === 'Enter' || event.key === ' ') flip(1);
				}}
			></div>
		{/if}
		{#if frameOpen && stage === 'read' && sheet > 0}
			<div
				class:peel={peelLeft}
				class="pz prev"
				role="button"
				tabindex="0"
				aria-label="Turn to the previous page"
				style={`left:calc(50% - ${PAGE_WIDTH * scale}px);top:calc(50% - 75px - ${(PAGE_HEIGHT / 2) * scale}px);height:${PAGE_HEIGHT * scale}px;width:26px`}
				onmouseenter={() => (peelLeft = true)}
				onmouseleave={() => (peelLeft = false)}
				onclick={() => {
					peelLeft = false;
					flip(-1);
				}}
				onkeydown={(event) => {
					if (event.key === 'Enter' || event.key === ' ') flip(-1);
				}}
			></div>
		{/if}
		<div
			class="fit"
			style={`width:${PAGE_WIDTH}px;height:${PAGE_HEIGHT}px;transform:scale(${scale});transition:filter .8s;filter:${stage === 'pro' ? 'brightness(.62) drop-shadow(0 0 36px var(--accent))' : 'none'}`}
		>
			<div
				class:pro={stage === 'pro'}
				class="book"
				style={`transform:translateX(${frameOpen ? PAGE_WIDTH / 2 : 0}px)`}
			>
				<div class="bcv"></div>
				{#each Array.from({ length: sheets }) as _, index (index)}
					{@const flipping = frameOpen && sheet > index}
					<div
						class="sh"
						style={`transform:translateZ(${flipping ? index * 0.6 : (sheets - index) * 0.6}px) rotateY(${flipping ? (peelLeft && sheet - 1 === index ? -175 : -180) : peelRight && sheet === index ? -5 : 0}deg);pointer-events:${index === sheet ? 'auto' : 'none'}`}
					>
						<Pg
							page={pages[index * 2]}
							number={index * 2}
							{book}
							side="r"
							{revealed}
							onReveal={revealText}
							onEntity={(value) => (entityPopover = value)}
							onJump={jumpToPage}
							onTurn={() => flip(1)}
							sweep={turn && index >= turn.lo && index < turn.hi ? turn.n : 0}
							highlight={highlight?.sheet === sheet ? highlight.re : null}
						/>
						<Pg
							page={pages[index * 2 + 1]}
							number={index * 2 + 1}
							{book}
							side="l"
							{revealed}
							onReveal={revealText}
							onEntity={(value) => (entityPopover = value)}
							onJump={jumpToPage}
							onTurn={() => flip(1)}
							sweep={turn && index >= turn.lo && index < turn.hi ? turn.n : 0}
							highlight={highlight?.sheet === sheet ? highlight.re : null}
						/>
					</div>
				{/each}
				<div
					class="cov"
					style={`transform:translateZ(${frameOpen ? -2 : sheets * 0.6 + 3}px) rotateY(${frameOpen ? -165 : 0}deg);pointer-events:${sheet === 0 ? 'auto' : 'none'}`}
				>
					<div class="cf"><Cover {book} /></div>
					<div class="cb pg l"><Inner {book} /></div>
				</div>
			</div>
		</div>
		{#each frameLayers(true) as layer, index (index)}
			{#if layer}
				<div
					class="ff"
					role="button"
					tabindex="0"
					aria-label={`Open frame ${layer.index + 1}`}
					style={`transform:${layer.transform};opacity:${layer.opacity};transition-delay:${layer.delay};pointer-events:${stage === 'pro' && erupt ? 'auto' : 'none'}`}
					onclick={() => (lightbox = { ...layer.frame, i: layer.index })}
					onkeydown={(event) => {
						if (event.key === 'Enter' || event.key === ' ')
							lightbox = { ...layer.frame, i: layer.index };
					}}
				>
					<div class="fi" style={`animation-delay:-${layer.index * 0.7}s`}>
						<img src={layer.frame.url} alt="" /><span>
							<em>FRM_{pad(layer.index + 1)}</em>00:00:{pad(layer.index * 4)}
						</span>
					</div>
				</div>
			{/if}
		{/each}
		<div class:on={reel} class="film">
			<div class="fsr">
				{#if book.frames.length}
					{#each book.frames as frame, index (index)}
						<button class="fr" onclick={() => (lightbox = { ...frame, i: index })}>
							<img src={frame.url} alt={frame.caption || 'frame'} />
							<span><em>FRM_{pad(index + 1)}</em><u>00:00:{pad(index * 4)}</u></span>
							<p>{frame.caption}</p>
						</button>
					{/each}
				{:else}
					<p class="nf">[ NO FRAMES ATTACHED // REEL EMPTY ]</p>
				{/if}
			</div>
		</div>
	</div>
	<div class="tele">
		<span class="mut">
			{chapterIndex >= 0
				? `CH.${pad(chapterIndex + 1)} // ${wordCount(book.chapters[chapterIndex]?.text || '')} WORDS`
				: 'FRONT MATTER'} // {book.chapters.length} CH // {totalWords} WORDS TOTAL
		</span>
		{#each book.chapters as chapter, index (index)}
			<button class:on={chapterIndex === index} class="hb" onclick={() => jumpToChapter(index)}>
				CH.{pad(index + 1)}
				{chapter.title || ''}
			</button>
		{/each}
	</div>
	{#if entityPopover}
		<div
			class="lkov"
			role="button"
			tabindex="0"
			aria-label="Dismiss cast details"
			onclick={() => (entityPopover = null)}
			onkeydown={(event) => {
				if (event.key === 'Enter' || event.key === ' ') entityPopover = null;
			}}
		></div>
		<div
			class="lkpop"
			style={`left:${Math.max(8, Math.min(prologueFrames.width - 300, entityPopover.x - 140))}px;top:${Math.max(60, Math.min(prologueFrames.height - 260, entityPopover.y + 12))}px`}
		>
			<span class="chip">{entityPopover.e.type || 'FILE'}</span>
			{#if entityPopover.e.role}<span class="mut"> {entityPopover.e.role}</span>{/if}
			<h5>{entityPopover.e.name}</h5>
			{#if entityPopover.e.image}<img src={entityPopover.e.image} alt="" />{/if}
			<p>{entityPopover.e.notes}</p>
			{#if entityPopover.e.connections}<div class="mut">
					LINKS // {String(entityPopover.e.connections).replace(/^\s*linked to:\s*/i, '')}
				</div>{/if}
		</div>
	{/if}
	{#if lightbox}
		<div
			class="mod"
			role="presentation"
			style="z-index:50"
			onclick={() => (lightbox = null)}
			onkeydown={(event) => {
				if (event.key === 'Escape') lightbox = null;
			}}
		>
			<div class="lbx" style="text-align:center;max-width:92vw">
				{#key lightbox.i}<img
						class={`lbi ${lightbox.dir && lightbox.dir < 0 ? 'pv' : 'nx'}`}
						src={lightbox.url}
						style="max-height:70vh;max-width:92vw;border:1px solid var(--accent)"
						alt=""
					/>{/key}
				<p class="mut" style="margin-top:10px">
					FRM_{pad(lightbox.i + 1)}/{pad(book.frames.length)} // {lightbox.caption}
				</p>
				<div class="mt-2 flex justify-center gap-2">
					<button
						class="hb"
						onclick={(event) => {
							event.stopPropagation();
							moveLightbox(-1);
						}}
					>
						← PREV
					</button>
					<button
						class="hb"
						onclick={(event) => {
							event.stopPropagation();
							moveLightbox(1);
						}}
					>
						NEXT →
					</button>
				</div>
			</div>
		</div>
	{/if}
</div>
