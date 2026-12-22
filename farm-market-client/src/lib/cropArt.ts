/**
 * Pictures for listings without a photo: a crate of the crop seen from above.
 * Each crop is one small drawing, repeated in packed rows and turned a little each time.
 */
type Crop = { match: RegExp; box: string; size: number; gap: number; turn: number; shape: string };

const CROPS: Crop[] = [
  { match: /tomato/, box: '#7d1f14', size: 0.92, gap: 82, turn: 360, shape: '<circle r="46" fill="#c03420"/><circle r="40" cx="-3" cy="-4" fill="#da4a2f"/><ellipse cx="-19" cy="-21" rx="11" ry="6" fill="#f09277" transform="rotate(-42 -19 -21)"/><path d="M0-5 6-23 10-6 27-8 13 4 20 19 3 10-8 23-7 6-26 4-9-4-14-21Z" fill="#3f7d38"/>' },
  { match: /onion/, box: '#4d1730', size: 0.95, gap: 82, turn: 360, shape: '<circle r="45" fill="#952e5b" stroke="#6b1c40" stroke-width="3"/><path d="M0-44C-34-18-34 18 0 44M0-44C-14-16-14 16 0 44M0-44C14-16 14 16 0 44M0-44C34-18 34 18 0 44" fill="none" stroke="#c0648d" stroke-width="3"/><circle cy="-42" r="7" fill="#d9b98a"/>' },
  { match: /mango/, box: '#a35a10', size: 0.98, gap: 84, turn: 60, shape: '<path d="M-8-44C26-52 48-20 42 12 35 44 0 52-24 39-47 24-43-10-30-28-24-38-17-43-8-44Z" fill="#f0a42e"/><path d="M-8-44C26-52 48-20 42 12 38 20 30-18-8-44Z" fill="#e2702c"/><ellipse cx="-16" cy="2" rx="7" ry="17" fill="#f8cd72" transform="rotate(16 -16 2)"/><path d="M-9-43 -14-53" stroke="#5b4a24" stroke-width="5" stroke-linecap="round"/>' },
  { match: /chill|capsicum|pepper/, box: '#1f4a26', size: 1.05, gap: 56, turn: 50, shape: '<path d="M-4-44C16-26 16 14-6 48-4 18-18-8-16-38Z" fill="#4c9b45"/><path d="M-6-36C4-20 6 4 0 24" fill="none" stroke="#8cc77d" stroke-width="4" stroke-linecap="round"/><path d="M-10-42Q-12-54-2-58" fill="none" stroke="#2f6a34" stroke-width="6" stroke-linecap="round"/>' },
  { match: /pomegranate/, box: '#5e1220', size: 0.96, gap: 84, turn: 360, shape: '<circle r="45" fill="#a92338"/><circle r="38" cx="-4" cy="-3" fill="#c23a49"/><ellipse cx="-20" cy="-20" rx="11" ry="6" fill="#e58a8c" transform="rotate(-42 -20 -20)"/><path d="M0-19 5-6 18-7 9 3 14 15 0 9-14 15-9 3-18-7-5-6Z" fill="#7d1526"/><circle r="4" fill="#e8b77d"/>' },
  { match: /rice|paddy|basmati/, box: '#b9a878', size: 0.62, gap: 27, turn: 180, shape: '<path d="M0-40C9-24 9 24 0 40-9 24-9-24 0-40Z" fill="#f8f3e2" stroke="#d8cba3" stroke-width="2"/>' },
  { match: /wheat|barley|jowar|bajra|millet/, box: '#8a5c14', size: 0.98, gap: 50, turn: 46, shape: '<path d="M0 54V-40" stroke="#b98526" stroke-width="4"/><g fill="#eabb52" stroke="#a9741b" stroke-width="1.5"><path id="g" d="M0-52C8-42 8-32 0-24-8-32-8-42 0-52Z"/><path d="M4-26C18-32 20-20 6-8 0-14 0-22 4-26ZM-4-26C-18-32-20-20-6-8 0-14 0-22-4-26ZM4-6C18-12 20 0 6 12 0 6 0-2 4-6ZM-4-6C-18-12-20 0-6 12 0 6 0-2-4-6ZM4 14C18 8 20 20 6 32 0 26 0 18 4 14ZM-4 14C-18 8-20 20-6 32 0 26 0 18-4 14Z"/></g>' },
  { match: /potato/, box: '#6e4a22', size: 0.98, gap: 78, turn: 360, shape: '<path d="M-20-38C6-48 34-34 40-8 46 22 22 42-8 40-36 38-46 14-42-8-40-22-32-34-20-38Z" fill="#c69a5c"/><path d="M-22-30C2-40 26-28 32-8 20-22-4-28-28-14Z" fill="#dab880"/><g fill="#94693a"><ellipse cx="10" cy="10" rx="5" ry="3"/><ellipse cx="-16" cy="16" rx="4" ry="3"/><ellipse cx="20" cy="-14" rx="4" ry="2.5"/></g>' },
  { match: /mustard|sesame|lentil|dal|gram/, box: '#2e2013', size: 0.6, gap: 32, turn: 360, shape: '<circle r="28" fill="#6b431f"/><circle r="22" cx="-3" cy="-4" fill="#8a5a2a"/><ellipse cx="-11" cy="-12" rx="7" ry="4" fill="#d1a068" transform="rotate(-42 -11 -12)"/>' },
  { match: /turmeric|ginger/, box: '#7a4408', size: 1, gap: 80, turn: 120, shape: '<path stroke="#8a5509" stroke-width="3" d="M-14-46C4-52 14-36 11-18 22-30 40-24 34-8 30 4 16 6 13 12 18 34 6 50-8 48-24 44-20 22-20 4-34 2-38-14-28-20-22-24-26-40-14-46Z" fill="#cf8a1f"/><path d="M-20-32Q-6-26 8-32M-20-6Q-4 0 12-8M-18 18Q-4 24 13 18" fill="none" stroke="#97600f" stroke-width="3" stroke-linecap="round"/>' },
  { match: /banana|plantain/, box: '#7b6a14', size: 1.05, gap: 62, turn: 40, shape: '<path d="M-48-20C-36 26 14 44 50 14 48 6 45 4 42 2 16 16-16 6-36-26Z" fill="#f3c936"/><path d="M-42-10C-26 24 14 34 44 10" fill="none" stroke="#cf9f1a" stroke-width="3"/><path d="M-48-20-36-26-42-34-50-30ZM42 2 50 14 56 8 50 0Z" fill="#6a5418"/>' },
  { match: /groundnut|peanut/, box: '#6d441b', size: 0.86, gap: 58, turn: 180, shape: '<path d="M-12-46C12-50 24-28 15-8 11 2 21 10 21 26 21 48-18 52-24 28-28 12-14 4-18-10-22-26-28-40-12-46Z" fill="#d2a669"/><path d="M-8-38C2-28 0-18 0-8M10-32C8-22 6-16 6-8M-12 14C-10 28-6 36 0 42M4 12C8 24 8 32 8 40" fill="none" stroke="#a5763c" stroke-width="3" stroke-linecap="round"/>' },
];

