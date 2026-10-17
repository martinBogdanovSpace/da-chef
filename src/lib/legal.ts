// The privacy policy and terms, in both languages. A plain-language draft for a small app; it is
// not legal advice. Keep it in step with what the app actually stores and who processes it.

import type { Locale } from "@/lib/i18n/dictionaries";

// Where people write about their data. Must reach the owner (set up as a forward at the registrar).
export const CONTACT_EMAIL = "privacy@da-chef.com";
export const LEGAL_UPDATED = "2026-10-18";

export type LegalSection = { heading: string; paragraphs?: string[]; items?: string[] };
export type LegalDocument = { title: string; intro: string; sections: LegalSection[] };

const privacy: Record<Locale, LegalDocument> = {
  bg: {
    title: "Поверителност",
    intro:
      "da chef е приложение за рецепти, седмично меню и списък за пазаруване. Тук е описано кои ваши данни пазим, защо и какво можете да направите с тях.",
    sections: [
      {
        heading: "Какво пазим",
        items: [
          "Профил: имейл, име (по желание) и паролата ви, запазена само като криптографски хеш.",
          "Съдържание: рецептите, категориите, съставките, менюто, списъците за пазаруване, продуктите „Винаги вкъщи“ и шаблоните, които вие и домакинството ви създавате.",
          "Домакинство: кои профили са в него и кодът за покана.",
          "Технически записи: за защита от злоупотреба пазим за кратко IP адреса и имейла при опити за вход, регистрация и смяна на парола (до един час). Линковете за нова парола се пазят като хеш и изтичат след час.",
        ],
      },
      {
        heading: "Защо",
        paragraphs: [
          "Само за да работи приложението: да влезете в профила си, да виждате и споделяте с домакинството си рецептите, менюто и списъка, и да пресмятаме цените на продуктите. Правното основание е договорът с вас (използването на приложението). Не продаваме данни, не показваме реклами и не ви следим.",
        ],
      },
      {
        heading: "Кой обработва данните",
        items: [
          "Vercel: хостинг на сайта (сървъри във Франкфурт, Германия).",
          "Neon: базата данни, в която се пазят профилите и съдържанието.",
          "Groq и Google (Gemini), САЩ: когато ползвате функциите с изкуствен интелект (готвачът, оценката на хранителни стойности, AI менюто, подреждането на продукти), текстът на съответните рецепти, съставки или въпроси се изпраща към тях, за да се получи отговор. Имейлът и името ви не се изпращат.",
          "Resend, ЕС: изпраща имейлите за нова парола.",
          "Sentry, ЕС: записва техническите грешки, за да ги поправим. Не изпращаме IP адреси, бисквитки, съдържанието на формите или разговорите с готвача.",
        ],
      },
      {
        heading: "Бисквитки",
        paragraphs: [
          "Ползваме само необходимите бисквитки: една за входа в профила и една за избрания език. В браузъра се помнят и настройките за случайно меню. Няма бисквитки за анализ или реклама, затова няма и банер за съгласие.",
        ],
      },
      {
        heading: "Споделени рецепти",
        paragraphs: [
          "Ако направите рецепта публична, всеки с линка може да я види, и тя се появява в „Открий“. Показваме само първото ви име, никога имейла. Можете да я направите отново лична по всяко време.",
        ],
      },
      {
        heading: "Колко време",
        paragraphs: [
          "Докато имате профил. Когато го изтриете, изтриваме профила ви. Ако сте сами в домакинството, изтриваме и цялото му съдържание. Ако го споделяте, рецептите, които сте добавили, остават за другите членове, но вече не са свързани с вас.",
        ],
      },
      {
        heading: "Вашите права",
        items: [
          "Да изтеглите данните си: Профил → „Изтегли данните си“.",
          "Да изтриете профила си: Профил → „Изтрий профила“.",
          "Да поправите данните си: рецептите и менюто се редактират в приложението.",
          `За всичко останало, включително достъп, възражение или ограничаване, пишете на ${CONTACT_EMAIL}. Имате право и да подадете жалба до Комисията за защита на личните данни (cpdp.bg).`,
        ],
      },
    ],
  },
  en: {
    title: "Privacy",
    intro:
      "da chef is an app for recipes, a weekly meal plan and a shopping list. This page explains what data we keep, why, and what you can do about it.",
    sections: [
      {
        heading: "What we keep",
        items: [
          "Account: your email, your name (optional) and your password, stored only as a cryptographic hash.",
          "Content: the recipes, categories, ingredients, meal plans, shopping lists, “Always at home” items and templates you and your household create.",
          "Household: which accounts belong to it and its invite code.",
          "Technical records: to prevent abuse we briefly keep the IP address and email of log-in, sign-up and password-reset attempts (up to an hour). Password-reset links are stored as a hash and expire after an hour.",
        ],
      },
      {
        heading: "Why",
        paragraphs: [
          "Only to run the app: to log you in, to show and share recipes, plans and lists with your household, and to estimate product prices. The legal basis is our agreement with you (your use of the app). We don't sell data, show ads or track you.",
        ],
      },
      {
        heading: "Who processes it",
        items: [
          "Vercel: hosts the site (servers in Frankfurt, Germany).",
          "Neon: the database that holds accounts and content.",
          "Groq and Google (Gemini), USA: when you use the AI features (the chef, nutrition estimates, the AI week plan, sorting products), the text of the recipes, ingredients or questions involved is sent to them to get an answer. Your email and name are not sent.",
          "Resend, EU: sends password-reset emails.",
          "Sentry, EU: records technical errors so we can fix them. We don't send IP addresses, cookies, form contents or chats with the chef.",
        ],
      },
      {
        heading: "Cookies",
        paragraphs: [
          "We only use necessary cookies: one to keep you logged in and one for your language. Your random-menu settings are remembered in your browser. There are no analytics or advertising cookies, so there's no consent banner.",
        ],
      },
      {
        heading: "Shared recipes",
        paragraphs: [
          "If you make a recipe public, anyone with the link can see it and it appears in Explore. We show only your first name, never your email. You can make it private again at any time.",
        ],
      },
      {
        heading: "How long",
        paragraphs: [
          "For as long as you have an account. When you delete it, we delete your account. If you're alone in your household, we also delete everything in it. If you share it, the recipes you added stay for the other members but are no longer linked to you.",
        ],
      },
      {
        heading: "Your rights",
        items: [
          "Download your data: Profile → “Download your data”.",
          "Delete your account: Profile → “Delete account”.",
          "Correct your data: recipes and plans are edited in the app.",
          `For anything else, including access, objection or restriction, write to ${CONTACT_EMAIL}. You can also complain to your data protection authority (in Bulgaria, the CPDP at cpdp.bg).`,
        ],
      },
    ],
  },
};

