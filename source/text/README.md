# The texts of the app

Each app language has one file in `source/app/text/`, in ICU MessageFormat. `en.json` is the source, and the others are translations of it. Git holds the files, and the browser reads them as they are.

| Command, from the root of the repository | What it does |
|---|---|
| `node source/text/xliff.mjs export nl-NL dutch.xlf` | Writes the English and the Dutch as XLIFF 2.1, for a translator |
| `node source/text/xliff.mjs import dutch.xlf` | Puts the translation in `source/app/text/nl.json`, whole or not at all |

- The import refuses a missing text, a key that the app does not have, a placeholder that is not the English one, a plural form that the language needs and that is not there, and an English text that has changed since the export. It names each one.
- To add a language, export its tag, import the translation, and add its code to `UI` in `source/app/strings.js`.
- The reader in `strings.js` is our own, 20 lines long. It knows placeholders, plurals, choices and quotes, and refuses the rest. The libraries for MessageFormat bring dates, currencies and a compile step, and the texts use none of these.
- `pseudo.mjs` makes a pretended language from the English, 40% longer and from right to left. The browser tests in `source/test/browser/layout.test.mjs` use it. It is not on the site.
- `schema/` holds the schema of XLIFF 2.1 from OASIS. The export is tested against it.
