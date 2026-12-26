export const CHARACTERS = [
  { id: "palamut", name: "Palamut", stars: 0 },
  { id: "gelincik", name: "Gelincik", stars: 12 },
  { id: "fener", name: "Gece Feneri", stars: 30 }
];

// Derive unlocks from the existing, synced story records. A replay can only
// contribute the improvement over a level's previous best.
export function countStoryStars(records) {
  const best = new Map();
  for (const record of records) {
    const level = Number(record?.level);
    const stars = Number(record?.stars);
    if (!Number.isSafeInteger(level) || level < 1 || !Number.isInteger(stars) ||
        stars < 1 || stars > 3) continue;
    best.set(level, Math.max(stars, best.get(level) || 0));
  }
  return [...best.values()].reduce((sum, stars) => sum + stars, 0);
}

export class TurtleCollection {
  constructor() {
    this.owner = "";
    this.stars = 0;
    this.selected = CHARACTERS[0].id;
  }

  get key() {
    return "zen-kaplumbaga-character-v1:" + encodeURIComponent(this.owner);
  }

  isOpen(id) {
    const item = CHARACTERS.find(character => character.id === id);
    return !!item && (this.owner === "demo" || this.stars >= item.stars);
  }

  sync(username, records, reset = false) {
    const owner = String(username || "").trim().toLowerCase();
    const changed = owner !== this.owner;
    this.owner = owner;
    this.stars = owner ? countStoryStars(records) : 0;
    if (changed || reset) {
      this.selected = CHARACTERS[0].id;
      if (owner) {
        try {
          if (reset) localStorage.removeItem(this.key);
          else this.selected = localStorage.getItem(this.key) || this.selected;
        } catch { /* Storage is optional for the cosmetic preference. */ }
      }
    }
    if (!this.isOpen(this.selected)) this.selected = CHARACTERS[0].id;
  }

  choose(id) {
    if (!this.owner || !this.isOpen(id)) return false;
    this.selected = id;
    try { localStorage.setItem(this.key, id); } catch { /* Session only. */ }
    return true;
  }

  finishStory(records) {
    const locked = CHARACTERS.filter(item => !this.isOpen(item.id));
    this.sync(this.owner, records);
    return locked.find(item => this.isOpen(item.id));
  }
}
