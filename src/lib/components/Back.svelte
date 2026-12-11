<script lang="ts">
	import { pad, type Book } from '../types';

	let { book }: { book: Book } = $props();
	const wordCount = $derived(
		book.chapters.reduce((sum, chapter) => {
			const text = chapter.text.trim();
			return sum + (text ? text.split(/\s+/).length : 0);
		}, 0)
	);
</script>

<div class="bkc">
	<i class="rm tl"></i><i class="rm tr"></i><i class="rm bl"></i><i class="rm br"></i>
	<span>{book.code} // BACK PLATE</span>
	<p>
		{book.published
			? (book.synopsis || '').slice(0, 150)
			: '[ ARCHIVE UNWRITTEN // AWAITING ENTRY ]'}
	</p>
	<span>SLOT_{pad(book.slot)}</span>
	<span>
		{book.published
			? `${book.chapters.length} CH // ${book.frames.length} FRM // ${wordCount} W`
			: '0 CH // 0 FRM'}
	</span>
	<span>{book.published ? book.theme.vibe.toUpperCase() : 'MONO'}</span>
	<i class="bc3"></i>
	<em class="stamp">{book.published ? book.status || 'ONGOING' : 'UNSEALED'}</em>
</div>
