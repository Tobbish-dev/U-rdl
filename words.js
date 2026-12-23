// Sätt till true när du har klistrat in en komplett engelsk ordlista i VALID_GUESSES
const STRICT_DICTIONARY = false;

const SOLUTIONS = [
  "CRANE", "SLATE", "AUDIO", "RAISE", "STARE", "TRACE", "ADIEU", "HEART", "PLANT", "STONE",
  "BRICK", "FLAME", "GHOST", "TRAIN", "CLOUD", "BREAD", "CHAIR", "DREAM", "EARTH", "FROST",
  "GRAPE", "HOUSE", "JUICE", "KNIFE", "LEMON", "MAGIC", "NIGHT", "OCEAN", "PEARL", "QUEEN",
  "RIVER", "SMILE", "TIGER", "UNCLE", "VOICE", "WATER", "YOUTH", "ZEBRA", "APPLE", "BEACH",
  "CROWN", "DANCE", "EAGLE", "FIELD", "GLASS", "HONEY", "IVORY", "JOKER", "KOALA", "LIGHT",
  "MUSIC", "NORTH", "OLIVE", "PIANO", "QUIET", "ROBOT", "SHARK", "TABLE", "URBAN", "VIVID",
  "WHALE", "WORLD", "STORM", "SPARK", "BLADE", "CHEST", "DRIFT", "EMBER", "FORGE", "GLEAM",
  "HAVEN", "INDEX", "JOUST", "KNEEL", "LUNAR", "MIRTH", "NOBLE", "ORBIT", "PRISM", "QUART",
  "REALM", "SOLAR", "THORN", "UNITY", "VAPOR", "WRATH", "YIELD", "ZESTY", "AMBER", "BLOOM",
  "CEDAR", "DELTA", "EPOCH", "FLORA", "GRAIN", "HERON", "INLET", "JEWEL", "KARMA", "LOTUS",
  "MAPLE", "NEXUS", "OPERA", "PLUME", "QUILT", "RIDGE", "SIERA", "TEMPO", "UMBRA", "VALVE",
  "WALTZ", "XENON", "YEARN", "ZONAL", "ACORN", "BASIL", "CHILI", "DONUT", "ELDER", "FUDGE",
  "GINGER".slice(0, 5), "HAZEL", "ICING", "JELLY", "KEBAB", "LATTE", "MANGO", "NACHO", "ONION",
  "PASTA", "QUINO".slice(0, 5), "RAMEN", "SALSA", "TOAST", "UDONS", "VODKA", "WAFER", "YEAST",
  "BRAVE", "CHARM", "DIZZY", "ELITE", "FIERY", "GRAND", "HAPPY", "IDEAL", "JOLLY", "KEENY"
].filter(w => w.length === 5);

const VALID_GUESSES = new Set([
  ...SOLUTIONS
  // Klistra in fler giltiga engelska 5-bokstavsord här när du slår på STRICT_DICTIONARY = true
]);