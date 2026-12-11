import { pad, type Book, type Page, type TocEntry } from './types';

const browser = typeof window !== 'undefined';

export const PAGE_WIDTH = 340;
export const PAGE_HEIGHT = 470;
export const REDACTION = /\[REDACTED:\s*([^\]]*)\]/g;
let measureRoot: HTMLDivElement | undefined;
let tocMeasureRoot: HTMLDivElement | undefined;
let fontVersion = 0;
const pageCache = new WeakMap<Book, Map<string, Page[]>>();

export function installFontVersionListener() {
	if (!browser || !document.fonts) return () => {};
	const bump = () => fontVersion++;
	document.fonts.addEventListener('loadingdone', bump);
	for (const font of ['13px Spectral', 'italic 13px Spectral', '700 12px Oxanium']) {
		void document.fonts.load(font);
	}
	return () => document.fonts.removeEventListener('loadingdone', bump);
}

function appendProse(content: HTMLElement, text: string) {
	const pieces = text.replace(/\u0001/g, ' ').split(/(^§[^\r\n]+$)/gm);
	pieces.forEach((piece) => {
		if (/^§\s+/.test(piece)) {
			const heading = document.createElement('h5');
			heading.className = 'scene';
			heading.textContent = piece.trim();
			content.appendChild(heading);
		} else if (piece) {
			content.appendChild(document.createTextNode(piece));
		}
	});
}

export function fits(head: string | null, text: string, fontSize: number, part = '') {
	if (!browser) return text.length < (part ? 1780 : 1900);
	if (!measureRoot) {
		measureRoot = document.createElement('div');
		measureRoot.setAttribute('aria-hidden', 'true');
		measureRoot.style.cssText = `position:fixed;left:-9999px;top:0;width:${PAGE_WIDTH}px;height:${PAGE_HEIGHT}px;visibility:hidden`;
		measureRoot.innerHTML = '<div class="pg r"></div>';
		document.body.appendChild(measureRoot);
	}
	const page = measureRoot.firstElementChild as HTMLDivElement;
	page.className = 'pg r';
	page.style.setProperty('--fs', `${fontSize}px`);
	page.replaceChildren();
	if (part) {
		const partHeading = document.createElement('h3');
		partHeading.className = 'part-h';
		partHeading.textContent = part;
		page.appendChild(partHeading);
	}
	if (head !== null) {
		const heading = document.createElement('h4');
		heading.textContent = head;
		page.appendChild(heading);
	}
	const content = document.createElement('div');
	content.className = 'tx';
	appendProse(content, text.replace(REDACTION, '$1'));
	page.appendChild(content);
	return content.offsetTop + content.offsetHeight <= PAGE_HEIGHT - 26;
}

function fitsToc(entries: TocEntry[], fontSize: number) {
	if (!browser) return entries.length <= 20;
	if (!tocMeasureRoot) {
		tocMeasureRoot = document.createElement('div');
		tocMeasureRoot.setAttribute('aria-hidden', 'true');
		tocMeasureRoot.style.cssText = `position:fixed;left:-9999px;top:0;width:${PAGE_WIDTH}px;height:${PAGE_HEIGHT}px;visibility:hidden`;
		tocMeasureRoot.innerHTML = '<div class="pg r toc-page"></div>';
		document.body.appendChild(tocMeasureRoot);
	}
	const page = tocMeasureRoot.firstElementChild as HTMLDivElement;
	page.className = 'pg r toc-page';
	page.style.setProperty('--fs', `${fontSize}px`);
	page.replaceChildren();
	const heading = document.createElement('h4');
	heading.textContent = 'TABLE OF CONTENTS';
	page.appendChild(heading);
	const list = document.createElement('div');
	list.className = 'toc-list';
	entries.forEach((entry) => {
		const row = document.createElement('button');
		row.type = 'button';
		row.className = `toc-entry ${entry.kind}`;
		const title = document.createElement('span');
		title.textContent = entry.title;
		const pageNumber = document.createElement('span');
		pageNumber.textContent = `P.${pad(entry.page + 1)}`;
		row.append(title, pageNumber);
		list.appendChild(row);
	});
	page.appendChild(list);
	return list.offsetTop + list.offsetHeight <= PAGE_HEIGHT - 26;
}

