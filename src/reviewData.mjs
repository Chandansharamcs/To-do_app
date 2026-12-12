import { readJSON } from "./lib/store.mjs";
import { STORAGE_KEY_SHOP, normalizeShop } from "./lib/shop.mjs";
export const readShopProtected = () => normalizeShop(readJSON(STORAGE_KEY_SHOP, null)).protectedDays;
