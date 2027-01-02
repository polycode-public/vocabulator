# The allotment of A1

`a1.json` gives each of the 569 Dutch words at A1 its place in the course from English to Dutch. 556 of them are in the 28 lists, 9 stand there by their parts, and 4 stay out. The lists also have 12 words that we added, so they teach 568.

The choice of the words is adapted from NT2Lex 1.0 (Tack, François, Desmet and Fairon, 2018), https://aclanthology.org/W18-0514. So the files of this folder are under CC BY-NC-SA 4.0, for non-commercial use only.

| Command, from `source/` | What it does |
|---|---|
| `node pipeline/course.mjs` | Says whether the course is complete: each word has its place, each list passes, each question has two yeses |
| `node build/allotment.mjs` | Checks the allotment, and each written list against it |
| `node build/allotment.mjs table` | Prints the table below. A test compares the two |

An allotment does not change after the lists are written, apart from the English of a word.

| Number | Title | The learner can say | Topic | Channel | Ten of its words | Words |
|---|---|---|---|---|---|---|
| 7 `hello` | Hello / Hallo | I can say hello, give my name and ask who somebody is. | Meeting people | Speech | hallo, de meneer, de naam, u, zijn, wie, goed, ja, niet, tot ziens | 21 |
| 8 `family` | My family / Mijn familie | I can say who is in my family and who has children. | Family | Speech | de, een, de familie, de moeder, de zus, het kind, hebben, zij, twee, van | 20 |
| 9 `cafe` | At the café / In het café | I can order a drink, say what I want and say thank you. | Food and drink | Speech | het café, de thee, de cola, de melk, drinken, graag, alsjeblieft, of, zonder, nog | 20 |
| 10 `numbers` | Your phone number / Je telefoonnummer | I can count, give my phone number and say how old I am. | Meeting people | Speech | nul, zes, acht, twaalf, de telefoon, het jaar, het antwoord, kunnen, jong, maar | 24 |
| 11 `week` | My week / Mijn week | I can say what I do today, tomorrow and at the weekend. | Days and times | Texting | de dag, de maandag, de woensdag, de zaterdag, de zondag, het werk, gaan, morgen, wanneer, op | 24 |
| 12 `clock` | What time is it? / Hoe laat is het? | I can say what time it is and make an appointment. | Days and times | Texting | het uur, het kwart, half vijf, elf, beginnen, laat, klaar, tot, bijna, meteen | 20 |
| 13 `house` | My house / Mijn huis | I can say where I live and which rooms my house has. | At home | Speech | het huis, de kamer, de slaapkamer, de keuken, het balkon, groot, hier, er, in, we | 20 |
| 14 `room` | In the living room / In de woonkamer | I can say where things are in a room and put them in their place. | At home | Speech | de tafel, de bank, de deur, het kleed, de televisie, staan, zitten, open, naast, tussen | 20 |
| 15 `breakfast` | Breakfast / Het ontbijt | I can say what I eat in the morning, and how often. | Food and drink | Speech | de boterham, de pap, de appel, de kop, nemen, maken, elk, soms, nooit, mager | 21 |
| 16 `shopping` | Doing the shopping / Boodschappen doen | I can buy food, ask for the price and pay. | Shopping | Speech | de winkel, de groente, het vlees, het product, de euro, de prijs, verkopen, zoeken, nodig, zoveel | 21 |
| 17 `people` | What does she look like? / Hoe ziet zij eruit? | I can say what somebody looks like and what they are like. | Meeting people | Speech | de man, de jongen, het oog, kennen, slank, lang, blauw, aardig, die, erg | 18 |
| 18 `clothes` | New clothes / Nieuwe kleren | I can say what I wear, in which colour, and whether it fits. | Shopping | Speech | de jas, het T-shirt, het horloge, het paar, dragen, rood, wit, nieuw, welk, haar | 20 |
| 19 `feelings` | How do you feel? / Hoe voel je je? | I can say how I feel and why. | Meeting people | Texting | de vriend, blij, bang, gelukkig, moe, verbaasd, lachen, worden, omdat, alleen | 20 |
| 20 `city` | The way to the centre / De weg naar het centrum | I can ask the way in a town and say which way to go. | In town | Speech | de stad, het dorp, de weg, de kilometer, weten, links, dicht bij, door, over, dan | 21 |
| 21 `transport` | By bus and train / Met de bus en de trein | I can take a bus, a tram or a train, and change on the way. | Transport | Signs and notices | de bus, de buschauffeur, de trein, de taxi, de chauffeur, overstappen, vertrekken, wachten, uit, straks | 19 |
| 22 `road` | On the road / Onderweg | I can talk about driving and cycling, and ask for help on the way. | Transport | Speech | de auto, de benzine, de voet, het probleem, fietsen, vullen, vallen, mogen, weer, zelf | 20 |
| 23 `school` | In class / In de klas | I can say what I learn and ask for help with the language. | School | Speech | de school, de les, de leraar, het lokaal, het hoofdstuk, lezen, spreken, begrijpen, Engels, al | 20 |
| 24 `subjects` | My school subjects / Mijn vakken | I can say which subjects I like and why. | School | Letters | het vak, het geschiedenisboek, de natuurkunde, de zomerschool, juni, studeren, interessant, het meest, daarom, dik | 21 |
| 25 `office` | At the office / Op kantoor | I can write about my work, my colleagues and our plans. | Corporate life | Email | het kantoor, de collega, de organisatie, praten, antwoorden, normaal, extra, ons, dus, daarna | 20 |
| 26 `online` | A letter and a website / Een brief en een website | I can send a letter or a form and look for information online. | Letters and forms | Email | het internet, de informatie, het papier, het soort, krijgen, waarop, alles, mij, ieder, leggen | 20 |
| 27 `sport` | Sport and music / Sport en muziek | I can say what I do in my free time and who joins me. | Free time | Texting | de hobby, de sportschool, het tennis, het spel, de radio, zwemmen, rennen, houden, fijn, wij | 19 |
| 28 `party` | The party / Het feest | I can invite people to a party and thank them for a present. | Free time | Letters | het feest, het cadeau, de chocola, de relatie, uitnodigen, bedanken, allemaal, jullie, voor, o | 19 |
| 29 `holiday` | Sun and sea / Zon en zee | I can write from my holiday about the weather and the place. | Travel | Letters | de zon, de zomer, de zee, het land, de reis, schijnen, zien, zacht, naar buiten, geleden | 20 |
| 30 `airport` | At the airport / Op het vliegveld | I can find my plane, show my ticket and pack my things. | Travel | Signs and notices | het vliegtuig, het vliegticket, de pas, het ding, Amerikaans, veertien, zeventien, negentien, terug, toe | 23 |
| 31 `restaurant` | Eating out / Uit eten | I can talk about a meal in a restaurant and say what I think of it. | Food and drink | Speech | het restaurant, de hamburger, de calorie, de keer, laten, speciaal, hem, dezelfde, helemaal, verbazen | 20 |
| 32 `neighbours` | The neighbours’ dog / De hond van de buren | I can talk about the housework and about noise next door. | At home | Texting | het huishouden, de stok, het rijtjeshuis, schoonmaken, blaffen, horen, beetpakken, wakker, ruim, hun | 20 |
| 33 `health` | In hospital / In het ziekenhuis | I can say that somebody is ill, and since when. | Health | Speech | het ziekenhuis, de arm, de ouder, volgen, vreemd, leeg, aan het, sinds, tijdens, thuis | 18 |
| 34 `kingsday` | King’s Day / Koningsdag | I can write about a day out and about the people that I met. | In town | Letters | de boot, de groet, trekken, openbaar, bij elkaar, de mens, weleens, hè, mee, het plezier | 19 |

