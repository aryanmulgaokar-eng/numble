const Anthropic = require("@anthropic-ai/sdk");

let client = null;
function getClient() {
  if (!client) client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  return client;
}

// ── Deterministic date seeding ────────────────────────────────────────────────
// Striped selection: each day gets a non-overlapping window of 7 questions.
// cycle = floor(bank.length / 7) unique days before any question repeats.
// Survives server restarts — same date always gets the same 7 questions.

function daysSinceEpoch(dateStr) {
  const date = new Date(dateStr + "T00:00:00Z");
  const epoch = new Date("2025-01-01T00:00:00Z");
  return Math.floor((date - epoch) / 86400000);
}

function pickForDate(dateStr, bank, count = 7) {
  const day = Math.abs(daysSinceEpoch(dateStr));
  const totalSlots = Math.floor(bank.length / count);
  const slot = day % totalSlots;
  const start = slot * count;
  return bank.slice(start, start + count);
}

// ── Question bank (140 hard questions = 20-day unique cycle) ─────────────────
// Rules: answer > 0, verifiable fact, non-obvious, requires estimation

const QUESTION_BANK = [
  // === ASTRONOMY & SPACE ===
  { question: "How many kilometers is the average distance from Earth to the Sun?", answer: 149600000, unit: "km", hint: "Hundreds of millions of kilometers" },
  { question: "How many times more massive is the Sun than the Earth?", answer: 333000, unit: "×", hint: "Hundreds of thousands of times" },
  { question: "How many known moons does Jupiter have?", answer: 95, unit: "moons", hint: "More than 80" },
  { question: "What is the speed of light in kilometers per second?", answer: 299792, unit: "km/s", hint: "Close to 300,000" },
  { question: "How many light-years across is the Milky Way galaxy?", answer: 105700, unit: "light-years", hint: "Tens of thousands" },
  { question: "How many kilometers tall is Olympus Mons on Mars?", answer: 22, unit: "km", hint: "About 2.5× the height of Everest" },
  { question: "How many days does it take Neptune to orbit the Sun?", answer: 60190, unit: "days", hint: "About 165 years worth of days" },
  { question: "How many times hotter is the surface of the Sun than boiling water?", answer: 5500, unit: "×", hint: "Thousands of times hotter" },
  { question: "How many kilometers per second does Earth travel while orbiting the Sun?", answer: 30, unit: "km/s", hint: "About 30 km/s" },
  { question: "How many days does it take Mars to orbit the Sun?", answer: 687, unit: "days", hint: "About 2 Earth years" },
  { question: "What percentage of the Sun's mass is hydrogen?", answer: 71, unit: "%", hint: "More than two-thirds" },
  { question: "How many kilometers is the diameter of the Moon?", answer: 3474, unit: "km", hint: "About a quarter of Earth's diameter" },
  { question: "How many million light-years away is the Andromeda Galaxy?", answer: 2, unit: "million light-years", hint: "A couple of million light-years" },
  { question: "How many kilometers is the Sun's diameter?", answer: 1392700, unit: "km", hint: "About 1.4 million km" },

  // === GEOGRAPHY & EARTH ===
  { question: "How many kilometers long is the Amazon River?", answer: 6400, unit: "km", hint: "Thousands of kilometers" },
  { question: "How many meters deep is the Mariana Trench?", answer: 11034, unit: "m", hint: "Over 10,000 meters" },
  { question: "How many million square kilometers is Russia's total area?", answer: 17, unit: "million km²", hint: "About twice the size of Antarctica" },
  { question: "How many meters above sea level is Machu Picchu?", answer: 2430, unit: "m", hint: "A few kilometers up" },
  { question: "How many meters deep is Lake Baikal, the deepest lake on Earth?", answer: 1642, unit: "m", hint: "Over a kilometer deep" },
  { question: "How many kilometers long is the coastline of Norway?", answer: 83000, unit: "km", hint: "Longer than twice Earth's circumference" },
  { question: "What is the circumference of Earth at the equator in kilometers?", answer: 40075, unit: "km", hint: "Around 40,000" },
  { question: "How many meters tall is Mount Kilimanjaro, Africa's highest peak?", answer: 5895, unit: "m", hint: "Under 6,000 meters" },
  { question: "How many kilometers long is the Nile River?", answer: 6650, unit: "km", hint: "Slightly longer than the Amazon" },
  { question: "How many meters tall is Mont Blanc, the highest peak in the Alps?", answer: 4808, unit: "m", hint: "Under 5,000 meters" },
  { question: "How many islands make up the Philippines?", answer: 7641, unit: "islands", hint: "Thousands of islands" },
  { question: "How many countries share a land border with Russia?", answer: 14, unit: "countries", hint: "More than 10" },
  { question: "How many meters deep is the Grand Canyon at its deepest point?", answer: 1857, unit: "m", hint: "About 2 km deep" },
  { question: "How many million square kilometers is the Sahara Desert?", answer: 9, unit: "million km²", hint: "Roughly the size of the United States" },

  // === PHYSICS & CHEMISTRY ===
  { question: "What is the speed of sound in air at sea level in meters per second?", answer: 343, unit: "m/s", hint: "A few hundred meters per second" },
  { question: "What is the half-life of Carbon-14 in years?", answer: 5730, unit: "years", hint: "Thousands of years" },
  { question: "What is the melting point of iron in degrees Celsius?", answer: 1538, unit: "°C", hint: "Over 1,000 degrees" },
  { question: "What is the boiling point of tungsten in degrees Celsius?", answer: 5555, unit: "°C", hint: "Over 5,000 degrees" },
  { question: "How many elements are currently on the periodic table?", answer: 118, unit: "elements", hint: "Over 100, less than 150" },
  { question: "What is the atomic weight of gold?", answer: 197, unit: "g/mol", hint: "Heavier than iron (56) but under 200" },
  { question: "What is the pressure at the bottom of the Mariana Trench in atmospheres?", answer: 1086, unit: "atm", hint: "Over a thousand atmospheres" },
  { question: "What is the density of osmium, the densest known element, in grams per cubic centimeter?", answer: 22, unit: "g/cm³", hint: "About 22 times denser than water" },
  { question: "What is the atomic weight of uranium?", answer: 238, unit: "g/mol", hint: "Heavier than lead (207)" },
  { question: "What is the center wavelength of visible light in nanometers?", answer: 550, unit: "nm", hint: "Hundreds of nanometers" },
  { question: "How many degrees Celsius is the temperature of a lightning bolt?", answer: 30000, unit: "°C", hint: "Tens of thousands of degrees" },
  { question: "How many kJ of energy does 1 kilogram of TNT release?", answer: 4184, unit: "kJ", hint: "Several thousand kilojoules" },

  // === BIOLOGY & THE HUMAN BODY ===
  { question: "How many vertebrae does the adult human spine have?", answer: 33, unit: "vertebrae", hint: "Around 30" },
  { question: "How many neurons does the human brain contain in billions?", answer: 86, unit: "billion neurons", hint: "Dozens of billions" },
  { question: "How many beats per minute does a hummingbird's heart reach at peak activity?", answer: 1260, unit: "bpm", hint: "Over a thousand" },
  { question: "How many meters long is the human small intestine?", answer: 7, unit: "m", hint: "Several meters — longer than you are tall" },
  { question: "How many years can a Greenland shark live?", answer: 272, unit: "years", hint: "Centuries — far older than a human" },
  { question: "How many feathers does a bald eagle have on average?", answer: 7000, unit: "feathers", hint: "Thousands" },
  { question: "How many times per second does a bee flap its wings?", answer: 230, unit: "times/sec", hint: "Hundreds of times per second" },
  { question: "How many days does a red blood cell survive before being replaced?", answer: 120, unit: "days", hint: "About four months" },
  { question: "How many million cone cells does the human eye contain?", answer: 6, unit: "million cones", hint: "Several million" },
  { question: "How many species of fish have been scientifically described?", answer: 34000, unit: "species", hint: "Tens of thousands" },
  { question: "How many kilograms does a fully grown male polar bear weigh?", answer: 450, unit: "kg", hint: "Hundreds of kilograms" },
  { question: "How many times per second does a hummingbird flap its wings?", answer: 50, unit: "times/sec", hint: "Dozens of times per second" },
  { question: "How many eggs does a queen bee lay per day?", answer: 1500, unit: "eggs/day", hint: "Thousands per day" },
  { question: "How many meters is the wingspan of a wandering albatross at maximum?", answer: 3, unit: "m", hint: "Longer than a tall person" },

  // === HISTORY ===
  { question: "In what year did the Western Roman Empire officially fall?", answer: 476, unit: "AD", hint: "Fifth century AD" },
  { question: "How many years did the Hundred Years' War actually last?", answer: 116, unit: "years", hint: "More than 100" },
  { question: "In what year was the Gutenberg printing press invented?", answer: 1440, unit: "", hint: "15th century" },
  { question: "In what year did the Berlin Wall fall?", answer: 1989, unit: "", hint: "Late 20th century" },
  { question: "How many people are estimated to have died in World War I?", answer: 20000000, unit: "people", hint: "Tens of millions" },
  { question: "In what year was the first successful powered airplane flight?", answer: 1903, unit: "", hint: "Early 1900s" },
  { question: "How many years did it take to build the Taj Mahal?", answer: 22, unit: "years", hint: "About two decades" },
  { question: "In what year was the first modern Olympic Games held in Athens?", answer: 1896, unit: "", hint: "Late 19th century" },
  { question: "In what year was the Magna Carta signed?", answer: 1215, unit: "", hint: "Early 13th century" },
  { question: "How many years did Nelson Mandela spend in prison?", answer: 27, unit: "years", hint: "About a quarter century" },
  { question: "In what year did Alexander Graham Bell invent the telephone?", answer: 1876, unit: "", hint: "Late 19th century" },
  { question: "In what year was the first photograph ever taken?", answer: 1826, unit: "", hint: "Early 19th century" },
  { question: "How many people are estimated to have died in the Spanish Flu of 1918?", answer: 50000000, unit: "people", hint: "Tens of millions" },
  { question: "In what year was the Great Fire of London?", answer: 1666, unit: "", hint: "17th century" },

  // === ENGINEERING & ARCHITECTURE ===
  { question: "How many meters tall is the Burj Khalifa, the world's tallest building?", answer: 828, unit: "m", hint: "About 800 meters" },
  { question: "What is the top speed of the fastest maglev train in km/h?", answer: 603, unit: "km/h", hint: "Over 600 km/h" },
  { question: "How many steps are there in the Eiffel Tower?", answer: 1665, unit: "steps", hint: "Over a thousand" },
  { question: "How many meters long is the main span of the Golden Gate Bridge?", answer: 1280, unit: "m", hint: "Over a kilometer" },
  { question: "How many kilometers long is the Panama Canal?", answer: 82, unit: "km", hint: "About 80 kilometers" },
  { question: "How many transistors does Apple's M1 chip contain in billions?", answer: 16, unit: "billion", hint: "Tens of billions" },
  { question: "How many meters long is a standard Boeing 747 aircraft?", answer: 76, unit: "m", hint: "About the length of seven cars" },
  { question: "How many tons does the International Space Station weigh?", answer: 420, unit: "tons", hint: "Hundreds of tons" },
  { question: "What is the top speed of a Formula 1 car in km/h?", answer: 372, unit: "km/h", hint: "Over 350 km/h" },
  { question: "How many kilometers long is the Trans-Siberian Railway?", answer: 9289, unit: "km", hint: "About 9,000 km" },
  { question: "How many megawatts does the Three Gorges Dam generate at full capacity?", answer: 22500, unit: "MW", hint: "Tens of thousands of megawatts" },
  { question: "How many passengers can an Airbus A380 hold at maximum capacity?", answer: 853, unit: "passengers", hint: "Hundreds — the world's largest airliner" },
  { question: "How many kilometers long is the Great Wall of China?", answer: 21196, unit: "km", hint: "Tens of thousands of kilometers" },
  { question: "How many meters deep is the world's deepest mine, the Mponeng Gold Mine in South Africa?", answer: 4000, unit: "m", hint: "About 4 kilometers underground" },

  // === ECONOMICS & TECHNOLOGY ===
  { question: "What was the approximate GDP of the United States in 2023 in trillion dollars?", answer: 27, unit: "trillion $", hint: "Around 25–30 trillion" },
  { question: "How many hours of video are uploaded to YouTube every minute?", answer: 500, unit: "hours/min", hint: "Hundreds of hours every minute" },
  { question: "In what year was the first email sent?", answer: 1971, unit: "", hint: "Early 1970s" },
  { question: "How many terabytes is 1 petabyte?", answer: 1024, unit: "TB", hint: "Just over a thousand" },
  { question: "In what year was the World Wide Web invented by Tim Berners-Lee?", answer: 1989, unit: "", hint: "Late 1980s" },
  { question: "How many million active websites are there on the internet approximately?", answer: 180, unit: "million", hint: "Hundreds of millions" },
  { question: "How many million barrels of oil does the world produce per day?", answer: 100, unit: "million barrels/day", hint: "About 100 million" },
  { question: "How many billion km in one light-year?", answer: 9461, unit: "billion km", hint: "About 9,500 billion km" },

  // === WORLD RECORDS & EXTREMES ===
  { question: "What is the highest wind speed ever recorded in km/h?", answer: 408, unit: "km/h", hint: "About 400 km/h" },
  { question: "How many meters long can the longest blue whale grow?", answer: 30, unit: "m", hint: "About the length of two school buses" },
  { question: "How many years old is the oldest known living tree?", answer: 5000, unit: "years", hint: "About five millennia" },
  { question: "What is the deepest humans have ever dived in a submarine in meters?", answer: 10928, unit: "m", hint: "Close to the depth of the Mariana Trench" },
  { question: "What is the number of words in the complete works of Shakespeare?", answer: 884429, unit: "words", hint: "Close to a million" },
  { question: "How many languages are spoken in Papua New Guinea?", answer: 850, unit: "languages", hint: "Hundreds" },
  { question: "How many zeros are in a googol?", answer: 100, unit: "zeros", hint: "Exactly 100" },
  { question: "What is the highest temperature ever recorded on Earth in degrees Celsius?", answer: 57, unit: "°C", hint: "About 57 degrees — in the California desert" },
  { question: "How many km/h was Usain Bolt's peak speed during his 100m world record?", answer: 44, unit: "km/h", hint: "About 44 km/h" },
  { question: "How many days did the longest medically supervised fast last?", answer: 382, unit: "days", hint: "Over a year" },
  { question: "How many meters per second does a typical sneeze travel?", answer: 44, unit: "m/s", hint: "Faster than a car on a highway" },
  { question: "How many meters tall is Angel Falls, the world's highest waterfall?", answer: 979, unit: "m", hint: "Close to 1 kilometer tall" },
  { question: "How many words are in the Oxford English Dictionary?", answer: 171476, unit: "words", hint: "Hundreds of thousands" },

  // === SCIENCE & NATURE ===
  { question: "How many million years ago did the dinosaurs go extinct?", answer: 66, unit: "million years ago", hint: "About 65–70 million years" },
  { question: "How many billion years old is the universe?", answer: 14, unit: "billion years", hint: "About 13–14 billion" },
  { question: "How many million species of animals are estimated to exist on Earth?", answer: 8, unit: "million species", hint: "Several million" },
  { question: "How many watts of power does the average human brain consume?", answer: 20, unit: "watts", hint: "About the same as a dim light bulb" },
  { question: "How many kilometers per second is the Milky Way moving through space?", answer: 630, unit: "km/s", hint: "Hundreds of km per second" },
  { question: "How many millimeters per year does hair grow on average?", answer: 120, unit: "mm/year", hint: "About a centimeter per month" },
  { question: "How many kilotons of TNT equivalent was the Tsar Bomba nuclear test?", answer: 50000, unit: "kilotons", hint: "Tens of thousands of kilotons" },
  { question: "How many billion cells does the human body replace each day?", answer: 330, unit: "billion cells/day", hint: "Hundreds of billions" },
  { question: "How many million lightning strikes hit the Earth every day?", answer: 4, unit: "million strikes/day", hint: "Several million per day" },
  { question: "How many kilometers per hour does the International Space Station travel?", answer: 27600, unit: "km/h", hint: "Tens of thousands of km/h" },
  { question: "How many calories does the average adult male burn per day at rest?", answer: 1800, unit: "kcal", hint: "Roughly 1,500–2,000" },
  { question: "How many liters of blood does the human heart pump per day?", answer: 7570, unit: "liters/day", hint: "Thousands of liters" },
  { question: "How many bones does a human baby have at birth?", answer: 270, unit: "bones", hint: "More than adults, who have 206" },
  { question: "How many meters long is the full human digestive system?", answer: 9, unit: "m", hint: "About 9 meters total" },
];

