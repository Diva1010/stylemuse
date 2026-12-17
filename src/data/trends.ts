// Curated trends. No search, no key, no quota: this list ships with the app and is matched against the wardrobe on the device.
// To refresh it: research current trends, edit CURATED_AS_OF and the entries below, rebuild and deploy.
// Each trend says how to find owned pieces (`match`) and carries the pages it was based on (`sources`).
import type { Category } from "../types";

/** Whose fashion a trend comes from; both = unisex. */
export type Audience = "women" | "men";
export type Climate = "cold" | "mild" | "warm";

/** What a piece is drawn as (see components/GarmentArt). */
export type Garment = "coat" | "jacket" | "knit" | "tee" | "shirt" | "jeans" | "trousers" | "skirt" | "boots" | "sneakers" | "bag" | "belt" | "scarf" | "earrings" | "sunglasses" | "necklace";

/** One piece of a trend's outfit. It matches an owned item in one of `categories` that, for EVERY group, mentions at least one term of that group (no groups: any item of that category). */
export interface LookPiece {
  id: string;
  label: string;
  garment: Garment;
  /** Words for the photo search; the label when blank. */
  photo?: string;
  categories: Category[];
  groups: string[][];
  /** The piece the trend is about. */
  hero?: boolean;
}

export interface TrendSource {
  title: string;
  url: string;
}

export interface CuratedTrend {
  id: string;
  name: string;
  what: string;
  howToWear: string;
  lookFor: string;
  /** Words for the card's photo search, e.g. "leopard print coat". */
  photo?: string;
  /** Short category label for the Home card, e.g. "Denim". */
  tag: string;
  /** The outfit that shows the trend: a few named pieces, matched against the wardrobe on the detail page. */
  look: LookPiece[];
  /** Weather it suits; empty means any. */
  climate: Climate[];
  /** Whose fashion it comes from; both = unisex; absent = unisex (live trends). */
  audience?: Audience[];
  /** An owned piece matches when it is in one of `categories` (any, if omitted) and, for EVERY group, mentions at least one term of that group. */
  match: { categories?: Category[]; groups: string[][] };
  sources: TrendSource[];
}

/** YYYY-MM-DD the list was last checked against the sources. */
export const CURATED_AS_OF = "2026-12-14";

const WWW_WINTER = { title: "Who What Wear: winter 2026 trends", url: "https://www.whowhatwear.com/fashion/winter/winter-fashion-trends-2026" };
const WWW_WINTER27 = { title: "Who What Wear: winter 2027 trends", url: "https://www.whowhatwear.com/fashion/trends/winter-2027-trends" };
const WWW_NOW = { title: "Who What Wear: 2027 trends to wear now", url: "https://www.whowhatwear.com/fashion/trends/2027-trends-to-wear-now" };
const MANGO = { title: "Mango: fall-winter 2026-27 trends", url: "https://shop.mango.com/us/en/discover/trends/women/fall-winter-fashion-trends-how-to-stand-out-this-season_bltd1dc684b2b6bb934" };
const W_SS27 = { title: "W Magazine: spring 2027 runway trends", url: "https://www.wmagazine.com/fashion/spring-2027-runway-trends-photos" };
const MC_WINTER = { title: "Marie Claire: winter dressing trends", url: "https://www.marieclaire.com/fashion/anatomy-of-a-season-winter-dressing/" };
const WWW_STREET = { title: "Who What Wear: street style at fashion month", url: "https://www.whowhatwear.com/fashion/street-style/street-style-trends-fall-winter-2027" };
const SABAH = { title: "Daily Sabah: what's next on the streets", url: "https://www.dailysabah.com/life/fashion/from-milan-to-paris-whats-next-on-the-streets/amp" };
const WWW_MILAN = { title: "Who What Wear: Milan spring 2027 trends", url: "https://www.whowhatwear.com/fashion/runway/milan-fashion-week-trends-spring-summer-2027" };
const FU_MENS = { title: "FashionUnited: SS27 menswear shifts", url: "https://fashionunited.com/news/fashion/cultural-shifts-shaping-ss27-menswear/2026060572808" };

