/** URL segment for a word: lower case, accents folded, anything else becomes a hyphen. */
export function slug(word: string): string {
	return word
		.toLowerCase()
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/[^a-z]+/g, '-')
		.replace(/^-|-$/g, '');
}
