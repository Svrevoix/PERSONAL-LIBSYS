<script lang="ts">
	import { pad, type Book } from '../types';

	let { book }: { book: Book } = $props();
</script>

{#if !book.published}
	<div class={`cv ev ${book.slot % 2 === 0 ? 'wh' : 'ob'}`}>
		<i class="rm tl"></i><i class="rm tr"></i><i class="rm bl"></i><i class="rm br"></i><i
			class="tg"
		></i>
		<span>{book.code} // UNSEALED</span><span class="t2">SLOT_{pad(book.slot)} // EMPTY</span>
	</div>
{:else}
	<div
		class="cv pb"
		style={`--a:${book.theme.accent};${book.cover ? `background-image:linear-gradient(transparent 50%,rgba(0,0,0,.85)),url("${book.cover.replace(/"/g, '%22')}")` : ''}`}
	>
		<i class="rm tl"></i><i class="rm tr"></i><span>{book.code}</span>
		<h3>{book.title}</h3>
	</div>
{/if}
