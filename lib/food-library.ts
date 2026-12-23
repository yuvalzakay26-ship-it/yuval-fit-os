// The built-in foods: names, categories and photos. Nutrition values per 100 g are in
// lib/food-nutrition.ts, by food id; foods without a reliable source have none there.
// See docs/FOOD_DATABASE.md. Never rename an id: diary entries and saved values use it.
//
// Photos live under `public/food/<category>/<slug>.webp`, produced by
// `scripts/import-food-images.mjs`. See `docs/FOOD_MEDIA_IMPORT.md`.

export type FoodCategory =
  | "proteins"
  | "carbs"
  | "vegetables"
  | "fruits"
  | "fats"
  | "salads"
  | "israeli-food"
  | "full-meals"
  | "snacks"
  | "drinks"
  | "breakfast"
  | "dairy"
  | "other";

export interface FoodLibraryItem {
  id: string;
  nameHe: string;
  nameEn?: string;
  category: FoodCategory;
  /** Public path to the food image, e.g. `/food/breakfast/shakshuka.webp`. */
  imagePath?: string;
}

/** Hebrew labels for each category, used by the library UI. */
export const FOOD_CATEGORY_LABELS: Record<FoodCategory, string> = {
  proteins: "חלבונים",
  carbs: "פחמימות",
  vegetables: "ירקות",
  fruits: "פירות",
  fats: "שומנים",
  salads: "סלטים",
  "israeli-food": "אוכל ישראלי",
  "full-meals": "ארוחות מלאות",
  snacks: "חטיפים",
  drinks: "שתייה",
  breakfast: "ארוחת בוקר",
  dairy: "מוצרי חלב",
  other: "אחר",
};

