const Anthropic = require("@anthropic-ai/sdk");
const { getRecent, markUsed } = require("./usedQuestions");

let client = null;
function getClient() {
  if (!client) client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  return client;
}

// Structured log line for every AI or fallback question generation call.
function logAICall({ scope, latencyMs, generated, validated, model, error }) {
  console.log(JSON.stringify({
    t: "questionGen",
    ts: new Date().toISOString(),
    model: model ?? "claude-haiku-5-5",
    scope,
    latencyMs,
    generated: generated ?? 0,
    validated: validated ?? 0,
    error: error ?? null,
  }));
}

// Normalize question text for near-duplicate detection.
// Strips leading "how many / what is / in what year" so "How many X" and
// "What is the number of X" aren't treated as unique questions.
function normalizeQ(q) {
  return q.toLowerCase()
    .replace(/^(how many|how much|what is the|what are the|in what year|what year did|how long|how far|how fast|how deep|how tall|how old)/i, "")
    .replace(/[^a-z0-9 ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Returns true when two normalized questions share enough tokens to be
// considered near-duplicates (>50% token overlap in the shorter one).
function tooSimilar(a, b) {
  const ta = new Set(normalizeQ(a).split(" ").filter(w => w.length > 3));
  const tb = new Set(normalizeQ(b).split(" ").filter(w => w.length > 3));
  if (ta.size === 0 || tb.size === 0) return false;
  let shared = 0;
  for (const w of ta) if (tb.has(w)) shared++;
  const shorter = Math.min(ta.size, tb.size);
  return shared / shorter >= 0.6;
}

// Validate a single AI-generated question object.
function isValidQuestion(d) {
  if (!d || typeof d !== "object") return false;
  if (typeof d.answer !== "number" || !isFinite(d.answer) || d.answer <= 0) return false;
  // Reject absurdly large or tiny answers — real trivia facts stay in a
  // sensible range (nothing bigger than world population × 10 000, nothing
  // smaller than 0.0001).
  if (d.answer > 1e14 || d.answer < 0.0001) return false;
  if (typeof d.question !== "string" || d.question.trim().length < 15) return false;
  if (typeof d.hint !== "string" || d.hint.trim().length < 5) return false;
  return true;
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

  // === SPORTS & ATHLETICS ===
  { question: "What is the diameter of a basketball hoop in centimeters?", answer: 45, unit: "cm", hint: "Wide enough for two balls" },
  { question: "How many laps make up the Monaco Grand Prix?", answer: 78, unit: "laps", hint: "More laps than any other F1 race" },
  { question: "How many seats does Wembley Stadium hold?", answer: 90000, unit: "seats", hint: "One of Europe's largest stadiums" },
  { question: "What is the fastest recorded baseball pitch speed in km/h?", answer: 169, unit: "km/h", hint: "About as fast as a highway car" },
  { question: "How many kilometers long is the Tour de France approximately?", answer: 3500, unit: "km", hint: "Several thousand kilometers" },
  { question: "What is the official weight of a tennis ball in grams?", answer: 57, unit: "g", hint: "About the weight of two eggs" },
  { question: "How many meters is a marathon?", answer: 42195, unit: "m", hint: "Just over 42 kilometers" },
  { question: "How many total Olympic gold medals did Michael Phelps win in his career?", answer: 23, unit: "gold medals", hint: "More than any other Olympian" },
  { question: "How many players are on a standard volleyball team on the court?", answer: 6, unit: "players", hint: "Same number as water polo" },
  { question: "How many total points did Michael Jordan score in his NBA career?", answer: 32292, unit: "points", hint: "Over 30,000 — fourth all-time" },
  { question: "What is the top speed of a MotoGP motorcycle in km/h?", answer: 350, unit: "km/h", hint: "About 350 km/h" },
  { question: "What is the weight of an Olympic shot put for men in kilograms?", answer: 7, unit: "kg", hint: "7.26 kg — about the weight of a heavy dumbbell" },
  { question: "How many meters is an Olympic sprint hurdles race?", answer: 110, unit: "m", hint: "Just over 100 meters" },
  { question: "How many centimeters is the diameter of a standard soccer ball?", answer: 22, unit: "cm", hint: "About 22 cm or 68-70 cm circumference" },
  { question: "How many people attended Woodstock in 1969 approximately?", answer: 400000, unit: "people", hint: "Hundreds of thousands" },
  { question: "What is the top speed of a Formula E car in km/h?", answer: 280, unit: "km/h", hint: "About 280 km/h" },
  { question: "How many centimeters tall must a jockey weigh below to race professionally?", answer: 55, unit: "kg", hint: "About 55 kg max weight" },
  { question: "How many Grand Slam tennis titles did Serena Williams win?", answer: 23, unit: "titles", hint: "More than any other player in the Open Era" },

  // === MUSIC ===
  { question: "What is the standard tuning frequency of concert A in Hz?", answer: 440, unit: "Hz", hint: "The A above middle C" },
  { question: "How many million copies did Thriller by Michael Jackson sell worldwide?", answer: 70, unit: "million copies", hint: "The best-selling album of all time" },
  { question: "How many strings does a standard acoustic guitar have?", answer: 6, unit: "strings", hint: "Doubled on a 12-string guitar" },
  { question: "How many years did the Beatles exist as a band?", answer: 10, unit: "years", hint: "1960 to 1970" },
  { question: "What year was the first Grammy Award ceremony held?", answer: 1959, unit: "", hint: "Late 1950s" },
  { question: "How many octaves does a standard piano span?", answer: 7, unit: "octaves", hint: "Seven and a third octaves" },
  { question: "How many million albums did ABBA sell worldwide?", answer: 400, unit: "million albums", hint: "Hundreds of millions" },
  { question: "How many beats per minute is a standard marching tempo?", answer: 120, unit: "BPM", hint: "About 120 BPM" },

  // === FOOD & COOKING ===
  { question: "What is the Scoville rating of a jalapeño pepper?", answer: 5000, unit: "Scoville units", hint: "Thousands of units, much less than a habanero" },
  { question: "How many calories are in a Big Mac approximately?", answer: 550, unit: "calories", hint: "About a quarter of a typical daily intake" },
  { question: "What percentage of the world's vanilla is produced in Madagascar?", answer: 80, unit: "%", hint: "The vast majority" },
  { question: "How many milliliters does a standard wine bottle hold?", answer: 750, unit: "mL", hint: "Less than a liter" },
  { question: "How many grams of sugar does a standard 330ml Coca-Cola contain?", answer: 35, unit: "g", hint: "About 7 teaspoons" },
  { question: "How many calories does a standard slice of pizza contain?", answer: 285, unit: "calories", hint: "About 285 per slice" },
  { question: "How many grams of protein does a large egg contain?", answer: 7, unit: "g", hint: "About 6-8 grams" },
  { question: "How many liters of milk does it take to make 1 kilogram of cheese?", answer: 10, unit: "liters", hint: "About 10 liters per kg" },
  { question: "How many million Oreos are produced per day globally?", answer: 40, unit: "million/day", hint: "Tens of millions per day" },
  { question: "What is the Scoville rating of a habanero pepper?", answer: 200000, unit: "Scoville units", hint: "Hundreds of thousands" },
  { question: "How many grams of caffeine are in a standard espresso shot?", answer: 63, unit: "mg", hint: "About 63 milligrams" },

  // === COMPUTING & TECHNOLOGY ===
  { question: "In what year was the first iPhone released?", answer: 2007, unit: "", hint: "Late 2000s, Steve Jobs era" },
  { question: "How many transistors did the original Intel 4004 processor have?", answer: 2300, unit: "transistors", hint: "A few thousand — the first commercial microprocessor" },
  { question: "In what year did Facebook launch?", answer: 2004, unit: "", hint: "Early 2000s, Harvard dorm room" },
  { question: "How many watts does a standard gaming PC use?", answer: 500, unit: "watts", hint: "About 500 watts" },
  { question: "In what year was the first personal computer, the Altair 8800, released?", answer: 1975, unit: "", hint: "Mid-1970s" },
  { question: "How many billion active smartphones are there globally?", answer: 7, unit: "billion", hint: "Almost one per person on Earth" },
  { question: "In what year was Twitter (now X) launched?", answer: 2006, unit: "", hint: "Mid-2000s" },
  { question: "How many million pixels does a 4K display have?", answer: 8, unit: "million pixels", hint: "3840×2160 = about 8 million" },
  { question: "In what year was the first transatlantic telephone cable laid?", answer: 1956, unit: "", hint: "Mid-1950s" },
  { question: "How many million lines of code does Windows 10 have approximately?", answer: 80, unit: "million lines", hint: "Tens of millions" },

  // === TRANSPORT & AVIATION ===
  { question: "What is the cruising altitude of a commercial airplane in meters?", answer: 10700, unit: "m", hint: "About 35,000 feet" },
  { question: "How many km can a Boeing 777 fly on a full tank?", answer: 17000, unit: "km", hint: "More than halfway around the world" },
  { question: "What was the top speed of the Concorde in km/h?", answer: 2179, unit: "km/h", hint: "Twice the speed of sound" },
  { question: "How many knots is the top speed of a modern aircraft carrier?", answer: 30, unit: "knots", hint: "About 55 km/h" },
  { question: "How many containers can the world's largest container ship hold?", answer: 24000, unit: "TEU", hint: "Tens of thousands" },
  { question: "What is the fastest recorded land speed in km/h?", answer: 1228, unit: "km/h", hint: "By Thrust SSC in 1997" },
  { question: "How many meters long is the Airbus A380?", answer: 73, unit: "m", hint: "About the length of seven double-decker buses" },
  { question: "How many million passengers travel by air globally per year?", answer: 4000, unit: "million passengers", hint: "Billions of passenger journeys" },
  { question: "How many km long is the longest nonstop commercial flight route?", answer: 17000, unit: "km", hint: "New York to Singapore, about 17,000 km" },

  // === BIOLOGY & ANIMALS ===
  { question: "How many kilometers can an Arctic tern travel per year during migration?", answer: 70000, unit: "km", hint: "Almost twice Earth's circumference" },
  { question: "What is the top diving speed of a peregrine falcon in km/h?", answer: 390, unit: "km/h", hint: "Faster than a Formula 1 car" },
  { question: "How many kilograms does a blue whale's heart weigh?", answer: 180, unit: "kg", hint: "About the weight of two adult men" },
  { question: "How many hours does a koala sleep per day?", answer: 22, unit: "hours", hint: "Almost the entire day" },
  { question: "What is the gestation period of an African elephant in days?", answer: 645, unit: "days", hint: "Almost 2 years" },
  { question: "How many species of beetles have been described by scientists?", answer: 400000, unit: "species", hint: "About 400,000 — more than any other animal order" },
  { question: "How many kilograms can a gorilla lift?", answer: 815, unit: "kg", hint: "About 10 times their own body weight" },
  { question: "How many types of color receptors does a mantis shrimp have?", answer: 16, unit: "types", hint: "16 types vs. our 3" },
  { question: "How many meters long can a giant squid grow?", answer: 13, unit: "m", hint: "About the length of a bus" },
  { question: "How many cells does the human body contain in trillions?", answer: 37, unit: "trillion cells", hint: "About 37 trillion" },
  { question: "How many genes does the human genome contain approximately?", answer: 20000, unit: "genes", hint: "About 20,000 to 25,000" },
  { question: "What is the wingspan of an Andean condor in centimeters?", answer: 320, unit: "cm", hint: "Over 3 meters" },
  { question: "How many meters per second does a mantis shrimp's strike move?", answer: 23, unit: "m/s", hint: "One of the fastest movements in nature" },
  { question: "How many years did the oldest known koi fish live?", answer: 226, unit: "years", hint: "Over two centuries" },
  { question: "How many miles per hour can a sailfish swim at top speed?", answer: 68, unit: "mph", hint: "The fastest fish — about 110 km/h" },
  { question: "How many meters can a kangaroo jump in a single leap?", answer: 9, unit: "m", hint: "About 9 meters at maximum" },
  { question: "How many species of birds exist in the world?", answer: 10000, unit: "species", hint: "About 10,000" },
  { question: "How many million species of insects exist on Earth?", answer: 5, unit: "million species", hint: "About 5-10 million estimated" },
  { question: "How many times per second does a hummingbird hover in one place?", answer: 50, unit: "wing beats/sec", hint: "50 to 80 times per second" },
  { question: "How many kilometers does a monarch butterfly migrate?", answer: 4800, unit: "km", hint: "From Canada to Mexico — about 4,800 km" },
  { question: "What is the wingspan of a monarch butterfly in millimeters?", answer: 100, unit: "mm", hint: "About 10 centimeters" },
  { question: "How many breeds of dog are officially recognized by the American Kennel Club?", answer: 200, unit: "breeds", hint: "About 200" },
  { question: "How many days does a caterpillar spend in a chrysalis?", answer: 10, unit: "days", hint: "About 10-14 days on average" },
  { question: "How many meters per second do the fastest nerve impulses travel in the human body?", answer: 120, unit: "m/s", hint: "About 120 m/s or 430 km/h" },
  { question: "How many times per second can a woodpecker peck?", answer: 20, unit: "times/sec", hint: "About 20 pecks per second" },
  { question: "How many liters of oxygen does the human body use per day?", answer: 550, unit: "liters/day", hint: "About 550 liters" },

  // === MEDICINE & HEALTH ===
  { question: "How many bones does an adult human have?", answer: 206, unit: "bones", hint: "Fewer than a baby, who has 270" },
  { question: "How many milliliters of blood does the average adult body contain?", answer: 5000, unit: "mL", hint: "About 5 liters" },
  { question: "How many times does the human heart beat per year approximately?", answer: 42000000, unit: "beats/year", hint: "Tens of millions" },
  { question: "How many calories does the human brain use per day?", answer: 320, unit: "calories", hint: "About 20% of daily energy intake" },
  { question: "How many liters of air does the average adult breathe per day?", answer: 11000, unit: "liters/day", hint: "Thousands of liters" },
  { question: "What is the resting heart rate for an average adult in BPM?", answer: 70, unit: "bpm", hint: "60 to 80 is normal" },
  { question: "How many muscles does the human body have?", answer: 600, unit: "muscles", hint: "About 600 to 650" },
  { question: "How many times does the average person blink per day?", answer: 15000, unit: "blinks/day", hint: "About 15,000 times" },
  { question: "What is the speed of a nerve signal in km/h?", answer: 430, unit: "km/h", hint: "About 430 km/h" },

  // === GEOGRAPHY (additional) ===
  { question: "How many countries are there in Africa?", answer: 54, unit: "countries", hint: "More than any other continent" },
  { question: "How many time zones does Russia span?", answer: 11, unit: "time zones", hint: "From eastern Europe to the Pacific" },
  { question: "How many million people live in the metropolitan area of Tokyo?", answer: 37, unit: "million people", hint: "The world's largest city by population" },
  { question: "How many meters above sea level is Denver, Colorado?", answer: 1609, unit: "m", hint: "Exactly one mile high" },
  { question: "How many islands does Indonesia have approximately?", answer: 17000, unit: "islands", hint: "The world's largest archipelago" },
  { question: "How many km long is the Great Barrier Reef?", answer: 2300, unit: "km", hint: "Over 2,000 km — visible from space" },
  { question: "How many cubic kilometers of water does Lake Baikal hold?", answer: 23615, unit: "km³", hint: "About 20% of Earth's fresh surface water" },
  { question: "How many meters tall is the Statue of Liberty including the base?", answer: 93, unit: "m", hint: "About the height of a 25-story building" },
  { question: "What is the surface area of the Pacific Ocean in million km²?", answer: 165, unit: "million km²", hint: "Larger than all continents combined" },
  { question: "How many countries does China share a border with?", answer: 14, unit: "countries", hint: "More bordering countries than almost any other nation" },
  { question: "How many meters above sea level is the Khardung La mountain pass in India?", answer: 5359, unit: "m", hint: "One of the highest motorable roads in the world" },
  { question: "What percentage of Antarctica is covered by ice?", answer: 98, unit: "%", hint: "Almost entirely ice-covered" },
  { question: "How many rivers flow into the Amazon?", answer: 1100, unit: "rivers", hint: "Over a thousand tributaries" },
  { question: "How many million square kilometers is Brazil's area?", answer: 8, unit: "million km²", hint: "About 8.5 million km² — largest in South America" },
  { question: "What is the depth of the deepest lake in the United States, Crater Lake, in meters?", answer: 594, unit: "m", hint: "About 600 meters" },
  { question: "How many square kilometers is Central Park in New York City?", answer: 3, unit: "km²", hint: "About 3.4 km² — 2.5 miles long" },
  { question: "How many million people does Shanghai have in its city proper?", answer: 24, unit: "million people", hint: "One of the most populous cities in the world" },

  // === SPACE (additional) ===
  { question: "What is the escape velocity from Earth in km/s?", answer: 11, unit: "km/s", hint: "About 11.2 km/s" },
  { question: "How many years did it take Voyager 1 to reach interstellar space from launch?", answer: 35, unit: "years", hint: "Launched 1977, crossed the heliopause in 2012" },
  { question: "What is the average surface temperature of Venus in degrees Celsius?", answer: 465, unit: "°C", hint: "Hotter than Mercury despite being further from the Sun" },
  { question: "How many moons does Saturn have?", answer: 146, unit: "moons", hint: "More moons than any other planet" },
  { question: "How many years does it take Pluto to orbit the Sun?", answer: 248, unit: "years", hint: "About 248 Earth years" },
  { question: "How many Earths could fit inside the Sun?", answer: 1300000, unit: "Earths", hint: "Over a million" },
  { question: "What is the temperature at the core of the Earth in degrees Celsius?", answer: 5500, unit: "°C", hint: "Similar to the surface temperature of the Sun" },
  { question: "How many million years ago did our solar system form?", answer: 4600, unit: "million years ago", hint: "About 4.6 billion years" },
  { question: "How many days does it take the Moon to orbit the Earth?", answer: 27, unit: "days", hint: "About 27.3 days" },
  { question: "What is the diameter of Jupiter in kilometers?", answer: 139820, unit: "km", hint: "About 11 times Earth's diameter" },
  { question: "How many kilometers per second does the International Space Station orbit Earth?", answer: 8, unit: "km/s", hint: "About 7.7 km/s" },
  { question: "How many light-years away is the nearest star to Earth after the Sun?", answer: 4, unit: "light-years", hint: "About 4.37 light-years — Alpha Centauri" },
  { question: "How many minutes does it take sunlight to travel to Earth?", answer: 8, unit: "minutes", hint: "About 8 minutes" },

  // === CHEMISTRY & PHYSICS (additional) ===
  { question: "How many protons does a gold atom have?", answer: 79, unit: "protons", hint: "Its atomic number" },
  { question: "What is the melting point of aluminum in degrees Celsius?", answer: 660, unit: "°C", hint: "About 660°C" },
  { question: "What is the half-life of Uranium-235 in millions of years?", answer: 704, unit: "million years", hint: "Hundreds of millions of years" },
  { question: "How many times louder is a sound at 20 decibels compared to 10 decibels?", answer: 10, unit: "times louder", hint: "Every 10 dB is 10 times louder" },
  { question: "How many times heavier is a proton than an electron?", answer: 1836, unit: "× heavier", hint: "About 1836 times heavier" },
  { question: "How many micrometers wide is a human hair?", answer: 70, unit: "μm", hint: "About 70 micrometers or 70,000 nm" },
  { question: "What is the temperature at the surface of Venus in Kelvin?", answer: 737, unit: "K", hint: "About 737 Kelvin" },
  { question: "How many watts does the human body produce at rest?", answer: 80, unit: "watts", hint: "About 80 watts — like a light bulb" },
  { question: "What is the atomic number of silver?", answer: 47, unit: "", hint: "On the periodic table" },
  { question: "What is the density of water in kilograms per cubic meter?", answer: 1000, unit: "kg/m³", hint: "Exactly 1000 by definition" },
  { question: "How many neutrons does a carbon-12 atom have?", answer: 6, unit: "neutrons", hint: "Equal to the number of protons" },
  { question: "What is the wavelength of red light in nanometers?", answer: 700, unit: "nm", hint: "At the long end of the visible spectrum" },

  // === HISTORY (additional) ===
  { question: "In what year did the first moon landing occur?", answer: 1969, unit: "", hint: "Late 1960s" },
  { question: "How many years did the Cold War last?", answer: 46, unit: "years", hint: "1945 to 1991" },
  { question: "In what year was the Eiffel Tower completed?", answer: 1889, unit: "", hint: "Late 19th century" },
  { question: "How many years ago were the Egyptian pyramids at Giza built approximately?", answer: 4500, unit: "years ago", hint: "About 4,500 years — around 2550 BC" },
  { question: "In what year did Christopher Columbus first reach the Americas?", answer: 1492, unit: "", hint: "Late 15th century" },
  { question: "In what year did the Soviet Union collapse?", answer: 1991, unit: "", hint: "Early 1990s" },
  { question: "In what year was the United States Declaration of Independence signed?", answer: 1776, unit: "", hint: "Late 18th century" },
  { question: "How many men signed the Declaration of Independence?", answer: 56, unit: "signatories", hint: "About 50-60 men" },
  { question: "In what year did World War II end?", answer: 1945, unit: "", hint: "Mid-1940s" },
  { question: "In what year did the Titanic sink?", answer: 1912, unit: "", hint: "Early 20th century" },
  { question: "How many hours did Apollo 11 astronauts spend on the Moon's surface?", answer: 22, unit: "hours", hint: "About 21.5 hours total" },
  { question: "In what year was the French Revolution?", answer: 1789, unit: "", hint: "Late 18th century" },
  { question: "How many years did the construction of the Panama Canal take?", answer: 10, unit: "years", hint: "1904 to 1914" },
  { question: "In what year did the Black Death reach Europe?", answer: 1347, unit: "", hint: "Mid-14th century" },
  { question: "How many people died in the Black Death plague in Europe approximately?", answer: 25000000, unit: "people", hint: "About a third of Europe's population at the time" },
  { question: "In what year was Abraham Lincoln assassinated?", answer: 1865, unit: "", hint: "After the Civil War" },
  { question: "How many years did the Ottoman Empire last?", answer: 623, unit: "years", hint: "From 1299 to 1922 — over 600 years" },

  // === ARCHITECTURE & ENGINEERING (additional) ===
  { question: "How many steps does the Empire State Building have?", answer: 1576, unit: "steps", hint: "Over a thousand" },
  { question: "How many meters tall is the CN Tower in Toronto?", answer: 553, unit: "m", hint: "About half a kilometer tall" },
  { question: "How many years did it take to build the Great Pyramid of Giza?", answer: 20, unit: "years", hint: "About two decades" },
  { question: "How many kilometers long is the Channel Tunnel under the English Channel?", answer: 50, unit: "km", hint: "About 50 kilometers" },
  { question: "How many meters tall is the Eiffel Tower?", answer: 330, unit: "m", hint: "About a third of a kilometer" },
  { question: "How many tons of steel were used to build the Eiffel Tower?", answer: 7300, unit: "tons", hint: "Thousands of tons" },
  { question: "How many meters is the wingspan of the Hughes H-4 Hercules flying boat?", answer: 97, unit: "m", hint: "Wider than a football field" },
  { question: "How many million cubic meters of concrete were used in the Three Gorges Dam?", answer: 27, unit: "million m³", hint: "About 27 million cubic meters" },
  { question: "What is the depth of the deepest subway station in the world in meters?", answer: 346, unit: "m", hint: "In Kyiv, Ukraine — about 85 stories underground" },
  { question: "How many meters tall is the Shanghai Tower, the second-tallest building?", answer: 632, unit: "m", hint: "About 632 meters" },
  { question: "How many million tons of shipping cargo transit the Suez Canal per year?", answer: 1000, unit: "million tons", hint: "About 1 billion tons per year" },

  // === ECONOMICS & DEMOGRAPHICS ===
  { question: "How many million people does Walmart employ globally?", answer: 2, unit: "million employees", hint: "About 2.1 million — world's largest private employer" },
  { question: "How many million barrels of oil does the world consume per day?", answer: 100, unit: "million barrels/day", hint: "About 100 million" },
  { question: "How many million cars are there in the United States?", answer: 280, unit: "million cars", hint: "About one per person" },
  { question: "How many countries are members of the United Nations?", answer: 193, unit: "countries", hint: "Almost all recognized nations" },
  { question: "How many people visit the Louvre Museum per year in millions?", answer: 9, unit: "million visitors", hint: "About 9-10 million per year" },
  { question: "How many nuclear power plants are operating worldwide?", answer: 440, unit: "plants", hint: "About 440" },
  { question: "How many billion active users does Facebook have?", answer: 3, unit: "billion users", hint: "About 3 billion monthly active users" },
  { question: "How many billion emails are sent per day worldwide?", answer: 330, unit: "billion/day", hint: "Hundreds of billions" },
  { question: "How many million metric tons of plastic are produced globally per year?", answer: 400, unit: "million tons/year", hint: "About 400 million metric tons" },
  { question: "How many billion US dollars did global e-commerce sales reach in 2023?", answer: 5800, unit: "billion $", hint: "Trillions of dollars" },
  { question: "How many tons of gold have been mined in human history?", answer: 190000, unit: "tons", hint: "About 190,000 tonnes total" },

  // === LANGUAGE & CULTURE ===
  { question: "How many letters are in the Russian alphabet?", answer: 33, unit: "letters", hint: "More than English's 26" },
  { question: "How many languages are there in the world approximately?", answer: 7000, unit: "languages", hint: "About 7,000" },
  { question: "How many words does an average native English speaker know?", answer: 50000, unit: "words", hint: "About 50,000 to 80,000" },
  { question: "How many languages have more than 50 million native speakers?", answer: 23, unit: "languages", hint: "About 23" },
  { question: "How many words are in the King James Bible?", answer: 783137, unit: "words", hint: "Over 750,000" },
  { question: "How many UNESCO World Heritage Sites does Italy have?", answer: 58, unit: "sites", hint: "More than any other country" },
  { question: "How many languages are spoken in India?", answer: 780, unit: "languages", hint: "Hundreds of distinct languages" },

  // === ENTERTAINMENT & MEDIA ===
  { question: "How many Academy Awards did Titanic (1997) win?", answer: 11, unit: "Oscars", hint: "Equal to the all-time record" },
  { question: "How many seasons has The Simpsons run as of 2024?", answer: 35, unit: "seasons", hint: "More than any other animated series" },
  { question: "How many total pages does the complete Harry Potter series contain?", answer: 4100, unit: "pages", hint: "About 4,100 pages total" },
  { question: "How many episodes did Friends have in total?", answer: 236, unit: "episodes", hint: "10 seasons, over 200 episodes" },
  { question: "How many paintings did Van Gogh create in his lifetime?", answer: 900, unit: "paintings", hint: "About 900 oil paintings" },
  { question: "How many million subscribers does YouTube's most-subscribed channel have?", answer: 290, unit: "million subscribers", hint: "MrBeast crossed 290 million in 2024" },
  { question: "How many million copies did The Lord of the Rings sell?", answer: 150, unit: "million copies", hint: "Hundreds of millions" },
  { question: "How many billion hours of video are watched on YouTube per day?", answer: 1, unit: "billion hours/day", hint: "About 1 billion hours daily" },

  // === OCEANS & ENVIRONMENT ===
  { question: "What percentage of the ocean has been explored by humans?", answer: 20, unit: "%", hint: "Less than a quarter" },
  { question: "How many meters is the average depth of the ocean?", answer: 3688, unit: "m", hint: "About 3.7 kilometers" },
  { question: "How many species of coral exist worldwide?", answer: 1600, unit: "species", hint: "Over a thousand" },
  { question: "How many million tons of plastic enter the ocean each year?", answer: 8, unit: "million tons", hint: "Millions of tons per year" },
  { question: "How many parts per million of CO2 is in Earth's atmosphere in 2024?", answer: 422, unit: "ppm", hint: "Over 420 ppm" },
  { question: "How many centimeters has sea level risen in the past century?", answer: 20, unit: "cm", hint: "About 20 centimeters" },
  { question: "How many thunderstorms occur on Earth at any given moment?", answer: 2000, unit: "storms", hint: "About 2,000 at any time" },
  { question: "How many millimeters of rain fall per year in the wettest place on Earth?", answer: 11871, unit: "mm/year", hint: "About 11.8 meters per year" },
  { question: "What percentage of the Amazon rainforest has been deforested?", answer: 20, unit: "%", hint: "About 17-20% as of recent years" },
  { question: "How many billion trees does the Earth have?", answer: 3000, unit: "billion trees", hint: "About 3 trillion trees" },

  // === NUMBERS & MATH ===
  { question: "How many prime numbers are there below 100?", answer: 25, unit: "primes", hint: "About 25" },
  { question: "How many faces does a dodecahedron have?", answer: 12, unit: "faces", hint: "A regular polyhedron" },
  { question: "How many digits does the number one trillion have?", answer: 13, unit: "digits", hint: "1 followed by 12 zeros" },
  { question: "How many times does the digit 1 appear in all numbers from 1 to 100?", answer: 21, unit: "times", hint: "Think carefully — 11 counts twice" },

  // === ENERGY & ENVIRONMENT ===
  { question: "How many kilowatt-hours of energy does a 100-watt light bulb use in a year if left on?", answer: 876, unit: "kWh", hint: "0.1 kW × 8,760 hours" },
  { question: "What percentage of the world's electricity comes from renewable sources?", answer: 30, unit: "%", hint: "About 29-30% and growing" },
  { question: "How many megawatts does a typical nuclear power plant produce?", answer: 1000, unit: "MW", hint: "About 1 gigawatt" },
  { question: "How many million people lack access to electricity globally?", answer: 760, unit: "million people", hint: "Hundreds of millions" },
  { question: "How many years does it take for a plastic bottle to decompose?", answer: 450, unit: "years", hint: "Hundreds of years" },
  { question: "How many barrels of oil are equivalent to 1 metric ton?", answer: 7, unit: "barrels", hint: "About 7 barrels" },
];

// ── AI question generation (all 7 at once) ───────────────────────────────────

async function generateDailyQuestionsAI(dateStr, recentQuestions = []) {
  if (!process.env.ANTHROPIC_API_KEY) return null;

  const avoidBlock = recentQuestions.length > 0
    ? `\n\nSTRICT — Do NOT repeat or closely paraphrase ANY of these previously used questions:\n${recentQuestions.map(q => `- ${q}`).join("\n")}\n`
    : "";

  const t0 = Date.now();
  try {
    const response = await getClient().messages.create({
      model: "claude-haiku-5-5",
      max_tokens: 1400,
      messages: [{
        role: "user",
        content: `Today's date is ${dateStr}. Generate exactly 7 DIFFERENT hard numerical trivia questions for a daily number-guessing game.

Requirements for ALL 7 questions:
- Each must be on a COMPLETELY DIFFERENT category — spread across: space/astronomy, geography, biology/animals, history, sports/athletics, engineering/architecture, physics/chemistry
- HARD: requires specialized knowledge or careful estimation — a typical adult should NOT be able to guess within 20% without domain knowledge
- Specific, verifiable facts: obscure measurements, statistics, world records, engineering specs, astronomical data
- NO common knowledge: not "days in a year", "piano keys", "Olympic pool length", "body temperature", "bits in a byte"
- NO questions where players can calculate the answer from basics
- NO ambiguous physics questions: do NOT ask about decibel loudness perception (dB perceived loudness vs intensity are different — always use intensity ratios and state the physical quantity explicitly)
- NO approximate biological/anatomical facts without qualification: add "(approximately)" or a tolerance range in the question text when the answer varies significantly
- All answers must be POSITIVE numbers greater than 0.0001 and less than 100 trillion
- Answers should span wildly different magnitudes across the 7 questions
- Each question must end with a "?"
- No two questions about the same subject${avoidBlock}
Reply ONLY with a valid JSON array of exactly 7 objects, nothing else:
[
  {"question":"...?","answer":42,"unit":"km","hint":"order of magnitude clue, 8-12 words","category":"geography"},
  ...
]`,
      }],
    });

    const text = response.content[0].text.trim();
    const match = text.match(/\[[\s\S]*\]/);
    if (!match) throw new Error("No JSON array");
    const arr = JSON.parse(match[0]);
    if (!Array.isArray(arr) || arr.length < 7) throw new Error("Not enough questions");

    // Validate each question and deduplicate near-similar ones.
    const validated = [];
    const categoryCounts = {};
    for (const d of arr) {
      if (!isValidQuestion(d)) continue;
      // Reject near-duplicates within the batch
      if (validated.some(v => tooSimilar(v.question, d.question))) continue;
      // Soft category balance: allow at most 2 questions per category
      const cat = String(d.category ?? "other").toLowerCase();
      if ((categoryCounts[cat] ?? 0) >= 2) continue;
      categoryCounts[cat] = (categoryCounts[cat] ?? 0) + 1;
      validated.push({
        question: String(d.question),
        answer: Number(d.answer),
        unit: String(d.unit ?? ""),
        hint: String(d.hint ?? ""),
      });
      if (validated.length === 7) break;
    }

    if (validated.length < 7) throw new Error(`Only ${validated.length} valid questions after dedup/validation`);

    logAICall({ scope: `daily:${dateStr}`, latencyMs: Date.now() - t0, generated: arr.length, validated: validated.length });
    return validated;
  } catch (err) {
    logAICall({ scope: `daily:${dateStr}`, latencyMs: Date.now() - t0, generated: 0, validated: 0, error: err.message });
    console.error("AI question generation failed:", err.message);
    return null;
  }
}

// Public API: returns 7 questions for the given date.
// AI-generated when possible; deterministic fallback otherwise.
// Tracks used questions to avoid repeats across days.
async function getDailyQuestionsForDate(dateStr) {
  const recentQuestions = getRecent(dateStr);

  const aiQuestions = await generateDailyQuestionsAI(dateStr, recentQuestions);
  if (aiQuestions) {
    markUsed(dateStr, aiQuestions);
    return aiQuestions;
  }

  // Static fallback: exclude previously used questions, then pick from remainder
  const usedSet = new Set(recentQuestions.map(q => q.trim().toLowerCase()));
  const freshBank = QUESTION_BANK.filter(q => !usedSet.has(q.question.trim().toLowerCase()));
  const fallbackSet = freshBank.length >= 7 ? pickForDate(dateStr, freshBank, 7) : pickForDate(dateStr, QUESTION_BANK, 7);
  markUsed(dateStr, fallbackSet);
  return fallbackSet;
}

// ── Batch question generation for multiplayer games ───────────────────────────
// Generates a batch of unique questions on-demand so the pool stays fresh.

async function generateQuestionsForGame(count = 40) {
  if (!process.env.ANTHROPIC_API_KEY) return [];

  const t0 = Date.now();
  try {
    const response = await getClient().messages.create({
      model: "claude-haiku-5-5",
      max_tokens: 5500,
      messages: [{
        role: "user",
        content: `Generate exactly ${count} unique HARD numerical trivia questions for a multiplayer number-guessing party game. Spread topics evenly across: space/astronomy, geography, biology/animals, history, sports/athletics, music, food/cooking, engineering/architecture, physics/chemistry, economics/technology, medicine/health, world records/extremes, language/culture, environment/oceans, and mathematics.

Rules for every question:
- HARD: a typical adult should NOT be able to guess within 20% without domain knowledge
- Specific verifiable fact — absolutely NOT common knowledge (no "days in a year", "piano keys", "Olympic pool length", "body temperature", "bits in a byte", team sizes)
- NO questions where players can calculate the answer from basics
- NO ambiguous physics questions: state the exact physical quantity (e.g. "sound intensity ratio" not "how much louder"); never mix perceived and objective quantities
- NO approximate facts without qualification: include "(approximately)" or a range in the question when the answer varies significantly across sources
- Answer must be a POSITIVE number greater than 0.0001 and less than 100 trillion
- Each question must end with a "?"
- Players must estimate — exact answers should be non-obvious and require real knowledge
- No duplicate topics within this batch
- Answers should span wildly different magnitudes across the batch
- Maximum 3 questions per category across the whole batch

Reply with ONLY a JSON array, no other text:
[{"question":"...?","answer":123,"unit":"km","hint":"8-12 word order-of-magnitude clue","category":"geography"},...]`,
      }],
    });

    const text = response.content[0].text.trim();
    const match = text.match(/\[[\s\S]*\]/);
    if (!match) return [];
    const arr = JSON.parse(match[0]);
    if (!Array.isArray(arr)) return [];

    // Validate, deduplicate, and enforce category balance.
    const validated = [];
    const categoryCounts = {};
    for (const d of arr) {
      if (!isValidQuestion(d)) continue;
      if (validated.some(v => tooSimilar(v.question, d.question))) continue;
      const cat = String(d.category ?? "other").toLowerCase();
      if ((categoryCounts[cat] ?? 0) >= 3) continue;
      categoryCounts[cat] = (categoryCounts[cat] ?? 0) + 1;
      validated.push({
        question: String(d.question),
        answer: Number(d.answer),
        unit: String(d.unit ?? ""),
        hint: String(d.hint ?? ""),
      });
      if (validated.length === count) break;
    }

    logAICall({ scope: `game:${count}`, latencyMs: Date.now() - t0, generated: arr.length, validated: validated.length });
    return validated;
  } catch (err) {
    logAICall({ scope: `game:${count}`, latencyMs: Date.now() - t0, generated: 0, validated: 0, error: err.message });
    console.error("Game question batch generation failed:", err.message);
    return [];
  }
}

module.exports = { getDailyQuestionsForDate, pickForDate, QUESTION_BANK, generateQuestionsForGame };