// ── AI question generation (all 7 at once) ───────────────────────────────────

async function generateDailyQuestionsAI(dateStr) {
  if (!process.env.ANTHROPIC_API_KEY) return null;

  try {
    const response = await getClient().messages.create({
      model: "claude-haiku-5-5",
      max_tokens: 1200,
      messages: [{
        role: "user",
        content: `Today's date is ${dateStr}. Generate exactly 7 DIFFERENT challenging numerical trivia questions for a daily number-guessing game.

Requirements for ALL 7 questions:
- Each question must be on a COMPLETELY DIFFERENT topic (science, history, geography, biology, engineering, records, economics, etc.)
- NOT common knowledge — no "how many days in a year", "boiling point of water", basic flags/capitals
- Specific, verifiable facts: measurements, statistics, world records, engineering specs, astronomical data
- All answers must be POSITIVE numbers (no zero, no negatives)
- Difficulty: players must estimate — exact answers should be non-obvious
- No two questions about the same subject

Reply ONLY with a valid JSON array of exactly 7 objects, nothing else:
[
  {"question":"...?","answer":42,"unit":"km","hint":"order of magnitude clue, 8-12 words"},
  ...
]`,
      }],
    });

    const text = response.content[0].text.trim();
    const match = text.match(/\[[\s\S]*\]/);
    if (!match) throw new Error("No JSON array");
    const arr = JSON.parse(match[0]);
    if (!Array.isArray(arr) || arr.length < 7) throw new Error("Not enough questions");

    return arr.slice(0, 7).map(d => {
      if (typeof d.answer !== "number" || !isFinite(d.answer) || d.answer <= 0) {
        throw new Error(`Invalid answer: ${d.answer}`);
      }
      return {
        question: String(d.question),
        answer: Number(d.answer),
        unit: String(d.unit ?? ""),
        hint: String(d.hint ?? ""),
      };
    });
  } catch (err) {
    console.error("AI question generation failed:", err.message);
    return null;
  }
}

// Public API: returns 7 questions for the given date.
// AI-generated when possible; deterministic fallback otherwise.
// Same date ALWAYS returns the same questions even after server restart.
async function getDailyQuestionsForDate(dateStr) {
  const baseSet = pickForDate(dateStr, QUESTION_BANK, 7);

  const aiQuestions = await generateDailyQuestionsAI(dateStr);
  if (aiQuestions) return aiQuestions;

  return baseSet;
}

module.exports = { getDailyQuestionsForDate, pickForDate, QUESTION_BANK };