const STYLERAVE = { title: "StyleRave: 10 men's fall trends 2026", url: "https://www.stylerave.com/mens-fall-fashion-trends-2026/" };
const HM_MEN = { title: "H&M: men's fall trends 2026", url: "https://www2.hm.com/en_us/editorial/inspiration/men-autumn-trends.html" };
const MANGO_MEN = { title: "Mango: men's fall-winter 2026-27", url: "https://shop.mango.com/us/en/discover/trends/men/mens-style-the-fallwinter-fashion-trends-2026-2027-to-know_bltfe60403e8361a2b5" };
const APE_WINTER = { title: "Ape to Gentleman: men's winter guide 2026", url: "https://www.apetogentleman.com/mens-winter-fashion/" };
const APE_FALL = { title: "Ape to Gentleman: men's fall guide 2026", url: "https://www.apetogentleman.com/the-definitive-mens-fall-fashion-guide-for-year/" };
const FLANNELS_MEN = { title: "Flannels: AW26 men's trend report", url: "https://www.flannels.com/stylenews/fashion/aw26-mens-trend-report" };
const NUMERO_MEN = { title: "Numéro: men's fashion week FW26-27 trends", url: "https://numero.com/en/fashion/fashion-week-en/11-trends-spotted-at-the-fall-winter-2026-2027-mens-fashion-week/" };
const EW_MEN = { title: "Emirates Woman: men's FW26 runway trends", url: "https://emirateswoman.com/?p=267248" };