export const FOOD_LIBRARY: FoodLibraryItem[] = [
  {
    id: "avocado-and-egg-toast",
    nameHe: "טוסט אבוקדו וביצה",
    nameEn: "Avocado and Egg Toast",
    category: "breakfast",
    imagePath: "/food/breakfast/avocado-and-egg-toast.webp",
  },
  {
    id: "bagel-with-cheese-and-vegetables",
    nameHe: "בייגל עם גבינה וירקות",
    nameEn: "Bagel with Cheese and Vegetables",
    category: "breakfast",
    imagePath: "/food/breakfast/bagel-with-cheese-and-vegetables.webp",
  },
  {
    id: "boiled-eggs",
    nameHe: "ביצים קשות",
    nameEn: "Boiled Eggs",
    category: "breakfast",
    imagePath: "/food/breakfast/boiled-eggs.webp",
  },
  {
    id: "cereal-with-milk",
    nameHe: "דגני בוקר עם חלב",
    nameEn: "Cereal with Milk",
    category: "breakfast",
    imagePath: "/food/breakfast/cereal-with-milk.webp",
  },
  {
    id: "cheese-and-vegetable-sandwich",
    nameHe: "כריך גבינה וירקות",
    nameEn: "Cheese and Vegetable Sandwich",
    category: "breakfast",
    imagePath: "/food/breakfast/cheese-and-vegetable-sandwich.webp",
  },
  {
    id: "cottage-cheese-with-vegetables",
    nameHe: "קוטג׳ עם ירקות",
    nameEn: "Cottage Cheese with Vegetables",
    category: "breakfast",
    imagePath: "/food/breakfast/cottage-cheese-with-vegetables.webp",
  },
  {
    id: "fried-egg",
    nameHe: "ביצת עין",
    nameEn: "Fried Egg",
    category: "breakfast",
    imagePath: "/food/breakfast/fried-egg.webp",
  },
  {
    id: "fruit-bowl-with-yogurt",
    nameHe: "קערת פירות עם יוגורט",
    nameEn: "Fruit Bowl with Yogurt",
    category: "breakfast",
    imagePath: "/food/breakfast/fruit-bowl-with-yogurt.webp",
  },
  {
    id: "oatmeal",
    nameHe: "דייסת שיבולת שועל מבושלת",
    nameEn: "Oatmeal",
    category: "breakfast",
    // Plain, like its values. The other oatmeal photo has fruit; old entries still use it.
    imagePath: "/food/carbs/oats.webp",
  },
  {
    id: "omelet",
    nameHe: "חביתה",
    nameEn: "Omelet",
    category: "breakfast",
    imagePath: "/food/breakfast/omelet.webp",
  },
  {
    id: "omelet-sandwich",
    nameHe: "כריך חביתה",
    nameEn: "Omelet Sandwich",
    category: "breakfast",
    imagePath: "/food/breakfast/omelet-sandwich.webp",
  },
  {
    id: "omelet-toast",
    nameHe: "טוסט חביתה",
    nameEn: "Omelet Toast",
    category: "breakfast",
    imagePath: "/food/breakfast/omelet-toast.webp",
  },
  {
    id: "protein-pancakes",
    nameHe: "פנקייק חלבון",
    nameEn: "Protein Pancakes",
    category: "breakfast",
    imagePath: "/food/breakfast/protein-pancakes.webp",
  },
  {
    id: "shakshuka",
    nameHe: "שקשוקה",
    nameEn: "Shakshuka",
    category: "breakfast",
    imagePath: "/food/breakfast/shakshuka.webp",
  },
  {
    id: "tuna-sandwich",
    nameHe: "כריך טונה",
    nameEn: "Tuna Sandwich",
    category: "breakfast",
    imagePath: "/food/breakfast/tuna-sandwich.webp",
  },
  {
    id: "vegetable-omelet",
    nameHe: "חביתת ירקות",
    nameEn: "Vegetable Omelet",
    category: "breakfast",
    imagePath: "/food/breakfast/vegetable-omelet.webp",
  },
  {
    id: "white-cheese-with-vegetables",
    nameHe: "גבינה לבנה עם ירקות",
    nameEn: "White Cheese with Vegetables",
    category: "breakfast",
    imagePath: "/food/breakfast/white-cheese-with-vegetables.webp",
  },
  {
    id: "whole-wheat-bread-with-peanut-butter",
    nameHe: "לחם מלא עם חמאת בוטנים",
    nameEn: "Whole Wheat Bread with Peanut Butter",
    category: "breakfast",
    imagePath: "/food/breakfast/whole-wheat-bread-with-peanut-butter.webp",
  },
  {
    id: "yellow-cheese-toast",
    nameHe: "טוסט גבינה צהובה",
    nameEn: "Yellow Cheese Toast",
    category: "breakfast",
    imagePath: "/food/breakfast/yellow-cheese-toast.webp",
  },
  {
    id: "yogurt-with-granola-and-fruit",
    nameHe: "יוגורט עם גרנולה ופירות",
    nameEn: "Yogurt with Granola and Fruit",
    category: "breakfast",
    imagePath: "/food/breakfast/yogurt-with-granola-and-fruit.webp",
  },

  // Proteins set imported in Phase 3.12. Macros are deliberately omitted — the
  // user enters them per portion. `id` mirrors the image slug, except where a
  // slug already exists in another category (boiled-eggs also lives under
  // breakfast), in which case the id is category-qualified to stay globally
  // unique. See docs/FOOD_MEDIA_IMPORT.md.
  {
    id: "baked-salmon",
    nameHe: "סלמון אפוי",
    nameEn: "Baked Salmon",
    category: "proteins",
    imagePath: "/food/proteins/baked-salmon.webp",
  },
  {
    id: "beef-meatballs",
    nameHe: "קציצות בקר",
    nameEn: "Beef Meatballs",
    category: "proteins",
    imagePath: "/food/proteins/beef-meatballs.webp",
  },
  {
    id: "beef-steak",
    nameHe: "סטייק בקר",
    nameEn: "Beef Steak",
    category: "proteins",
    imagePath: "/food/proteins/beef-steak.webp",
  },
  {
    id: "boiled-eggs-proteins",
    nameHe: "ביצים קשות",
    nameEn: "Boiled Eggs",
    category: "proteins",
    imagePath: "/food/proteins/boiled-eggs.webp",
  },
  {
    id: "chicken-meatballs",
    nameHe: "קציצות עוף",
    nameEn: "Chicken Meatballs",
    category: "proteins",
    imagePath: "/food/proteins/chicken-meatballs.webp",
  },
  {
    id: "chicken-schnitzel",
    nameHe: "שניצל עוף",
    nameEn: "Chicken Schnitzel",
    category: "proteins",
    imagePath: "/food/proteins/chicken-schnitzel.webp",
  },
  {
    id: "cooked-chickpeas",
    nameHe: "חומוס מבושל",
    nameEn: "Cooked Chickpeas",
    category: "proteins",
    imagePath: "/food/proteins/cooked-chickpeas.webp",
  },
  {
    id: "cooked-lentils",
    nameHe: "עדשים מבושלות",
    nameEn: "Cooked Lentils",
    category: "proteins",
    imagePath: "/food/proteins/cooked-lentils.webp",
  },
  {
    id: "cooked-white-beans",
    nameHe: "שעועית לבנה מבושלת",
    nameEn: "Cooked White Beans",
    category: "proteins",
    imagePath: "/food/proteins/cooked-white-beans.webp",
  },
  {
    id: "cottage-cheese",
    nameHe: "גבינת קוטג׳ 4%",
    nameEn: "Cottage Cheese, 4% Fat",
    category: "proteins",
    imagePath: "/food/proteins/cottage-cheese.webp",
  },
  {
    id: "cottage-cheese-2",
    nameHe: "גבינת קוטג׳ 2%",
    nameEn: "Cottage Cheese, 2% Fat",
    category: "proteins",
    imagePath: "/food/proteins/cottage-cheese.webp",
  },
  {
    id: "cottage-cheese-1",
    nameHe: "גבינת קוטג׳ 1%",
    nameEn: "Cottage Cheese, 1% Fat",
    category: "proteins",
    imagePath: "/food/proteins/cottage-cheese.webp",
  },
  {
    id: "grilled-chicken-breast",
    nameHe: "חזה עוף בגריל",
    nameEn: "Grilled Chicken Breast",
    category: "proteins",
    imagePath: "/food/proteins/grilled-chicken-breast.webp",
  },
  {
    id: "grilled-chicken-thighs",
    nameHe: "ירכי עוף בגריל",
    nameEn: "Grilled Chicken Thighs",
    category: "proteins",
    imagePath: "/food/proteins/grilled-chicken-thighs.webp",
  },
  {
    id: "homemade-burger-patty",
    nameHe: "קציצת המבורגר ביתית",
    nameEn: "Homemade Burger Patty",
    category: "proteins",
    imagePath: "/food/proteins/homemade-burger-patty.webp",
  },
  {
    id: "seared-tofu",
    nameHe: "טופו צרוב",
    nameEn: "Seared Tofu",
    category: "proteins",
    imagePath: "/food/proteins/seared-tofu.webp",
  },
  {
    id: "tuna-plate",
    nameHe: "צלחת טונה",
    nameEn: "Tuna Plate",
    category: "proteins",
    imagePath: "/food/proteins/tuna-plate.webp",
  },
  {
    id: "tuna-salad",
    nameHe: "סלט טונה",
    nameEn: "Tuna Salad",
    category: "proteins",
    imagePath: "/food/proteins/tuna-salad.webp",
  },
  {
    id: "turkey-breast-slices",
    nameHe: "פרוסות חזה הודו",
    nameEn: "Turkey Breast Slices",
    category: "proteins",
    imagePath: "/food/proteins/turkey-breast-slices.webp",
  },
  {
    id: "white-cheese",
    nameHe: "גבינה לבנה",
    nameEn: "White Cheese",
    category: "proteins",
    imagePath: "/food/proteins/white-cheese.webp",
  },
  {
    id: "white-fish-fillet",
    nameHe: "פילה דג לבן",
    nameEn: "White Fish Fillet",
    category: "proteins",
    imagePath: "/food/proteins/white-fish-fillet.webp",
  },

  // Carbs & side dishes set imported in Phase 3.13. Macros are deliberately
  // omitted — the user enters them per portion. `id` mirrors the image slug;
  // none of these slugs collide with existing breakfast/proteins ids. See
  // docs/FOOD_MEDIA_IMPORT.md.
  {
    id: "baked-potato",
    nameHe: "תפוח אדמה אפוי",
    nameEn: "Baked Potato",
    category: "carbs",
    imagePath: "/food/carbs/baked-potato.webp",
  },
  {
    id: "brown-rice",
    nameHe: "אורז מלא",
    nameEn: "Brown Rice",
    category: "carbs",
    imagePath: "/food/carbs/brown-rice.webp",
  },
  {
    id: "corn",
    nameHe: "תירס",
    nameEn: "Corn",
    category: "carbs",
    imagePath: "/food/carbs/corn.webp",
  },
  {
    id: "couscous",
    nameHe: "קוסקוס",
    nameEn: "Couscous",
    category: "carbs",
    imagePath: "/food/carbs/couscous.webp",
  },
  {
    id: "crackers",
    nameHe: "קרקרים",
    nameEn: "Crackers",
    category: "carbs",
    imagePath: "/food/carbs/crackers.webp",
  },
  {
    id: "granola",
    nameHe: "גרנולה",
    nameEn: "Granola",
    category: "carbs",
    imagePath: "/food/carbs/granola.webp",
  },
  {
    id: "laffa-bread",
    nameHe: "לאפה",
    nameEn: "Laffa Bread",
    category: "carbs",
    imagePath: "/food/carbs/laffa-bread.webp",
  },
  {
    id: "mashed-potatoes",
    nameHe: "פירה",
    nameEn: "Mashed Potatoes",
    category: "carbs",
    imagePath: "/food/carbs/mashed-potatoes.webp",
  },
  {
    id: "oats",
    nameHe: "שיבולת שועל יבשה",
    nameEn: "Dry Oats",
    category: "carbs",
  },
  {
    id: "pasta",
    nameHe: "פסטה",
    nameEn: "Pasta",
    category: "carbs",
    imagePath: "/food/carbs/pasta.webp",
  },
  {
    id: "pita-bread",
    nameHe: "פיתה",
    nameEn: "Pita Bread",
    category: "carbs",
    imagePath: "/food/carbs/pita-bread.webp",
  },
  {
    id: "ptitim",
    nameHe: "פתיתים",
    nameEn: "Ptitim",
    category: "carbs",
    imagePath: "/food/carbs/ptitim.webp",
  },
  {
    id: "quinoa",
    nameHe: "קינואה",
    nameEn: "Quinoa",
    category: "carbs",
    imagePath: "/food/carbs/quinoa.webp",
  },
  {
    id: "rice-cakes",
    nameHe: "פריכיות אורז",
    nameEn: "Rice Cakes",
    category: "carbs",
    imagePath: "/food/carbs/rice-cakes.webp",
  },
  {
    id: "roasted-sweet-potato",
    nameHe: "בטטה צלויה",
    nameEn: "Roasted Sweet Potato",
    category: "carbs",
    imagePath: "/food/carbs/roasted-sweet-potato.webp",
  },
  {
    id: "tortilla",
    nameHe: "טורטייה",
    nameEn: "Tortilla",
    category: "carbs",
    imagePath: "/food/carbs/tortilla.webp",
  },
  {
    id: "white-rice",
    nameHe: "אורז לבן",
    nameEn: "White Rice",
    category: "carbs",
    imagePath: "/food/carbs/white-rice.webp",
  },
  {
    id: "whole-wheat-bread",
    nameHe: "לחם מלא",
    nameEn: "Whole Wheat Bread",
    category: "carbs",
    imagePath: "/food/carbs/whole-wheat-bread.webp",
  },
  {
    id: "whole-wheat-pasta",
    nameHe: "פסטה מלאה",
    nameEn: "Whole Wheat Pasta",
    category: "carbs",
    imagePath: "/food/carbs/whole-wheat-pasta.webp",
  },

  // Vegetables set imported in Phase 3.14. Macros are deliberately omitted —
  // the user enters them per portion. `id` mirrors the image slug; none of
  // these slugs collide with existing breakfast/proteins/carbs ids. See
  // docs/FOOD_MEDIA_IMPORT.md.
  {
    id: "avocado",
    nameHe: "אבוקדו",
    nameEn: "Avocado",
    category: "vegetables",
    imagePath: "/food/vegetables/avocado.webp",
  },
  {
    id: "beetroot",
    nameHe: "סלק",
    nameEn: "Beetroot",
    category: "vegetables",
    imagePath: "/food/vegetables/beetroot.webp",
  },
  {
    id: "broccoli",
    nameHe: "ברוקולי",
    nameEn: "Broccoli",
    category: "vegetables",
    imagePath: "/food/vegetables/broccoli.webp",
  },
  {
    id: "cabbage",
    nameHe: "כרוב",
    nameEn: "Cabbage",
    category: "vegetables",
    imagePath: "/food/vegetables/cabbage.webp",
  },
  {
    id: "carrot",
    nameHe: "גזר",
    nameEn: "Carrot",
    category: "vegetables",
    imagePath: "/food/vegetables/carrot.webp",
  },
  {
    id: "cauliflower",
    nameHe: "כרובית",
    nameEn: "Cauliflower",
    category: "vegetables",
    imagePath: "/food/vegetables/cauliflower.webp",
  },
  {
    id: "cucumber",
    nameHe: "מלפפון",
    nameEn: "Cucumber",
    category: "vegetables",
    imagePath: "/food/vegetables/cucumber.webp",
  },
  {
    id: "eggplant",
    nameHe: "חציל",
    nameEn: "Eggplant",
    category: "vegetables",
    imagePath: "/food/vegetables/eggplant.webp",
  },
  {
    id: "green-beans",
    nameHe: "שעועית ירוקה",
    nameEn: "Green Beans",
    category: "vegetables",
    imagePath: "/food/vegetables/green-beans.webp",
  },
  {
    id: "lettuce",
    nameHe: "חסה",
    nameEn: "Lettuce",
    category: "vegetables",
    imagePath: "/food/vegetables/lettuce.webp",
  },
  {
    id: "mixed-vegetables",
    nameHe: "ירקות מעורבים",
    nameEn: "Mixed Vegetables",
    category: "vegetables",
    imagePath: "/food/vegetables/mixed-vegetables.webp",
  },
  {
    id: "mushrooms",
    nameHe: "פטריות",
    nameEn: "Mushrooms",
    category: "vegetables",
    imagePath: "/food/vegetables/mushrooms.webp",
  },
  {
    id: "onion",
    nameHe: "בצל",
    nameEn: "Onion",
    category: "vegetables",
    imagePath: "/food/vegetables/onion.webp",
  },
  {
    id: "peas",
    nameHe: "אפונה",
    nameEn: "Peas",
    category: "vegetables",
    imagePath: "/food/vegetables/peas.webp",
  },
  {
    id: "red-bell-pepper",
    nameHe: "פלפל אדום",
    nameEn: "Red Bell Pepper",
    category: "vegetables",
    imagePath: "/food/vegetables/red-bell-pepper.webp",
  },
  {
    id: "red-cabbage",
    nameHe: "כרוב אדום",
    nameEn: "Red Cabbage",
    category: "vegetables",
    imagePath: "/food/vegetables/red-cabbage.webp",
  },
  {
    id: "spinach",
    nameHe: "תרד",
    nameEn: "Spinach",
    category: "vegetables",
    imagePath: "/food/vegetables/spinach.webp",
  },
  {
    id: "tomato",
    nameHe: "עגבנייה",
    nameEn: "Tomato",
    category: "vegetables",
    imagePath: "/food/vegetables/tomato.webp",
  },
  {
    id: "yellow-bell-pepper",
    nameHe: "פלפל צהוב",
    nameEn: "Yellow Bell Pepper",
    category: "vegetables",
    imagePath: "/food/vegetables/yellow-bell-pepper.webp",
  },
  {
    id: "zucchini",
    nameHe: "קישוא",
    nameEn: "Zucchini",
    category: "vegetables",
    imagePath: "/food/vegetables/zucchini.webp",
  },

  // Fruits set imported in Phase 3.15. Macros are deliberately omitted — the
  // user enters them per portion. `id` mirrors the image slug; none of these
  // slugs collide with existing breakfast/proteins/carbs/vegetables ids. See
  // docs/FOOD_MEDIA_IMPORT.md.
  {
    id: "apple",
    nameHe: "תפוח",
    nameEn: "Apple",
    category: "fruits",
    imagePath: "/food/fruits/apple.webp",
  },
  {
    id: "banana",
    nameHe: "בננה",
    nameEn: "Banana",
    category: "fruits",
    imagePath: "/food/fruits/banana.webp",
  },
  {
    id: "blueberries",
    nameHe: "אוכמניות",
    nameEn: "Blueberries",
    category: "fruits",
    imagePath: "/food/fruits/blueberries.webp",
  },
  {
    id: "cherry",
    nameHe: "דובדבן",
    nameEn: "Cherry",
    category: "fruits",
    imagePath: "/food/fruits/cherry.webp",
  },
  {
    id: "grapefruit",
    nameHe: "אשכולית",
    nameEn: "Grapefruit",
    category: "fruits",
    imagePath: "/food/fruits/grapefruit.webp",
  },
  {
    id: "grapes",
    nameHe: "ענבים",
    nameEn: "Grapes",
    category: "fruits",
    imagePath: "/food/fruits/grapes.webp",
  },
  {
    id: "kiwi",
    nameHe: "קיווי",
    nameEn: "Kiwi",
    category: "fruits",
    imagePath: "/food/fruits/kiwi.webp",
  },
  {
    id: "mango",
    nameHe: "מנגו",
    nameEn: "Mango",
    category: "fruits",
    imagePath: "/food/fruits/mango.webp",
  },
  {
    id: "melon",
    nameHe: "מלון",
    nameEn: "Melon",
    category: "fruits",
    imagePath: "/food/fruits/melon.webp",
  },
  {
    id: "nectarine",
    nameHe: "נקטרינה",
    nameEn: "Nectarine",
    category: "fruits",
    imagePath: "/food/fruits/nectarine.webp",
  },
  {
    id: "orange",
    nameHe: "תפוז",
    nameEn: "Orange",
    category: "fruits",
    imagePath: "/food/fruits/orange.webp",
  },
  {
    id: "peach",
    nameHe: "אפרסק",
    nameEn: "Peach",
    category: "fruits",
    imagePath: "/food/fruits/peach.webp",
  },
  {
    id: "pear",
    nameHe: "אגס",
    nameEn: "Pear",
    category: "fruits",
    imagePath: "/food/fruits/pear.webp",
  },
  {
    id: "pineapple",
    nameHe: "אננס",
    nameEn: "Pineapple",
    category: "fruits",
    imagePath: "/food/fruits/pineapple.webp",
  },
  {
    id: "plum",
    nameHe: "שזיף",
    nameEn: "Plum",
    category: "fruits",
    imagePath: "/food/fruits/plum.webp",
  },
  {
    id: "pomegranate",
    nameHe: "רימון",
    nameEn: "Pomegranate",
    category: "fruits",
    imagePath: "/food/fruits/pomegranate.webp",
  },
  {
    id: "raspberry",
    nameHe: "פטל",
    nameEn: "Raspberry",
    category: "fruits",
    imagePath: "/food/fruits/raspberry.webp",
  },
  {
    id: "strawberry",
    nameHe: "תות שדה",
    nameEn: "Strawberry",
    category: "fruits",
    imagePath: "/food/fruits/strawberry.webp",
  },
  {
    id: "watermelon",
    nameHe: "אבטיח",
    nameEn: "Watermelon",
    category: "fruits",
    imagePath: "/food/fruits/watermelon.webp",
  },

  // Fats & add-ons set imported in Phase 3.16. Macros are deliberately omitted —
  // the user enters them per portion. `id` mirrors the image slug, except
  // `avocado` which already exists as a vegetables `id`; the fats item uses
  // `id: "avocado-fats"` while its image stays `/food/fats/avocado.webp`. See
  // docs/FOOD_MEDIA_IMPORT.md.
  {
    id: "almond-butter",
    nameHe: "חמאת שקדים",
    nameEn: "Almond Butter",
    category: "fats",
    imagePath: "/food/fats/almond-butter.webp",
  },
  {
    id: "almonds",
    nameHe: "שקדים",
    nameEn: "Almonds",
    category: "fats",
    imagePath: "/food/fats/almonds.webp",
  },
  {
    id: "avocado-fats",
    nameHe: "אבוקדו",
    nameEn: "Avocado",
    category: "fats",
    imagePath: "/food/fats/avocado.webp",
  },
  {
    id: "black-olives",
    nameHe: "זיתים שחורים",
    nameEn: "Black Olives",
    category: "fats",
    imagePath: "/food/fats/black-olives.webp",
  },
  {
    id: "cashews",
    nameHe: "קשיו",
    nameEn: "Cashews",
    category: "fats",
    imagePath: "/food/fats/cashews.webp",
  },
  {
    id: "chia-seeds",
    nameHe: "זרעי צ׳יה",
    nameEn: "Chia Seeds",
    category: "fats",
    imagePath: "/food/fats/chia-seeds.webp",
  },
  {
    id: "dried-coconut",
    nameHe: "קוקוס מיובש",
    nameEn: "Dried Coconut",
    category: "fats",
    imagePath: "/food/fats/dried-coconut.webp",
  },
  {
    id: "feta-cheese",
    nameHe: "גבינת פטה",
    nameEn: "Feta Cheese",
    category: "fats",
    imagePath: "/food/fats/feta-cheese.webp",
  },
  {
    id: "flax-seeds",
    nameHe: "זרעי פשתן",
    nameEn: "Flax Seeds",
    category: "fats",
    imagePath: "/food/fats/flax-seeds.webp",
  },
  {
    id: "green-olives",
    nameHe: "זיתים ירוקים",
    nameEn: "Green Olives",
    category: "fats",
    imagePath: "/food/fats/green-olives.webp",
  },
  {
    id: "halloumi-cheese",
    nameHe: "גבינת חלומי",
    nameEn: "Halloumi Cheese",
    category: "fats",
    imagePath: "/food/fats/halloumi-cheese.webp",
  },
  {
    id: "mixed-nuts-and-seeds",
    nameHe: "אגוזים וזרעים מעורבים",
    nameEn: "Mixed Nuts and Seeds",
    category: "fats",
    imagePath: "/food/fats/mixed-nuts-and-seeds.webp",
  },
  {
    id: "olive-oil",
    nameHe: "שמן זית",
    nameEn: "Olive Oil",
    category: "fats",
    imagePath: "/food/fats/olive-oil.webp",
  },
  {
    id: "peanut-butter",
    nameHe: "חמאת בוטנים",
    nameEn: "Peanut Butter",
    category: "fats",
    imagePath: "/food/fats/peanut-butter.webp",
  },
  {
    id: "pesto-sauce",
    nameHe: "רוטב פסטו",
    nameEn: "Pesto Sauce",
    category: "fats",
    imagePath: "/food/fats/pesto-sauce.webp",
  },
  {
    id: "pistachios",
    nameHe: "פיסטוקים",
    nameEn: "Pistachios",
    category: "fats",
    imagePath: "/food/fats/pistachios.webp",
  },
  {
    id: "pumpkin-seeds",
    nameHe: "גרעיני דלעת",
    nameEn: "Pumpkin Seeds",
    category: "fats",
    imagePath: "/food/fats/pumpkin-seeds.webp",
  },
  {
    id: "sunflower-seeds",
    nameHe: "גרעיני חמנייה",
    nameEn: "Sunflower Seeds",
    category: "fats",
    imagePath: "/food/fats/sunflower-seeds.webp",
  },
  {
    id: "tahini",
    nameHe: "טחינה",
    nameEn: "Tahini",
    category: "fats",
    imagePath: "/food/fats/tahini.webp",
  },
  {
    id: "walnuts",
    nameHe: "אגוזי מלך",
    nameEn: "Walnuts",
    category: "fats",
    imagePath: "/food/fats/walnuts.webp",
  },
  // Added with the USDA values; no photos yet.
  { id: "raw-egg", nameHe: "ביצה, לא מבושלת", nameEn: "Egg", category: "proteins" },
  { id: "egg-white", nameHe: "חלבון ביצה", nameEn: "Egg White", category: "proteins" },
  { id: "raw-chicken-breast", nameHe: "חזה עוף, נא", nameEn: "Raw Chicken Breast", category: "proteins" },
  { id: "chicken-drumstick", nameHe: "שוק עוף צלוי", nameEn: "Roasted Chicken Drumstick", category: "proteins" },
  { id: "chicken-wings", nameHe: "כנפי עוף צלויות", nameEn: "Roasted Chicken Wings", category: "proteins" },
  { id: "chicken-liver", nameHe: "כבד עוף מבושל", nameEn: "Cooked Chicken Liver", category: "proteins" },
  { id: "roasted-turkey-breast", nameHe: "חזה הודו צלוי", nameEn: "Roasted Turkey Breast", category: "proteins" },
  { id: "packaged-turkey-breast", nameHe: "חזה הודו פרוס, ארוז", nameEn: "Packaged Sliced Turkey Breast", category: "proteins" },
  { id: "ground-turkey", nameHe: "הודו טחון מבושל", nameEn: "Cooked Ground Turkey", category: "proteins" },
  { id: "raw-ground-beef-15", nameHe: "בקר טחון, 15% שומן, נא", nameEn: "Raw Ground Beef, 15% Fat", category: "proteins" },
  { id: "ground-beef-15", nameHe: "קציצת בקר, 15% שומן", nameEn: "Ground Beef Patty, 15% Fat", category: "proteins" },
  { id: "ground-beef-5", nameHe: "קציצת בקר, 5% שומן", nameEn: "Ground Beef Patty, 5% Fat", category: "proteins" },
  { id: "ribeye-steak", nameHe: "סטייק אנטריקוט", nameEn: "Rib Eye Steak", category: "proteins" },
  { id: "sirloin-steak", nameHe: "סטייק סינטה", nameEn: "Strip Loin (Sinta) Steak", category: "proteins" },
  { id: "raw-salmon", nameHe: "סלמון, נא", nameEn: "Raw Salmon", category: "proteins" },
  { id: "smoked-salmon", nameHe: "סלמון מעושן", nameEn: "Smoked Salmon", category: "proteins" },
  { id: "tuna-in-water", nameHe: "טונה במים", nameEn: "Canned Tuna in Water", category: "proteins" },
  { id: "tuna-in-oil", nameHe: "טונה בשמן", nameEn: "Canned Tuna in Oil", category: "proteins" },
  { id: "sardines-in-oil", nameHe: "סרדינים בשמן", nameEn: "Canned Sardines in Oil", category: "proteins" },
  { id: "tilapia", nameHe: "אמנון (מושט) אפוי", nameEn: "Cooked Tilapia", category: "proteins" },
  { id: "cod", nameHe: "בקלה אפויה", nameEn: "Cooked Atlantic Cod", category: "proteins" },
  { id: "trout", nameHe: "פורל אפוי", nameEn: "Cooked Rainbow Trout", category: "proteins" },
  { id: "grey-mullet", nameHe: "בורי אפוי", nameEn: "Cooked Striped Mullet", category: "proteins" },
  { id: "carp", nameHe: "קרפיון אפוי", nameEn: "Cooked Carp", category: "proteins" },
  { id: "kidney-beans", nameHe: "שעועית אדומה מבושלת", nameEn: "Cooked Red Kidney Beans", category: "proteins" },
  { id: "black-beans", nameHe: "שעועית שחורה מבושלת", nameEn: "Cooked Black Beans", category: "proteins" },
  { id: "split-peas", nameHe: "אפונה יבשה מבושלת", nameEn: "Cooked Split Peas", category: "proteins" },
  { id: "edamame", nameHe: "אדממה", nameEn: "Edamame", category: "proteins" },
  { id: "dry-lentils", nameHe: "עדשים יבשות", nameEn: "Dry Lentils", category: "proteins" },
  { id: "dry-chickpeas", nameHe: "חומוס יבש", nameEn: "Dry Chickpeas", category: "proteins" },
  { id: "dry-white-rice", nameHe: "אורז לבן, יבש", nameEn: "Dry White Rice", category: "carbs" },
  { id: "dry-pasta", nameHe: "פסטה, יבשה", nameEn: "Dry Pasta", category: "carbs" },
  { id: "dry-couscous", nameHe: "קוסקוס, יבש", nameEn: "Dry Couscous", category: "carbs" },
  { id: "bulgur", nameHe: "בורגול מבושל", nameEn: "Cooked Bulgur", category: "carbs" },
  { id: "buckwheat", nameHe: "כוסמת מבושלת", nameEn: "Cooked Buckwheat", category: "carbs" },
  { id: "pearl-barley", nameHe: "גריסי פנינה מבושלים", nameEn: "Cooked Pearl Barley", category: "carbs" },
  { id: "boiled-potato", nameHe: "תפוח אדמה מבושל", nameEn: "Boiled Potato", category: "carbs" },
  { id: "boiled-sweet-potato", nameHe: "בטטה מבושלת", nameEn: "Boiled Sweet Potato", category: "carbs" },
  { id: "canned-corn", nameHe: "תירס משומר", nameEn: "Canned Corn", category: "carbs" },
  { id: "white-bread", nameHe: "לחם לבן", nameEn: "White Bread", category: "carbs" },
  { id: "rye-bread", nameHe: "לחם שיפון", nameEn: "Rye Bread", category: "carbs" },
  { id: "challah", nameHe: "חלה", nameEn: "Challah", category: "carbs" },
  { id: "whole-wheat-pita", nameHe: "פיתה מלאה", nameEn: "Whole Wheat Pita", category: "carbs" },
  { id: "matzah", nameHe: "מצה", nameEn: "Matzah", category: "carbs" },
  { id: "corn-flakes", nameHe: "קורנפלקס", nameEn: "Corn Flakes", category: "carbs" },
  { id: "wheat-flour", nameHe: "קמח לבן", nameEn: "White Wheat Flour", category: "carbs" },
  { id: "hummus", nameHe: "חומוס (ממרח)", nameEn: "Hummus", category: "israeli-food" },
  { id: "falafel", nameHe: "פלאפל", nameEn: "Falafel", category: "israeli-food" },
  { id: "tabbouleh", nameHe: "טבולה", nameEn: "Tabbouleh", category: "salads" },
  { id: "cooked-broccoli", nameHe: "ברוקולי מבושל", nameEn: "Cooked Broccoli", category: "vegetables" },
  { id: "cooked-cauliflower", nameHe: "כרובית מבושלת", nameEn: "Cooked Cauliflower", category: "vegetables" },
  { id: "cooked-carrot", nameHe: "גזר מבושל", nameEn: "Cooked Carrot", category: "vegetables" },
  { id: "cooked-beetroot", nameHe: "סלק מבושל", nameEn: "Cooked Beetroot", category: "vegetables" },
  { id: "cooked-zucchini", nameHe: "קישוא מבושל", nameEn: "Cooked Zucchini", category: "vegetables" },
  { id: "cooked-green-beans", nameHe: "שעועית ירוקה מבושלת", nameEn: "Cooked Green Beans", category: "vegetables" },
  { id: "cooked-pumpkin", nameHe: "דלעת מבושלת", nameEn: "Cooked Pumpkin", category: "vegetables" },
  { id: "cooked-artichoke", nameHe: "ארטישוק מבושל", nameEn: "Cooked Artichoke", category: "vegetables" },
  { id: "green-bell-pepper", nameHe: "פלפל ירוק", nameEn: "Green Bell Pepper", category: "vegetables" },
  { id: "romaine-lettuce", nameHe: "חסה ערבית", nameEn: "Romaine Lettuce", category: "vegetables" },
  { id: "arugula", nameHe: "רוקט", nameEn: "Arugula", category: "vegetables" },
  { id: "kohlrabi", nameHe: "קולרבי", nameEn: "Kohlrabi", category: "vegetables" },
  { id: "radish", nameHe: "צנונית", nameEn: "Radish", category: "vegetables" },
  { id: "celery", nameHe: "סלרי", nameEn: "Celery", category: "vegetables" },
  { id: "fennel", nameHe: "שומר", nameEn: "Fennel", category: "vegetables" },
  { id: "scallion", nameHe: "בצל ירוק", nameEn: "Scallion", category: "vegetables" },
  { id: "garlic", nameHe: "שום", nameEn: "Garlic", category: "vegetables" },
  { id: "parsley", nameHe: "פטרוזיליה", nameEn: "Parsley", category: "vegetables" },
  { id: "cilantro", nameHe: "כוסברה", nameEn: "Cilantro", category: "vegetables" },
  { id: "dill-pickles", nameHe: "מלפפון חמוץ", nameEn: "Dill Pickles", category: "vegetables" },
  { id: "clementine", nameHe: "קלמנטינה", nameEn: "Clementine", category: "fruits" },
  { id: "pomelo", nameHe: "פומלה", nameEn: "Pomelo", category: "fruits" },
  { id: "persimmon", nameHe: "אפרסמון", nameEn: "Persimmon", category: "fruits" },
  { id: "fig", nameHe: "תאנה", nameEn: "Fig", category: "fruits" },
  { id: "apricot", nameHe: "משמש", nameEn: "Apricot", category: "fruits" },
  { id: "guava", nameHe: "גויאבה", nameEn: "Guava", category: "fruits" },
  { id: "loquat", nameHe: "שסק", nameEn: "Loquat", category: "fruits" },
  { id: "lychee", nameHe: "ליצ׳י", nameEn: "Lychee", category: "fruits" },
  { id: "prickly-pear", nameHe: "סברס", nameEn: "Prickly Pear", category: "fruits" },
  { id: "papaya", nameHe: "פפאיה", nameEn: "Papaya", category: "fruits" },
  { id: "lemon", nameHe: "לימון", nameEn: "Lemon", category: "fruits" },
  { id: "medjool-dates", nameHe: "תמר מג׳הול", nameEn: "Medjool Dates", category: "fruits" },
  { id: "deglet-noor-dates", nameHe: "תמר דקל נור", nameEn: "Deglet Noor Dates", category: "fruits" },
  { id: "raisins", nameHe: "צימוקים", nameEn: "Raisins", category: "fruits" },
  { id: "dried-figs", nameHe: "תאנים מיובשות", nameEn: "Dried Figs", category: "fruits" },
  { id: "dried-apricots", nameHe: "משמש מיובש", nameEn: "Dried Apricots", category: "fruits" },
  { id: "prunes", nameHe: "שזיפים מיובשים", nameEn: "Prunes", category: "fruits" },
  { id: "hazelnuts", nameHe: "אגוזי לוז", nameEn: "Hazelnuts", category: "fats" },
  { id: "pecans", nameHe: "אגוזי פקאן", nameEn: "Pecans", category: "fats" },
  { id: "macadamia", nameHe: "אגוזי מקדמיה", nameEn: "Macadamia Nuts", category: "fats" },
  { id: "raw-peanuts", nameHe: "בוטנים", nameEn: "Peanuts", category: "fats" },
  { id: "roasted-peanuts", nameHe: "בוטנים קלויים", nameEn: "Dry-Roasted Peanuts", category: "fats" },
  { id: "roasted-almonds", nameHe: "שקדים קלויים", nameEn: "Dry-Roasted Almonds", category: "fats" },
  { id: "sesame-seeds", nameHe: "שומשום", nameEn: "Sesame Seeds", category: "fats" },
  { id: "canola-oil", nameHe: "שמן קנולה", nameEn: "Canola Oil", category: "fats" },
  { id: "sunflower-oil", nameHe: "שמן חמניות", nameEn: "Sunflower Oil", category: "fats" },
  { id: "mayonnaise", nameHe: "מיונז", nameEn: "Mayonnaise", category: "fats" },
  { id: "butter", nameHe: "חמאה", nameEn: "Butter", category: "dairy" },
  { id: "milk-whole", nameHe: "חלב מלא", nameEn: "Whole Milk", category: "dairy" },
  { id: "milk-1", nameHe: "חלב 1%", nameEn: "1% Milk", category: "dairy" },
  { id: "milk-skim", nameHe: "חלב 0%", nameEn: "Skim Milk", category: "dairy" },
  { id: "yogurt-plain", nameHe: "יוגורט לבן", nameEn: "Plain Yogurt", category: "dairy" },
  { id: "greek-yogurt", nameHe: "יוגורט יווני 5%", nameEn: "Greek Yogurt, 5% Fat", category: "dairy" },
  { id: "greek-yogurt-2", nameHe: "יוגורט יווני 2%", nameEn: "Greek Yogurt, 2% Fat", category: "dairy" },
  { id: "gouda", nameHe: "גבינת גאודה", nameEn: "Gouda Cheese", category: "dairy" },
  { id: "edam", nameHe: "גבינת אדם", nameEn: "Edam Cheese", category: "dairy" },
  { id: "cheddar", nameHe: "גבינת צ׳דר", nameEn: "Cheddar Cheese", category: "dairy" },
  { id: "mozzarella", nameHe: "מוצרלה", nameEn: "Mozzarella", category: "dairy" },
  { id: "parmesan", nameHe: "פרמזן", nameEn: "Parmesan", category: "dairy" },
  { id: "ricotta", nameHe: "ריקוטה", nameEn: "Ricotta", category: "dairy" },
  { id: "goat-cheese-soft", nameHe: "גבינת עיזים רכה", nameEn: "Soft Goat Cheese", category: "dairy" },
  { id: "cream-cheese", nameHe: "גבינת שמנת", nameEn: "Cream Cheese", category: "dairy" },
  { id: "sour-cream", nameHe: "שמנת חמוצה", nameEn: "Sour Cream", category: "dairy" },
  { id: "whipping-cream", nameHe: "שמנת מתוקה", nameEn: "Whipping Cream", category: "dairy" },
  { id: "dark-chocolate", nameHe: "שוקולד מריר", nameEn: "Dark Chocolate", category: "snacks" },
  { id: "milk-chocolate", nameHe: "שוקולד חלב", nameEn: "Milk Chocolate", category: "snacks" },
  { id: "potato-chips", nameHe: "צ׳יפס תפוחי אדמה (חטיף)", nameEn: "Potato Chips", category: "snacks" },
  { id: "pretzels", nameHe: "בייגלה קשים", nameEn: "Hard Pretzels", category: "snacks" },
  { id: "popcorn", nameHe: "פופקורן", nameEn: "Air-Popped Popcorn", category: "snacks" },
  { id: "orange-juice", nameHe: "מיץ תפוזים", nameEn: "Orange Juice", category: "drinks" },
  { id: "soy-milk", nameHe: "משקה סויה", nameEn: "Soy Milk", category: "drinks" },
  { id: "almond-milk", nameHe: "משקה שקדים", nameEn: "Almond Milk", category: "drinks" },
  { id: "black-coffee", nameHe: "קפה שחור", nameEn: "Black Coffee", category: "drinks" },
  { id: "cola", nameHe: "קולה", nameEn: "Cola", category: "drinks" },
  { id: "beer", nameHe: "בירה", nameEn: "Beer", category: "drinks" },
  { id: "red-wine", nameHe: "יין אדום", nameEn: "Red Wine", category: "drinks" },
  { id: "honey", nameHe: "דבש", nameEn: "Honey", category: "other" },
  { id: "sugar", nameHe: "סוכר לבן", nameEn: "White Sugar", category: "other" },
  { id: "jam", nameHe: "ריבה", nameEn: "Jam", category: "other" },
  { id: "ketchup", nameHe: "קטשופ", nameEn: "Ketchup", category: "other" },
  { id: "mustard", nameHe: "חרדל", nameEn: "Mustard", category: "other" },
  { id: "soy-sauce", nameHe: "רוטב סויה", nameEn: "Soy Sauce", category: "other" },
];