function paginateToc(entries: TocEntry[], fontSize: number) {
	const pages: TocEntry[][] = [];
	let page: TocEntry[] = [];
	entries.forEach((entry) => {
		if (page.length && !fitsToc([...page, entry], fontSize)) {
			pages.push(page);
			page = [];
		}
		page.push(entry);
	});
	if (page.length || !pages.length) pages.push(page);
	return pages;
}

export function prep(text: string) {
	return text.replace(REDACTION, (_match, value: string) =>
		(value.match(/(\S+\s*){1,25}/g) || [''])
			.map((part) => `[REDACTED: ${part.trim()}]`)
			.map((part) => part.replace(/\s/g, '\u0001'))
			.join(' ')
	);
}

export function split(text: string, heading: string, fontSize: number, part = '') {
	const tokens = prep(text).match(/^§[^\r\n]*(?:\r?\n|$)|\s+|[^\s]+/gm) || [];
	const offsets: number[] = [];
	const output: { text: string; at: number; r: number }[] = [];
	let offset = 0;
	for (const token of tokens) {
		offsets.push(offset);
		offset += token.length;
	}
	let index = 0;
	let redactionCount = 0;
	while (index < tokens.length) {
		if (!tokens[index].trim()) {
			index++;
			continue;
		}
		const currentHeading = output.length ? null : heading;
		const fitsAt = (end: number) =>
			fits(currentHeading, tokens.slice(index, end).join('').trimEnd(), fontSize, output.length ? '' : part);
		let low = index + 1;
		let step = 64;
		let high = Math.min(tokens.length, index + step);
		while (high < tokens.length && fitsAt(high)) {
			low = high;
			step *= 2;
			high = Math.min(tokens.length, index + step);
		}
		while (low < high) {
			const middle = (low + high + 1) >> 1;
			if (fitsAt(middle)) low = middle;
			else high = middle - 1;
		}
		const chunk = tokens.slice(index, low).join('').trimEnd();
		output.push({ text: chunk, at: offsets[index], r: redactionCount });
		redactionCount += (chunk.match(REDACTION) || []).length;
		index = low;
	}
	return output.length ? output : [{ text: '', at: 0, r: 0 }];
}

export function getFontSize() {
	if (!browser) return 13;
	try {
		return Number(localStorage.getItem('rii.fs')) || 13;
	} catch (error) {
		console.error('Unable to read reader font size.', error);
		return 13;
	}
}

