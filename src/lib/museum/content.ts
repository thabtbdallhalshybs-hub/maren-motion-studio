// Site content. Image URLs point at the uploaded files whose pointers live in src/assets/museum/.

export interface Project {
  title: string;
  slug: string;
  client: string;
  discipline: string;
  year: string;
  description: string;
  role: string;
  materials: string;
  size: string;
  madeIn: string;
  brief: string;
  idea: string;
  result: string;
  image: string;
  gallery: string[];
}

export interface Post {
  title: string;
  slug: string;
  date: string;
  excerpt: string;
  body: string[];
  image: string;
}

export const projects: Project[] = [
  {
    "title": "Oda teapot",
    "slug": "oda-teapot",
    "client": "Oda Ceramics",
    "discipline": "Tableware",
    "year": "2026",
    "description": "A cast-iron form softened until it sits like a stone. One handle, one lid, nothing to explain.",
    "role": "Lead designer",
    "materials": "Cast iron, matte enamel",
    "size": "Ø 18 × 14 cm",
    "madeIn": "Porto, Portugal",
    "brief": "Oda wanted a teapot for daily use that would still look calm on an open shelf.",
    "idea": "The body follows a river stone, so the weight settles low and the pot pours with one easy tilt.",
    "result": "A single form in two sizes, cast by a family foundry and finished by hand.",
    "image": "/__l5e/assets-v1/a4d6c329-e7c0-4988-853f-83110e64d126/KCIe3Y6iWhV4P9iYC1KTjmJoLwE.jpg",
    "gallery": [
      "/__l5e/assets-v1/f953db9a-79bc-4200-b33f-af52835238d9/zyjrPMbm3oNsr1NyqGKNlPLgE.jpg",
      "/__l5e/assets-v1/a5c2c66f-9bb6-4b0b-9d08-5900c9dd07af/XwqPQ4RSSibWrQhNiZYcvAN5W5M.jpg",
      "/__l5e/assets-v1/235dbd1a-f45a-4542-bd7b-869ab44bcc7a/yrkKYXncEU0PxgYyGCgD2wdN9s.jpg"
    ]
  },
  {
    "title": "Tolva stool",
    "slug": "tolva-stool",
    "client": "Tolva",
    "discipline": "Furniture",
    "year": "2026",
    "description": "Three turned legs and a seat that forgives. Made to be moved around a kitchen for forty years.",
    "role": "Lead designer",
    "materials": "Lacquered beech",
    "size": "Ø 32 × 44 cm",
    "madeIn": "Paços de Ferreira, Portugal",
    "brief": "Tolva needed a kitchen stool light enough to carry with one hand.",
    "idea": "Three turned legs stand steady on uneven floors, and the soft seat edge doubles as a grip.",
    "result": "A stool made from four parts that ships flat and assembles without tools.",
    "image": "/__l5e/assets-v1/c9065d38-4b7a-4c8a-8f70-08e65993fa98/iBRWbcSp4OwY70qkySavw5iMY.jpg",
    "gallery": [
      "/__l5e/assets-v1/329ef2da-40b7-43be-b247-9d0657a513b9/8AtY4DGGll56OH0WIbfKtNS8oLc.jpg",
      "/__l5e/assets-v1/e2400058-4a9d-40d2-ae19-d88cda882c5e/Fvrs4vHvG0pmBbkaaPvOs1GrAAg.jpg",
      "/__l5e/assets-v1/eeb7e4b2-b079-4b1e-9720-d986bc99e8c3/YXD7DDmqmanDbEmc5KyK298Jg.jpg"
    ]
  },
  {
    "title": "Marea vase",
    "slug": "marea-vase",
    "client": "Marea Glass",
    "discipline": "Glassware",
    "year": "2025",
    "description": "Blown in one breath and left heavy at the base, so a single stem can stand without help.",
    "role": "Designer and art director",
    "materials": "Mouth-blown cobalt glass",
    "size": "Ø 17 × 24 cm",
    "madeIn": "Murano, Italy",
    "brief": "Marea asked for a vase that looks complete with a single stem or none at all.",
    "idea": "Extra glass gathers at the base, which keeps a tall stem upright and deepens the colour.",
    "result": "Each piece is blown in one breath, so no two shoulders are quite the same.",
    "image": "/__l5e/assets-v1/b91c2db5-171d-46d5-a75a-92e7ff42801b/H13bGAjK6Puo7Po7RIRLd7HtTM.jpg",
    "gallery": [
      "/__l5e/assets-v1/658a68f9-985f-4551-88f0-9c015553b9a5/9iHmZPcSBDlVDjNyrvpjfebjth8.jpg",
      "/__l5e/assets-v1/f72df955-2f45-4e63-9818-6596ee3ca066/ioJHFNUmz2nHVom9IbQjv1Ewnw.jpg",
      "/__l5e/assets-v1/9fa17c73-0fb2-4904-b619-2406c45d7bea/rH6vpmcVD1UWDZac6wwbIXVyAo.jpg"
    ]
  },
  {
    "title": "Ferro chair",
    "slug": "ferro-chair",
    "client": "Ferro Works",
    "discipline": "Furniture",
    "year": "2025",
    "description": "A pressed steel shell on four thin legs. Stacks to eight and weighs less than it looks.",
    "role": "Lead designer",
    "materials": "Pressed steel, powder coat",
    "size": "46 × 52 × 82 cm",
    "madeIn": "Braga, Portugal",
    "brief": "Ferro needed a stacking chair for cafés that did not look like contract furniture.",
    "idea": "One pressed shell does the work of seat and back, carried on four slim steel legs.",
    "result": "A chair that stacks eight high and comes in three quiet colours.",
    "image": "/__l5e/assets-v1/1d8f1dc7-95f1-457a-8eca-b675734a4c38/Uq9IdgXynzU9M2ZwjhxcLouvrNA.jpg",
    "gallery": [
      "/__l5e/assets-v1/51227b32-8a09-4cf6-a0f2-1b858850b195/mRAZl4z5xUry2mIkb44jEQBS7qg.jpg",
      "/__l5e/assets-v1/82ff56f5-2293-4acd-b888-b59217769cbe/jzMuNLl0Mc1P4axSS0VhxKSdCtQ.jpg",
      "/__l5e/assets-v1/b0b7817c-098a-4e09-9f7f-6ea2fed1bead/VmuN9HQuaxV5Qw37JLUpnqgaEQE.jpg"
    ]
  },
  {
    "title": "Alba moka",
    "slug": "alba-moka",
    "client": "Alba Caffè",
    "discipline": "Kitchen",
    "year": "2025",
    "description": "The classic eight-sided pot, redrawn with a cooler handle and a spout that stops dripping.",
    "role": "Product designer",
    "materials": "Cast aluminium, phenolic",
    "size": "Ø 11 × 19 cm",
    "madeIn": "Omegna, Italy",
    "brief": "Alba wanted to refresh a stovetop classic without losing what people love about it.",
    "idea": "The eight sides stay. The handle moves away from the heat and the spout gets a sharper lip.",
    "result": "A familiar pot that stays cool to hold and stops dripping on the counter.",
    "image": "/__l5e/assets-v1/094c3874-225a-4404-9a58-c39c976f40c5/LxHfghONpKeHKiqCyyjUscNazU.jpg",
    "gallery": [
      "/__l5e/assets-v1/6a8eb0c4-eb17-41b6-8932-b333320bf0a2/v5xstlIrJDaf6OXsXZR2gEFefKA.jpg",
      "/__l5e/assets-v1/971ee451-382f-4b55-9c25-08db4e71741b/YKJTMvbSVva1k1pbXUpfUud8A.jpg",
      "/__l5e/assets-v1/b9958f57-e544-4d11-8c19-e1d88b8ad989/Xx2VDa4qzlwj6fjt0WbVszsBA88.jpg"
    ]
  },
  {
    "title": "Halo ring",
    "slug": "halo-ring",
    "client": "Halo Audio",
    "discipline": "Product",
    "year": "2024",
    "description": "A speaker with no front or back. Sound leaves the ring evenly, so any seat in the room is right.",
    "role": "Industrial designer",
    "materials": "Frosted acrylic, aluminium",
    "size": "Ø 24 × 7 cm",
    "madeIn": "Eindhoven, Netherlands",
    "brief": "Halo needed a home speaker that would not have a front or a back.",
    "idea": "A continuous ring sends sound evenly around the room and hides every driver inside.",
    "result": "A speaker that can sit anywhere, with one touch surface and no visible buttons.",
    "image": "/__l5e/assets-v1/4937ce04-0fed-46b7-923b-602258db487f/vbSgrqqTg9tVCI66VW35NSkvahc.jpg",
    "gallery": [
      "/__l5e/assets-v1/129719ab-ea52-421b-b6cd-328751635e16/8LPUMrM8aXHvfHoCiVyH7uoLvW0.jpg",
      "/__l5e/assets-v1/7290fa8a-831d-482a-855d-02c35a19b182/3c0l3npi30qMNh7BaMjVM2upP8.jpg",
      "/__l5e/assets-v1/99aaeef1-cfdd-4e5e-a965-d206de0561ba/B9LeM2PLFspHF2F6Pgaod7l754.jpg"
    ]
  },
  {
    "title": "Funghi lamp",
    "slug": "funghi-lamp",
    "client": "Luce Nord",
    "discipline": "Lighting",
    "year": "2024",
    "description": "A lacquered dome on a tapered stem. The light falls down and the shade glows just enough.",
    "role": "Lead designer",
    "materials": "Lacquered steel, opal diffuser",
    "size": "Ø 26 × 34 cm",
    "madeIn": "Valencia, Spain",
    "brief": "Luce Nord wanted a table lamp with warm, useful light and a shape people remember.",
    "idea": "The dome throws light downward while a thin opal ring lets the shade glow softly.",
    "result": "A lamp in four lacquer colours, with a dimmer built into the base.",
    "image": "/__l5e/assets-v1/1ff03f9b-e31a-47e9-bf8c-1e662d5fec05/3Ry5ODEnMPcicmKdtR0RR1FW1I.jpg",
    "gallery": [
      "/__l5e/assets-v1/723effbd-c050-4834-82bc-9a624203cce6/S1YdrupSfB2muD7Xsu1OmAVkuk.jpg",
      "/__l5e/assets-v1/36dbb41b-c036-4a9f-860f-320a68c91e37/zt0U8gv1mHuQ405QjdDuLsOkw.jpg",
      "/__l5e/assets-v1/573d753f-1e7a-4bbb-b902-8f04b9cb815f/bJ6FcSJYzCzf47fASS8mt93X3Mw.jpg"
    ]
  },
  {
    "title": "Ceru jug",
    "slug": "ceru-jug",
    "client": "Ceru Studio",
    "discipline": "Glassware",
    "year": "2024",
    "description": "Cobalt glass with a pour lip tested on four hundred glasses of water, and one bad tablecloth.",
    "role": "Designer",
    "materials": "Pressed cobalt glass",
    "size": "Ø 13 × 18 cm",
    "madeIn": "Marinha Grande, Portugal",
    "brief": "Ceru asked for a water jug that pours cleanly from the first glass to the last.",
    "idea": "The lip was shaped through dozens of pouring tests, then the handle was set to balance it.",
    "result": "A jug that fills a table of six and never leaves a drip on the cloth.",
    "image": "/__l5e/assets-v1/9795369d-46f3-4a36-a474-651891c82c4b/z6H7lOc00ciCJHfGspGVejbPX74.jpg",
    "gallery": [
      "/__l5e/assets-v1/2a3eaf21-fa8e-4a66-9d95-a014936e4613/3Ml67PgTzDreJGBhjUzW5lloqI.jpg",
      "/__l5e/assets-v1/f2a3a613-7dea-415b-a70d-e2d0c082aa2d/uhqCdDxdEixwUgH8Fhtr2DbZ4I.jpg",
      "/__l5e/assets-v1/91012d5a-24c7-4f93-939d-445ffbfc12f8/OgeFFbtLun0pW62hBYUM6rYEGm4.jpg"
    ]
  },
  {
    "title": "Conca dish",
    "slug": "conca-dish",
    "client": "Conca",
    "discipline": "Tableware",
    "year": "2023",
    "description": "A serving dish cast from a real scallop shell, then scaled until it could hold a whole meal.",
    "role": "Designer and model maker",
    "materials": "Glazed stoneware",
    "size": "32 × 30 × 6 cm",
    "madeIn": "Caldas da Rainha, Portugal",
    "brief": "Conca wanted one generous serving dish inspired by the coast it comes from.",
    "idea": "A real scallop shell was scanned, simplified and scaled until it could hold a whole meal.",
    "result": "A dish with ribs that keep food in place and catch the light across a table.",
    "image": "/__l5e/assets-v1/12c3ab64-238e-4423-a577-ea8dfdefdd30/UGXFWio7uUBfz99It94FDrjMfT0.jpg",
    "gallery": [
      "/__l5e/assets-v1/0d555717-526d-4408-9646-e6cdb6287211/1kR5HZbcX08MIloHeHb8kCEaxo.jpg",
      "/__l5e/assets-v1/2452f5a3-0e29-4be5-b3e6-320d5864ed4b/qtzUwLC0sqmiy873TO8qamWg.jpg",
      "/__l5e/assets-v1/acca3b48-61fb-4334-82ed-b56b5285fc6c/v9RnJYcZAkuJfEow1uUkJ4NTBc.jpg"
    ]
  },
  {
    "title": "Rivo can",
    "slug": "rivo-can",
    "client": "Rivo Garden",
    "discipline": "Home",
    "year": "2023",
    "description": "A watering can with a long reach and a balance point right under the hand, even when full.",
    "role": "Lead designer",
    "materials": "Brushed stainless steel",
    "size": "38 × 14 × 30 cm",
    "madeIn": "Solingen, Germany",
    "brief": "Rivo needed a watering can that stays comfortable when it is completely full.",
    "idea": "The handle sits directly above the centre of gravity, with a long neck for reaching pots.",
    "result": "A two-litre can that balances on one finger and will last for decades.",
    "image": "/__l5e/assets-v1/8089e7f1-b528-4594-87c4-214efb8d18eb/2KObR3p0C9eTzH01ZNQ1Hi2gILw.jpg",
    "gallery": [
      "/__l5e/assets-v1/9e882142-0117-4001-bcb8-ab8a4be1a666/EnjSs4GsTuSisjHrHNN6Hxr9Uk.jpg",
      "/__l5e/assets-v1/ab117bfa-eb3e-47e5-a176-724403127c12/5QnyrVcZc1whMXM0nj4kp0fkcI.jpg",
      "/__l5e/assets-v1/4b0d746c-f5ed-40a3-88c5-13b70d7e0096/2D32JXJHreYrbtL9zlR1HUA3zss.jpg"
    ]
  },
  {
    "title": "Graffa clip",
    "slug": "graffa-clip",
    "client": "Graffa Office",
    "discipline": "Stationery",
    "year": "2023",
    "description": "One bent wire, reconsidered. It holds thirty sheets and leaves no mark on the top page.",
    "role": "Designer",
    "materials": "Polished spring steel",
    "size": "3.3 × 1 cm",
    "madeIn": "Milan, Italy",
    "brief": "Graffa asked whether the most ordinary object on a desk could still be improved.",
    "idea": "A slightly wider inner loop spreads the pressure, so paper is held without being marked.",
    "result": "A clip that holds thirty sheets and leaves the top page clean.",
    "image": "/__l5e/assets-v1/8c97a6cc-dd13-4c17-85c4-1519a303dd5a/hacvb0qPwN08v5rTmZwWSu4TAM0.jpg",
    "gallery": [
      "/__l5e/assets-v1/8eeb88e2-f55d-4565-8f75-f538c544359d/aJcBqy6bNzNINFNlKrbcdNEsl7Y.jpg",
      "/__l5e/assets-v1/47d28733-3160-424e-bb5c-294f1fb08bff/E6nSeA1rhHBIaYNhw6USpojz0o.jpg",
      "/__l5e/assets-v1/d5795573-5eec-48b7-88a7-fd43e4a5599d/JeOkx7T7kQ9ayVrxEjGIw3Usxs.jpg"
    ]
  },
  {
    "title": "Casa Bianca",
    "slug": "casa-bianca",
    "client": "Casa Bianca",
    "discipline": "Spatial",
    "year": "2022",
    "description": "A courtyard house study in plaster and shadow, and the reason this museum has its skylights.",
    "role": "Spatial designer",
    "materials": "Lime plaster, local stone",
    "size": "140 m²",
    "madeIn": "Comporta, Portugal",
    "brief": "A small courtyard house needed to stay cool and bright through long summers.",
    "idea": "Thick curved walls shade the court, and one deep opening frames a piece of the sky.",
    "result": "A quiet house shaped by shadow, and the starting point for this museum's skylights.",
    "image": "/__l5e/assets-v1/fe22204a-2626-4251-952e-b4c2326a4b65/nk2nTPXJzggDqhRIJxsQIWstI.jpg",
    "gallery": [
      "/__l5e/assets-v1/d8986699-3688-48b5-9647-1d7f60dc65d0/bSi9LICCW6ietWxs9qQ7B8Rye9s.jpg",
      "/__l5e/assets-v1/d38215bf-ef89-49e6-a928-aa706b653e68/Mo3o8kGoDn42OjQo7epR3lHyBIs.jpg",
      "/__l5e/assets-v1/564e0966-c540-4f68-825f-17d6ddc223b5/wJeluRu6sfTQpWLILxUWMnxywQ.jpg"
    ]
  }
];

