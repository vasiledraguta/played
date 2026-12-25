import { AUTHOR, HOME_TITLE, SITE_NAME, SITE_URL } from "./site";

const PERSON = { "@id": "https://draguta.dev/#person" };
const WEBSITE = { "@id": `${SITE_URL}/#website` };

export function shelfSchema(description: string) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Person",
        ...PERSON,
        name: AUTHOR,
        url: "https://draguta.dev",
        sameAs: [
          "https://github.com/vasiledraguta",
          "https://x.com/vasiledraguta",
        ],
      },
      {
        "@type": "WebSite",
        ...WEBSITE,
        name: SITE_NAME,
        url: `${SITE_URL}/`,
        inLanguage: "en",
        publisher: PERSON,
      },
      {
        "@type": "CollectionPage",
        name: HOME_TITLE,
        description,
        url: `${SITE_URL}/`,
        isPartOf: WEBSITE,
        author: PERSON,
        image: `${SITE_URL}/og-image.jpg`,
      },
    ],
  };
}
