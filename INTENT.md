# Intent

What the owner of Vocabulator asked for and decided, cleaned up from the design session of 29 December 2026. Part 1 is the intent as it stands. Part 2 lists the prompts in order, including ideas that were later replaced. The [specification](spec/index.html) says how each point is met.

## Part 1: Where the intent stands

### Product

- An offline rival to Duolingo that runs in the browser.
- The first course is Dutch for speakers of British English.
- Courses follow the A1, A2 and onwards scale.
- The structure supports many home languages, many languages to learn, and an app interface in many languages.
- The app is non-commercial.
- It is called Vocabulator and is presented from `vocabulator.polycode.co.uk`.

### Words and lessons

- Vocabulary is built into lists of words. Lists are graded by % use at A1, A2 and so on.
- Lists are tagged with specialisations, such as shopping and corporate life, and with channels: speech, letters and texting.
- Exercises cover reading and writing.
- Marking is flexible wherever the language allows it, and very flexible in the home language.
- Speaking exercises use a local AI as judge, to see whether the spoken answer would be accepted as a written one.
- A library of posts covers quirky language features. Each has a video and a link to the page with its lessons.
- A YouTube channel carries exercises. Videos play embedded in a page, so the page records progress.

### Offline and storage

- The home page loads language modules into browser storage.
- Browsing to a section downloads it. A "download all" option is also offered.
- Users can manage local storage.
- Progress is tracked in the browser, in an immutable record of lessons learned, so that offline and remote copies avoid conflicts.

### Moving progress between devices

- There is no remote storage. Sharing is free, for example through a link.
- **QR code:** holds only the furthest point in each linear section, with one link per language.
- **Emailed link and file download:** each holds the highest precision that can be kept consistently.

### Data responsibility

- The owner must not take on responsibility for customer data.
- The owner wants some means of seeing basic stats, such as visitor numbers.

### On-device help

- Lessons adapt to the resources available, such as voice recognition built into Chrome or Apple Intelligence.
- Where an AI model is available in the browser, or can be loaded with something like transformers.js, a tutor bot gives advice that helps the user understand a mistake.

### Content quality

- All lesson questions are generated, pushed through an evaluation, then published as static files.
- Evaluations use an LLM as judge.
- Lessons collect feedback, and there is a queue of user feedback.
- Users can request other languages.

### Sources and standards

- Open source dictionaries are used where possible.
- Words, lessons and progress are stored in normative, published data structures.
- Lessons carry citations. They link to local definitions where open source material can be distributed, and link out to free dictionaries and encyclopaedias.
- Staying non-commercial opens up CEFR usage data.

### Reach

- Organisations are offered a free tool that can be white-labelled or embedded.
- A partner supplies a few images and chooses a base colour palette. The brand is set from a query string. Public brandings can optionally be picked from a settings cog.
- A free MCP server downloads lessons alongside prose guidance and takes the user through them, with an LLM as judge. It credits the dictionary sources with the lessons.

### Build

- The CDK app is JavaScript.
- The repository keeps the design artefacts in its root and everything else, apart from the outreach drafts, in `source/`.
- The prototype is accepted. Everything else in the specification is to be built, apart from the items on hold.

### On hold, in this order

1. **Real traffic.** See whether the app gets users first.
2. **The request to the NT2Lex authors.** It waits for traffic.
3. **The donation button.** It comes last, behind the request. Users come before any request for a contribution.

### Delegated

- The launch language sets were left to Claude to pick. The pick is Dutch from British English, then Dutch from Ukrainian and from Arabic, then English from Dutch.

## Part 2: The prompts, in order

Spelling and wording are tidied. Struck-through text was replaced by a later prompt.

1. Specify this and make web artefacts I can review. It's an offline rival to Duolingo:
   - It follows the A1, A2 and onwards scale.
   - Vocabulary is built into lists of words, with lists graded by % use at A1, A2 and so on. Lists are tagged with specialisations (shopping, corporate life) and channels (speech, letters, texting).
   - Exercises cover reading and writing. Be flexible where legal, and very flexible in the home language.
   - The home page loads language modules into browser storage. Download automatically when browsing to a section, with a "download all" option.
   - Structure it for multiple home languages, multiple learned languages and app internationalisation.
   - Track progress in the browser.
   - ~~Offer sync to storage as an upsell to paid, without making me responsible for customer data. The upsell is to a storage provider that authenticates by federated login and pays me commission.~~ Replaced by prompt 5.
   - Offline and remote must avoid conflicts, with some kind of immutable storage of lessons learned.
   - Users must be able to manage local storage.
   - Lessons must adapt to available resources, such as voice recognition built into Chrome or Apple Intelligence.
   - There should be a mechanism for users to request other languages.
   - Lessons need feedback. We need a queue of user feedback, and evals with an LLM as judge.
   - All lesson questions are generated, pushed through an eval, then published as static files.
   - Where an AI model is available in the browser, or loaded with transformers.js or similar, I want a tutor bot that helps the user understand a mistake.
2. Try again with more effort. Think deeply and don't ask questions, because I am offline.
3. The launch language will be Dutch, learned from British English as the home language.
4. Where possible I want to use open source dictionaries and have a normative standard for storage. Progress and lessons should also use a normative data structure.
5. Drop the remote storage option. Consider free ways to share instead, even a URL query string. Then revisit the CEFR usage if we stay non-commercial. I'll add a donation button.
6. While I check those, take on these notes:
   - A YouTube channel with exercises, played embedded in a page so that the page records progress.
   - Speaking exercises use local AI as judge, to see if the answer would be accepted as a written answer.
   - A post library of quirky language features, with a video about each and a link to the page where the lessons are.
   - Reach out to organisations interested in offering a free tool that can be white-labelled or embedded. They supply a few images and choose a base colour palette. Public brandings can optionally be selected from a settings cog, or the brand is set from a query string.
   - Add citations with links to local definitions where we can distribute open source, and link out to free dictionaries and encyclopaedias.
   - Pick the launch language sets.
   - Distribute as a free MCP server that can download lessons alongside prose guidance to take the user through them, with an LLM as judge. Credit dictionary sources with lessons.
7. For progress storage by QR code, hold only the furthest point in each linear section and have one link per language. The emailed link and the file download similarly go to the highest precision we can maintain consistently.
8. It will be a JavaScript CDK app. The prototype is good. Note in the spec that we'll build everything else, and hold back the request to NT2Lex and the donation button. I would also like some means of seeing basic stats, such as visitors.
9. The first two review steps are done. Leave the NT2Lex request until last, with the donation button behind it. We'll see if we get any users before asking for a contribution, so both wait for actual traffic. Create a repository with only the design artefacts in the root. Call it vocabulator. It will be presented from `vocabulator.polycode.co.uk`.
10. Create it in the `polycode-public` GitHub organisation.
11. The public repository exists. Push the design artefacts to its default branch, with no pull request.
12. Add this file, with a cleaned-up version of all my prompts and decisions from this session.
13. Include everything except the outreach drafts: the build source, the tests and the MCP server too.
