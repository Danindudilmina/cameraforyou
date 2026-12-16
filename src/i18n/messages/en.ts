/**
 * English interface text. This file is the source of truth for every message key.
 * Sinhala (si.ts) and Tamil (ta.ts) provide the same keys; missing keys fall back to English.
 */
export const en = {
  brand: {
    name: "Camera For You",
    tagline: "Capture it your way.",
    taglineShort: "CAPTURE IT YOUR WAY.",
  },
  common: {
    close: "Close",
    back: "Back",
    retry: "Try again",
    loading: "Loading",
    offline: "You're offline. Check your connection and try again.",
    demo: "DEMO",
    days: { one: "1 day", other: "{n} days" },
    perDay: "a day",
    forDays: "for {days}",
  },
  nav: {
    home: "Home",
    gear: "Gear",
    kits: "Kits",
    howItWorks: "How it works",
    booking: "Booking",
    bookingCount: "{n} items in your booking",
    account: "Account",
    search: "Search",
    menu: "Menu",
    whatsapp: "WhatsApp us",
    mainNav: "Main",
    language: "Language",
    openingHours: "Opening hours",
    hoursValue: "Every day, 9:00 am to 7:00 pm",
    call: "Call {phone}",
    skipToContent: "Skip to content",
  },
  sheet: {
    handle: "Drag down or tap Close",
  },
  fields: {
    optional: "optional",
    errorPrefix: "Error:",
  },
  availability: {
    chooseDates: "Choose dates to see availability",
    freeOnDates: "Free on your dates",
    notFree: "Not free",
    nextFree: "Next free: {date}",
  },
  price: {
    rental: "Rental, {days}",
    deposit: "Refundable deposit",
    payNow: "Pay now ({percent}%)",
    atPickup: "At pickup",
    balance: "Balance",
    total: "Total",
  },
  calendar: {
    title: "Choose your dates",
    pickup: "Pickup",
    return: "Return",
    pickupTime: "Pickup time",
    returnTime: "Return time",
    useDates: "Use these dates",
    chooseReturn: "Now choose your return day",
    choosePickup: "Choose your pickup day",
    today: "today",
    selectedPickup: "pickup day",
    selectedReturn: "return day",
    inRange: "in your dates",
    unavailable: "not free",
    closed: "closed",
    reasonBooked: "{name} is already booked on {date}.",
    reasonClosed: "We are closed on {date}.",
    rangeBlocked: "{name} is not free for every day in that range. Choose other dates.",
    returnBeforePickup: "Return must be after pickup.",
    sameDay: "Same day",
    instructions: "Use the arrow keys to move between days. Press Enter to choose.",
  },
  progress: {
    label: "Booking progress",
    step: "Step {n} of {total}",
    done: "done",
    current: "current step",
    steps: { cart: "Booking", details: "Details", verify: "Verify", pay: "Review & pay" },
  },
  status: {
    confirmed: "Confirmed",
    overdue: "Overdue",
    awaitingReview: "Checking your ID",
    info: "Info",
  },
  confirmed: {
    title: "You're booked",
  },
  shootTypes: {
    label: "What are you shooting?",
    wedding: "Wedding",
    portrait: "Portrait",
    travel: "Travel",
    video: "Video & reels",
    wildlife: "Wildlife",
    events: "Events",
  },
  languages: {
    en: "English",
    si: "සිංහල",
    ta: "தமிழ்",
  },
  logoReview: {
    title: "Logo check",
    intro:
      "Each original image is shown next to its redrawn SVG version (above it on a phone). Please compare them before we use the new files on the site.",
    zoomed: "enlarged",
    cover: "Full cover image, for reference",
    original: "Original image",
    redrawn: "Redrawn (SVG)",
    wordmark: "Wordmark",
    icon: "Icon",
    onDark: "On black",
    onLight: "On a light background",
    sizes: "Small sizes",
    sizesNote: "Below 32px the word \"you\" is left out because it cannot be read. The lens circle stays.",
    appIcon: "App icon, favicon and social picture",
    overlay: "Overlay test",
    overlayNote:
      "The redrawn icon is laid exactly on top of the original in \"difference\" mode. Where the two match, the result is black. The thin outlines you see are normal edge smoothing in the small JPG; a real mismatch would show as a thick coloured band.",
    differences: "Things to know",
    noteYou:
      "The two images use different lettering for \"you\": thin and round in profile.jpg, bold and geometric in the small icon on cover.jpg. I followed profile.jpg because it is the large, clear version. Tell me if you prefer the cover style.",
    noteFont:
      "The wordmark is drawn from the free font Montserrat (Regular) with slightly wider spacing, and \"you\" from the free font Hind. If you have the original logo file or know its font, I can match it exactly.",
    noteColour:
      "The magenta measured in both images is #BF3D7F, which is #BF3C7E with normal JPG noise. The SVG files use #BF3C7E.",
  },
} as const;

type Widen<T> = T extends string ? string : { [K in keyof T]: Widen<T[K]> };
export type Messages = Widen<typeof en>;
