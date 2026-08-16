/** Cookie names. The language moved from localStorage to a cookie for one reason: the server now
 *  renders the page, so it has to know the language BEFORE the first byte. localStorage is not
 *  readable there, which would mean shipping an English page and flipping it to Arabic after
 *  hydration — a visible flash, and `dir="rtl"` arriving a frame late relays out the whole page. */
export const LANG_COOKIE = "ae_lang";

/** The pre-launch gate. Same cookie name and same code as the Python shop, so an invite already
 *  in someone's browser keeps working across the rebuild. */
export const INVITE_COOKIE = "ae_invite";
export const INVITE_CODE = "LOOM-2299";

/** The admin session cookie. */
export const ADMIN_COOKIE = "ae_admin";

export const CART_KEY = "ae_cart";