export const CURATED_TRENDS: CuratedTrend[] = [
  {
    id: "fur-trim",
    audience: ["women"],
    photo: "faux fur collar coat woman winter",
    name: "Fur-trim Coats",
    tag: "Outerwear",
    what: "Coats with a fur collar, cuffs or hem are the winter piece editors keep pointing to.",
    howToWear: "Let the coat lead and keep what is underneath plain.",
    lookFor: "a wool coat with a faux-fur collar or cuffs",
    look: [
      { id: "coat", label: "Faux-fur-trim coat", garment: "coat", categories: ["outerwear"], groups: [["fur", "faux fur", "shearling", "teddy", "fluffy"]], hero: true },
      { id: "knit", label: "Plain knit", garment: "knit", categories: ["top"], groups: [["knit", "sweater", "jumper", "cardigan", "turtleneck", "pullover"]] },
      { id: "trousers", label: "Straight trousers", garment: "trousers", categories: ["bottom"], groups: [["trousers", "pants", "slacks", "straight", "tailored"]] },
      { id: "boots", label: "Simple boots", garment: "boots", categories: ["shoes"], groups: [["boot", "boots", "bootie"]] },
    ],
    climate: ["cold"],
    match: { categories: ["outerwear"], groups: [["fur", "faux fur", "shearling", "teddy", "fluffy"]] },
    sources: [WWW_WINTER, WWW_WINTER27],
  },
  {
    id: "loose-jeans",
    audience: ["women", "men"],
    photo: "wide leg jeans outfit woman",
    name: "Relaxed Denim",
    tag: "Denim",
    what: "Roomy, easy-fitting jeans are replacing skinny and slim cuts, for women's and men's wardrobes alike.",
    howToWear: "Balance the width with something fitted on top.",
    lookFor: "wide-leg, barrel or baggy jeans in a mid or dark wash",
    look: [
      { id: "jeans", label: "Wide-leg jeans", garment: "jeans", categories: ["bottom"], groups: [["jeans", "denim"], ["loose", "baggy", "wide", "relaxed", "oversized", "barrel", "straight"]], hero: true },
      { id: "tee", label: "Fitted top", garment: "tee", categories: ["top"], groups: [] },
      { id: "jacket", label: "Cropped jacket", garment: "jacket", categories: ["outerwear"], groups: [] },
      { id: "sneakers", label: "White sneakers", garment: "sneakers", categories: ["shoes"], groups: [["sneaker", "sneakers", "trainer", "trainers"]] },
      { id: "bag", label: "Shoulder bag", garment: "bag", categories: ["accessory"], groups: [["bag", "tote", "handbag", "purse", "crossbody", "satchel"]] },
    ],
    climate: [],
    match: { categories: ["bottom"], groups: [["jeans", "denim"], ["loose", "baggy", "wide", "relaxed", "oversized", "barrel", "straight"]] },
    sources: [WWW_WINTER27, FU_MENS],
  },
  {
    id: "colour-back",
    audience: ["women"],
    photo: "butter yellow knit sweater woman",
    name: "Butter Yellow & Plum",
    tag: "Colour",
    what: "After seasons of beige, black and grey, colour is returning. Eggplant, butter yellow and baby pink lead the palette.",
    howToWear: "Pick one coloured piece and let neutrals do the rest.",
    lookFor: "a knit or scarf in plum, butter yellow or soft pink",
    look: [
      { id: "yellow", label: "Butter-yellow knit", garment: "knit", categories: ["top"], groups: [["yellow", "butter"]], hero: true },
      { id: "plum", label: "Plum or pink accent", photo: "plum scarf", garment: "scarf", categories: ["accessory", "top"], groups: [["purple", "lavender", "plum", "eggplant", "violet", "pink"]] },
      { id: "skirt", label: "White midi skirt", garment: "skirt", categories: ["bottom"], groups: [["skirt"]] },
      { id: "flats", label: "Neutral flats", photo: "ballet flats", garment: "sneakers", categories: ["shoes"], groups: [["flat", "flats", "ballet", "loafer", "loafers"]] },
    ],
    climate: [],
    match: { groups: [["purple", "lavender", "plum", "eggplant", "violet", "yellow", "butter", "pink"]] },
    sources: [MANGO, SABAH, WWW_WINTER27],
  },
  {
    id: "animal-print",
    audience: ["women"],
    photo: "leopard print coat woman",
    name: "Animal Print",
    tag: "Print",
    what: "Leopard and other animal prints are showing up on coats, scarves and bags and are expected to stay into 2027.",
    howToWear: "Treat it as a neutral: one printed piece, solid colours around it.",
    lookFor: "a leopard or zebra coat, scarf or belt",
    look: [
      { id: "coat", label: "Leopard coat", garment: "coat", categories: ["outerwear"], groups: [["leopard", "zebra", "animal", "snake", "cheetah", "giraffe"]], hero: true },
      { id: "knit", label: "Black knit", garment: "knit", categories: ["top"], groups: [["knit", "sweater", "jumper", "turtleneck", "pullover"]] },
      { id: "jeans", label: "Dark jeans", garment: "jeans", categories: ["bottom"], groups: [["jeans", "denim"]] },
      { id: "boots", label: "Black boots", garment: "boots", categories: ["shoes"], groups: [["boot", "boots", "bootie"]] },
    ],
    climate: ["cold", "mild"],
    match: { groups: [["leopard", "zebra", "animal", "snake", "cheetah", "cow print", "giraffe"]] },
    sources: [WWW_NOW, WWW_WINTER27],
  },
  {
    id: "plaid",
    audience: ["women", "men"],
    photo: "plaid flannel shirt layered outfit woman",
    name: "Plaid Layering",
    tag: "Pattern",
    what: "Plaid shirts and every kind of check, from houndstooth to tartan, are on street style and spring 2027 runways.",
    howToWear: "Wear a plaid shirt open over a plain tee.",
    lookFor: "a plaid overshirt or a check skirt",
    look: [
      { id: "shirt", label: "Plaid overshirt", garment: "shirt", categories: ["top", "outerwear"], groups: [["plaid", "check", "checked", "tartan", "houndstooth", "gingham", "flannel"]], hero: true },
      { id: "tee", label: "White tee", garment: "tee", categories: ["top"], groups: [["tee", "t-shirt", "tank", "shirt", "top"]] },
      { id: "jeans", label: "Straight jeans", garment: "jeans", categories: ["bottom"], groups: [["jeans", "denim"]] },
      { id: "boots", label: "Ankle boots", garment: "boots", categories: ["shoes"], groups: [["boot", "boots", "bootie"]] },
    ],
    climate: ["cold", "mild"],
    match: { groups: [["plaid", "check", "checked", "tartan", "houndstooth", "gingham", "flannel"]] },
    sources: [WWW_STREET, W_SS27],
  },
  {
    id: "waist-belts",
    audience: ["women"],
    photo: "belted coat woman leather belt",
    name: "Waist Belts",
    tag: "Accessory",
    what: "A belt that defines the waist is one of the easiest ways to update an outfit you already own.",
    howToWear: "Cinch a long cardigan, coat, shirt or dress.",
    lookFor: "a leather belt with a simple buckle",
    look: [
      { id: "belt", label: "Leather belt", garment: "belt", categories: ["accessory"], groups: [["belt"]], hero: true },
      { id: "coat", label: "Long coat or cardigan", photo: "long wool coat", garment: "coat", categories: ["outerwear"], groups: [["coat", "cardigan", "trench", "duster", "robe"]] },
      { id: "trousers", label: "Wide trousers", garment: "trousers", categories: ["bottom"], groups: [["trousers", "pants", "slacks", "wide"]] },
      { id: "boots", label: "Boots", garment: "boots", categories: ["shoes"], groups: [["boot", "boots", "bootie"]] },
    ],
    climate: [],
    match: { categories: ["accessory"], groups: [["belt"]] },
    sources: [WWW_NOW],
  },
  {
    id: "skirts",
    audience: ["women"],
    photo: "midi skirt boots outfit woman",
    name: "Midi Skirts",
    tag: "Skirts",
    what: "Skirts were the headline of the Milan spring 2027 shows after seasons dominated by trousers.",
    howToWear: "Pair a midi skirt with a knit and boots now, a tee and flats later.",
    lookFor: "a midi skirt in a solid colour or a check",
    look: [
      { id: "skirt", label: "Midi skirt", garment: "skirt", categories: ["bottom"], groups: [["skirt"]], hero: true },
      { id: "knit", label: "Fitted knit", garment: "knit", categories: ["top"], groups: [["knit", "sweater", "jumper", "cardigan", "turtleneck", "pullover"]] },
      { id: "boots", label: "Boots", garment: "boots", categories: ["shoes"], groups: [["boot", "boots", "bootie"]] },
      { id: "bag", label: "Small bag", garment: "bag", categories: ["accessory"], groups: [["bag", "tote", "handbag", "purse", "crossbody", "clutch"]] },
    ],
    climate: [],
    match: { categories: ["bottom"], groups: [["skirt"]] },
    sources: [WWW_MILAN, SABAH],
  },
  {
    id: "rich-fabrics",
    audience: ["women"],
    photo: "brocade jacket woman",
    name: "Rich Fabrics",
    tag: "Fabric",
    what: "Ornate fabrics (jacquard coats, brocade jackets, lace and satin) are the winter 2026 take on dressing up.",
    howToWear: "Wear one rich piece with plain basics.",
    lookFor: "a jacquard or brocade jacket, or a lace top",
    look: [
      { id: "jacket", label: "Brocade jacket", garment: "jacket", categories: ["outerwear", "top"], groups: [["jacquard", "brocade", "lace", "satin", "embroidered", "beaded", "sequin"]], hero: true },
      { id: "tee", label: "Plain tee", garment: "tee", categories: ["top"], groups: [["tee", "t-shirt", "tank", "top"]] },
      { id: "jeans", label: "Dark jeans", garment: "jeans", categories: ["bottom"], groups: [["jeans", "denim"]] },
      { id: "boots", label: "Heeled boots", garment: "boots", categories: ["shoes"], groups: [["boot", "boots", "bootie", "heel", "heels"]] },
    ],
    climate: ["cold", "mild"],
    match: { groups: [["jacquard", "brocade", "lace", "satin", "embroidered", "beaded", "sequin"]] },
    sources: [MC_WINTER, MANGO],
  },
  {
    id: "overcoat",
    audience: ["men"],
    name: "Wool Overcoats",
    tag: "Outerwear",
    what: "The tailored wool Chesterfield overcoat is back on the runways and is the polish piece of the season.",
    howToWear: "Wear it over a knit and straight trousers and let the coat lead.",
    lookFor: "a tailored wool overcoat in charcoal, camel or black",
    look: [
      { id: "coat", label: "Wool overcoat", garment: "coat", categories: ["outerwear"], groups: [["overcoat", "chesterfield", "topcoat", "wool coat", "coat"]], hero: true },
      { id: "knit", label: "Turtleneck or fine knit", garment: "knit", categories: ["top"], groups: [["turtleneck", "knit", "sweater", "jumper", "pullover"]] },
      { id: "trousers", label: "Straight trousers", garment: "trousers", categories: ["bottom"], groups: [["trousers", "pants", "slacks", "straight", "tailored"]] },
      { id: "boots", label: "Leather boots", garment: "boots", categories: ["shoes"], groups: [["boot", "boots"]] },
    ],
    climate: ["cold"],
    match: { categories: ["outerwear"], groups: [["overcoat", "chesterfield", "topcoat", "wool"]] },
    sources: [STYLERAVE, APE_WINTER],
  },
  {
    id: "go-wide",
    audience: ["men"],
    name: "Go Wide",
    tag: "Fit",
    what: "Trousers, shirts, tees and blazers are all cut loose and wide this season.",
    howToWear: "Pair one wide piece with something more fitted so the shape looks intentional.",
    lookFor: "wide-leg trousers with an oversized tee or overshirt",
    look: [
      { id: "trousers", label: "Wide-leg trousers", garment: "trousers", categories: ["bottom"], groups: [["trousers", "pants", "slacks"], ["wide", "loose", "relaxed", "baggy", "oversized"]], hero: true },
      { id: "tee", label: "Oversized tee", garment: "tee", categories: ["top"], groups: [["oversized", "boxy", "loose", "relaxed"]] },
      { id: "shirt", label: "Overshirt", garment: "shirt", categories: ["top", "outerwear"], groups: [["overshirt", "shirt", "flannel", "oxford"]] },
      { id: "sneakers", label: "Clean sneakers", garment: "sneakers", categories: ["shoes"], groups: [["sneaker", "sneakers", "trainer", "trainers"]] },
    ],
    climate: [],
    match: { categories: ["bottom"], groups: [["trousers", "pants", "slacks"], ["wide", "loose", "relaxed", "baggy", "oversized"]] },
    sources: [APE_FALL, FLANNELS_MEN],
  },
  {
    id: "leather-denim",
    audience: ["men"],
    name: "Washed Leather & Loose Denim",
    tag: "Outerwear",
    what: "Worn-in leather jackets over loose denim give the street end of the season a lived-in look.",
    howToWear: "Keep the tee plain and let the leather and the denim do the talking.",
    lookFor: "a washed or distressed leather jacket and loose jeans",
    look: [
      { id: "jacket", label: "Washed leather jacket", garment: "jacket", categories: ["outerwear"], groups: [["leather"]], hero: true },
      { id: "jeans", label: "Loose jeans", garment: "jeans", categories: ["bottom"], groups: [["jeans", "denim"], ["loose", "baggy", "wide", "relaxed", "straight"]] },
      { id: "tee", label: "Plain tee", garment: "tee", categories: ["top"], groups: [] },
      { id: "boots", label: "Worn-in boots", garment: "boots", categories: ["shoes"], groups: [["boot", "boots"]] },
    ],
    climate: ["cold", "mild"],
    match: { categories: ["outerwear"], groups: [["leather"]] },
    sources: [HM_MEN, MANGO_MEN],
  },
  {
    id: "earth-knits",
    audience: ["men"],
    name: "Heavy Earth-tone Knits",
    tag: "Knitwear",
    what: "Heavier knitwear in a narrow palette of chocolate, taupe and ecru is the season's warm layer.",
    howToWear: "Keep the knit chunky and the rest of the outfit simple and tonal.",
    lookFor: "a chunky knit in brown, taupe or cream",
    look: [
      { id: "knit", label: "Chunky earth-tone knit", garment: "knit", categories: ["top"], groups: [["knit", "sweater", "jumper", "pullover", "cardigan"], ["brown", "chocolate", "taupe", "ecru", "cream", "beige", "tan"]], hero: true },
      { id: "trousers", label: "Tapered trousers", garment: "trousers", categories: ["bottom"], groups: [["trousers", "pants", "slacks", "tapered", "corduroy"]] },
      { id: "scarf", label: "Wool scarf", garment: "scarf", categories: ["accessory"], groups: [["scarf", "scarves"]] },
      { id: "boots", label: "Suede boots", garment: "boots", categories: ["shoes"], groups: [["boot", "boots"]] },
    ],
    climate: ["cold"],
    match: { categories: ["top"], groups: [["knit", "sweater", "jumper", "pullover", "cardigan"], ["brown", "chocolate", "taupe", "ecru", "cream", "beige", "tan"]] },
    sources: [HM_MEN, MANGO_MEN],
  },
  {
    id: "soft-tailoring",
    audience: ["men"],
    name: "Soft Tailoring",
    tag: "Tailoring",
    what: "Suiting has stopped being formal: unstructured blazers, cut long and loose, are worn over a T-shirt with sneakers.",
    howToWear: "Wear the blazer and trousers as a matching set but dress the set down with a tee and sneakers.",
    lookFor: "an unstructured blazer with matching pleated trousers",
    look: [
      { id: "blazer", label: "Unstructured blazer", garment: "jacket", categories: ["outerwear"], groups: [["blazer", "suit jacket", "sport coat"]], hero: true },
      { id: "trousers", label: "Pleated trousers", garment: "trousers", categories: ["bottom"], groups: [["trousers", "pants", "slacks", "pleated", "tailored"]] },
      { id: "tee", label: "Plain tee", garment: "tee", categories: ["top"], groups: [] },
      { id: "sneakers", label: "Clean sneakers", garment: "sneakers", categories: ["shoes"], groups: [["sneaker", "sneakers", "trainer", "trainers", "loafer", "loafers"]] },
    ],
    climate: [],
    match: { categories: ["outerwear"], groups: [["blazer", "suit jacket", "sport coat"]] },
    sources: [HM_MEN, FLANNELS_MEN],
  },
  {
    id: "retro-sport",
    audience: ["men"],
    name: "Retro Sportswear",
    tag: "Sportswear",
    what: "Retro athletic pieces in nylon and jersey, including tracksuits, showed up across the men's shows.",
    howToWear: "Mix one sporty piece with tailored or plain basics instead of wearing the full tracksuit.",
    lookFor: "a nylon track jacket and retro runners",
    look: [
      { id: "track", label: "Nylon track jacket", garment: "jacket", categories: ["outerwear"], groups: [["track", "nylon", "windbreaker", "zip"]], hero: true },
      { id: "pants", label: "Track pants", garment: "trousers", categories: ["bottom"], groups: [["track", "jogger", "joggers", "sweatpants"]] },
      { id: "tee", label: "Jersey tee", garment: "tee", categories: ["top"], groups: [] },
      { id: "runners", label: "Retro runners", garment: "sneakers", categories: ["shoes"], groups: [["sneaker", "sneakers", "trainer", "trainers", "runner", "runners"]] },
    ],
    climate: [],
    match: { categories: ["outerwear"], groups: [["track", "nylon", "windbreaker"]] },
    sources: [HM_MEN, NUMERO_MEN],
  },
  {
    id: "statement-scarf",
    audience: ["men"],
    name: "The Statement Scarf",
    tag: "Accessories",
    what: "The winter scarf has stepped out from under the coat to become the defining part of the outfit.",
    howToWear: "Pick a chunky or patterned scarf and keep the coat and knit underneath quiet.",
    lookFor: "a chunky wool or patterned scarf",
    look: [
      { id: "scarf", label: "Chunky wool scarf", garment: "scarf", categories: ["accessory"], groups: [["scarf", "scarves"]], hero: true },
      { id: "coat", label: "Plain overcoat", garment: "coat", categories: ["outerwear"], groups: [["coat", "overcoat", "topcoat"]] },
      { id: "knit", label: "Fine knit", garment: "knit", categories: ["top"], groups: [["knit", "sweater", "jumper", "turtleneck"]] },
      { id: "boots", label: "Leather boots", garment: "boots", categories: ["shoes"], groups: [["boot", "boots"]] },
    ],
    climate: ["cold"],
    match: { categories: ["accessory"], groups: [["scarf", "scarves"]] },
    sources: [EW_MEN, APE_WINTER],
  },
];

/** A sticker for each kind of piece: shown while a photo loads, or when there is no photo key. */
export const GARMENT_EMOJI: Record<Garment, string> = {
  coat: "🧥",
  jacket: "🧥",
  knit: "👚",
  tee: "👕",
  shirt: "👔",
  jeans: "👖",
  trousers: "👖",
  skirt: "👗",
  boots: "👢",
  sneakers: "👟",
  bag: "👜",
  belt: "🪢",
  scarf: "🧣",
  earrings: "💎",
  sunglasses: "🕶️",
  necklace: "📿",
};
