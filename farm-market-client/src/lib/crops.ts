/** The crops with a rendered picture in public/crops. */
const PICTURES: [RegExp, string][] = [
  [/tomato/, 'tomato'], [/onion/, 'onion'], [/brinjal|aubergine|eggplant/, 'brinjal'], [/carrot/, 'carrot'], [/capsicum|bell pepper/, 'capsicum'],
  [/chill/, 'chilli'], [/potato/, 'potato'], [/mango/, 'mango'], [/pomegranate/, 'pomegranate'], [/banana|plantain/, 'banana'],
  [/rice|paddy|basmati/, 'rice'], [/wheat|barley/, 'wheat'], [/mustard|lentil|dal|gram/, 'mustard'], [/groundnut|peanut/, 'groundnut'], [/turmeric|ginger/, 'turmeric'],
];

const leaf = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><rect width="400" height="400" fill="#cfe3c6"/><g fill="#4f8a3d"><path d="M200 340C90 250 110 130 200 60c90 70 110 190 0 280Z"/></g><path d="M200 340V110M200 190l46-40M200 190l-46-40M200 250l52-44M200 250l-52-44" fill="none" stroke="#cfe3c6" stroke-width="8" stroke-linecap="round"/></svg>')}`;

/** A picture for a listing without a photo. Crops we have no picture of get a leaf. */
export function cropImage(name: string): { src: string; srcSet?: string } {
  const key = name.toLowerCase();
  const file = PICTURES.find(([match]) => match.test(key))?.[1];
  return file ? { src: `/crops/${file}-s.webp`, srcSet: `/crops/${file}-s.webp 420w, /crops/${file}.webp 900w` } : { src: leaf };
}

export type Star = 'tomato' | 'brinjal' | 'carrot' | 'capsicum';

export const STARS: { id: Star; name: string; price: number; place: string; pitch: string; facts: [string, string][] }[] = [
  { id: 'tomato', name: 'Tomato', price: 24, place: 'Narayangaon, Maharashtra', pitch: 'Picked at first blush', facts: [['In stock', '1,200 kg in 20 kg crates'], ['Travels', 'Firm skin, two days by road']] },
  { id: 'brinjal', name: 'Brinjal', price: 32, place: 'Jamner, Maharashtra', pitch: 'Glossy and heavy', facts: [['In stock', '700 kg in 15 kg crates'], ['Travels', 'Cut with the cap on']] },
  { id: 'carrot', name: 'Carrot', price: 29, place: 'Rai, Haryana', pitch: 'Pulled this morning', facts: [['In stock', '1,800 kg in 25 kg bags'], ['Travels', 'Washed, tops trimmed']] },
  { id: 'capsicum', name: 'Capsicum', price: 48, place: 'Kuppam, Andhra Pradesh', pitch: 'Crisp to the stem', facts: [['In stock', '500 kg in 10 kg boxes'], ['Travels', 'Four lobes, thick walls']] },
];
