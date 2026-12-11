<script lang="ts">
	import type { Book } from '../types';
	import Back from './Back.svelte';
	import Cover from './Cover.svelte';

	type Props = {
		book: Book;
		offset: number;
		focus: boolean;
		inspect: boolean;
		flipCover: boolean;
		zoom: number;
		orb: { x: number; y: number };
		ready: boolean;
		settled: boolean;
		held: boolean;
		onselect: () => void;
	};
	let {
		book,
		offset,
		focus,
		inspect,
		flipCover,
		zoom,
		orb,
		ready,
		settled,
		held,
		onselect
	}: Props = $props();
	let tilt = $state({ x: 0, y: 0 });
	const inspecting = $derived(inspect && focus);
	const mobile = $derived(typeof window !== 'undefined' && window.innerWidth < 700);
	const coverKind = $derived(book.published ? 'pb' : book.slot % 2 === 0 ? 'wh' : 'ob');
	const transform = $derived(
		!ready
			? `translate3d(${offset * 300}px,150px,-620px) rotateY(${-offset * 50}deg)`
			: `translate3d(${offset * 215 + (inspecting && !mobile ? -120 : 0)}px,0,${-Math.abs(offset) * 150 + (inspecting ? 140 : 0)}px) rotateY(${-offset * 34}deg) scale(${inspecting ? 1.35 : 1})`
	);

	function trackPointer(event: PointerEvent) {
		if (!focus) return;
		const bounds = (event.currentTarget as HTMLElement).getBoundingClientRect();
		tilt = {
			x: (event.clientX - bounds.left) / bounds.width - 0.5,
			y: (event.clientY - bounds.top) / bounds.height - 0.5
		};
	}

	function keySelect(event: KeyboardEvent) {
		if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			onselect();
		}
	}
</script>

<div
	class="sb"
	role="button"
	tabindex={focus ? 0 : -1}
	aria-label={`${book.published ? book.title : `Unsealed volume ${book.slot}`}, slot ${book.slot}`}
	class:f={focus}
	style={`transform:${transform};transition:${settled ? 'transform .8s cubic-bezier(.16,1,.3,1),opacity .6s' : 'transform 1.1s cubic-bezier(.16,1,.3,1),opacity .7s'};transition-delay:${settled ? 0 : Math.round(Math.abs(offset) * 110)}ms;opacity:${!ready || Math.abs(offset) > 3.4 ? 0 : inspect && !focus ? 0.3 : 1};pointer-events:${Math.abs(offset) > 3.4 ? 'none' : 'auto'}`}
	onclick={onselect}
	onkeydown={keySelect}
>
	<div
		class="bk"
		class:float={focus && settled}
		class:held
		class:fl={inspecting && flipCover}
		role="presentation"
		style={`--a:${book.theme.accent};transform:${focus ? `scale(${zoom}) rotateX(${orb.x - tilt.y * 18}deg) rotateY(${orb.y + tilt.x * 22 + (inspecting && flipCover ? 180 : 0)}deg)` : 'none'}`}
		onpointermove={trackPointer}
		onpointerleave={() => (tilt = { x: 0, y: 0 })}
	>
		<div class={`sp ${coverKind}`}>
			<span class="sbc">{book.code} // CLASS.{String(book.slot).padStart(2, '0')}</span><i
				class="bc2"
			></i>
		</div>
		<div class="pe"></div>
		<div class="tb t"></div>
		<div class="tb b"></div>
		<div class="bf"><Back {book} /></div>
		<div class="rib"></div>
		<div class="fc">
			<Cover {book} />
			<i class="cr"></i>
			{#if focus}
				<div
					class="sheen"
					style={`background:radial-gradient(circle at ${50 + tilt.x * 100}% ${50 + tilt.y * 100}%,rgba(255,255,255,.35),transparent 55%)`}
				></div>
			{/if}
		</div>
	</div>
</div>
