import { blankBook, normalizeBook, type Book } from './types';
import { configured, SUPABASE_ANON_KEY, SUPABASE_URL } from './supabase';

const browser = typeof window !== 'undefined';

type DbBook = {
	id: string;
	slot: number;
	code: string;
	title: string;
	synopsis: string;
	cover_url: string | null;
	theme: Book['theme'] &
		Partial<
			Pick<
				Book,
				| 'subtitle'
				| 'author'
				| 'acknowledgement'
				| 'tags'
				| 'dossier'
				| 'status'
				| 'outline'
				| 'cast'
			>
		>;
	published: boolean;
	chapters: { position: number; title: string; part?: string; body: string }[];
	filmstrip_frames: { position: number; image_url: string; caption: string }[];
};

let accessToken = '';
const storageKey = 'rii.books';

function headers() {
	return {
		apikey: SUPABASE_ANON_KEY,
		...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
		'Content-Type': 'application/json',
		Prefer: 'resolution=merge-duplicates'
	};
}

async function request(path: string, init: RequestInit = {}) {
	const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
		...init,
		headers: { ...headers(), ...init.headers }
	});
	if (!response.ok) {
		const detail = await response.text();
		throw new Error(
			`Supabase ${init.method || 'GET'} ${path} failed (${response.status}): ${detail}`
		);
	}
	return response;
}

export const Store = {
	on: configured,

	merge(rows: Book[]) {
		const count = Math.max(6, ...rows.map((row) => row.slot));
		return Array.from({ length: count }, (_, i) =>
			normalizeBook(rows.find((row) => row.slot === i + 1) || blankBook(i + 1))
		);
	},

	async signIn(email: string, password: string) {
		if (!configured()) return false;
		const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
			method: 'POST',
			headers: { apikey: SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
			body: JSON.stringify({ email, password })
		});
		const body = await response.text();
		let result: {
			access_token?: string;
			error?: string;
			error_description?: string;
			message?: string;
			msg?: string;
		} = {};
		if (body) {
			try {
				result = JSON.parse(body);
			} catch {
				if (!response.ok) throw new Error(body);
				throw new Error(`Supabase sign-in returned invalid JSON (${response.status})`);
			}
		}
		const errorMessage = [result.message, result.msg, result.error_description, result.error].find(
			(message): message is string => typeof message === 'string' && message.trim().length > 0
		);
		if (!response.ok) {
			throw new Error(
				errorMessage ||
					body ||
					`Supabase sign-in failed (${response.status} ${response.statusText})`
			);
		}
		if (!result.access_token) {
			throw new Error(errorMessage || 'Supabase sign-in response did not include an access token');
		}
		accessToken = result.access_token;
		return true;
	},

	async load(all = false): Promise<Book[] | null> {
		if (configured()) {
			const query = `books?select=*,chapters(*),filmstrip_frames(*)&order=slot${all && accessToken ? '' : '&published=eq.true'}`;
			try {
				const response = await request(query);
				const data = (await response.json()) as DbBook[];
				return this.merge(
					data.map((row) =>
						normalizeBook({
							id: row.id,
							slot: row.slot,
							code: row.code,
							title: row.title,
							subtitle: row.theme.subtitle || '',
							author: row.theme.author || '',
							acknowledgement: row.theme.acknowledgement || '',
							synopsis: row.synopsis,
							cover: row.cover_url || '',
							theme: row.theme,
							tags: row.theme.tags || [],
							dossier: row.theme.dossier || [],
							status: row.theme.status || 'ONGOING',
							outline: row.theme.outline || [],
							cast: row.theme.cast || [],
							published: row.published,
							chapters: [...(row.chapters || [])]
								.sort((a, b) => a.position - b.position)
								.map((chapter) => ({
									title: chapter.title,
									part: chapter.part || '',
									text: chapter.body
								})),
							frames: [...(row.filmstrip_frames || [])]
								.sort((a, b) => a.position - b.position)
								.map((frame) => ({ url: frame.image_url, caption: frame.caption }))
						})
					)
				);
			} catch (error) {
				console.error('Unable to load books from Supabase; trying local storage.', error);
			}
		}

		if (!browser) return null;
		try {
			const stored = localStorage.getItem(storageKey);
			if (!stored) return null;
			const parsed = JSON.parse(stored);
			return Array.isArray(parsed) ? parsed.map(normalizeBook) : null;
		} catch (error) {
			console.error('Unable to read local archive data.', error);
			return null;
		}
	},

	async save(books: Book[]) {
		let message = 'SAVED // LOCAL';
		if (browser) {
			try {
				localStorage.setItem(storageKey, JSON.stringify(books));
			} catch (error) {
				console.error('Unable to save archive to local storage.', error);
				message = 'LOCAL STORAGE FULL // USE SMALLER IMAGES';
			}
		}

		if (!configured()) return message;

		const payload = books.map((book) => ({
			id: book.id,
			slot: book.slot,
			code: book.code,
			title: book.title,
			subtitle: book.subtitle,
			author: book.author,
			acknowledgement: book.acknowledgement,
			synopsis: book.synopsis,
			cover_url: book.cover,
			theme: {
				...book.theme,
				tags: book.tags || [],
				dossier: book.dossier || [],
				status: book.status || 'ONGOING',
				outline: book.outline || [],
				cast: book.cast || []
			},
			published: book.published
		}));
		try {
			await request('books?on_conflict=id', { method: 'POST', body: JSON.stringify(payload) });
			for (const book of books) {
				const id = encodeURIComponent(book.id);
				await request(`chapters?book_id=eq.${id}`, { method: 'DELETE' });
				await request(`filmstrip_frames?book_id=eq.${id}`, { method: 'DELETE' });
				if (book.chapters.length) {
					await request('chapters', {
						method: 'POST',
						body: JSON.stringify(
							book.chapters.map((chapter, position) => ({
								book_id: book.id,
								position,
								title: chapter.title,
								part: chapter.part || '',
								body: chapter.text
							}))
						)
					});
				}
				if (book.frames.length) {
					await request('filmstrip_frames', {
						method: 'POST',
						body: JSON.stringify(
							book.frames.map((frame, position) => ({
								book_id: book.id,
								position,
								image_url: frame.url,
								caption: frame.caption
							}))
						)
					});
				}
			}
			return 'SAVED // SUPABASE';
		} catch (error) {
			console.error('Supabase save failed; local copy remains available.', error);
			return `${message} (SUPABASE FAILED)`;
		}
	}
};
