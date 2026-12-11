<script lang="ts">
	import { audio } from '../audio';
	import { pad, type Book, type CastEntry, type Page } from '../types';

	type Entity = Pick<CastEntry, 'type' | 'name' | 'role' | 'notes' | 'connections' | 'image'>;
	type EntityPopover = { e: Entity; x: number; y: number };
	type Segment =
		| { kind: 'text'; value: string }
		| { kind: 'mark'; value: string }
		| { kind: 'scene'; value: string }
		| { kind: 'entity'; value: string; entity: Entity }
		| { kind: 'redacted'; value: string; id: string; revealed: boolean };
	type Props = {
		page: Page | undefined;
		number: number;
		book: Book;
		side: 'r' | 'l';
		revealed: Record<string, boolean>;
		onReveal: (id: string) => void;
		sweep: number;
		highlight: string | null;
		onEntity: (popover: EntityPopover) => void;
		onJump: (pageIndex: number) => void;
		onTurn: () => void;
	};

	let { page, number, book, side, revealed, onReveal, sweep, highlight, onEntity, onJump, onTurn }: Props =
		$props();

	const entities = $derived(
		[
			...(book.cast || []),
			...(book.dossier || []).map((entry) => ({
				type: 'FILE',
				name: entry.name,
				role: '',
				notes: entry.note,
				connections: '',
				image: ''
			}))
		].filter((entry) => entry.name && entry.name.trim().length > 1)
	);

	const entityPattern = $derived.by(() => {
		const names = entities
			.map((entry) => entry.name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
			.sort((a, b) => b.length - a.length);
		return names.length ? new RegExp(`(?<![\\w])(${names.join('|')})(?![\\w])`, 'gi') : null;
	});

	function inlineSegments(text: string): Segment[] {
		if (highlight) {
			const pattern = new RegExp(`(${highlight})`, 'i');
			return text
				.split(pattern)
				.map((part, index) =>
					index % 2 ? { kind: 'mark', value: part } : { kind: 'text', value: part }
				);
		}
		if (!entityPattern) return [{ kind: 'text', value: text }];
		const pattern = new RegExp(entityPattern.source, entityPattern.flags);
		const pieces = text.split(pattern);
		return pieces.map((part, index) => {
			if (index % 2 !== 1) return { kind: 'text', value: part };
			const entity = entities.find(
				(entry) => entry.name.trim().toLowerCase() === part.toLowerCase()
			);
			return entity ? { kind: 'entity', value: part, entity } : { kind: 'text', value: part };
		});
	}

	function plainSegments(value: string): Segment[] {
		const text = value.replace(/\u0001/g, ' ');
		return text.split(/(^§[^\r\n]+$)/gm).flatMap((piece) =>
			/^§\s+/.test(piece)
				? [{ kind: 'scene', value: piece.replace(/^§\s+/, '').trim() } satisfies Segment]
				: inlineSegments(piece)
		);
	}

	function segments(value: string): Segment[] {
		const result: Segment[] = [];
		const tokens = value.split(/(\[REDACTED:[^\]]*\])/);
		let redactionIndex = 0;
		tokens.forEach((token) => {
			const match = token.match(/^\[REDACTED:\s*([^\]]*)\]$/);
			if (!match) {
				result.push(...plainSegments(token));
				return;
			}
			const id = `${page?.k === 'ch' ? page.ci : 0}-${page?.k === 'ch' ? page.r + redactionIndex : redactionIndex}`;
			redactionIndex++;
			result.push({
				kind: 'redacted',
				value: match[1].replace(/\u0001/g, ' '),
				id,
				revealed: Boolean(revealed[id])
			});
		});
		return result;
	}

	function reveal(event: Event, id: string) {
		event.stopPropagation();
		audio.play('click');
		onReveal(id);
	}

	function showEntity(event: MouseEvent, entity: Entity) {
		event.stopPropagation();
		audio.play('tick');
		onEntity({ e: entity, x: event.clientX, y: event.clientY });
	}

	function keyReveal(event: KeyboardEvent, id: string) {
		if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			reveal(event, id);
		}
	}

	const coordinate = $derived.by(() => {
		const seed = [...book.id].reduce((sum, char) => sum + char.charCodeAt(0), 0) + number * 37;
		return `${(20 + (seed % 40)).toFixed(2)}°N ${(100 + ((seed * 3) % 60)).toFixed(2)}°E`;
	});
</script>

<div class={`pg ${side}`}>
	{#if page && page.k !== 'blank'}
		<header><span>{coordinate}</span><span>P.{pad(number + 1)}</span></header>
	{/if}
	{#if page?.k === 'title'}
		<div class="tp">
			<small>{book.code}</small>
			<h2>{book.title}</h2>
			{#if book.subtitle}<p class="subtitle">{book.subtitle}</p>{/if}
			<p>{book.synopsis}</p>
			<footer class="tpf">
				<span>
					{book.status || 'ONGOING'} // {book.chapters.length} CH // {book.frames.length} FRM
				</span>
				{#if book.author}<span class="byline">BY {book.author}</span>{/if}
				{#if book.tags.length}<div class="tags">
						{#each book.tags as tag (tag)}<span class="chip">{tag}</span>{/each}
					</div>{/if}
				<button
					class="hb"
					onclick={(event) => {
						event.stopPropagation();
						onTurn();
					}}
				>
					[ TURN PAGE → ]
				</button>
			</footer>
		</div>
	{:else if page?.k === 'ack'}
		<div class="ack">
			<h4>ACKNOWLEDGEMENT / DEDICATION</h4>
			<p>{page.text}</p>
		</div>
	{:else if page?.k === 'toc'}
		<div class="toc-page">
			<h4>TABLE OF CONTENTS</h4>
			<nav class="toc-list" aria-label="Table of contents">
				{#each page.entries as entry, index (`${entry.kind}-${entry.title}-${entry.page}-${index}`)}
					<button
						class={`toc-entry ${entry.kind}`}
						aria-label={`Go to ${entry.kind}: ${entry.title}, page ${entry.page + 1}`}
						onclick={() => onJump(entry.page)}
					>
						<span>{entry.title}</span><span>P.{pad(entry.page + 1)}</span>
					</button>
				{/each}
			</nav>
		</div>
	{:else if page?.k === 'ch'}
		{#if page.first && page.part}<h3 class="part-h">{page.part}</h3>{/if}
		{#if page.first}<h4>{page.title || `CHAPTER ${pad(page.ci + 1)}`}</h4>{/if}
		<div class="tx">
			{#each segments(page.text) as segment, index (index)}
				{#if segment.kind === 'redacted'}
					{#if segment.revealed}
						<span class="rvl">{segment.value}</span>
					{:else}
						<span
							class="bar"
							role="button"
							tabindex="0"
							aria-label="Redacted text, select to reveal"
							onclick={(event) => reveal(event, segment.id)}
							onkeydown={(event) => keyReveal(event, segment.id)}
						>
							{segment.value}
						</span>
					{/if}
				{:else if segment.kind === 'mark'}
					<mark>{segment.value}</mark>
				{:else if segment.kind === 'scene'}
					<h5 class="scene">§ {segment.value}</h5>
				{:else if segment.kind === 'entity'}
					<button class="lk" onclick={(event) => showEntity(event, segment.entity)}>
						{segment.value}
					</button>
				{:else}
					{segment.value}
				{/if}
			{/each}
		</div>
	{:else if page?.k === 'end'}
		<div class="tp"><small>[ END OF VOLUME ]</small></div>
	{/if}
	{#if sweep > 0}{#key sweep}<i class="swp"></i>{/key}{/if}
</div>
