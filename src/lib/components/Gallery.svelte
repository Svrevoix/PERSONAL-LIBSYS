<script lang="ts">
	import { onMount } from 'svelte';
	import { audio } from '../audio';
	import type { Book } from '../types';
	import ShelfBook from './ShelfBook.svelte';

	type Props = {
		books: Book[];
		index: number;
		inspect: boolean;
		flipCover: boolean;
		zoom: number;
		ready: boolean;
		onindex: (index: number) => void;
		oninspect: (book: Book) => void;
		onuninspect: () => void;
		onzoom: (zoom: number) => void;
		onmove: (delta: number) => void;
	};
	let {
		books,
		index,
		inspect,
		flipCover,
		zoom,
		ready,
		onindex,
		oninspect,
		onuninspect,
		onzoom,
		onmove
	}: Props = $props();
	let held = $state(false);
	let settled = $state(false);
	let orbit = $state({ x: 0, y: 0 });
	let dragPosition = $state<number | null>(null);
	let rigRotation = $state(0);
	let moved = 0;
	let dragStart = { x: 0, y: 0, index: 0, orbit: { x: 0, y: 0 }, onBook: false };
	let lastWheel = 0;

	onMount(() => {
		const timer = setTimeout(() => (settled = true), 1600);
		return () => clearTimeout(timer);
	});

	$effect(() => {
		index;
		orbit = { x: 0, y: 0 };
	});

	function pointerDown(event: PointerEvent) {
		if (event.button !== 0) return;
		const target = event.target as HTMLElement;
		dragStart = {
			x: event.clientX,
			y: event.clientY,
			index,
			orbit: { ...orbit },
			onBook: Boolean(target.closest('.sb.f'))
		};
		moved = 0;
		held = true;
		(event.target as HTMLElement).setPointerCapture(event.pointerId);
	}

	function pointerMove(event: PointerEvent) {
		if (!held) return;
		const dx = event.clientX - dragStart.x;
		const dy = event.clientY - dragStart.y;
		moved = Math.max(moved, Math.abs(dx), Math.abs(dy));
		if (dragStart.onBook) {
			if (moved > 6) {
				orbit = {
					y: dragStart.orbit.y + dx * 0.6,
					x: Math.max(-60, Math.min(60, dragStart.orbit.x - dy * 0.4))
				};
			}
			return;
		}
		if (moved > 6) {
			dragPosition = Math.max(0, Math.min(books.length - 1, dragStart.index - dx / 200));
			rigRotation = Math.max(-14, Math.min(14, -dy / 12));
		}
	}

	function pointerUp(event: PointerEvent) {
		if (!held) return;
		held = false;
		if (dragPosition !== null) {
			const next = Math.round(dragPosition);
			if (next !== index) audio.play('tick');
			onindex(next);
		}
		dragPosition = null;
		rigRotation = 0;
		if (inspect && moved <= 6 && !(event.target as HTMLElement).closest('.sb')) onuninspect();
	}

	function wheel(event: WheelEvent) {
		if (event.ctrlKey) event.preventDefault();
		if (event.shiftKey || event.ctrlKey) {
			onzoom(Math.max(0.7, Math.min(2.2, zoom - (event.deltaY || event.deltaX) * 0.003)));
			return;
		}
		if (Date.now() - lastWheel < 220 || Math.abs(event.deltaY) + Math.abs(event.deltaX) < 8) return;
		lastWheel = Date.now();
		onmove((event.deltaY || event.deltaX) > 0 ? 1 : -1);
	}

	function selectBook(book: Book, i: number) {
		if (moved > 6) return;
		if (i === index) oninspect(book);
		else {
			audio.play('tick');
			onindex(i);
		}
	}

	function keyboard(event: KeyboardEvent) {
		if (event.key === 'ArrowRight') {
			event.preventDefault();
			onmove(1);
		} else if (event.key === 'ArrowLeft') {
			event.preventDefault();
			onmove(-1);
		} else if (event.key === '+' || event.key === '=') {
			onzoom(Math.min(2.2, zoom + 0.2));
		} else if (event.key === '-') {
			onzoom(Math.max(0.7, zoom - 0.2));
		}
	}
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
	class="gal"
	role="region"
	aria-label="Interactive 3D bookshelf"
	tabindex="-1"
	onkeydown={keyboard}
	onpointerdown={pointerDown}
	onpointermove={pointerMove}
	onpointerup={pointerUp}
	onpointercancel={pointerUp}
	onwheel={wheel}
>
	<div
		class="rig"
		style={`transform:rotateX(${rigRotation}deg);transition:${dragPosition !== null ? 'none' : ''}`}
	>
		{#each books as book, i (book.id)}
			<ShelfBook
				{book}
				offset={i - (dragPosition ?? index)}
				focus={i === index && dragPosition === null}
				{inspect}
				{flipCover}
				{zoom}
				orb={orbit}
				{ready}
				{settled}
				{held}
				onselect={() => selectBook(book, i)}
			/>
		{/each}
	</div>
</div>
