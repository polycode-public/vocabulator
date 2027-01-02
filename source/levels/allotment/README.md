# The allotments

`a1.json` and `a2.json` give each word of a level its place in the course from English to Dutch.

## A1

`a1.json` gives each of the 569 Dutch words at A1 its place in the course from English to Dutch. 556 of them are in the 28 lists, 9 stand there by their parts, and 4 stay out. The lists also have 12 words that we added, so they teach 568.

The choice of the words is adapted from NT2Lex 1.0 (Tack, François, Desmet and Fairon, 2018), https://aclanthology.org/W18-0514. So the files of this folder are under CC BY-NC-SA 4.0, for non-commercial use only.

| Command, from `source/` | What it does |
|---|---|
| `node pipeline/course.mjs`, and `… course.mjs A2` | Says whether the course is complete: each word has its place, each list passes, each question has two yeses |
| `node build/allotment.mjs` | Checks each allotment, and each written list against it |
| `node build/allotment.mjs table`, and `… table A2` | Prints the table of a level, as it stands below. A test compares the two |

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

## A2

`a2.json` gives each of the 1,525 Dutch words at A2 its place. 1,469 of them are in the 72 lists 35 to 106, 18 stand there by their parts or by the word of which they are a form, 9 are in a list of A1, and 29 stay out. The lists also have 12 words that we added, so they teach 1,481.

Each list has a line `grammar`. It says what its sentences show, and the writer gets it with the lines of all earlier lists.

- **The open sets of A1 come first**, in the lists 35 to 38: ten months, lente and herfst, five colours, opa, jouw and onze, and the tens from 40.
- **The grammar that later lists need comes next**, in the lists 39 to 45: the perfect tense with “hebben” and with “zijn”, verbs with a part that splits, reflexive verbs, the order after “dat” and “omdat”, comparison, and the past.
- **From list 46 on, the lists for an adult and the tales take turns.** NT2Lex counted words in school books and in stories for children. So A2 has many words of castles, knights and ships, and a tale is the honest place for them.

