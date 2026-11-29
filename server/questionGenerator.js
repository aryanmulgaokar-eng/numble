const Anthropic = require("@anthropic-ai/sdk");

let client = null;
function getClient() {
  if (!client) client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  return client;
}

const CATEGORIES = [
  "geography", "science", "history", "sports statistics",
  "nature and animals", "technology", "food and cooking",
  "world records", "astronomy", "the human body",
];

const FALLBACK_QUESTIONS = [
  { question: "How many bones are in the adult human body?", answer: 206, unit: "bones", hint: "More than 100, less than 250" },
  { question: "How tall is the Eiffel Tower in meters?", answer: 330, unit: "meters", hint: "About as tall as a 100-story building" },
  { question: "How many countries are there in the world?", answer: 195, unit: "countries", hint: "Close to 200" },
  { question: "In what year was the Great Wall of China construction first begun?", answer: 221, unit: "BC", hint: "In the third century BC" },
  { question: "How many teeth does a healthy adult human have?", answer: 32, unit: "teeth", hint: "Less than 40" },
  { question: "In what year was the first iPhone released?", answer: 2007, unit: "", hint: "Late 2000s" },
  { question: "How many days are in a leap year?", answer: 366, unit: "days", hint: "Just one more than a regular year" },
  { question: "What is the boiling point of water in Celsius?", answer: 100, unit: "°C", hint: "A very round number" },
  { question: "How many players are on a standard soccer team on the field?", answer: 11, unit: "players", hint: "Less than 15" },
  { question: "How long is the Great Wall of China in kilometers?", answer: 21196, unit: "km", hint: "Tens of thousands" },
  { question: "How many muscles are in the human body?", answer: 639, unit: "muscles", hint: "Hundreds — more than 500" },
  { question: "What is the diameter of Earth in kilometers?", answer: 12742, unit: "km", hint: "Around 10,000" },
  { question: "How many calories are in a Big Mac?", answer: 550, unit: "calories", hint: "Between 400 and 700" },
  { question: "How fast can a cheetah run in km/h?", answer: 112, unit: "km/h", hint: "Way faster than a car in a city" },
  { question: "How many steps does a person walk in an average day?", answer: 7500, unit: "steps", hint: "Thousands of steps" },
];

let fallbackIndex = Math.floor(Math.random() * FALLBACK_QUESTIONS.length);

async function generateQuestion() {
  if (!process.env.ANTHROPIC_API_KEY) {
    const q = FALLBACK_QUESTIONS[fallbackIndex % FALLBACK_QUESTIONS.length];
    fallbackIndex++;
    return q;
  }

  const category = CATEGORIES[Math.floor(Math.random() * CATEGORIES.length)];

  try {
    const response = await getClient().messages.create({
      model: "claude-haiku-5-5",
      max_tokens: 200,
      messages: [{
        role: "user",
        content: `Generate a fun trivia question about ${category} that has a specific numerical answer. Reply ONLY with valid JSON and nothing else:
{"question":"...?","answer":42,"unit":"kg","hint":"..."}

Rules:
- answer: a positive finite number (integer or decimal), must be objectively correct
- unit: short label like "km", "people", "years", "kg" — or "" if none needed
- hint: 8-12 word clue about the magnitude/scale to help players ballpark it
- question: specific factual question with one clear answer, ending with ?
- avoid controversial, opinion-based, or approximate figures`,
      }],
    });

    const text = response.content[0].text.trim();
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) throw new Error("No JSON in response");
    const data = JSON.parse(match[0]);
    if (typeof data.answer !== "number" || !isFinite(data.answer) || data.answer <= 0) {
      throw new Error("Invalid answer value");
    }
    return {
      question: String(data.question),
      answer: Number(data.answer),
      unit: String(data.unit ?? ""),
      hint: String(data.hint ?? ""),
    };
  } catch (err) {
    console.error("Question generation failed, using fallback:", err.message);
    const q = FALLBACK_QUESTIONS[fallbackIndex % FALLBACK_QUESTIONS.length];
    fallbackIndex++;
    return q;
  }
}

module.exports = { generateQuestion };
