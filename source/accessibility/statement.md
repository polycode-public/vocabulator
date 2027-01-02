# Accessibility

This page says how well people with a disability can use Polycode Vocabulator, what we checked, and what nobody has checked yet. It is from 2 January 2027.

**The short form:** a program found no open fault in the last check. No person who uses a screen reader every day has tried the app yet. So we do not say that it meets a standard.

## What we aim for

We work with the Web Content Accessibility Guidelines, WCAG 2.2, at level AA. That is a list of rules for websites from the World Wide Web Consortium.

## What a program checks

These checks run before each change goes to the site. They look at each page, each list and each kind of step in a lesson, before and after an answer.

| What | How | Result |
|---|---|---|
| The code of each page: names, roles, headings, colours | axe-core 4.14.1, with each rule on but two of level AAA. In light and in dark, on a screen of 320 pixels and on a laptop, in English and in a made-up language that runs from right to left | No fault |
| The keyboard alone | A program does a whole lesson with the keys, the word order too. It goes to each control of each page with the Tab key | Each control is reached, in the order of the page |
| The focus, which shows where you are | After each step, the program looks where the focus is, and if something covers it | It is seen each time, with a contrast of 3 to 1 or more |
| The size of buttons and links | Each one is measured on a screen of 320 pixels | 24 by 24 pixels or more, and 44 high for the main ones |
| Zoom at 400% | A screen of 1280 pixels at 400% shows 320 pixels | Nothing scrolls from side to side but a wide table in its own box |
| More room between letters, words and lines | The sizes of WCAG 1.4.12 | Nothing is cut |
| Less motion | A device that asks for it | Nothing moves, but an episode that you start |
| What a screen reader is told | The program reads what the app sends to a screen reader | Each change is told one time |
| The language of each text | Each Dutch word and sentence of the lessons | It is marked as Dutch, so that a screen reader can say it in Dutch |
| Colour | A choice, the open page and a mark | Each has a shape or a word too |

A program finds only a part of the problems. It cannot say if something is easy to understand, or how a screen reader sounds.

## What a person has to check

| Check | State |
|---|---|
| VoiceOver on an iPhone | Not done yet |
| VoiceOver on a Mac | Not done yet |
| TalkBack on an Android phone | Not done yet |
| NVDA on Windows | Not done yet |
| Control by voice, and by a switch | Not done yet |
| A test by people with a disability | Not done yet |

## What we know of

- **Dutch in notes.** A note quotes Dutch inside an English sentence. The app finds the Dutch with its dictionary, and it can miss a word.
- **Spanish and French in notes.** The app finds these words by the words of the lesson, and it can take a word of your own language for one of them.
- **The QR code** is a picture. The link beside it carries the same progress and more.
- **The steps to listen to** need a voice on the device. They do not come when there is none.
- **The visit figures** that only we use have thin bars. The table under them has the same figures.
- **Other sites.** We do not check the dictionaries, GitHub or YouTube.

## When something does not work for you

Tell us, also when you are not sure what is wrong. Say which page it was, what you wanted to do, and what you use, such as a screen reader.

- [Write to us on GitHub](https://github.com/polycode-public/vocabulator/issues/new). You need an account there, and everybody can read what you write. So put nothing private in it.

There is no way to reach us without an account yet.