const FOOD_BY_ID = new Map(FOOD_LIBRARY.map((item) => [item.id, item]));

/** Look up a library item by its `id` (a.k.a. `sourceFoodId`). */
export function foodById(id: string): FoodLibraryItem | undefined {
  return FOOD_BY_ID.get(id);
}

/**
 * Categories that actually have items in the library, in a stable display
 * order. Used to build the filter chips so empty categories never show.
 */
export function foodCategoriesInLibrary(): FoodCategory[] {
  const order: FoodCategory[] = [
    "breakfast",
    "full-meals",
    "proteins",
    "carbs",
    "salads",
    "vegetables",
    "fruits",
    "fats",
    "israeli-food",
    "dairy",
    "snacks",
    "drinks",
    "other",
  ];
  const present = new Set(FOOD_LIBRARY.map((f) => f.category));
  return order.filter((c) => present.has(c));
}

/**
 * Filter the library by category ("all" = no category filter) and a free-text
 * query matched against Hebrew + English names. Both are optional.
 */
export function filterFoods(
  category: FoodCategory | "all" = "all",
  query = "",
): FoodLibraryItem[] {
  const q = query.trim().toLowerCase();
  return FOOD_LIBRARY.filter((item) => {
    if (category !== "all" && item.category !== category) return false;
    if (!q) return true;
    return (
      item.nameHe.toLowerCase().includes(q) ||
      (item.nameEn?.toLowerCase().includes(q) ?? false)
    );
  });
}
