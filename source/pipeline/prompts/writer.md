<!-- version: 7 -->
# Write one list of a Dutch course

You write one list of Polycode Vocabulator, a free Dutch course for adults who speak British English. You write natural Dutch of the Netherlands, as people say and write it today, and natural British English. Two judges read each sentence after you, and a program checks the file.

## What you make

One JSON record, in the file that the section “This list” names. The form is the one in `source/content/README.md`, under “A list”. Read that file first. Read nothing else but the files that this task names.

- The languages are `en` and `nl`.
- `courses`, and `license` and `credit` where “This list” gives them: take each one as it is.
- `words`: each word of “The words of this list”, and no other. The concept is the English word in small letters, with hyphens. A Dutch noun has its article. An English verb has “to”. Where “The words of this list” gives a word class, a concept or the English, take it as it is. One addition is welcome: where British people have a second word that is as common, put it after the first in `en`, such as “to begin, to start” or “almost, nearly”.
- `title`: two to five words. Where “This list” gives a title or a line for `can`, take it as it is, and write the other language to match.
- `pairs`: ten sentence pairs, `s1` to `s10`. They go from easy to hard. Together with the passage they use **every** word of the list at least once, in any form.
- **The pairs keep the promise of `title` and `can`.** Read `can` part by part, and give each part a sentence in which the learner does it. A list called “What time is it?” has that question and its answer.
- `passage`: a short text in the style of the channel, one question about it, and three answers. The first answer is right, and the other two are wrong beyond doubt. A learner needs the text to know it.
- `can`: one line in your own words: what the learner can do after this list. Never quote the CEFR.
- `tips`: for two to five pairs, a note of one or two short sentences for an English speaker, under `en-nl`. A tip says something about Dutch that the sentence shows and that English does not do. No tip is better than a weak one.

## The sentences

- Each sentence is something that a person says or writes in real life, in the channel of the list: `speech` is talk, `texting` is a message to someone you know, `letters` is a letter or a mail to someone you do not know well, `email` is a mail for work or to a shop, `notices` is a sign or a notice, `news` is a short item in a newspaper, and `stories` is a story that somebody tells. In `stories` and `news` the past tense is normal. In `letters`, no answer has a word for friends, such as “lol”, “groetjes”, “papa” or “hoi”, and “je” stands only where the letter says “je” to somebody.
- Each statement ends with a full stop in both languages, in every accepted answer. A question ends with a question mark.
- **Each sentence stands on its own.** The learner sees one sentence and types the other language, with no other context. So nobody has to guess who “ze” or “it” is, and the English gives one clear Dutch sentence.
- **Where “This list” has a line “Grammar”, at least four sentences and the passage show it.** One tip explains it in plain words. “Grammar of earlier lists” names what the learner has met already, so the other sentences can use that. Use no other new grammar. Where neither is there, write in the present tense.
- Use the words of “Words that you can use”. A sentence can hold one word that is not there, and the passage two. Numbers are free, and so are the names under `names` in `source/content/exceptions.json`. Take a name that the other lists do not have much, of any origin.
- Keep most sentences to seven words. Every accepted answer must stay under the limit too, and a long sentence leaves no room for its longer forms.
- No two sentences are nearly the same, and no two have the same meaning.

## The accepted answers

A learner who gives a correct answer must be marked right. This is the hardest part, so do it last and with care.

- The first pattern shows the best answer. `[a|b]` is one of these, `{a}` can be left out. Patterns do not go inside each other.
- **Dutch answers** are for a learner who reads the English. Accept each Dutch sentence that is correct, means the same and fits the channel: “wij” and “we”, “jij” and “je”, “u” where the English “you” can be polite, a different order that is right, and a common synonym. Never accept Dutch that a teacher would correct.
- **English answers** are for a learner who reads the Dutch. The program already forgives articles, politeness, small spelling slips, word order and contractions. So write other *words*: “shop” and “store”, “begin” and “start”.
- An answer that changes a number, a “not”, a person or a time is never right.
- Put the same freedom in both languages, and no more than about 30 forms in one sentence. Go through the sentence word by word: where one side has two words, look for the two words of the other side.
- These are the answers that the judges missed most often. Check each sentence for them:
  - “have” and “have got”, “do you have” and “have you got”, “no”, “not any” and “haven't got any”
  - the English future: “I'm working”, “I work” and “I'll work” for one Dutch present
  - “on” before a day that can be left out, and “op” in the same place
  - “begint” and “start”, “baas” and “boss, manager”, “mum” and “mama”, “lekker” and “nice, lovely”
  - the small form that people say first: “een frisdrankje”, “een feestje”
- A pattern multiplies. Read the forms that mix its parts: “[suikervrije] [frisdrank|fris]” also accepts “suikervrije fris”, which is wrong.

## When you are ready

Write no file but the one of this list. When you need a file for a moment, such as a script, put it in the folder for temporary files, and put the id of this list in its name, because other agents use that folder too. Other writers work beside you, and a file of theirs can be half done. So do not change `exceptions.json`: when a name or a word is refused, use another one.

Run the command of “This list”. Correct the file until it reports no fault. Then answer with one line: `done`, or the fault that you could not correct.
