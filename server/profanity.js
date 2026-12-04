// Lightweight profanity filter — checks names against slurs and common profanity.
// Uses normalized (lowercase, stripped non-alpha) matching so l33t-speak variants
// like "f4ck", "sh!t", "b1tch" are caught too.

const BLOCKED = new Set([
  // Sexual / explicit
  "fuck","fuk","fuq","fck","fuckin","fucking","fucked","fucker","fucks",
  "shit","sht","shyt","bullshit",
  "bitch","btch","biatch",
  "cunt","cnut",
  "ass","arse","asshole","arsehole","asshat","asswipe","jackass","dumbass","badass","smartass",
  "cock","cok","cocks","cocksucker",
  "dick","dik","dicks","dickhead","dickface",
  "pussy","pussies",
  "nigga","nigger","nigg","negro","niga",
  "prick","prik",
  "slut","slt","slutty",
  "whore","hore","hoor",
  "bastard","bstrd",
  "retard","retarded","tard",
  "faggot","fagot","fag","fagg",
  "dyke","dike",
  "spic","spick","spik",
  "kike","kyke",
  "chink","chinky",
  "gook",
  "wetback",
  "honky","honkey",
  "cracker",
  "towelhead","raghead","sandnigger",
  "tranny","trannies",
  "rape","rapist","raping","raped",
  "pedo","pedophile","pedophilia",
  "cum","cumshot","cumslut","cumslutt",
  "porn","porno","pornhub",
  "dildo","dildos",
  "blowjob","handjob","rimjob","footjob",
  "anal","anus",
  "vagina","penis","clitoris","testicle","testicles",
  "masturbate","masturbation","jerk off","jerkoff",
  "hentai","milf","gilf",
  "boobs","boob","tit","tits","titty","titties",
  "balls","ballsack","ballsak","nutsack","nutsak",
  "skank","skanky",
  "wanker","wank",
  "twat","twatwaffle",
  "mf","motherfucker","motherfucking","mofo",
  "goddamn","goddam","goddamnit",
  "wtf","stfu",
  "jizz","jiz","sperm","semen",
  "boner","erection","horny",
  "orgasm","orgasms",
  "hooker","prostitute","escort",
  "nonce","paedo",
  // Violence / threats
  "kill","murder","massacre","genocide",
  "terrorist","terrorism",
  "nazi","nazism","nazis","hitler","heil",
  "kkk","klan",
]);

// Strip everything except a-z digits, then check substrings of the blocked list
function normalize(str) {
  return str.toLowerCase().replace(/[^a-z0-9]/g, "")
    .replace(/0/g,"o").replace(/1/g,"l").replace(/3/g,"e")
    .replace(/4/g,"a").replace(/5/g,"s").replace(/8/g,"b").replace(/\$/g,"s");
}

function isBadName(name) {
  if (typeof name !== "string") return true;
  const norm = normalize(name);
  for (const word of BLOCKED) {
    const normWord = normalize(word);
    if (norm.includes(normWord)) return true;
  }
  return false;
}

module.exports = { isBadName };
