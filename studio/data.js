// Sample queue: twelve candidate questions, British English to Dutch. Faults are planted so the checks have work to do.
const c = (id, level, topic, channel, en, nl, j1, j2, note) => ({ id, level, topic, channel, en, nl, j1, j2, note });
export const CRIT = ['Grammar', 'Natural here', 'Same meaning', 'Right level', 'Accepted answers'];
export const items = [
 c('q01', 'A1', 'shopping', 'speech', 'Can I pay by card?', ['Kan ik met kaart betalen?', 'Kan ik pinnen?', 'Mag ik pinnen?'], '11111', '11111'),
 c('q02', 'A1', 'shopping', 'speech', 'The bread is fresh.', ['De brood is vers', 'De brood is lekker vers'], '01110', '01110', '“Brood” takes “het”: “Het brood is vers.”'),
 c('q03', 'A1', 'shopping', 'speech', 'Where is the checkout?', ['Waar is de kassa?', 'Waar vind ik de kassa?'], '11111', '11111'),
 c('q04', 'A1', 'shopping', 'speech', 'What time does the shop close?', ['Hoe laat doet de winkel dicht?', 'Hoe laat gaat de winkel dicht?', 'Hoe laat sluit de winkel?'], '10111', '11111', 'One judge: a shop “gaat dicht”. “Doet dicht” needs someone who closes it.'),
 c('q05', 'A1', 'corporate', 'speech', 'The shareholders approve the annual accounts.', ['De aandeelhouders keuren de jaarrekening goed'], '11101', '11101', 'Correct Dutch, far above A1.'),
 c('q06', 'A2', 'corporate', 'letters', 'Dear Mr De Vries,', ['Hoi meneer De Vries', 'Geachte heer De Vries'], '10110', '10110', '“Hoi” has no place in a business letter. “Geachte heer De Vries” should lead.'),
 c('q07', 'A2', 'corporate', 'texting', 'Can you send me the report?', ['Kun je me het rapport sturen?', 'Kun je mij het verslag sturen?', 'Stuur je me het rapport?'], '11111', '11111'),
 c('q08', 'A2', 'shopping', 'letters', 'There is no receipt in the box.', ['Er zit geen bon in de doos', 'Er zit een bon in de doos'], '11010', '11010', 'The second accepted answer says the opposite.'),
 c('q09', 'A2', 'corporate', 'speech', 'I am calling about the invoice.', ['Ik bel over de factuur', 'Ik bel u over de factuur'], '11111', '11111'),
 c('q10', 'A2', 'corporate', 'texting', 'The meeting has been moved.', ['De vergadering is verplaatst', 'De vergadering is verzet', 'De vergadering is verschooven'], '', '', 'Stopped before the judges saw it.'),
 c('q11', 'A1', 'shopping', 'texting', 'See you tomorrow!', ['Tot morgen!', 'Zie je morgen!'], '11111', '11111'),
 c('q12', 'A1', 'shopping', 'speech', 'I’m just looking, thanks.', ['Ik kijk even rond, dank u', 'Ik kijk alleen even, bedankt'], '11111', '11111') ];
export const reports = [
 { id: 'r1', n: 14, list: 'At the market', en: 'How much does this cost?', accept: ['Hoeveel kost dit?', 'Wat kost dit?', 'Hoe duur is dit?'], answer: 'Hoeveel is dit?', judge: 'Everyday way to ask a price at a till. Accept.' },
 { id: 'r2', n: 11, list: 'Returning a purchase', en: 'I have lost the receipt.', accept: ['Ik ben de bon kwijt', 'Ik heb de bon verloren', 'Ik ben mijn kassabon kwijt'], answer: 'Ik ben het bonnetje kwijt', judge: '“Bonnetje” is the usual small-receipt word. Accept.' },
 { id: 'r3', n: 9, list: 'Groceries by text', en: 'There is no bread.', accept: ['Er is geen brood'], answer: 'Er is niet brood', judge: '“Geen” is required before a noun with no article. Keep as wrong and add a note.' },
 { id: 'r4', n: 5, list: 'Running late', en: 'My train is delayed.', accept: ['Mijn trein heeft vertraging', 'Mijn trein is vertraagd'], answer: 'Mijn trein is verlaat', judge: 'Correct, a little formal for a text. Accept.' } ];
export const requests = [['Polish', 'English', 212], ['Dutch', 'Polish', 187], ['Italian', 'English', 143], ['Dutch', 'Turkish', 96], ['Welsh', 'English', 71], ['Frisian', 'Dutch', 18]];
export const health = [['Grammar', 97, 96], ['Natural here', 88, 91], ['Same meaning', 98, 97], ['Right level', 93, 90], ['Accepted answers', 91, 94]];
