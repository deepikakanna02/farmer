export type Star = 'tomato' | 'brinjal' | 'carrot' | 'capsicum';

/** The crops with a rendered picture in public/crops, and the pastel that goes with each. */
const PICTURES: [match: RegExp, file: string, tint: string][] = [
  [/tomato/, 'tomato', '#f3b9ad'], [/onion/, 'onion', '#f2c6d3'], [/brinjal|aubergine|eggplant/, 'brinjal', '#d8c9ea'], [/carrot/, 'carrot', '#f9dba9'],
  [/capsicum|bell pepper/, 'capsicum', '#bfe0c4'], [/chill/, 'chilli', '#d5e6a8'], [/potato/, 'potato', '#e9dcc3'], [/mango/, 'mango', '#bfdcea'],
  [/pomegranate/, 'pomegranate', '#f0bcc0'], [/banana|plantain/, 'banana', '#f3e6ac'], [/rice|paddy|basmati/, 'rice', '#e9e2d2'], [/wheat|barley/, 'wheat', '#ecdcb4'],
  [/mustard|lentil|dal|gram/, 'mustard', '#e8e0a6'], [/groundnut|peanut/, 'groundnut', '#e8d2b8'], [/turmeric|ginger/, 'turmeric', '#f5d592'],
];
const TILES = ['tomato', 'brinjal', 'carrot', 'capsicum', 'onion', 'potato', 'chilli', 'mango'];
const TURNING: string[] = ['tomato', 'brinjal', 'carrot', 'capsicum'];

/** How a crop is shown: its pastel, a studio picture if there is one, and whether it has a turning model. */
export function cropLook(name: string): { file?: string; tint: string; tile?: string; star?: Star } {
  const key = name.toLowerCase();
  const found = PICTURES.find(([match]) => match.test(key));
  if (!found) return { tint: '#cfe3c6' };
  const [, file, tint] = found;
  return { file, tint, tile: TILES.includes(file) ? `/tiles/${file}.webp` : undefined, star: TURNING.includes(file) ? file as Star : undefined };
}

const leaf = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><rect width="400" height="400" fill="#cfe3c6"/><g fill="#4f8a3d"><path d="M200 340C90 250 110 130 200 60c90 70 110 190 0 280Z"/></g><path d="M200 340V110M200 190l46-40M200 190l-46-40M200 250l52-44M200 250l-52-44" fill="none" stroke="#cfe3c6" stroke-width="8" stroke-linecap="round"/></svg>')}`;

/** A picture for a listing without a photo. Crops we have no picture of get a leaf. */
export function cropImage(name: string): { src: string; srcSet?: string } {
  const { file } = cropLook(name);
  return file ? { src: `/crops/${file}-s.webp`, srcSet: `/crops/${file}-s.webp 420w, /crops/${file}.webp 900w` } : { src: leaf };
}

export const STARS: { id: Star; name: string; price: number; place: string; pitch: string; facts: [string, string][] }[] = [
  { id: 'tomato', name: 'Tomato', price: 24, place: 'Narayangaon, Maharashtra', pitch: 'Picked at first blush', facts: [['In stock', '1,200 kg in 20 kg crates'], ['Travels', 'Firm skin, two days by road']] },
  { id: 'brinjal', name: 'Brinjal', price: 32, place: 'Jamner, Maharashtra', pitch: 'Glossy and heavy', facts: [['In stock', '700 kg in 15 kg crates'], ['Travels', 'Cut with the cap on']] },
  { id: 'carrot', name: 'Carrot', price: 29, place: 'Rai, Haryana', pitch: 'Pulled this morning', facts: [['In stock', '1,800 kg in 25 kg bags'], ['Travels', 'Washed, tops trimmed']] },
  { id: 'capsicum', name: 'Capsicum', price: 48, place: 'Kuppam, Andhra Pradesh', pitch: 'Crisp to the stem', facts: [['In stock', '500 kg in 10 kg boxes'], ['Travels', 'Four lobes, thick walls']] },
];