export const posts: Post[] = [
  {
    "title": "Designing with shadow",
    "slug": "designing-with-shadow",
    "date": "October 2026",
    "excerpt": "Why I judge a form at five in the afternoon, never at noon.",
    "body": [
      "A shape tells the truth when the light is low. At noon every surface looks acceptable. Late in the day, each small mistake throws a long shadow.",
      "So the models in the studio sit on a west-facing shelf. If a curve still feels right at five o'clock, it stays."
    ],
    "image": "/__l5e/assets-v1/8dc95b88-43dd-495e-bfeb-cdece603a9db/tCqrToZHYd9N1i2T3wQMUCHkIU.jpg"
  },
  {
    "title": "Colour from the street",
    "slug": "colour-from-the-street",
    "date": "August 2026",
    "excerpt": "The best palettes are already painted on somebody's wall.",
    "body": [
      "Before choosing a colour I walk. Faded shutters and sun-bleached plaster have already been tested by years of weather, and they age well.",
      "I photograph them, match them in lacquer, and test them beside real wood and steel."
    ],
    "image": "/__l5e/assets-v1/5cd66125-b601-494b-a541-edd71f991ba9/UPxeWMgp2aYW42cgDB0bnbdeMw.jpg"
  },
  {
    "title": "Stairs, handles and the hand",
    "slug": "stairs-handles-and-the-hand",
    "date": "May 2026",
    "excerpt": "A good handle and a good stair solve the same problem.",
    "body": [
      "Both meet the body at a precise moment and both are noticed only when they are wrong. I keep a notebook of measurements from stairs I enjoy climbing.",
      "The same quiet proportions often end up in a kettle handle."
    ],
    "image": "/__l5e/assets-v1/848c62cd-953a-4202-bdde-cd6d9f9b8922/WJAKytyPiYE4P3X9ykv5fxou2m4.jpg"
  },
  {
    "title": "A building is a big object",
    "slug": "a-building-is-a-big-object",
    "date": "February 2026",
    "excerpt": "What architects taught me about designing small things.",
    "body": [
      "Architects think about how you arrive. Object designers often forget. A teapot also has an approach, a threshold and a room inside it.",
      "Thinking this way changed how I place a lid, a spout and a grip."
    ],
    "image": "/__l5e/assets-v1/62cfc58c-8ee0-4f6f-8f21-1570d4b4e6b3/qRcmo74mpugYncOkhVvt1wKm8M.jpg"
  }
];

