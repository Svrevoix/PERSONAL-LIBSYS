<script lang="ts">
	import { audio } from '../audio';
	import type { Book } from '../types';

	let { book }: { book: Book } = $props();
	let tab = $state<'cast' | 'plot'>('cast');
	let openEntry = $state(-1);

	const castEntries = $derived(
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
		].filter((entry) => (entry.name || '').trim() || (entry.notes || '').trim())
	);
	const outline = $derived(
		(book.outline || []).filter((entry) => (entry.title || '').trim() || (entry.beat || '').trim())
	);

	function links(value: string) {
		return String(value || '')
			.replace(/^\s*linked to:\s*/i, '')
			.split(',')
			.map((item) => item.trim())
			.filter(Boolean);
	}

	function toggleTab(next: 'cast' | 'plot', event: MouseEvent) {
		event.stopPropagation();
		audio.play('tick');
		tab = next;
		openEntry = -1;
	}

	function toggleEntry(index: number, event: MouseEvent) {
		event.stopPropagation();
		audio.play('tick');
		openEntry = openEntry === index ? -1 : index;
	}
</script>

<div class="in2">
	<header><span>INNER COVER // ARCHIVE FILE</span><span>{book.code}</span></header>
	<span>CASE DOSSIER // {book.code} // {book.status || 'ONGOING'}</span>
	<b style="font-size:20px">{book.title}</b>
	<div class="flex gap-2">
		<button class:on={tab === 'cast'} class="tab" onclick={(event) => toggleTab('cast', event)}>
			[ DOSSIER ]
		</button>
		<button class:on={tab === 'plot'} class="tab" onclick={(event) => toggleTab('plot', event)}>
			[ OUTLINE ]
		</button>
	</div>
	<div class="dos">
		{#if tab === 'cast'}
			{#if castEntries.length}
				{#each castEntries as entry, index (index)}
					<button
						class:on={openEntry === index}
						class="tab"
						onclick={(event) => toggleEntry(index, event)}
					>
						<span class="ent">
							{#if entry.image}<img src={entry.image} alt="" />{/if}
							<span>
								<b>{entry.type ? `[${entry.type}] ` : ''}{entry.name || 'UNNAMED'}</b>
								{#if entry.role}<small> // {entry.role}</small>{/if}
								{#if links(entry.connections).length}<span class="cx">
										{#each links(entry.connections) as link, i (i)}<i>↔ {link}</i>{/each}
									</span>{/if}
							</span>
						</span>
						{#if openEntry === index}<p>{entry.notes}</p>{/if}
						<i class="tg2">{openEntry === index ? '[-]' : '[+]'}</i>
					</button>
				{/each}
			{:else}
				<span>[ POCKET EMPTY ]</span>
			{/if}
		{:else if outline.length}
			{#each outline as entry, index (entry.id || index)}
				<button
					class:on={openEntry === index}
					class="tab"
					onclick={(event) => toggleEntry(index, event)}
				>
					<b>{entry.act || 'ACT'} // {entry.title || 'SCENE'}</b>
					{#if openEntry === index}<p><small>{entry.stamp}</small><br />{entry.beat}</p>{/if}
					<i class="tg2">{openEntry === index ? '[-]' : '[+]'}</i>
				</button>
			{/each}
		{:else}
			<span>[ NO OUTLINE FILED ]</span>
		{/if}
	</div>
</div>
