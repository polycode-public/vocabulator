// Hand-written sample content standing in for generated, judged content. One record per concept, all languages.
// use = percent of sample texts at the list's level that contain the word. The figures here are illustrative.
const W = (id, use, en, es, fr) => ({ id, use, t: { en, es, fr } });
const S = (id, en, es, fr, tip) => ({ id, t: { en: [].concat(en), es: [].concat(es), fr: [].concat(fr) }, tip });
import { nl, pos } from './dutch.mjs';
export const lists = [
{ id: 'market', level: 'A1', topic: 'shopping', channel: 'speech', title: { en: 'At the market', es: 'En el mercado', fr: 'Au marché' },
  words: [W('price', 41, 'the price', 'el precio', 'le prix'), W('buy', 58, 'to buy', 'comprar', 'acheter'), W('bag', 33, 'the bag', 'la bolsa', 'le sac'),
    W('expensive', 29, 'expensive', 'caro', 'cher'), W('kilo', 24, 'the kilo', 'el kilo', 'le kilo'), W('tomato', 17, 'the tomato', 'el tomate', 'la tomate')],
  sents: [
    S('s1', ['How much [does this cost|is this|is it|does it cost|does that cost|is that]'], ['¿Cuánto [cuesta|vale] [esto|]?', '¿Cuánto es {esto}?'],
      ['[Combien ça coûte|Ça coûte combien|Combien est-ce que ça coûte|Combien cela coûte-t-il|C’est combien|Combien coûte ceci] ?'],
      { es: { en: '“Cuesta” already means “it costs”, so Spanish needs no word for “does”.', fr: '« Cuesta » suffit : pas besoin de pronom sujet comme « ça ».' },
        fr: { en: '“Ça coûte combien ?” is everyday speech. “Combien cela coûte-t-il ?” is the formal form.', es: '«Ça» funciona como «esto» y el francés siempre necesita sujeto.' },
        en: { es: 'El inglés usa el auxiliar «does» en la pregunta, y entonces el verbo pierde la -s: «cost».', fr: 'La question prend « does », et le verbe perd alors son -s : « cost ».' } }),
    S('s2', ["[I would like|I'd like|I want|Can I have|Could I have|May I have] [a|one|1] kilo of tomatoes [please|]"], ['[Quisiera|Quiero|Me gustaría|Querría|Me pone] un kilo de tomates, por favor'],
      ['[Je voudrais|J’aimerais|Je veux|Je prends] un kilo de tomates, [s’il vous plaît|s’il te plaît]']),
    S('s3', ['[Do you have|Have you got] a bag'], ['¿[Tiene|Tienes|Tienen] una bolsa?'], ['[Avez-vous|Vous avez|Est-ce que vous avez|As-tu|Tu as] un sac ?']),
    S('s4', ["[It is|It's|That is|That's|This is] too [expensive|dear|pricey]"], ['Es demasiado [caro|cara]', 'Está demasiado [caro|cara]'], ['[C’est|Il est|Ça coûte] trop cher', 'Elle est trop chère'])],
  read: { t: { en: 'Good morning. The tomatoes are two euros a kilo today. A bag costs ten cents.', es: 'Buenos días. Hoy los tomates cuestan dos euros el kilo. La bolsa cuesta diez céntimos.', fr: 'Bonjour. Aujourd’hui, les tomates sont à deux euros le kilo. Le sac coûte dix centimes.' },
    q: { en: 'How much is a bag?', es: '¿Cuánto cuesta la bolsa?', fr: 'Combien coûte le sac ?' }, o: { en: ['Ten cents', 'Two euros', 'It is free'], es: ['Diez céntimos', 'Dos euros', 'Es gratis'], fr: ['Dix centimes', 'Deux euros', 'C’est gratuit'] } } },

{ id: 'groceries', level: 'A1', topic: 'shopping', channel: 'texting', title: { en: 'Groceries by text', es: 'La compra por mensaje', fr: 'Les courses par SMS' },
  words: [W('need', 52, 'to need', 'necesitar', 'avoir besoin de'), W('now', 63, 'now', 'ahora', 'maintenant'), W('shop', 44, 'the shop', 'la tienda', 'le magasin'),
    W('bread', 31, 'the bread', 'el pan', 'le pain'), W('milk', 28, 'the milk', 'la leche', 'le lait'), W('egg', 19, 'the egg', 'el huevo', 'l’œuf')],
  sents: [
    S('s1', ['[Can|Could] you [buy|get|pick up] {some} milk'], ['¿[Puedes|Puede|Podrías] comprar leche?'], ['[Tu peux|Peux-tu|Est-ce que tu peux|Vous pouvez|Pouvez-vous] [acheter|prendre] du lait ?']),
    S('s2', ['We need {some} eggs'], ['{Nosotros|Nosotras} necesitamos huevos', 'Nos hacen falta huevos'], ['[On a|Nous avons] besoin d’œufs', 'Il nous faut des œufs'],
      { es: { en: 'The ending -amos already says “we”, so “nosotros” is optional.', fr: 'La terminaison -amos indique « nous » : « nosotros » est facultatif.' },
        fr: { en: 'French says “have need of”: “avoir besoin de”, and “de” shortens to d’ before a vowel.', es: '«Necesitar» se dice «avoir besoin de», y «de» pasa a d’ ante vocal.' },
        en: { es: 'En inglés el sujeto es obligatorio: «We need», nunca solo «need».', fr: '« Need » est un verbe simple : pas de « have » ni de « of ».' } }),
    S('s3', ["[I'm|I am] [at|in] the [shop|store] now", "Now [I'm|I am] [at|in] the [shop|store]", "[I'm|I am] now [at|in] the [shop|store]"], ['{Yo} estoy en la tienda ahora', 'Ahora {yo} estoy en la tienda', '{Yo} estoy ahora en la tienda'],
      ['Je suis au magasin maintenant', 'Maintenant je suis au magasin', 'Je suis maintenant au magasin']),
    S('s4', ["[There is|There's] no bread", "[There isn't|There is not] any bread"], ['No hay pan'], ['Il n’y a pas de pan', '[Y a|Y’a] pas de pan'])],
  read: { t: { en: 'Hi! I’m at the shop. There is no milk. Do you want bread and eggs?', es: '¡Hola! Estoy en la tienda. No hay leche. ¿Quieres pan y huevos?', fr: 'Salut ! Je suis au magasin. Il n’y a pas de lait. Tu veux du pain et des œufs ?' },
    q: { en: 'What does the shop not have?', es: '¿Qué no hay en la tienda?', fr: 'Que manque-t-il au magasin ?' }, o: { en: ['Milk', 'Bread', 'Eggs'], es: ['Leche', 'Pan', 'Huevos'], fr: ['Du lait', 'Du pain', 'Des œufs'] } } },

{ id: 'firstday', level: 'A1', topic: 'corporate', channel: 'speech', title: { en: 'First day at work', es: 'El primer día de trabajo', fr: 'Premier jour au travail' },
  words: [W('name', 66, 'the name', 'el nombre', 'le nom'), W('work', 61, 'to work', 'trabajar', 'travailler'), W('office', 37, 'the office', 'la oficina', 'le bureau'),
    W('computer', 30, 'the computer', 'el ordenador', 'l’ordinateur'), W('meeting', 22, 'the meeting', 'la reunión', 'la réunion'), W('colleague', 20, 'the colleague', 'el compañero', 'le collègue')],
  sents: [
    S('s1', ["[My name is|My name's|I'm|I am|I'm called|I am called] Ana"], ['[Me llamo|Mi nombre es|Soy] Ana'], ['[Je m’appelle|Mon nom est|Je suis|Moi c’est] Ana']),
    S('s2', ['I work in this office', 'I work here in this office', "[I'm|I am] working in this office"], ['{Yo} [trabajo|estoy trabajando] en esta oficina'], ['Je travaille dans ce bureau']),
    S('s3', ["The meeting [is|starts] at [nine|9] {o'clock}"], ['La reunión [es|empieza] a las [nueve|9]'], ['La réunion [est|commence] à [neuf heures|9 heures|9h|9 h]'],
      { es: { en: 'Events take “es”: “la reunión es a las nueve”. “Está” is for where a thing is.', fr: 'Pour l’heure d’un événement, l’espagnol emploie « es », jamais « está ».' },
        fr: { en: 'French keeps the word “heures” after the number.', es: 'En francés la palabra «heures» no se puede omitir.' },
        en: { es: 'La hora lleva «at» y ningún artículo: «at nine».', fr: 'L’heure prend « at », et « o’clock » est facultatif.' } }),
    S('s4', ["[Where is|Where's] my [computer|PC]"], ['¿Dónde está mi [ordenador|computadora|computador]?'], ['Où [est|se trouve] mon ordinateur ?', 'Mon ordinateur est où ?'])],
  read: { t: { en: 'Welcome, Ana! Your desk is next to the window. The team meeting is at ten. Lunch is at one.', es: '¡Bienvenida, Ana! Tu mesa está al lado de la ventana. La reunión del equipo es a las diez. La comida es a la una.', fr: 'Bienvenue, Ana ! Ton bureau est à côté de la fenêtre. La réunion d’équipe est à dix heures. Le déjeuner est à une heure.' },
    q: { en: 'When is the team meeting?', es: '¿A qué hora es la reunión del equipo?', fr: 'À quelle heure est la réunion d’équipe ?' }, o: { en: ['At ten', 'At nine', 'At one'], es: ['A las diez', 'A las nueve', 'A la una'], fr: ['À dix heures', 'À neuf heures', 'À une heure'] } } },

{ id: 'client', level: 'A2', topic: 'corporate', channel: 'letters', title: { en: 'Writing to a client', es: 'Escribir a un cliente', fr: 'Écrire à un client' },
  words: [W('customer', 39, 'the customer', 'el cliente', 'le client'), W('reply', 35, 'the reply', 'la respuesta', 'la réponse'), W('confirm', 27, 'to confirm', 'confirmar', 'confirmer'),
    W('invoice', 23, 'the invoice', 'la factura', 'la facture'), W('delivery', 21, 'the delivery', 'la entrega', 'la livraison'), W('attach', 16, 'to attach', 'adjuntar', 'joindre')],
  sents: [
    S('s1', ["[I am|I'm] writing to confirm the delivery"], ['[Le|Les|Te] escribo para confirmar la entrega', 'Escribo para confirmar la entrega'], ['Je [vous écris|t’écris|écris] pour confirmer la livraison']),
    S('s2', ['Please find the invoice attached', "[Please find attached|You will find attached|I attach|I'm attaching|I am attaching|I have attached|I've attached] the invoice", 'The invoice is attached', 'Attached is the invoice'],
      ['[Le adjunto|Les adjunto|Te adjunto|Adjunto] la factura', 'Adjunta encontrará la factura'], ['Veuillez trouver la facture ci-jointe', '[Veuillez trouver|Vous trouverez] ci-joint la facture', 'Je [vous joins|joins] la facture']),
    S('s3', ['[Thank you|Thanks] for your [reply|answer|response]'], ['[Gracias|Muchas gracias] por [su|tu|vuestra] respuesta'], ['[Merci|Merci beaucoup] [pour|de] [votre|ta] réponse', 'Je vous remercie [de|pour] votre réponse']),
    S('s4', ['[Yours sincerely|Yours faithfully|Sincerely|Kind regards|Best regards|Regards]'], ['[Atentamente|Un cordial saludo|Saludos cordiales|Cordialmente]'], ['[Cordialement|Bien cordialement|Sincères salutations|Salutations distinguées]'],
      { es: { en: '“Atentamente” closes a formal letter. A word-for-word “sinceramente suyo” reads as odd.', fr: '« Atentamente » joue le rôle de « Cordialement » dans une lettre formelle.' },
        fr: { en: '“Cordialement” is the safe business close. “Sincèrement” sounds personal.', es: '«Cordialement» equivale a «Atentamente» en una carta de empresa.' },
        en: { es: '«Yours sincerely» se usa cuando la carta nombra a la persona; con «Dear Sir or Madam» va «Yours faithfully».', fr: '« Yours sincerely » si la lettre nomme la personne, « Yours faithfully » après « Dear Sir or Madam ».' } })],
  read: { t: { en: 'Dear Ms Martín,\nThank you for your letter. The delivery will arrive on Thursday. The invoice is attached.\nYours sincerely,\nPaul Roy', es: 'Estimada señora Martín:\nGracias por su carta. La entrega llegará el jueves. Le adjunto la factura.\nAtentamente,\nPaul Roy', fr: 'Madame Martín,\nJe vous remercie de votre lettre. La livraison arrivera jeudi. Vous trouverez ci-joint la facture.\nCordialement,\nPaul Roy' },
    q: { en: 'What arrives on Thursday?', es: '¿Qué llega el jueves?', fr: 'Qu’est-ce qui arrive jeudi ?' }, o: { en: ['The delivery', 'The invoice', 'A letter'], es: ['La entrega', 'La factura', 'Una carta'], fr: ['La livraison', 'La facture', 'Une lettre'] } } },

{ id: 'returns', level: 'A2', topic: 'shopping', channel: 'letters', title: { en: 'Returning a purchase', es: 'Devolver una compra', fr: 'Retourner un achat' },
  words: [W('size', 32, 'the size', 'la talla', 'la taille'), W('shoes', 31, 'the shoes', 'los zapatos', 'les chaussures'), W('exchange', 26, 'to exchange', 'cambiar', 'échanger'),
    W('broken', 25, 'broken', 'roto', 'cassé'), W('receipt', 18, 'the receipt', 'el recibo', 'le reçu'), W('refund', 14, 'the refund', 'el reembolso', 'le remboursement')],
  sents: [
    S('s1', ["[I would like|I'd like|I want] [a refund|my money back]"], ['[Quisiera|Me gustaría|Querría|Quiero] un reembolso'], ['[Je voudrais|J’aimerais|Je souhaite|Je veux] [un remboursement|être remboursé|être remboursée]']),
    S('s2', ['[The|These] shoes are too small'], ['[Los|Estos] zapatos son demasiado pequeños', '[Los|Estos] zapatos me quedan pequeños'], ['[Les|Ces] chaussures sont trop petites'],
      { es: { en: '“Demasiado” stays the same before an adjective; the adjective takes the plural: “pequeños”.', fr: '« Demasiado » reste invariable devant l’adjectif ; c’est l’adjectif qui s’accorde.' },
        fr: { en: '“Chaussures” is feminine plural, so “petit” becomes “petites”.', es: '«Chaussures» es femenino, al revés que «zapatos»: «petites».' },
        en: { es: 'El adjetivo inglés no cambia en plural: «small», nunca «smalls».', fr: 'L’adjectif anglais ne prend jamais de -s : « small ».' } }),
    S('s3', ["[I have lost|I've lost|I lost] [the|my] receipt"], ['[He perdido|Perdí] [el|mi] [recibo|tique|ticket]'], ['J’ai perdu [le|mon] [reçu|ticket|ticket de caisse]']),
    S('s4', ['[Can|Could|May] I [exchange|swap|change] them'], ['¿[Puedo|Podría] cambiarlos?', '¿Los [puedo|podría] cambiar?'], ['[Puis-je|Est-ce que je peux|Je peux|Pourrais-je] les échanger ?'])],
  read: { t: { en: 'Hello,\nI bought these shoes on Monday. They are too small. I have the receipt and I would like a bigger size.\nThank you,\nLucía', es: 'Hola:\nCompré estos zapatos el lunes. Son demasiado pequeños. Tengo el recibo y quisiera una talla más grande.\nGracias,\nLucía', fr: 'Bonjour,\nJ’ai acheté ces chaussures lundi. Elles sont trop petites. J’ai le reçu et je voudrais une taille plus grande.\nMerci,\nLucía' },
    q: { en: 'What does Lucía want?', es: '¿Qué quiere Lucía?', fr: 'Que veut Lucía ?' }, o: { en: ['A bigger size', 'A refund', 'A receipt'], es: ['Una talla más grande', 'Un reembolso', 'Un recibo'], fr: ['Une taille plus grande', 'Un remboursement', 'Un reçu'] } } },

{ id: 'late', level: 'A2', topic: 'corporate', channel: 'texting', title: { en: 'Running late', es: 'Llego tarde', fr: 'En retard' },
  words: [W('start', 55, 'to start', 'empezar', 'commencer'), W('wait', 48, 'to wait', 'esperar', 'attendre'), W('late', 43, 'late', 'tarde', 'en retard'),
    W('minute', 40, 'the minute', 'el minuto', 'la minute'), W('train', 34, 'the train', 'el tren', 'le train'), W('sorry', 32, 'sorry', 'perdón', 'désolé')],
  sents: [
    S('s1', ["[Sorry|I'm sorry|I am sorry|Apologies] [I'm|I am] [running|] late", "[Sorry|I'm sorry] [I'll|I will] be late"], ['[Perdón|Perdona|Lo siento|Disculpa], [llego|voy a llegar] tarde', '[Perdón|Perdona|Lo siento|Disculpa], voy con retraso'], ['[Désolé|Désolée|Pardon], [je suis|je serai|je vais être] en retard'],
      { es: { en: 'Spanish “arrives late”: “llego tarde”. “Soy tarde” is a word-for-word slip.', fr: 'L’espagnol dit « llego tarde » (j’arrive tard), jamais « soy tarde ».' },
        fr: { en: '“En retard” means late for something. “Tard” means late in the day.', es: '«En retard» es con retraso; «tard» es tarde en el día.' },
        en: { es: 'En inglés se usa «be»: «I’m late», no «I arrive late» en un mensaje.', fr: '« Running late » : on est en route, avec du retard.' } }),
    S('s2', ['My train is [delayed|late|running late]'], ['Mi tren [tiene|lleva|va con|viene con] retraso', 'Mi tren está retrasado'], ['Mon train [est en retard|a du retard]']),
    S('s3', ['[Start|Begin] the meeting without me'], ['[Empezad|Empiecen|Empieza|Comenzad|Comiencen] la reunión sin mí'], ['[Commencez|Commence] la réunion sans moi']),
    S('s4', ["[I'll|I will] [be there|arrive|get there] in [ten|10] [minutes|mins|min]"], ['[Llego|Llegaré|Estaré allí|Estoy allí] [en|dentro de] [diez|10] [minutos|min]'], ['[J’arrive|J’arriverai|Je serai là|Je suis là] dans [dix|10] [minutes|min]'])],
  read: { t: { en: 'Hi Marc, the train is late again. Please start without me. I’ll be there at quarter past nine.', es: 'Hola, Marc: el tren llega tarde otra vez. Empezad sin mí, por favor. Llego a las nueve y cuarto.', fr: 'Salut Marc, le train est encore en retard. Commencez sans moi, merci. J’arrive à neuf heures et quart.' },
    q: { en: 'What should Marc do?', es: '¿Qué tiene que hacer Marc?', fr: 'Que doit faire Marc ?' }, o: { en: ['Start the meeting', 'Wait at the office', 'Take a train'], es: ['Empezar la reunión', 'Esperar en la oficina', 'Coger un tren'], fr: ['Commencer la réunion', 'Attendre au bureau', 'Prendre un train'] } } }
];

// The order in which a learner meets the exercises. lists.json holds the same steps, and the build fails when the two differ.
const STEPS = ['s1-read', 's2-build', 's1-write', 's3-read', 's2-write', 's4-speak', 's3-write', 'passage-passage', 's2-read', 's4-read', 's3-build', 's4-write'];
for (const l of lists) { l.steps = [...STEPS]; const d = nl[l.id]; l.title.nl = d.title; [l.read.t.nl, l.read.q.nl, l.read.o.nl] = d.read;
  l.words.forEach((w, i) => { w.t.nl = d.words[i]; w.pos = pos[w.id]; });
  l.sents.forEach((s, i) => { s.t.nl = d.s[i]; if (s.id === d.tip[0]) (s.tip = s.tip || {}).nl = { en: d.tip[1] }; }); }

for (const [l, i] of [['market', 0], ['market', 2], ['groceries', 0], ['firstday', 3], ['returns', 3]]) { const s = lists.find(x => x.id === l).sents[i]; s.t.en = s.t.en.map(p => p + '?'); }
