// Sample definitions of the Atlas. A country sample is "the most visited origins under that
// country's domain suffix". It is a proxy: it misses a country's sites on .com (the United
// States has no usable sample this way) and it counts foreign sites using a local suffix.

export const COUNTRY_TLDS = {
  in: "India", jp: "Japan", br: "Brazil", de: "Germany", ru: "Russia", it: "Italy", fr: "France",
  pl: "Poland", id: "Indonesia", uk: "United Kingdom", es: "Spain", ir: "Iran", ar: "Argentina",
  nl: "Netherlands", mx: "Mexico", tr: "Türkiye", ua: "Ukraine", kr: "South Korea", cz: "Czechia",
  ro: "Romania", za: "South Africa", vn: "Vietnam", gr: "Greece", cl: "Chile", pk: "Pakistan",
  ca: "Canada", tw: "Taiwan", au: "Australia", hu: "Hungary", my: "Malaysia", se: "Sweden", pe: "Peru",
};

export const SECTOR_TLDS = { gov: "United States government (.gov)", edu: "United States higher education (.edu)" };

export const SET_LABELS = {
  top10k: "World top 10,000", top1k: "World top 1,000", known: "Well-known sites",
  ...Object.fromEntries(Object.entries(COUNTRY_TLDS).map(([t, n]) => ["cc-" + t, `${n} (.${t})`])),
  ...Object.fromEntries(Object.entries(SECTOR_TLDS).map(([t, n]) => ["tld-" + t, n])),
};

// Well-known sites used by the game and by examples on pages. General-audience names only.
// A site is used only if it is in the CrUX top 100,000 for the month.
export const KNOWN_SITES = [
  // reference and knowledge
  "wikipedia.org", "en.wikipedia.org", "britannica.com", "archive.org", "stackoverflow.com", "github.com", "quora.com",
  "medium.com", "wikihow.com", "imdb.com", "goodreads.com", "khanacademy.org", "coursera.org", "duolingo.com",
  "nature.com", "sciencedirect.com", "arxiv.org", "nih.gov", "who.int", "un.org", "europa.eu", "nasa.gov", "mit.edu",
  "harvard.edu", "stanford.edu", "ox.ac.uk", "cam.ac.uk", "mayoclinic.org", "webmd.com", "healthline.com",
  // news, English
  "nytimes.com", "washingtonpost.com", "wsj.com", "theguardian.com", "bbc.com", "bbc.co.uk", "cnn.com", "reuters.com",
  "apnews.com", "bloomberg.com", "ft.com", "economist.com", "forbes.com", "npr.org", "usatoday.com", "foxnews.com",
  "nbcnews.com", "cbsnews.com", "theatlantic.com", "newyorker.com", "time.com", "politico.com", "theverge.com",
  "wired.com", "techcrunch.com", "arstechnica.com", "cnet.com", "businessinsider.com", "independent.co.uk",
  "telegraph.co.uk", "dailymail.co.uk", "thetimes.com", "aljazeera.com", "abc.net.au", "cbc.ca", "smh.com.au",
  "timesofindia.indiatimes.com", "hindustantimes.com", "ndtv.com", "thehindu.com", "indianexpress.com", "scmp.com",
  "straitstimes.com", "japantimes.co.jp", "news24.com",
  // news, other languages
  "lemonde.fr", "lefigaro.fr", "liberation.fr", "leparisien.fr", "20minutes.fr", "francetvinfo.fr", "ouest-france.fr",
  "spiegel.de", "zeit.de", "faz.net", "sueddeutsche.de", "bild.de", "welt.de", "tagesschau.de",
  "elpais.com", "elmundo.es", "abc.es", "lavanguardia.com", "marca.com", "clarin.com", "lanacion.com.ar", "infobae.com",
  "eltiempo.com", "eluniversal.com.mx", "milenio.com", "emol.com", "elcomercio.pe",
  "corriere.it", "repubblica.it", "gazzetta.it", "lastampa.it", "ilsole24ore.com",
  "globo.com", "uol.com.br", "folha.uol.com.br", "estadao.com.br", "publico.pt",
  "nos.nl", "nu.nl", "telegraaf.nl", "aftonbladet.se", "svt.se", "wp.pl", "onet.pl", "gazeta.pl",
  "asahi.com", "yomiuri.co.jp", "nhk.or.jp", "mainichi.jp", "nikkei.com", "chosun.com", "naver.com", "daum.net",
  "hurriyet.com.tr", "sabah.com.tr", "detik.com", "kompas.com", "vnexpress.net", "rbc.ru", "lenta.ru", "ria.ru",
  "pravda.com.ua", "idnes.cz", "index.hu", "digi24.ro", "kathimerini.gr", "dawn.com", "thestar.com.my",
  // platforms, commerce, services
  "google.com", "youtube.com", "facebook.com", "instagram.com", "x.com", "twitter.com", "linkedin.com", "reddit.com",
  "pinterest.com", "tiktok.com", "whatsapp.com", "telegram.org", "discord.com", "twitch.tv", "netflix.com", "spotify.com",
  "amazon.com", "amazon.co.uk", "amazon.de", "amazon.fr", "amazon.co.jp", "amazon.in", "ebay.com", "etsy.com",
  "walmart.com", "target.com", "bestbuy.com", "ikea.com", "aliexpress.com", "alibaba.com", "rakuten.co.jp",
  "mercadolibre.com.ar", "mercadolibre.com.mx", "mercadolivre.com.br", "flipkart.com", "shopee.co.id", "tokopedia.com",
  "allegro.pl", "zalando.de", "booking.com", "airbnb.com", "tripadvisor.com", "expedia.com", "yelp.com",
  "microsoft.com", "apple.com", "openai.com", "anthropic.com", "adobe.com", "canva.com", "wordpress.com", "wordpress.org",
  "shopify.com", "cloudflare.com", "mozilla.org", "paypal.com", "stripe.com", "zoom.us", "dropbox.com", "notion.so",
  "yahoo.com", "yahoo.co.jp", "bing.com", "duckduckgo.com", "baidu.com", "yandex.ru", "vk.com", "mail.ru",
  "weather.com", "accuweather.com", "espn.com", "nba.com", "fifa.com", "uefa.com", "allrecipes.com", "indeed.com",
  "glassdoor.com", "zillow.com", "craigslist.org", "leboncoin.fr", "doctolib.fr", "service-public.fr", "gov.uk",
  "usa.gov", "irs.gov", "cdc.gov", "india.gov.in", "gov.br", "canada.ca", "nhs.uk",
];