const LEAF = (hue: number): Crop => ({
  match: /./, box: `hsl(${hue} 42% 20%)`, size: 1, gap: 66, turn: 360,
  shape: `<path d="M0-48C36-30 36 20 0 48-36 20-36-30 0-48Z" fill="hsl(${hue} 42% 40%)"/><path d="M0-48C36-30 36 20 0 48Z" fill="hsl(${hue} 44% 47%)"/><path d="M0-42V46M0-18 16-30M0-18-16-30M0 4 20-10M0 4-20-10M0 24 16 12M0 24-16 12" fill="none" stroke="hsl(${hue} 45% 68%)" stroke-width="2.5"/>`,
});

const hash = (text: string) => [...text].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);
const made = new Map<string, string>();

/** The picture as a data URL. The same crop always gives the same picture. */
export function cropArt(name: string) {
  const key = name.trim().toLowerCase();
  const known = made.get(key);
  if (known) return known;
  const { box, size, gap, turn, shape } = CROPS.find((c) => c.match.test(key)) || LEAF(80 + (hash(key) % 90));

  let seed = hash(key);
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; };
  let items = '';
  for (let row = 0, y = 0; y < 300 + gap; row += 1, y += gap * 0.86) {
    for (let x = row % 2 ? gap / 2 : 0; x < 400 + gap; x += gap) {
      const spin = turn === 360 ? random() * 360 : (random() - 0.5) * turn;
      const wobble = () => (random() - 0.5) * gap * 0.12;
      items += `<use href="#c" transform="translate(${(x + wobble()).toFixed(1)} ${(y + wobble()).toFixed(1)}) rotate(${spin.toFixed(0)}) scale(${(size * (0.94 + random() * 0.12)).toFixed(2)})"/>`;
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300" preserveAspectRatio="xMidYMid slice"><defs><g id="c">${shape.replace(' id="g"', '')}</g></defs><rect width="400" height="300" fill="${box}"/>${items}</svg>`;
  const url = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  made.set(key, url);
  return url;
}
