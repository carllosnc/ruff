const ADJECTIVES = [
  "Swift",
  "Clever",
  "Brave",
  "Calm",
  "Sunny",
  "Lucky",
  "Gentle",
  "Cosmic",
  "Bright",
  "Quiet",
  "Happy",
  "Misty",
  "Silver",
  "Golden",
  "Nimble",
  "Witty",
] as const;

const ANIMALS = [
  "Fox",
  "Otter",
  "Panda",
  "Owl",
  "Lynx",
  "Wolf",
  "Bear",
  "Finch",
  "Hawk",
  "Koala",
  "Seal",
  "Hare",
  "Wren",
  "Badger",
  "Robin",
  "Falcon",
] as const;

/** Generate a random friendly display name when the user leaves the name field blank. */
export function generateFakeName(): string {
  const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
  const animal = ANIMALS[Math.floor(Math.random() * ANIMALS.length)];
  return `${adj} ${animal}`;
}