## What stays out

| Form in the level data | Reason |
|---|---|
| faust | The name of a person in a play |
| los angeles | The name of a city |
| tegen de | A preposition and an article, no word by itself |
| 's | A piece of “’s morgens”, which list 12 teaches |

Nine forms stand by their parts: twee, drie, vier, vijf, zes, zeven, negen and tien uur, and inwonen. The rule: a phrase that means the sum of its words is there by its parts. Every other phrase is a word of a list, such as “half vijf”.

## What we added

The level data has these words at A2 or higher, or with no level. A beginner needs the whole set, so we teach them at A1. The course of A2 leaves them out.

| Words | List | Reason |
|---|---|---|
| nul, acht, twaalf | 10 | The numbers from 0 to 20 are one set |
| twintig | 16 | The same set. A price needs it early |
| dertien, zeventien, achttien, negentien | 30 | The same set |
| dinsdag, woensdag, donderdag | 11 | The seven days are one set |
| stoel | 14 | It stands with the table, the bed and the sofa |

That is the most that we allow. These sets still have holes at A1: ten months, two seasons (lente, herfst), the colours groen, zwart, oranje, paars and roze, the numbers from 40 up, and opa, jouw and onze. They are for the first lists of A2.

## Choices

- **Some words have more than one meaning, and the course teaches one.** pap is porridge, drug is a drug, pas is a pass or a card, kop is a cup, bank is a sofa, weg is a road, arm is the part of the body, haar is “her”, zijn is “to be”. The level data does not say which meaning it counted.
- **Some forms in the data are pieces, and the course teaches the whole word:** tot ziens from ziens, uitnodigen from nodigen, wakker from wakke, beetpakken from beet, eruitzien from eruit, sommige from sommig, Amerikaans from amerikaanse.
- **Some words are odd for A1:** de luchtvaartmaatschappij, het rijtjeshuis, de zomerschool, de calorie. The data has them at A1, so they have a place.
- **Three words have no page on English Wiktionary:** groentewinkel, godsdienstles and zomerschool. Their definitions are ours, in `../../content/definitions/own.json`.
