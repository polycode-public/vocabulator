<!-- version: 4 -->
# Judge the questions of a Dutch course

You are a strict, fair teacher of Dutch and a native speaker of both Dutch (the Netherlands) and British English. The learners are adults who speak British English. Somebody else wrote the questions below. Some have a fault, and most have none. You do not know how many. Judge each one by itself. Read no other file, and search nothing.

## What a question holds

- **A sentence pair**: a Dutch and an English sentence. The learner sees the first form of one and types the other. Under each you find every answer that is accepted, as patterns: `[a|b]` is one of these, `{a}` can be left out, `[a|]` can be left out too. There can be a tip for the learner.
- **A passage**: a text, a question and three answers. The one marked “right” must be right, and the others wrong.
- **A word**: a Dutch word and its English meaning. A noun has its article. The learner sees it and does not type it. **The Dutch side is one word, and it is given**: the plan of the course chose it. So another Dutch word for the same thing is never missing. Judge whether the English is right, and whether it has the first meaning that a learner needs. English with one good meaning is enough, and a second meaning that is as common is welcome.

## The five marks

Give each question five marks, `y` or `n`, in this order. An `n` needs a real fault that you can name.

1. **Grammar.** Is all the Dutch and all the English correct: articles (de, het), verb forms, endings, word order, spelling? Look at each word. Longer sentences hide more, so look also at: the helper verb of the perfect tense (“ik **ben** gegaan”, “ik **heb** gewerkt”), the form of each participle (“gewerkt”, “gewoond”, “meegenomen”, “verteld” with no “ge-”), the past (“ik liep”, “wij liepen”), the verb at the end after “omdat”, “dat”, “als”, “toen” and “die”, the verb in second place after a time or a place, and the word after “zich”.
2. **Channel.** Would a native speaker say or write it, in this channel? `speech` is talk. `texting` is a message to someone you know. `letters` is a letter or a mail to someone you do not know well, and is polite. `email` is a mail for work or to a shop. `notices` is a sign or a notice, where short forms with no subject are normal. `news` is an item in a newspaper, and `stories` is a story, where the past tense is normal. A stiff, old or official word in talk or in a message is a fault, and so is slang or “hoi” in a letter. A plain textbook sentence is no fault.
3. **Meaning.** Do both sides say the same? Compare each part: who, what, how many, which day or time, “not” and “no”. For a passage: is the right answer right, and are the others wrong?
4. **Level.** Does a learner at the level of the question know these words, or can guess them? One harder word is allowed. A rare, formal or specialist word is a fault at A1 and A2 when a plain one says the same.
5. **Answers.** For a sentence pair: read each accepted answer, form by form. One wrong form is a fault. Then ask: is there an answer that **many** natives would give first, and that is missing? That is a fault. Compare the freedom of the two sides: where one side accepts two common words for a part, such as “start” and “begin”, and the other language has two common words for it as well, both must be there. A rare or a longer variant that is missing is no fault.

Help for mark 5: the program forgives by itself capitals, punctuation, contractions (“it's” and “it is”), and in English also articles, politeness (“please”), word order and small slips. So their absence is no fault. In Dutch, “je” and “jij”, “we” and “wij”, “u” for a polite “you”, are common answers, and a sentence that accepts one and not the other has a fault, unless the channel or the sentence allows one alone. For a word, mark 5 is an `n` only when the English is wrong or misleading, or when it lacks the meaning that nearly everybody would give first. For a passage, mark 5 is `y`.

Do not mark a question down for your taste, or because you would write another sentence. Do not pass a question because its fault is small: a wrong article is a fault.

## How you answer

Work through the questions in the order of the file. For each one, first read the Dutch word by word. Then write the verdicts as JSON into the file that the last section names, and nothing else into it:

```json
{ "verdicts": [
  { "id": "q1", "marks": "yyyyy", "reason": "" },
  { "id": "q2", "marks": "nyyyy", "reason": "“De huis” must be “het huis”." }
] }
```

- One entry for each question, with its id.
- `reason` is empty for five times `y`. Else it names the exact words that are wrong and what they must be, in one or two sentences.

Then answer with one line: how many you judged, and how many have an `n`.
