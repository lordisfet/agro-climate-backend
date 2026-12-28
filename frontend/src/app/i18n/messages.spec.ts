import { Language, LANGUAGES, PluralForms } from './messages';

type Message = string | PluralForms;

const languages = Object.keys(LANGUAGES) as Language[];
const messages = (language: Language) =>
  Object.entries<Message>(LANGUAGES[language].messages as Record<string, Message>);
const texts = (message: Message) =>
  typeof message === 'string' ? [message] : Object.values(message);
const placeholders = (text: string) =>
  [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]))].sort();
const ukrainian = new Map(messages('uk'));

describe.each(languages)('словник %s', (language) => {
  it('має ті самі ключі, що й український', () => {
    expect(
      messages(language)
        .map(([key]) => key)
        .sort(),
    ).toEqual([...ukrainian.keys()].sort());
  });

  it.each(messages(language))('%s: немає порожніх текстів', (_key, message) => {
    for (const text of texts(message)) {
      expect(text.trim()).toBe(text);
      expect(text).not.toBe('');
    }
  });

  it.each(messages(language))('%s: ті самі підстановки, що й в українському', (key, message) => {
    const expected = placeholders(texts(ukrainian.get(key)!)[0]);
    for (const text of texts(message)) {
      expect(placeholders(text)).toEqual(expected);
      // Непарні дужки або пробіл усередині: такий текст підстановку не отримає
      expect(text.replace(/\{\w+\}/g, '')).not.toMatch(/[{}]/);
    }
  });

  it('множина має саме ті форми, які потрібні мові', () => {
    const forms = new Intl.PluralRules(LANGUAGES[language].locale).resolvedOptions()
      .pluralCategories;
    for (const [key, message] of messages(language)) {
      expect(typeof message, key).toBe(typeof ukrainian.get(key));
      if (typeof message !== 'string') {
        expect(Object.keys(message).sort(), key).toEqual([...forms].sort());
        expect(placeholders(message.other), key).toContain('count');
      }
    }
  });
});
