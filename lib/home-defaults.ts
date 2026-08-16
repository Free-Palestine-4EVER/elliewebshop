/* PORTED VERBATIM from www/assets/home-defaults.js — the shipped below-the-fold content.
 * An ABSENT settings key means "never edited, show these"; a PRESENT but empty array means
 * "deleted on purpose, hide the section". Do not collapse those two cases back together.
 */
import type { HomeDefaults } from "./types";

/* Ellie — default content for the below-the-fold homepage sections.
 *
 * Loaded by BOTH the storefront (index.html) and the admin (Appearance). One copy on purpose:
 * the storefront renders these when settings carry nothing yet, and the admin prefills its
 * editors with the same values so Maryam edits the words she can actually see on the page
 * instead of filling in empty boxes. Two copies of this list would drift within a week.
 *
 * Rules these follow, and any edit must keep: every string has an Arabic twin in Jordanian
 * retail register, no em dashes, no countdowns, no scarcity, and no promise the shop cannot
 * keep. The reviews are DEMO content with invented names; replace them with real ones, or
 * clear them in admin, before launch.
 */
export const HOME_DEFAULTS: HomeDefaults = {
  bundles: [
    { title: "New puppy box", title_ar: "بوكس الجرو الجديد",
      desc: "Food, bowl, collar and the first toys. One order and week one is sorted.",
      desc_ar: "أكل وجاط وطوق وأول ألعاب. طلبية وحدة وأول أسبوع مرتّب.",
      emoji: "🐶", bg: "#EFEBF7", color: "#4A3F5C", link: "/shop.html?cat=c-dogs",
      image: "/assets/brand/wool/felt-kit-puppy-v2.avif" },
    { title: "New kitten box", title_ar: "بوكس القطة الجديدة",
      desc: "Litter box, litter, food, and a toy she will actually use.",
      desc_ar: "صندوق رمل ورمل وأكل ولعبة رح تلعب فيها فعلاً.",
      emoji: "🐱", bg: "#F3EFE6", color: "#5B5140", link: "/shop.html?cat=c-cats",
      image: "/assets/brand/wool/felt-kit-kitten-v2.avif" },
    { title: "Monthly refill", title_ar: "طلبية الشهر",
      desc: "Food and litter on repeat. Order once, we call you next month.",
      desc_ar: "أكل ورمل كل شهر. اطلب مرة، ومنتصل فيك الشهر الجاي.",
      emoji: "🧻", bg: "#E9EDF3", color: "#3F4B5C", link: "/shop.html?cat=c-care",
      image: "/assets/brand/wool/felt-kit-refill-v2.avif" },
  ],

  // DEMO. Invented customers. Clear or replace before launch.
  reviews: [
    { name: "Rand", name_ar: "رند", where: "Sweifieh", where_ar: "الصويفية",
      pet: "/assets/brand/wool/say-pet-1-v2.avif",
      text: "Ordered at noon and the food was at my door before six. The driver waited while I found change.",
      text_ar: "طلبت الظهر ووصلني الأكل قبل الستة. والسواق استنى لحتى لقيت الفراطة." },
    { name: "Omar", name_ar: "عمر", where: "Khalda", where_ar: "خلدا",
      pet: "/assets/brand/wool/say-pet-2-v2.avif",
      text: "They called before packing to say the litter I picked was finished, and suggested a better one. I did not have to chase anyone.",
      text_ar: "اتصلوا قبل ما يجهزوا ليخبروني إنو الرمل يلي اخترته خلص، واقترحوا أحسن منه. ما اضطريت الحق حدا." },
    { name: "Dana", name_ar: "دانا", where: "Jabal Amman", where_ar: "جبل عمّان",
      pet: "/assets/brand/wool/say-pet-3-v2.avif",
      text: "Same price as the shop near me, except I do not have to carry a 15 kilo bag up three floors.",
      text_ar: "نفس سعر المحل يلي جنبي، بس ما بضطر أشيل كيس ١٥ كيلو ٣ طوابق." },
  ],

  faq: [
    { q: "Do you deliver outside Amman?", q_ar: "بتوصلوا خارج عمّان؟",
      a: "Right now we deliver inside Amman only. If you are just outside it, send us a WhatsApp and we will tell you honestly whether we can reach you.",
      a_ar: "هلق منوصّل جوا عمّان بس. إذا كنت قريب من الحدود، راسلنا واتساب ومنحكيلك بصراحة إذا فينا نوصلك." },
    { q: "When do I pay?", q_ar: "إيمتى بدفع؟",
      a: "When the order reaches your door, in cash. Nothing is taken before that.",
      a_ar: "لما توصلك الطلبية عالباب، كاش. ما مناخد إشي قبل هيك." },
    { q: "What if my pet does not like the food?", q_ar: "إذا ما عجب الأكل حيواني؟",
      a: "Call us. If the bag is unopened we take it back within 7 days. If it is already open we will still talk to you, because guessing is part of owning a pet.",
      a_ar: "اتصل فينا. إذا الكيس مسكّر منرجّعه خلال ٧ أيام. وإذا مفتوح كمان منحكي معك، لأن التجريب جزء من تربية الحيوان." },
    { q: "Are the products original?", q_ar: "المنتجات أصلية؟",
      a: "Yes. We buy from the same suppliers the clinics use, and we store food away from heat and sun.",
      a_ar: "إي. منشتري من نفس الموردين يلي بتشتري منهم العيادات، ومنخزّن الأكل بعيد عن الشمس والحر." },
    { q: "Can I change my order after placing it?", q_ar: "بقدر أعدّل الطلب بعد ما أأكده؟",
      a: "Yes, until we pack it. We call you before packing anyway, so tell us then.",
      a_ar: "إي، لحد ما نجهّزها. بأي حال منتصل فيك قبل ما نغلّف، احكيلنا وقتها." },
  ],

  // The four trust-strip icons, as photographed felted objects rather than line art, so the
  // strip belongs to the same world as the hero and the category tiles. A key left out here
  // falls back to the inline SVG in index.html, which is why a missing icon is safe but a
  // wrong PATH is not: it would render a broken image.
  trustIcons: {
    del:  "/assets/brand/wool/icon-del-v2.avif",
    cod:  "/assets/brand/wool/icon-cod-v2.avif",
    gen:  "/assets/brand/wool/icon-gen-v2.avif",
    help: "/assets/brand/wool/icon-help-v2.avif",
  },

  // "How ordering works" step artwork. A photograph of the customer's own pet is used as the
  // reviewer's avatar rather than a stock face: it is honest (we have no photo of Rand), it is
  // what a pet shop's customers actually want to show, and it dodges inventing a person.
  steps: [
    "/assets/brand/wool/step-1-v2.avif",
    "/assets/brand/wool/step-2-v2.avif",
    "/assets/brand/wool/step-3-v2.avif",
  ],

  deliveryAreas: "Sweifieh, Khalda, Abdoun, Jabal Amman, Deir Ghbar, Tla' Al Ali, Shmeisani, Dabouq, Um Uthaina, Marj Al Hamam",
  deliveryAreas_ar: "الصويفية، خلدا، عبدون، جبل عمّان، دير غبار، تلاع العلي، الشميساني، دابوق، أم أذينة، مرج الحمام",
  deliveryNote: "We deliver across Amman ourselves, so if something is wrong you are talking to the same people who packed it.",
  deliveryNote_ar: "منوصّل بعمّان بأنفسنا، فإذا صار في إشي غلط بتحكي مع نفس الناس يلي غلّفوا طلبيتك.",
};
