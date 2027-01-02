# Record: counting visits under the rules of the UK and the Netherlands

The app counts visits. This record sets that beside the rules on storing and reading information on a person's device.

- **This is no legal advice, and no solicitor has read it.**
- Each statement on the law names its source and the day that it was read. Where a page could not be read, this record says so and claims nothing.
- The way the rules are applied to our app is our own reading. No regulator has confirmed it.

## What the app does

Checked in the code on 1 January 2027.

| Fact | Where |
|---|---|
| On the device, the count needs two things: the date of the last visit, and the messages that wait for a connection | `../app/count.js` |
| A message holds the date, three answers of yes or no, four values from known lists, and five numbers. It holds no identifier | `../README.md`, "Visit counts" |
| The function adds the message to totals and drops it. No log holds the visitor's address | `../signal/counts.mjs`, `../infra/test/checks.mjs` |
| The totals are for us alone. We use them to see how many people use the app and what to improve | `../stats/` |
| A switch in Settings stops the count and deletes what the device stored for it. Global Privacy Control and Do Not Track stop it too | `../app/app.js` |
| Settings says what is counted, and so does `/privacy.html` | `../app/text/en.json`, `privacy.html` |
| The device also stores the progress, the lessons and the settings. The learner asks for these by using the app | `../app/app.js` |

## The United Kingdom

| Question | Answer |
|---|---|
| What do the Privacy and Electronic Communications Regulations 2003 say on this? | **Not read.** [Regulation 6](https://www.legislation.gov.uk/uksi/2003/2426/regulation/6) and [Schedule A1](https://www.legislation.gov.uk/uksi/2003/2426/schedule/A1) answered 503 on 1 January 2027. The site said that it was taken down for a fault |
| Do the rules allow statistics with no consent since 5 February 2026, as `spec/index.html` says? | **Not confirmed.** [Section 112](https://www.legislation.gov.uk/ukpga/2025/18/section/112) and [Schedule 12](https://www.legislation.gov.uk/ukpga/2025/18/schedule/12) of the Data (Use and Access) Act 2025 answered 503 on the same day |
| What does the ICO ask of somebody who uses that exception? | **Not read.** [The ICO's guidance](https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guidance-on-the-use-of-storage-and-access-technologies/) answered 403 to our program on 1 January 2027 |

**Met:** nothing is claimed.

**Open:** all of it. The facts to compare are in the table above: the purpose, the information that the learner gets, and the switch.

## The Netherlands

The law is the Telecommunicatiewet, article 11.7a, in the version of 15 August 2026. It was read on 1 January 2027 in [the open data of the government's law database](https://repository.officiele-overheidspublicaties.nl/bwb/BWBR0009950/2026-08-15_0/xml/BWBR0009950_2026-08-15_0.xml), because [wetten.overheid.nl](https://wetten.overheid.nl/BWBR0009950/) refuses programs. The regulator is the Autoriteit Persoonsgegevens (AP). Its page on [cookies](https://www.autoriteitpersoonsgegevens.nl/themas/internet-slimme-apparaten/cookies) and its page for [organisations](https://www.autoriteitpersoonsgegevens.nl/themas/internet-slimme-apparaten/cookies/cookies-en-uw-organisatie-zorg-voor-een-goed-beleid) were read on the same day. The translations are ours.

| What the source says | What the app does | State |
|---|---|---|
| Paragraph 1: storing information on a user's device, or reading it there, needs clear and complete information and consent | It stores and reads, so the article applies. It asks no consent | Depends on the next two rows |
| Paragraph 3, b: this does not apply to what is "strikt noodzakelijk" (strictly necessary) for the service that the user asked for | The progress, the lessons and the settings are the service | Met, in our reading |
| Paragraph 3, b: nor to getting information "over de kwaliteit of effectiviteit van een geleverde dienst" (on the quality or effectiveness of a service), when this has "geen of geringe gevolgen" (no or small effects) for the user's private life | The count stores a date and sends no identifier | Met, in our reading. Nobody has confirmed that the effects are small |
| The AP: cookies for limited analysis with no or small effects on privacy need no consent. It says that they help to improve a site or app | The count helps us to improve the app | Met, in our reading. The AP's text speaks of cookies, and we store the date in another way |
| The AP: when such cookies process personal data, a legal basis is needed. Their use must also be in the privacy statement | We hold no identifier. The privacy page describes the count | Open: whether the message is personal data while our function handles it, because it arrives with an internet address that we do not keep |
| The AP: say clearly what you use and why, where people find it easily, and for how long it stays on the device | Settings and the privacy page say what and why. A link to the page is beside the switch of the count | Open: neither says how long the date stays |

One more article matters when we ever ask for consent. The Uitvoeringswet Algemene verordening gegevensbescherming, article 5, paragraph 1, says that for a person under 16 the consent comes from the legal representative. It was read on 1 January 2027 in [the version of that day](https://repository.officiele-overheidspublicaties.nl/bwb/BWBR0040940/2027-01-01_0/xml/BWBR0040940_2027-01-01_0.xml). The count asks no consent, so the article does not touch it today.

## Decisions for the owner

1. Who reads the three UK sources when they answer again, and fills in that part, before the preview mark goes?
2. Does a solicitor confirm the reading of article 11.7a, and that the count has small effects?
3. How long may the date of the last visit stay on a device that does not come back?
4. What is the legal basis for a report, which can hold something personal that a learner typed?