export const aboutImage = "/__l5e/assets-v1/5d102d34-06da-40fb-a76f-94548b31e458/d4ymbr2FUPieByxRHlfPdtwsk2k.jpg";

export const site = {
  brand: "Maren Holt",
  heading: "Maren Holt, object designer",
  intro: "Twelve objects in three sunlit halls. Walk in and open any of them.",
  enter: "Enter the museum",
  rooms: ["Objects", "Vessels", "Light and form"],
  closing: "Every object here began as a conversation.",
  collection: {
    heading: "Collection",
    intro: "Twelve pieces, newest first. Choose one and go straight to its wall.",
  },
  journal: {
    heading: "Journal",
    intro: "Short notes from the studio on form, light and making things.",
    back: "All notes",
  },
  about: {
    lead: "I design everyday objects that are calm to use and hard to throw away.",
    text: [
      "For eleven years I have worked with small manufacturers across Europe, from glass furnaces in Murano to a family foundry outside Porto. Most projects begin in the workshop, with the people who will actually make the thing.",
      "I draw at full size, build rough models early, and keep only what the hand notices. The result is usually simpler than the brief expected.",
    ],
    facts: [
      ["Based in", "Lisbon, Portugal"],
      ["Practice", "Independent since 2015"],
      ["Works with", "Makers and small brands"],
      ["Languages", "English, Portuguese, German"],
    ] as [string, string][],
    stepsHeading: "How a project moves",
    steps: [
      ["Listen", "A day at your workshop or office, before any sketching."],
      ["Draw", "Full-size drawings and paper models we can pass around."],
      ["Make", "Prototypes with your makers, in the final material."],
      ["Release", "Production files, photography and a launch story."],
    ] as [string, string][],
  },
  services: {
    lead: "Four ways to work together. Each one starts with a short call and a fixed quote.",
    items: [
      ["Product design", "From €9,000", "A new object from first idea to production files, made with your manufacturer."],
      ["Collection direction", "From €14,000", "Shape, material and colour rules for a whole range, so every piece belongs together."],
      ["Prototyping", "From €3,500", "Working models in the real material when you need an answer before you invest."],
      ["Design review", "€2,400", "Two focused days on an existing product, with a written list of what to change."],
    ] as [string, string, string][],
    cta: "Start a project",
  },
  contact: {
    lead: "Tell me what you are making. I reply within two working days.",
    facts: [
      ["Email", "hello@example.com"],
      ["Studio", "Rua das Flores 28, Lisbon"],
      ["Visiting hours", "Tue to Sat, 10:00 to 18:00"],
    ] as [string, string][],
    social: [
      ["Instagram", "https://instagram.com"],
      ["Behance", "https://behance.net"],
      ["LinkedIn", "https://linkedin.com"],
    ] as [string, string][],
  },
};

// Materials of the 3D halls (the engine needs plain hex values).
export const scene = {
  wall: "#E3D5C1",
  floor: "#CDBCA2",
  stone: "#E0D2BC",
  frame: "#3A2A1C",
  accent: "#C8913F",
  ink: "#1F1810",
  mount: "#F6F0E6",
};
