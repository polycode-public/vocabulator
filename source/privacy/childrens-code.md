# Record: the ICO's Children's Code

This record sets the app beside each standard of the Children's Code of the UK Information Commissioner (ICO). The Code is also called "Age appropriate design: a code of practice for online services".

- **This is no legal advice, and no solicitor has read it.**
- **The text of the Code was not read for this record.** On 1 January 2027 [the ICO's page of the standards](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/age-appropriate-design-a-code-of-practice-for-online-services/code-standards/) answered 403 to our program. So this record does not say what a standard asks, and it does not say that one is met. The names below were written from general knowledge. Check them against the page first.
- What the app does was checked in the code on 1 January 2027, and it can be relied on.

People under 18 are likely to use a language app. This record takes that as its start.

| Standard | What the app does, and what does it | What is open |
|---|---|---|
| 1. Best interests of the child | It teaches with no account, no name, no advert and no payment. Progress stays on the device | Nobody has written down how the interests of a child were weighed |
| 2. Data protection impact assessment | `../README.md` lists each field that can reach us, and a test keeps it true (`../test/browser/privacy.test.mjs`) | There is no such assessment in this repository |
| 3. Age appropriate application | It asks no age, and everybody gets the same settings | Read whether that is enough, or whether the age range must be stated |
| 4. Transparency | `/privacy.html` is in short words for a reader of 12, and it opens with no connection. The app links to it beside the switch of the count, in Settings and on the page about the preview | No child has read it. It is in English alone, and the app has four languages |
| 5. Detrimental use of data | We hold totals, and reports that end after 90 days. An answer that we accept stays in the lessons. Nothing else uses them | Read the text |
| 6. Policies and community standards | The privacy page says what we do. Learners cannot write to each other | There are no terms of use |
| 7. Default settings | Online speech recognition is off until the learner allows it. A video loads after a tap. The visit count is on until somebody switches it off, and it has no identifier | Read whether a count that is on by default fits this standard |
| 8. Data minimisation | A count holds no identifier. A report holds four fields and no name. `../signal/counts.mjs` and `../signal/reports.mjs` refuse or drop anything else | A learner can type a name in an answer and then report it |
| 9. Data sharing | Claude, of Anthropic, gives advice on a report. It gets the question and what the learner typed, and no id, reason or count (`../pipeline/reports/README.md`). We give nothing else to anybody. AWS runs our servers. A video goes to Google, and speech goes to the browser's maker, each after the learner's own action | Read the text. Check the contracts with AWS and Anthropic |
| 10. Geolocation | The app never asks for the place. `Permissions-Policy` allows the microphone to our own pages | Nothing that we know of |
| 11. Parental controls | It has none, and it watches nobody | Read whether that needs a sentence for the child |
| 12. Profiling | The schedule of the reviews is worked out on the device, from the learner's own answers. We see none of it | Read whether a schedule on the device counts as profiling |
| 13. Nudge techniques | No streaks, no points, no messages that call the learner back. The browser may ask one time to keep the data, after the first lesson or the first "Download all". After three weeks with no saved file, the Learn page asks the learner to save one. On an iPhone it says one time how to put the app on the Home Screen | Read the text |
| 14. Connected toys and devices | The app is no toy and controls no device | Nothing that we know of |
| 15. Online tools | The learner can erase the progress, save it as a file and switch off the count. The privacy page gives two ways to ask us something | Both ways need a GitHub account, and a child may not have one |

## Decisions for the owner

1. Who reads the Code itself and corrects this table, before the preview mark goes?
2. Does a solicitor look at it, and when?
3. Is there a way to ask us something with no GitHub account?
4. Does the visit count stay on by default for everybody?
5. Who writes the impact assessment?