| Number | Title | The learner can say | Topic | Channel | Ten of its words | Words |
|---|---|---|---|---|---|---|
| 35 `seasons` | Months and seasons / Maanden en seizoenen | I can write about the months, the seasons and the holidays of the year. | Days and times | Letters | januari, maart, mei, augustus, november, de herfst, de feestdag, vieren, zonnig, meestal | 20 |
| 36 `colours` | The right colour / De juiste kleur | I can say which colour I want and ask for other clothes in a shop. | Shopping | Speech | groen, oranje, roze, de kleding, de jurk, de laars, de muts, de handschoen, aandoen, jouw | 21 |
| 37 `visit` | Our grandparents visit / Onze grootouders op bezoek | I can write about my relatives and say who is coming to visit. | Family | Texting | de opa, de oom, de neef, het familielid, de baby, de visite, het huisdier, geboren, bezoeken, beide | 20 |
| 38 `bignumbers` | Big numbers / Grote getallen | I can count above forty and talk about prices and amounts. | Shopping | Speech | veertig, zestig, negentig, duizend, anderhalf, half, het gram, de liter, gratis, minder dan | 23 |
| 39 `yesterday` | What I did yesterday / Wat ik gisteren heb gedaan | I can write what I did yesterday and today. | Days and times | Texting | gisteren, vanmiddag, vannacht, de nacht, het museum, koken, winkelen, sporten, net, druk | 20 |
| 40 `backhome` | Back home again / Weer terug naar huis | I can write where I went and how I got home. | Travel | Texting | het hotel, het buitenland, de reden, thuiskomen, teruggaan, gebeuren, reizen, op tijd, inmiddels, doodmoe | 20 |
| 41 `mornings` | A busy morning / Een drukke ochtend | I can say what I do before I leave the house, step by step. | At home | Speech | het ontbijt, de tand, de klok, het halfuur, aankleden, opeten, opschieten, ’s ochtends, alweer, daarvoor | 19 |
| 42 `myself` | Sorry, my mistake / Sorry, mijn fout | I can say sorry, and talk about what I do and how I feel. | Meeting people | Speech | vergissen, schamen, vervelen, bemoeien, de fout, de rust, mezelf, zichzelf, slecht, zeker | 19 |
| 43 `because` | I think that it is true / Ik denk dat het klopt | I can give my opinion and my reasons. | Meeting people | Texting | geloven, bedoelen, snappen, uitleggen, het idee, doordat, hoewel, onmogelijk, duidelijk, eigenlijk | 20 |
| 44 `compare` | Which one is better? / Welke is beter? | I can compare two things and say which one I want. | Shopping | Speech | best, laag, smal, langzaam, handig, minder, gelijk, het apparaat, kiezen, niet alleen | 21 |
| 45 `childhood` | When I was young / Toen ik jong was | I can tell what life was like when I was a child. | Family | Stories | toen, terwijl, de grootvader, het dagboek, het avontuur, het verleden, beleven, ’s avonds, braaf, verdwalen | 21 |
| 46 `jobsearch` | Looking for a job / Op zoek naar een baan | I can write to a company about a job and say what I can do. | Jobs | Email | de baan, de ervaring, de cursus, de mail, de medewerker, op zoek, reageren, zorgen, actief, binnenkort | 20 |
| 47 `doctor` | At the doctor’s / Bij de dokter | I can tell a doctor what hurts and since when. | Health | Speech | de dokter, de pijn, de praktijk, de keel, de maag, de knie, hoesten, bewegen, zwak, steeds | 20 |
| 48 `kitchen` | In the kitchen / In de keuken | I can follow a recipe and say how I make a dish. | Food and drink | Speech | het recept, het mes, het glas, de boter, de knoflook, het kruid, de kip, bakken, vers, erover | 21 |
| 49 `worktask` | A problem at work / Een probleem op het werk | I can write about a problem at work and suggest what to do. | Corporate life | Email | de afdeling, de oplossing, de klacht, het onderwerp, bespreken, controleren, beslissen, lastig, daarvan, zo'n | 19 |
| 50 `schoolletter` | A letter from school / Een brief van school | I can read a letter from my child’s school and answer it. | School | Letters | de basisschool, de juffrouw, het rooster, het schrift, het cijfer, oefenen, opgeven, verbieden, nieuwsgierig, vooral | 20 |
| 51 `lost` | I have lost my way / Ik ben de weg kwijt | I can ask where something is and follow longer directions. | In town | Speech | de hoek, de achterkant, de richting, de plek, draaien, hierheen, voorbij, juist, onbekend, waarmee | 21 |
| 52 `newhome` | A new flat / Een nieuwe woning | I can write about a flat to rent and ask questions about it. | At home | Email | de verdieping, de buurt, de kelder, de gang, de ingang, bekijken, beneden, vanaf, erin, vrij | 20 |
| 53 `theft` | At the police station / Op het politiebureau | I can report a theft and say what is gone. | News and society | Speech | de politie, de dief, de detective, de bende, het spoor, arresteren, aanpakken, kwijt, stiekem, voor de deur | 20 |
| 54 `weather` | The weather forecast / Het weerbericht | I can understand the weather forecast and say what to wear. | Nature and animals | News | de regen, de storm, de mist, de lucht, de warmte, sneeuwen, opkomen, helder, plotseling, intussen | 20 |
| 55 `dinner` | Dinner with friends / Eten met vrienden | I can invite friends, order in a café and say who pays. | Food and drink | Texting | de wijn, de beker, de soep, de maaltijd, het terras, bestellen, meegaan, genieten, eventueel, iemand | 19 |
| 56 `faces` | A face in the crowd / Een gezicht in de menigte | I can describe a face and say whom it looks like. | Meeting people | Speech | het gezicht, het oor, de lip, het voorhoofd, de hals, het litteken, de dame, bleek, rond, nergens | 21 |
| 57 `parcel` | Where is my parcel? / Waar blijft mijn pakket? | I can write to a shop about a parcel that has not come. | Shopping | Email | het pak, het spul, ontvangen, teleurstellen, in orde, verschijnen, daarin, blijken, enkel, opschrijven | 20 |
| 58 `forest` | A walk in the woods / Een wandeling in het bos | I can talk about a walk and say what I see on the way. | Nature and animals | Speech | het bos, de tak, de struik, het mos, de plant, het pad, de vos, groeien, omhoog, hé | 20 |
| 59 `pharmacy` | At the pharmacy / Bij de apotheek | I can read how often to take a medicine and ask for advice. | Health | Signs and notices | de apotheek, het medicijn, het advies, de gezondheid, de huid, slikken, bewaren, maximaal, minstens, droog | 21 |
| 60 `studies` | After secondary school / Na de middelbare school | I can write about my studies and my plans for later. | School | Email | de havo, de hogeschool, de student, de professor, het onderzoek, het punt, nadenken, slim, bezig, zoiets | 21 |
| 61 `chat` | Chatting on the phone / Kletsen aan de telefoon | I can keep a chat going and say what is new. | Meeting people | Texting | de praat, de ontmoeting, goedemiddag, roepen, bedenken, ach, eh, nog eens, of zo, tegenkomen | 21 |
| 62 `townhall` | At the town hall / Op het gemeentehuis | I can read the notices at the town hall and register there. | News and society | Signs and notices | de gemeente, de burger, de geboorte, de beurt, de letter, sluiten, bepaald, alstublieft, de volwassene, op slot | 21 |
| 63 `repairs` | Doing up the house / Het huis opknappen | I can say what is broken at home and what I need to repair it. | At home | Speech | de muur, de plank, de trap, de haak, het hout, het gordijn, vastmaken, los, stevig, erop | 21 |
| 64 `goodnews` | I have good news / Ik heb goed nieuws | I can share good news and answer somebody who is happy. | Feelings | Texting | de verrassing, de vreugde, de moeite, verrassen, opgelucht, prima, eindelijk, nou, gerust, uitkomen | 21 |
| 65 `trip` | A trip through the country / Een reis door het land | I can write a plan for a trip and say what there is to see. | Travel | Email | de hoofdstad, de brug, de dijk, de markt, de tocht, het vakantiepark, bereiken, Frans, waarin, vooruit | 23 |
| 66 `witch` | The witch in the tower / De heks in de toren | I can read a fairy tale and say who is good and who is bad. | Tales and history | Stories | het sprookje, de kabouter, het spook, de bol, het konijnenhol, zweven, de wraak, wijd, lelijk, om zich heen | 19 |
| 67 `trades` | What do you want to be? / Wat wil je worden? | I can say what work people do and what I would like to be. | Jobs | Speech | de bakker, de schilder, de tuinman, de schrijver, de soldaat, de droom, bouwen, besluiten, zelfs, beroemd | 20 |
| 68 `accident` | A small accident / Een ongelukje | I can say what happened and help somebody who is hurt. | Health | Speech | het ongeluk, de vinger, de schouder, het bot, de wond, bloeden, behandelen, gewond, onmiddellijk, niks | 20 |
| 69 `match` | A day of sport / Een dag vol sport | I can write about a match and say who won. | Free time | Texting | de club, de kracht, de tegenstander, trainen, schaatsen, juichen, hijgen, laatst, verschrikkelijk, ho | 21 |
| 70 `farm` | On the farm / Op de boerderij | I can talk about the animals and the work on a farm. | Nature and animals | Speech | het dier, de koe, het schaap, de ezel, de schuur, de poot, aaien, graven, vuil, eraf | 20 |
| 71 `worries` | Worried and nervous / Bezorgd en zenuwachtig | I can say what I am worried about and calm somebody down. | Feelings | Texting | de angst, de schrik, het geheim, schrikken, trillen, bezorgd, angstig, ongerust, vreselijk, alsof | 20 |
| 72 `dutchfood` | Cheese and pea soup / Kaas en erwtensoep | I can talk about Dutch food and say what it tastes like. | Food and drink | Speech | het brood, de ham, het spek, de jus, de honing, de smaak, de hap, proeven, vet, Hollands | 21 |
| 73 `news` | In the newspaper / In de krant | I can read a short news item and say what it is about. | News and society | News | de krant, de bevolking, de brand, de persoon, branden, verwachten, gevaarlijk, bovendien, totaal, men | 21 |
| 74 `neighbourhood` | A letter to the neighbours / Een brief aan de buren | I can write to my neighbours about a problem or a plan. | At home | Letters | de buur, de voordeur, de rook, bieden, prettig, daarop, hiermee, telkens, niet eens, urenlang | 20 |
| 75 `music` | A song and a story / Een lied en een verhaal | I can talk about music, a play or a poem that I know. | Free time | Speech | het lied, het geluid, de rol, het schilderij, de gast, klinken, opvoeren, schaken, spannend, eerder | 22 |
| 76 `castle` | A visit to the castle / Een bezoek aan het kasteel | I can read the signs in an old castle and say who lived there. | Tales and history | Signs and notices | de burcht, de graaf, de edelman, de stadsmuur, de haard, het hof, kostbaar, edel, de adel, ingaan | 20 |
| 77 `money` | Saving up / Sparen voor later | I can talk about saving, and say what I need and what I can do without. | Shopping | Speech | de rest, het slot, de weddenschap, sparen, hoeven, wedden, gemakkelijk, allerlei, onder, eindigen | 22 |
| 78 `quarrel` | An argument / Een ruzie | I can say why I am angry and make up with somebody. | Meeting people | Speech | de ruzie, de onzin, de spijt, schelden, mopperen, zwijgen, nijdig, jaloers, niet waar, ophouden | 23 |
| 79 `zoo` | Lions and elephants / Leeuwen en olifanten | I can talk about wild animals and say what they can do. | Nature and animals | Speech | de leeuw, de olifant, de slang, het konijn, het beest, grijpen, jagen, klimmen, eng, heen en weer | 22 |
| 80 `beach` | Dunes and waves / Duinen en golven | I can write about a day at the coast and what we did there. | Travel | Texting | de kust, het zand, de rand, de hut, rollen, zwaaien, bloot, heen, ver weg, de tip | 21 |
| 81 `laundry` | The washing and ironing / De was en de strijk | I can talk about jobs in the house and share them. | At home | Speech | de was, de kast, het kussen, de zakdoek, de kachel, drogen, vegen, opzetten, erom, tillen | 22 |
| 82 `palace` | The king and the queen / De koning en de koningin | I can read a tale about a king and say what he wanted. | Tales and history | Stories | de koning, de prins, de vorst, de bruid, de bruidsjurk, de huwelijksreis, de minstreel, zweren, de belofte, trots | 21 |
| 83 `body` | Good for your body / Goed voor je lichaam | I can read a letter about health and say what is good for me. | Health | Letters | het lichaam, de borst, het voedsel, het vel, het vergif, vrijen, oppassen, overgaan, divers, af | 20 |
| 84 `newyear` | New Year’s Eve / Oud en nieuw | I can write about the last night of the year and what people do. | Free time | Texting | de kerstdag, de kersttijd, Kerstmis, het kaarslicht, de wens, de maan, uitzien, gouden, bovenin, smullen | 19 |
| 85 `character` | What is he like? / Wat voor iemand is hij? | I can say what somebody is like and give an example. | Meeting people | Speech | de kerel, de meid, het verstand, beleefd, grappig, ongeduldig, dom, dapper, nogal, stralen | 22 |
| 86 `pool` | Rules at the pool / Regels in het zwembad | I can read rules and say what I may and may not do. | Free time | Signs and notices | het bad, de wc, de seconde, letten, glijden, waarschuwen, verlaten, glad, binnenkomen, zulk | 19 |
| 87 `knights` | The brave knight / De dappere ridder | I can follow a story about a knight and tell it again. | Tales and history | Stories | de ridder, het schild, het harnas, het zadel, het gevecht, vechten, slaan, redden, overeind, tevoorschijn | 20 |
| 88 `trouble` | What is going on? / Wat is er aan de hand? | I can ask what is wrong, and write about something that happened to me. | Meeting people | Texting | de poos, de slag, de lijn, menen, meemaken, weglopen, drukken, stom, aan de hand, in de gaten | 21 |
| 89 `love` | In love / Verliefd | I can write about love and say what I like about somebody. | Feelings | Texting | de liefde, de lieverd, de roos, zoenen, vertrouwen, verliefd, verlegen, vast, toevallig, te pakken | 20 |
| 90 `religion` | Faith and church / Geloof en kerk | I can talk about religion in the Netherlands with respect. | News and society | Speech | het geloof, de hemel, de duivel, de pastoor, de moslim, het kruis, bidden, katholiek, heilig, Latijns | 20 |
| 91 `birds` | Birds in the garden / Vogels in de tuin | I can name the animals in a garden and say what they do. | Nature and animals | Speech | de vogel, de duif, de vleugel, de meikever, de rat, fluiten, duiken, piepen, vlug, opzij | 20 |
| 92 `treasure` | The lost treasure / De verloren schat | I can read a story about a treasure and guess how it ends. | Tales and history | Stories | de schat, het zilver, de edelsteen, de ring, de pijl, het gat, ontdekken, roven, zoek, waardoor | 23 |
| 93 `sewing` | Made by hand / Met de hand gemaakt | I can say how I make something and ask for what I need. | Free time | Speech | de stof, de knoop, de vorm, de doos, vouwen, versieren, strak, soepel, in elkaar, opmaken | 22 |
| 94 `crime` | A case for the judge / Een zaak voor de rechter | I can read about a crime and a trial and say what happened. | News and society | News | de misdaad, de moordenaar, de rechter, de arrestatie, de straf, de brandkast, vermoorden, beschuldigen, ontvoeren, uiteindelijk | 21 |
| 95 `relatives` | A letter to Pa / Een brief aan pa | I can write to somebody in the family whom I have not seen for a long time. | Family | Letters | de pa, de stiefvader, het voorjaar, de traan, de knik, terugzien, aankijken, schudden, vervolgen, hartelijk | 20 |
| 96 `ship` | On board a ship / Aan boord van een schip | I can read about a journey by ship and say how it ended. | Travel | Stories | het schip, de mast, de stuurman, de walvis, de harpoen, de ketting, zinken, roeien, omlaag, op weg | 21 |
| 97 `hallway` | The hall and the table / De gang en de tafel | I can say where things belong and put them in order. | At home | Speech | de hal, de spiegel, de vaas, de steel, de kant, de elektriciteit, ruiken, bonken, gespikkeld, steken | 21 |
| 98 `sadnews` | In times of sadness / In tijden van verdriet | I can write to somebody who has lost a person they loved. | Feelings | Letters | het verdriet, het graf, het kerkhof, het hart, doodgaan, troosten, droevig, geliefd, degene, waard | 19 |
| 99 `monastery` | Life in the monastery / Het leven in het klooster | I can read about monks and nuns long ago and say what they did. | Tales and history | Stories | het klooster, de non, de eeuw, de bedelaar, de ellende, verzinnen, geheimzinnig, daaraan, het volk, de bediende | 19 |
| 100 `carriage` | By carriage through the night / Met de koets door de nacht | I can follow a story about a journey in the old days. | Tales and history | Stories | het rijtuig, de kar, de slee, de wachter, de shilling, de klap, slepen, stampen, dringen, tegemoet | 20 |
| 101 `war` | A time of war / Een tijd van oorlog | I can read about war and freedom and say why people remember them. | News and society | Stories | de oorlog, het leger, het geweer, de legerleider, de vlag, strijden, verwoesten, overleven, verraden, hol | 21 |
| 102 `tears` | Laughter and tears / Lachen en huilen | I can read how people in a story feel and say why. | Tales and history | Stories | het koor, de grijns, de verbazing, grinniken, bibberen, zuchten, jammeren, mompelen, peinzen, luid | 19 |
| 103 `dream` | A strange dream / Een vreemde droom | I can tell a dream and say what was strange in it. | Tales and history | Stories | de vlam, de straal, de gestalte, de verte, schitteren, uithalen, vaag, in de lucht, treden, opwinden | 20 |
| 104 `marsh` | The hunt in the marsh / De jacht in het moeras | I can read a story about the wild and say what the animals do. | Nature and animals | Stories | de jacht, de boog, de mug, de boomstam, de steen, de steek, hakken, vissen, doodmaken, diep | 22 |
| 105 `vampire` | A night of horror / Een griezelige nacht | I can read a scary story and say when I was afraid. | Tales and history | Stories | de vampier, de doodskist, de schaduw, de gil, de geest, beven, afbijten, sissen, akelig, naar voren | 22 |
| 106 `caliph` | Stories of the caliph / Verhalen van de kalief | I can read a tale from far away and say what the people in it wanted. | Tales and history | Stories | de kalief, de koopman, de sloep, het koord, de schande, de vuist, vastbinden, smeken, knijpen, van alles | 21 |

