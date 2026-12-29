// Dutch, the launch language. Tips are written for British English speakers.
export const nl = {
 'market': { title: 'Op de markt', words: ['de prijs', 'kopen', 'de tas', 'duur', 'de kilo', 'de tomaat'],
  s: [['[Hoeveel kost|Wat kost|Hoe duur is] [dit|dat|het]?'], ['Ik wil graag [een|één|1] kilo tomaten, [alstublieft|alsjeblieft]', '[Ik zou graag|Graag zou ik] [een|één|1] kilo tomaten willen, [alstublieft|alsjeblieft]', 'Mag ik [een|één|1] kilo tomaten, [alstublieft|alsjeblieft]?'],
    ['[Heeft u|Hebt u|Heb je|Heb jij|Hebben jullie] een [tas|tasje|zak|zakje]?'], ['[Het|Dat|Dit] is te duur']],
  tip: ['s1', 'Dutch has no “does”. The verb follows the question word directly: “Hoeveel kost dit?”'],
  read: ['Goedemorgen. De tomaten kosten vandaag twee euro per kilo. Een tas kost tien cent.', 'Hoeveel kost een tas?', ['Tien cent', 'Twee euro', 'Het is gratis']] },
 'groceries': { title: 'Boodschappen appen', words: ['nodig hebben', 'nu', 'de winkel', 'het brood', 'de melk', 'het ei'],
  s: [['[Kun je|Kan je|Kun jij|Kunt u|Kan u] [melk|wat melk] [kopen|halen|meenemen]?'], ['[We|Wij] hebben eieren nodig'], ['Ik ben nu [in|bij] de winkel', 'Nu ben ik [in|bij] de winkel'], ['Er is geen brood']],
  tip: ['s2', '“Nodig hebben” splits up. “Hebben” takes second place and “nodig” goes to the end: “We hebben eieren nodig.”'],
  read: ['Hoi! Ik ben in de winkel. Er is geen melk. Wil je brood en eieren?', 'Wat is er niet in de winkel?', ['Melk', 'Brood', 'Eieren']] },
 'firstday': { title: 'Eerste werkdag', words: ['de naam', 'werken', 'het kantoor', 'de computer', 'de vergadering', 'de collega'],
  s: [['[Ik heet|Mijn naam is|Ik ben] Ana'], ['Ik werk {hier} [op|in] dit kantoor'], ['De vergadering [is|begint] om [negen|9] uur'], ['Waar [is|staat] mijn [computer|pc]?']],
  tip: ['s3', 'Clock times take “om”, and “uur” stays in: “om negen uur”.'],
  read: ['Welkom, Ana! Je bureau staat naast het raam. De vergadering van het team is om tien uur. De lunch is om één uur.', 'Hoe laat is de vergadering van het team?', ['Om tien uur', 'Om negen uur', 'Om één uur']] },
 'client': { title: 'Een klant schrijven', words: ['de klant', 'het antwoord', 'bevestigen', 'de factuur', 'de levering', 'bijvoegen'],
  s: [['Ik schrijf {u|je|jullie} om de levering te bevestigen', 'Hierbij bevestig ik de levering'], ['Bijgevoegd vindt u de factuur', '[De factuur is|Ik heb de factuur] bijgevoegd', 'In de bijlage vindt u de factuur', 'U vindt de factuur in de bijlage', 'Hierbij stuur ik u de factuur'],
    ['[Dank u wel|Dank je wel|Bedankt|Hartelijk dank] voor [uw|je|jouw|jullie] [antwoord|reactie]'], ['[Met vriendelijke groet|Met vriendelijke groeten|Vriendelijke groet|Vriendelijke groeten|Hoogachtend]']],
  tip: ['s4', '“Met vriendelijke groet” suits almost every business letter. “Hoogachtend” is for legal and official mail.'],
  read: ['Geachte mevrouw Martín,\nDank u wel voor uw brief. De levering komt donderdag aan. De factuur is bijgevoegd.\nMet vriendelijke groet,\nPaul Roy', 'Wat komt donderdag aan?', ['De levering', 'De factuur', 'Een brief']] },
 'returns': { title: 'Een aankoop terugbrengen', words: ['de maat', 'de schoenen', 'ruilen', 'kapot', 'de bon', 'de terugbetaling'],
  s: [['Ik wil graag [mijn geld terug|een terugbetaling]', 'Ik zou graag [mijn geld terug|een terugbetaling] willen'], ['[De|Deze] schoenen zijn te klein'], ['Ik ben [de|mijn] [bon|kassabon] [kwijt|verloren|kwijtgeraakt]', 'Ik heb [de|mijn] [bon|kassabon] verloren'], ['[Kan|Mag] ik [ze|deze|die] ruilen?']],
  tip: ['s2', 'After “zijn” the adjective stays bare: “te klein”. The -e appears in front of a noun: “de kleine schoenen”.'],
  read: ['Hallo,\nIk heb deze schoenen maandag gekocht. Ze zijn te klein. Ik heb de bon en ik wil graag een grotere maat.\nBedankt,\nLucía', 'Wat wil Lucía?', ['Een grotere maat', 'Haar geld terug', 'Een bon']] },
 'late': { title: 'Ik kom te laat', words: ['beginnen', 'wachten', 'te laat', 'de minuut', 'de trein', 'sorry'],
  s: [['[Sorry|Het spijt me|Excuses], ik [kom|ben] [te laat|wat later|iets later]'], ['Mijn trein [heeft vertraging|is vertraagd|is te laat]'], ['[Begin|Start] de vergadering {maar|alvast} zonder mij', 'Begin {maar|alvast} zonder mij met de vergadering'], ['Ik ben er over [tien|10] [minuten|min]', 'Over [tien|10] [minuten|min] ben ik er', 'Ik ben over [tien|10] [minuten|min] [daar|bij jullie]']],
  tip: ['s1', '“Te laat” means “too late” word for word. It is the everyday way to say “late”.'],
  read: ['Hoi Marc, de trein is weer te laat. Begin maar zonder mij. Ik ben er om kwart over negen.', 'Wat moet Marc doen?', ['De vergadering beginnen', 'Op kantoor wachten', 'Een trein nemen']] }
};
// word class and gender per concept, Dutch: common (de) or neuter (het)
export const pos = { price: 'noun', buy: 'verb', bag: 'noun', expensive: 'adjective', kilo: 'noun', tomato: 'noun', need: 'verb', now: 'adverb', shop: 'noun', bread: 'noun', milk: 'noun', egg: 'noun', name: 'noun', work: 'verb', office: 'noun', computer: 'noun', meeting: 'noun', colleague: 'noun', customer: 'noun', reply: 'noun', confirm: 'verb', invoice: 'noun', delivery: 'noun', attach: 'verb', size: 'noun', shoes: 'noun', exchange: 'verb', broken: 'adjective', receipt: 'noun', refund: 'noun', start: 'verb', wait: 'verb', late: 'adverb', minute: 'noun', train: 'noun', sorry: 'interjection' };
