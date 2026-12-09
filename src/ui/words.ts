import { Dictionary } from '../core/dictionary';

export interface WordData {
  dict: Dictionary;
  common: Set<string>;
}

async function loadList(name: string): Promise<string[]> {
  const res = await fetch(`${import.meta.env.BASE_URL}${name}`);
  if (!res.ok) throw new Error(`Could not load ${name} (${res.status})`);
  return (await res.text()).split('\n');
}

export async function loadWords(): Promise<WordData> {
  const [words, common] = await Promise.all([loadList('words.txt'), loadList('common.txt')]);
  return { dict: new Dictionary(words), common: new Set(common) };
}
