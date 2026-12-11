export type Theme = {
	accent: string;
	tint: string;
	paper: string;
	vibe: 'mono' | 'steel' | 'pulse' | string;
};

export type Chapter = { title: string; text: string; part: string };
export type Frame = { url: string; caption: string };
export type CastEntry = {
	type: string;
	name: string;
	role: string;
	notes: string;
	connections: string;
	image: string;
};
export type OutlineEntry = {
	id: string;
	act: string;
	title: string;
	stamp: string;
	beat: string;
	status: 'IDEA' | 'DRAFT' | 'REVISED';
};
export type DossierEntry = { name: string; note: string };

export type Book = {
	id: string;
	slot: number;
	code: string;
	title: string;
	subtitle: string;
	author: string;
	acknowledgement: string;
	synopsis: string;
	cover: string;
	tags: string[];
	dossier: DossierEntry[];
	status: string;
	outline: OutlineEntry[];
	cast: CastEntry[];
	theme: Theme;
	chapters: Chapter[];
	frames: Frame[];
	published: boolean;
};

export type TocEntry = {
	kind: 'part' | 'chapter' | 'scene';
	title: string;
	page: number;
};

export type Page =
	| { k: 'title' | 'end' | 'blank' }
	| { k: 'ack'; text: string }
	| { k: 'toc'; entries: TocEntry[] }
	| {
			k: 'ch';
			ci: number;
			title: string;
			part: string;
			first: boolean;
			text: string;
			at: number;
			r: number;
	  };

export const PRESETS: Record<string, Theme> = {
	MONO: { accent: '#71717A', tint: '#52525B', paper: '#F4F4F5', vibe: 'mono' },
	STEEL: { accent: '#4F86B5', tint: '#1E3A5F', paper: '#E6EDF3', vibe: 'steel' },
	CRIMSON: { accent: '#DC2626', tint: '#7F1D1D', paper: '#F3E4E2', vibe: 'pulse' }
};

export const pad = (n: number) => String(n).padStart(2, '0');

export function blankBook(slot: number): Book {
	return {
		id: `b${Date.now().toString(36)}${slot}`,
		slot,
		code: `VOL.${pad(slot - 1)}`,
		title: '',
		subtitle: '',
		author: '',
		acknowledgement: '',
		synopsis: '',
		cover: '',
		tags: [],
		dossier: [],
		status: 'OUTLINING',
		outline: [],
		cast: [],
		theme: { ...PRESETS.MONO },
		chapters: [{ title: '', text: '', part: '' }],
		frames: [],
		published: false
	};
}

export const seedBooks = () => [1, 2, 3, 4, 5, 6].map(blankBook);

export function normalizeBook(book: Partial<Book>): Book {
	const normalized = {
		...blankBook(book.slot || 1),
		...book,
		subtitle: book.subtitle || '',
		author: book.author || '',
		acknowledgement: book.acknowledgement || '',
		theme: { ...PRESETS.MONO, ...book.theme },
		tags: book.tags || [],
		dossier: book.dossier || [],
		status: book.status || 'ONGOING',
		outline: book.outline || [],
		cast: (book.cast || []).map((entry) =>
			Object.assign(
				{ type: 'CHARACTER', name: '', role: '', notes: '', connections: '', image: '' },
				entry
			)
		),
		chapters: book.chapters?.length
			? book.chapters.map((chapter) => ({ ...chapter, part: chapter.part || '' }))
			: [{ title: '', text: '', part: '' }],
		frames: book.frames || []
	} as Book;

	if (normalized.dossier.length) {
		normalized.cast = [
			...normalized.cast,
			...normalized.dossier.map((entry) => ({
				type: 'CHARACTER',
				name: entry.name,
				role: '',
				notes: entry.note,
				connections: '',
				image: ''
			}))
		];
		normalized.dossier = [];
	}

	normalized.outline = normalized.outline.map((entry, i) => ({
		...entry,
		id: entry.id || `s${i}`,
		status: ['IDEA', 'DRAFT', 'REVISED'].includes(entry.status) ? entry.status : 'IDEA'
	}));
	return normalized;
}
