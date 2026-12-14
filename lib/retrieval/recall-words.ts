/** Conservative topical Recall forms, never entity aliases or factual values.
 * Exact Unicode words remain case-insensitive. Only lowercase ASCII words may
 * additionally match a regular -s plural (base >=4) or -ed past (base >=6).
 * No recursive stemming, silent-e repair, irregular forms, synonyms or prefixes.
 * Capitalized names, numbers and short words get exact matching only.
 */
export function recallWords(text: string): Map<string, Set<string>> {
  const result=new Map<string,Set<string>>();
  for(const token of text.normalize('NFKC').match(/[\p{L}\p{N}]+/gu)??[]){
    const word=token.toLocaleLowerCase('en');
    const forms=result.get(word)??new Set<string>([word]);
    if(/^[a-z]+$/.test(token)){
      // Tagged forms cannot broaden an exact-only capitalized/number token.
      forms.add('regular:'+word);
      if(word.length>=5&&word.endsWith('s')&&!/(?:ss|us|is)$/.test(word))forms.add('regular:'+word.slice(0,-1));
      if(/^[a-z]{6,}ed$/.test(word))forms.add('regular:'+word.slice(0,-2));
    }
    result.set(word,forms);
  }
  return result;
}

export function recallWordMatches(query: Set<string>, evidence: Set<string>): boolean {
  for(const word of query)if(evidence.has(word))return true;
  return false;
}