### What stays out of A2

| Form in the level data | Reason |
|---|---|
| [[:digit:]]+-jarige | A piece with a figure, such as “12-jarige”. |
| [[:digit:]]+de | A figure with an ending, such as “2de”. |
| [[:digit:]]+e | A figure with an ending, such as “2e”. |
| clarijs | A name of a person in a story. |
| clarisse | A name of a person in a story. |
| holmes | A name of a person in a story. |
| johannes | A name of a person in a story. |
| joos | A name of a person in a story. |
| scrooge | A name of a person in a story. |
| windekind | A name of a person in a story. |
| pluizer | A name of a person in a story. |
| new york | The name of a city. |
| san francisco | The name of a city. |
| dragegen | No word. The data has it for a form of “dragen”. |
| ophangegen | No word. The data has it for a form of “ophangen”. |
| mmm | A sound, no word. |
| mmmm | A sound, no word. |
| grimberen | The name of a place. |
| kali-gelovige | A word of one story, which no dictionary has. |
| verkrachten | The word for rape. A short exercise cannot treat it with care, so the course does not ask anyone to type it. |
| beuren | A wrong reading of “gebeuren”, which the list backhome teaches. |
| gewinnen | An old form of “winnen”, which the list match teaches. |
| gewennen | An old form of “wennen”, which the list worries teaches. |
| geraken | An old form of “raken”, which the list match teaches. |
| opeen | A bookish word for “op elkaar”, which the list music teaches. |
| waterlander | A joking word for a tear. The list relatives teaches “de traan”. |
| opium | A drug. An adult does not need the word for daily life, and a school can object to it. |
| opiumkit | A place where people smoke opium. The same reason. |
| werkzaamheid | A formal word that is used in the plural, for “work” and “tasks”. A1 teaches “het werk”. |