export function paginate(book: Book, fontSize = 13): Page[] {
	const key = `${fontSize}:${fontVersion}`;
	let cache = pageCache.get(book);
	if (!cache) pageCache.set(book, (cache = new Map()));
	const cached = cache.get(key);
	if (cached) return cached;
	const chapterPages: Extract<Page, { k: 'ch' }>[] = [];
	const tocSources: { kind: TocEntry['kind']; title: string; target: number }[] = [];
	let lastPart = '';
	book.chapters.forEach((chapter, ci) => {
		const part = chapter.part.trim();
		const chapterTitle = chapter.title || `CHAPTER ${pad(ci + 1)}`;
		const sections = split(chapter.text || '', chapterTitle, fontSize, part);
		const chapterStart = chapterPages.length;
		if (part && part !== lastPart)
			tocSources.push({ kind: 'part', title: part, target: chapterStart });
		tocSources.push({ kind: 'chapter', title: chapterTitle, target: chapterStart });

		const prepared = prep(chapter.text || '');
		const scenePattern = /^§\s+([^\r\n]+?)\s*$/gm;
		let scene: RegExpExecArray | null;
		while ((scene = scenePattern.exec(prepared))) {
			let pageIndex = 0;
			sections.forEach((section, index) => {
				if (section.at <= scene!.index) pageIndex = index;
			});
			tocSources.push({
				kind: 'scene',
				title: scene[1].replace(/\u0001/g, ' ').trim(),
				target: chapterStart + pageIndex
			});
		}

		sections.forEach((section, index) => {
			chapterPages.push({
				k: 'ch',
				ci,
				title: chapter.title,
				part,
				first: index === 0,
				...section
			});
		});
		lastPart = part;
	});

	const hasAcknowledgement = Boolean(book.acknowledgement.trim());
	const beforeToc = 2;
	let tocPageCount = 1;
	let tocPages: TocEntry[][] = [];
	let stableToc = false;
	for (let attempt = 0; attempt < 16; attempt++) {
		const chapterStart = beforeToc + tocPageCount + (hasAcknowledgement ? 1 : 0);
		const entries = tocSources.map((entry) => ({
			kind: entry.kind,
			title: entry.title,
			page: chapterStart + entry.target
		}));
		tocPages = paginateToc(entries, fontSize);
		if (tocPages.length === tocPageCount) {
			stableToc = true;
			break;
		}
		tocPageCount = tocPages.length;
	}
	if (!stableToc) throw new Error('Unable to stabilize table-of-contents pagination.');

	const pages: Page[] = [{ k: 'title' }];
	if (hasAcknowledgement)
		pages.push({ k: 'ack', text: book.acknowledgement });
	else pages.push({ k: 'blank' });
	tocPages.forEach((entries) => pages.push({ k: 'toc', entries }));
	if (hasAcknowledgement) pages.push({ k: 'blank' });
	pages.push(...chapterPages);
	pages.push({ k: 'end' });
	if (pages.length % 2) pages.push({ k: 'blank' });
	cache.set(key, pages);
	return pages;
}

export function pageOf(pages: Page[], anchor: { ci: number; at: number }) {
	let page = 0;
	pages.forEach((entry, index) => {
		if (entry.k === 'ch' && entry.ci === anchor.ci && entry.at <= anchor.at) page = index;
	});
	return page;
}

export function readBm(id: string) {
	if (!browser) return null;
	try {
		const value = JSON.parse(localStorage.getItem(`rii.bm.${id}`) || 'null');
		return value && typeof value === 'object' ? value : value > 0 ? { page: value } : null;
	} catch (error) {
		console.error('Unable to read bookmark.', error);
		return null;
	}
}

export function bmPage(pages: Page[], anchor: { ci: number; at: number; page?: number } | null) {
	if (!anchor) return 0;
	if (anchor.page) return Math.min(anchor.page, pages.length - 1);
	return pageOf(pages, anchor);
}

export function chPage(book: Book, chapterIndex: number) {
	return paginate(book, getFontSize()).findIndex(
		(page) => page.k === 'ch' && page.ci === chapterIndex
	);
}

export function img2url(file: File, max = 900) {
	return new Promise<string>((resolve, reject) => {
		if (!browser) {
			reject(new Error('Image conversion is only available in a browser.'));
			return;
		}
		const reader = new FileReader();
		reader.onerror = () => reject(reader.error || new Error('Unable to read image file.'));
		reader.onload = () => {
			const image = new Image();
			image.onerror = () => reject(new Error('Unable to decode image file.'));
			image.onload = () => {
				const scale = Math.min(1, max / Math.max(image.width, image.height));
				const canvas = document.createElement('canvas');
				canvas.width = image.width * scale;
				canvas.height = image.height * scale;
				const context = canvas.getContext('2d');
				if (!context) {
					reject(new Error('Canvas is unavailable for image conversion.'));
					return;
				}
				context.drawImage(image, 0, 0, canvas.width, canvas.height);
				resolve(canvas.toDataURL('image/jpeg', 0.8));
			};
			image.src = String(reader.result);
		};
		reader.readAsDataURL(file);
	});
}
