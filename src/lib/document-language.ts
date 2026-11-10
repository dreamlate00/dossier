// The languages documents can be written in (SET-7) and what the renderer
// needs from them: a BCP 47 tag for `lang` (which also picks the right
// Chinese, Japanese or Korean glyphs) and the writing direction.

export type TextDirection = "ltr" | "rtl";

type LanguageInfo = { name: string; label?: string; tag: string; dir?: TextDirection };

/** The built-in "Write documents in" list, in the prototype's order (`DOC_LANGS`). */
export const DOCUMENT_LANGUAGES: readonly LanguageInfo[] = [
  { name: "English", label: "英语", tag: "en" },
  { name: "Dutch", label: "荷兰语", tag: "nl" },
  { name: "German", label: "德语", tag: "de" },
  { name: "French", label: "法语", tag: "fr" },
  { name: "Spanish", label: "西班牙语", tag: "es" },
  { name: "Italian", label: "意大利语", tag: "it" },
  { name: "Portuguese", label: "葡萄牙语", tag: "pt" },
  { name: "Polish", label: "波兰语", tag: "pl" },
  { name: "Swedish", label: "瑞典语", tag: "sv" },
  { name: "Danish", label: "丹麦语", tag: "da" },
  { name: "Norwegian", label: "挪威语", tag: "no" },
  { name: "Finnish", label: "芬兰语", tag: "fi" },
  { name: "Czech", label: "捷克语", tag: "cs" },
  { name: "Greek", label: "希腊语", tag: "el" },
  { name: "Turkish", label: "土耳其语", tag: "tr" },
  { name: "Arabic", label: "阿拉伯语", tag: "ar", dir: "rtl" },
  { name: "Persian", label: "波斯语", tag: "fa", dir: "rtl" },
  { name: "Hindi", label: "印地语", tag: "hi" },
  { name: "Chinese (Simplified)", label: "中文（简体）", tag: "zh-Hans" },
  { name: "Japanese", label: "日语", tag: "ja" },
  { name: "Korean", label: "韩语", tag: "ko" },
];

/** The Chinese name for a language from the list; other names (custom ones) as they are. */
export function documentLanguageLabel(name: string): string {
  return DOCUMENT_LANGUAGES.find((language) => language.name === name)?.label ?? name;
}

/** Languages people may add with "Other language…" that are written right to left. */
const OTHER_RIGHT_TO_LEFT: readonly LanguageInfo[] = [
  { name: "Farsi", tag: "fa", dir: "rtl" },
  { name: "Hebrew", tag: "he", dir: "rtl" },
  { name: "Urdu", tag: "ur", dir: "rtl" },
  { name: "Pashto", tag: "ps", dir: "rtl" },
  { name: "Dari", tag: "prs", dir: "rtl" },
  { name: "Kurdish (Sorani)", tag: "ckb", dir: "rtl" },
  { name: "Sindhi", tag: "sd", dir: "rtl" },
  { name: "Uyghur", tag: "ug", dir: "rtl" },
  { name: "Yiddish", tag: "yi", dir: "rtl" },
  { name: "Dhivehi", tag: "dv", dir: "rtl" },
];

// Letters of scripts written right to left: Hebrew, Arabic, Syriac, Thaana, N'Ko…
const RIGHT_TO_LEFT = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/u;
const RIGHT_TO_LEFT_LETTERS = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/gu;
const LETTERS = /\p{L}/gu;

const count = (text: string, pattern: RegExp) => text.match(pattern)?.length ?? 0;

/** Whether text contains right-to-left letters. */
export function hasRightToLeft(text: string): boolean {
  return RIGHT_TO_LEFT.test(text);
}

/** The direction most of the text's letters are written in. */
export function detectDirection(text: string): TextDirection {
  const rightToLeft = count(text, RIGHT_TO_LEFT_LETTERS);
  return rightToLeft > count(text, LETTERS) - rightToLeft ? "rtl" : "ltr";
}

/**
 * A language tag when most of the text is in a script only one of the
 * built-in languages uses, so a Chinese company name in an English resume
 * doesn't make it Chinese.
 */
function detectTag(text: string): string | undefined {
  const letters = count(text, LETTERS);
  const han = count(text, /\p{Script=Han}/gu);
  const kana = count(text, /[\p{Script=Hiragana}\p{Script=Katakana}]/gu);
  const hangul = count(text, /\p{Script=Hangul}/gu);
  const most = (n: number) => n > letters / 2;
  // Japanese mixes kana with kanji, and Korean can use hanja.
  if (hangul > 0 && most(hangul + han)) return "ko";
  if (kana > 0 && most(kana + han)) return "ja";
  if (most(han)) return "zh-Hans";
  if (most(count(text, /\p{Script=Devanagari}/gu))) return "hi";
  if (most(count(text, /\p{Script=Greek}/gu))) return "el";
  return undefined;
}

/** A language by its name, from the list or one of the right-to-left ones it knows ("Farsi"). */
export function knownLanguage(language: string | null | undefined): LanguageInfo | undefined {
  const name = language?.trim().toLowerCase();
  return name ? [...DOCUMENT_LANGUAGES, ...OTHER_RIGHT_TO_LEFT].find((entry) => entry.name.toLowerCase() === name) : undefined;
}

/**
 * The `lang` and `dir` for a document written in `language` (a name from
 * the list, or one added with "Other language…"). Without a language, or
 * for one it doesn't know, it looks at the text instead, as for the base
 * resume, which is in whatever language the profile is.
 */
export function documentLanguage(
  language: string | null | undefined,
  sample: string,
): { lang?: string; dir: TextDirection } {
  const known = knownLanguage(language);
  if (known) return { lang: known.tag, dir: known.dir ?? "ltr" };
  return { lang: detectTag(sample), dir: detectDirection(sample) };
}