const terms: Record<Locale, LegalDocument> = {
  bg: {
    title: "Условия за ползване",
    intro: "С регистрацията в da chef приемате тези условия. Кратки са, прочетете ги.",
    sections: [
      {
        heading: "Услугата",
        paragraphs: [
          "da chef е безплатно приложение за рецепти, седмично меню и списък за пазаруване, предоставяно такова, каквото е. Може да го променяме, да добавяме или махаме функции.",
        ],
      },
      {
        heading: "Вашият профил",
        paragraphs: [
          "Отговаряте за паролата си и за това, което се случва в профила ви. Съдържанието, което добавяте, остава ваше. Давате ни право да го пазим и показваме, доколкото е нужно, за да работи приложението, включително на домакинството ви и, ако го направите публично, на всички.",
        ],
      },
      {
        heading: "Добро поведение",
        items: [
          "Не качвайте чуждо съдържание без право и нищо незаконно или обидно в публичните рецепти.",
          "Не се опитвайте да пречите на работата на приложението или да достъпвате чужди данни.",
          "Можем да спрем профил, който нарушава тези правила.",
        ],
      },
      {
        heading: "Цени и съвети",
        paragraphs: [
          "Цените идват от публичните данни „Колко струва“ и от брошурите на магазините и са приблизителни: в магазина може да са различни. Отговорите на готвача и хранителните стойности се генерират от изкуствен интелект и може да са неточни. Проверявайте алергени и храни, които не понасяте.",
        ],
      },
      {
        heading: "Отговорност",
        paragraphs: [
          "Правим всичко възможно приложението да работи и данните да са защитени, но не можем да гарантираме, че няма да има прекъсвания или грешки. Доколкото законът позволява, не носим отговорност за косвени вреди от ползването му.",
        ],
      },
      {
        heading: "Край и промени",
        paragraphs: [
          `Можете да изтриете профила си по всяко време от Профил. При съществени промени в условията ще ви уведомим в приложението. Въпроси: ${CONTACT_EMAIL}.`,
        ],
      },
    ],
  },
  en: {
    title: "Terms of use",
    intro: "By signing up for da chef you agree to these terms. They're short, so please read them.",
    sections: [
      {
        heading: "The service",
        paragraphs: [
          "da chef is a free app for recipes, a weekly meal plan and a shopping list, provided as is. We may change it and add or remove features.",
        ],
      },
      {
        heading: "Your account",
        paragraphs: [
          "You're responsible for your password and for what happens in your account. The content you add stays yours. You let us store and show it as far as needed to run the app, including to your household and, if you make it public, to everyone.",
        ],
      },
      {
        heading: "Fair use",
        items: [
          "Don't upload content you have no right to, or anything illegal or offensive in public recipes.",
          "Don't try to disrupt the app or access other people's data.",
          "We may suspend an account that breaks these rules.",
        ],
      },
      {
        heading: "Prices and advice",
        paragraphs: [
          "Prices come from the public “Колко струва” data and shop brochures and are estimates: they may differ in the shop. The chef's answers and nutrition figures are generated by AI and may be wrong. Always check for allergens and foods you can't eat.",
        ],
      },
      {
        heading: "Liability",
        paragraphs: [
          "We do our best to keep the app running and your data safe, but we can't promise it will be free of interruptions or errors. As far as the law allows, we're not liable for indirect damage from using it.",
        ],
      },
      {
        heading: "Ending and changes",
        paragraphs: [
          `You can delete your account at any time from Profile. If the terms change in a meaningful way, we'll tell you in the app. Questions: ${CONTACT_EMAIL}.`,
        ],
      },
    ],
  },
};

export function getLegal(kind: "privacy" | "terms", locale: Locale): LegalDocument {
  return (kind === "privacy" ? privacy : terms)[locale];
}
