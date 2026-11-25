import { supabase } from './supabase';

// Conversation starters for calls: "Would you rather" and "On this day".
// The real list lives in Supabase (table call_prompts) so it can be edited without an app update.
// The lists below are the built-in backup, used if that table can't be loaded.
// Kept light on purpose: no politics, wars or disasters.

export const WOULD_YOU_RATHER = [
  'live by the sea or in the mountains?',
  'be able to fly or be invisible?',
  'only eat sweet food or only salty food for a year?',
  'have a cook or a cleaner for life?',
  'travel 100 years into the past or 100 years into the future?',
  'speak every language or play every instrument?',
  'live without music or without movies?',
  'always be 10 minutes early or always 10 minutes late?',
  'have a pet dragon or a pet unicorn?',
  'be famous for something silly or unknown for something great?',
  'give up your phone for a week or give up sweets for a month?',
  'read minds or see the future?',
  'spend a year travelling or a year doing nothing at home?',
  'have a rewind button or a pause button for your life?',
  'be the funniest person in the room or the smartest?',
  'live in a big city or a small village?',
  'never have to sleep or never have to eat?',
  'go on a road trip or a train trip across the country?',
  'watch only one film over and over or never watch the same film twice?',
  'have summer all year or winter all year?',
  'be a great singer or a great dancer?',
  'explore space or explore the deep ocean?',
  'have free coffee for life or free travel once a year?',
  'know where you’ll live in 10 years or what job you’ll have?',
  'be stuck in a lift with your favourite celebrity or your best friend?',
  'live in a treehouse or a houseboat?',
  'only whisper or only shout for a day?',
  'have unlimited books or unlimited films?',
  'cook every meal yourself or never cook again but eat only fast food?',
  'be able to talk to animals or understand every baby?',
  'win the lottery or find your dream job?',
  'have no internet for a month or no hot water for a month?',
  'wake up at 5am every day or stay up until 3am every night?',
  'meet your 10-year-old self or your 80-year-old self?',
  'be a character in a cartoon or in a video game?',
  'have a photographic memory or be able to forget anything you want?',
  'live in the world of your favourite book or your favourite film?',
  'teleport anywhere or pause time?',
  'have a house full of plants or a house full of books?',
  'learn to surf or learn to ski?',
].map((q) => `Would you rather ${q}`);

/** Light, true moments from history, with a question to keep it going. Month is 1 to 12. */
export type Moment = { month: number; day: number; year: number; text: string };