### What we added to A2

| Words | Reason |
|---|---|
| februari, april, juli | The twelve months are one set, and A1 has June and September. |
| herfst | The four seasons are one set. |
| paars, roze | The colours are one set. |
| jouw, onze | The words that say whose something is are one set. |
| zestig, zeventig, negentig | The tens are one set. |
| verjaardag | An adult needs it for a visit, a card and a form. |

### Choices at A2

- **Forms in the data that are pieces of a word:** ’s ochtends, ’s avonds and ’s nachts, in de gaten from “in de gat”, gespikkeld from spikkelen, and wie weet from “wie weten”.
- **Words with two meanings have the one that an adult needs most.** blank is wood with no paint, plaat is a plate of metal or a record, band is a band or a tyre, slot is a lock, stel is a couple, trek is the appetite, and schaker is a chess player.
- **Some words name things that hurt.** The lists crime, war, sadnews and vampire have them, in news and in stories. Words that help no adult and that a school can object to stay out.
- **Names:** `../../content/exceptions.json` has 53 first names of many origins. Take one that the other lists do not have.

### What a native speaker should look at first

The judges passed each of these sentences. They are right, and a native speaker can know a better one.

| List | The doubt |
|---|---|
| lost s6 | “erdoorheen” in one word follows the rule, and many people write it apart |
| compare s7 | “het sterkst” and “de sterkste” are both accepted for a bicycle |
| mornings s7 | “Ik moet over een kwartier weg” has no verb after “moet” |
| castle s9 | “jonkvrouw” is rare outside a story |
| relatives, passage | “opoe” is old, so only the neighbours say it. “vervolgen” is formal, and a guide says it to a group |
| pool s9 | “tenminste” is a comfort, and “ten minste” is a lowest number. Many people write one for the other |
| sadnews s8 | “doodgaan” is accepted in a letter, and it is blunt. “gestorven” is shown |
| newyear s2 | “uitzien naar” is accepted, and it is formal. “uitkijken naar” is shown |
| quarrel s8 | “schelden op” and “schelden tegen” are both accepted |
| caliph s3 | “de maagd” is a maiden in a tale, and the word also means virgin |
| birds s8 | few people see a “meikever” today |
| accident, passage | “zuster” for a nurse is a little old. “verpleegkundige” is the word for the job |
| townhall s10 | “officieel bewijs” after a birth. A town hall can also write “geboorteakte” |
| dutchfood s9 | “Hollands” for Dutch. The tip says that “Nederlands” is the neutral word |
| goodnews s7 | “gelukt” is from “lukken” and from “gelukken”. People say “lukken” |
| news s9 | “men” is a word for writing |