export const ON_THIS_DAY: Moment[] = [
  { month: 1, day: 9, year: 2007, text: 'Steve Jobs showed the world the first iPhone. What was your first phone?' },
  { month: 1, day: 15, year: 2001, text: 'Wikipedia went online. What’s the last rabbit hole you fell down on the internet?' },
  { month: 1, day: 24, year: 1984, text: 'Apple released the first Macintosh. Are you a Mac, Windows or phone-only person?' },
  { month: 1, day: 31, year: 1958, text: 'Explorer 1, the first US satellite, went into space. Would you ever go to space if you could?' },
  { month: 2, day: 4, year: 2004, text: 'Facebook launched from a university dorm room. Which app do you open first in the morning?' },
  { month: 2, day: 15, year: 1564, text: 'Galileo was born. If you could have dinner with any scientist, who would it be?' },
  { month: 2, day: 18, year: 1930, text: 'Pluto was discovered. Should Pluto still be a planet?' },
  { month: 3, day: 2, year: 1969, text: 'Concorde made its first flight. Where would you fly if it were only a 2-hour trip?' },
  { month: 3, day: 10, year: 1876, text: 'Alexander Graham Bell made the first telephone call. Do you prefer calling or texting?' },
  { month: 3, day: 14, year: 1879, text: 'Albert Einstein was born. Were you a maths person or a words person at school?' },
  { month: 3, day: 21, year: 2006, text: 'The first ever tweet was sent. If you could only post one sentence today, what would it be?' },
  { month: 4, day: 3, year: 1973, text: 'The first call from a handheld mobile phone was made. Who do you call the most?' },
  { month: 4, day: 12, year: 1961, text: 'Yuri Gagarin became the first person in space. What would you look at first from up there?' },
  { month: 4, day: 23, year: 2005, text: 'The first YouTube video, “Me at the zoo”, was uploaded. What’s a video you’ve watched way too many times?' },
  { month: 5, day: 6, year: 1954, text: 'Roger Bannister ran the first mile under 4 minutes. What’s something you once thought was impossible for you?' },
  { month: 5, day: 22, year: 1980, text: 'Pac-Man came out in Japan. What was the first game you got hooked on?' },
  { month: 5, day: 29, year: 1953, text: 'Edmund Hillary and Tenzing Norgay reached the top of Everest. Mountains or beaches?' },
  { month: 6, day: 18, year: 1983, text: 'Sally Ride became the first American woman in space. Who’s someone you really look up to?' },
  { month: 6, day: 26, year: 1997, text: 'The first Harry Potter book was published. Which Hogwarts house would you be in?' },
  { month: 6, day: 29, year: 2007, text: 'The first iPhone went on sale. What app could you never live without?' },
  { month: 7, day: 1, year: 1979, text: 'The Sony Walkman went on sale. What song would be on repeat on your Walkman?' },
  { month: 7, day: 4, year: 1997, text: 'Mars Pathfinder landed on Mars. Would you move to Mars if you could come back?' },
  { month: 7, day: 20, year: 1969, text: 'Apollo 11 landed on the Moon. What would your first words on the Moon be?' },
  { month: 8, day: 1, year: 1981, text: 'MTV started with “Video Killed the Radio Star”. What song would you start a TV channel with?' },
  { month: 8, day: 6, year: 1991, text: 'The first website went live. What would your own website be about?' },
  { month: 9, day: 4, year: 1998, text: 'Google was founded. What’s the strangest thing you’ve ever searched for?' },
  { month: 9, day: 8, year: 1966, text: 'Star Trek first aired. If you could have one sci-fi gadget, what would it be?' },
  { month: 9, day: 28, year: 1928, text: 'Alexander Fleming discovered penicillin, partly by accident. What’s a happy accident in your life?' },
  { month: 10, day: 1, year: 1971, text: 'Walt Disney World opened. What’s your favourite animated film?' },
  { month: 10, day: 4, year: 1957, text: 'Sputnik 1, the first satellite, went into orbit. Do you like looking at the night sky?' },
  { month: 10, day: 14, year: 1947, text: 'Chuck Yeager flew faster than sound for the first time. What’s the fastest you’ve ever gone?' },
  { month: 10, day: 23, year: 2001, text: 'The first iPod was announced. What’s the one album you’d take to a desert island?' },
  { month: 11, day: 8, year: 1895, text: 'Wilhelm Röntgen discovered X-rays. If you had one superpower vision, what would it be?' },
  { month: 11, day: 22, year: 1995, text: 'Toy Story came out, the first fully computer-animated film. Which toy from your childhood would come alive?' },
  { month: 11, day: 24, year: 1859, text: 'Charles Darwin published On the Origin of Species. What’s your favourite animal, and why?' },
  { month: 12, day: 3, year: 1992, text: 'The first text message, “Merry Christmas”, was sent. What was the last message that made you smile?' },
  { month: 12, day: 10, year: 1901, text: 'The first Nobel Prizes were given out. What would you win a prize for?' },
  { month: 12, day: 17, year: 1903, text: 'The Wright brothers made the first powered flight. Window seat or aisle seat?' },
  { month: 12, day: 21, year: 1937, text: 'Snow White, the first full-length Disney film, premiered. Which film could you watch again and again?' },
];

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function dayOfYear(month: number, day: number) {
  return new Date(2001, month - 1, day).getTime() / 86400000;
}

/**
 * "On this day" moments for today: today's first if there is one, then the closest dates around it,
 * each with a label ("On this day in 1969" or "On 20 July 1969").
 */
export function onThisDayList(moments: Moment[] = ON_THIS_DAY, now = new Date()) {
  const today = dayOfYear(now.getMonth() + 1, now.getDate());
  const dist = (m: number, d: number) => {
    const diff = Math.abs(dayOfYear(m, d) - today);
    return Math.min(diff, 365 - diff);
  };
  return [...moments]
    .sort((a, b) => dist(a.month, a.day) - dist(b.month, b.day))
    .map((e) => ({
      label: dist(e.month, e.day) === 0 ? `On this day in ${e.year}` : `On ${e.day} ${MONTHS[e.month - 1]} ${e.year}`,
      text: e.text,
    }));
}

let cached: { wyr: string[]; otd: Moment[] } | null = null;

/**
 * The prompts from Supabase (only active ones), in a fixed order so both people in a call
 * get the same list. Falls back to the built-in lists if the table is empty or can't be reached.
 */
export async function loadCallPrompts(): Promise<{ wyr: string[]; otd: Moment[] }> {
  if (cached) return cached;
  try {
    const { data, error } = await supabase
      .from('call_prompts')
      .select('id, kind, text, month, day, year')
      .order('id', { ascending: true });
    if (error) throw error;
    const rows = (data ?? []) as { kind: string; text: string; month: number | null; day: number | null; year: number | null }[];
    const wyr = rows.filter((r) => r.kind === 'wyr').map((r) => r.text);
    const otd = rows
      .filter((r) => r.kind === 'otd' && r.month && r.day && r.year)
      .map((r) => ({ month: r.month!, day: r.day!, year: r.year!, text: r.text }));
    cached = { wyr: wyr.length ? wyr : WOULD_YOU_RATHER, otd: otd.length ? otd : ON_THIS_DAY };
  } catch {
    return { wyr: WOULD_YOU_RATHER, otd: ON_THIS_DAY };
  }
  return cached;
}
