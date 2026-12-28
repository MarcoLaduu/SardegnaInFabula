// Tutti i ruoli usano lo stesso schema:
//   team:  'villaggio' | 'lupi' | 'solo'
//   pack:  true = fa parte delle cogas (vede le altre e sceglie la vittima)
//   aura:  true = la guaritrice lo vede come coga
//   power: potere notturno (vedi POWERS), uses: 0 = ogni notte, n = numero di volte
//   passive: abilità sempre attive:
//     'vendetta' quando muore porta qualcuno con sé, 'doppio' il voto vale doppio,
//     'coriaceo' sopravvive al primo attacco delle cogas, 'immune' le cogas non lo uccidono,
//     'fragile' muore se viene scrutato, 'massone' riconosce gli altri massoni,
//     'principe' si salva dal primo rogo, 'cucciolo' se muore le cogas attaccano due volte
//   win:   'squadra' | 'rogo' (vince se condannato) | 'sopravvive' (vince da solo se vivo
//          a fine partita) | 'ultimo' (vince se resta tra gli ultimi due) |
//          'incanto' (vince quando tutti gli altri vivi sono incantati)
//   min:   numero minimo di copie nel mazzo

export const POWERS = {
  nessuno: { label: 'Nessun potere notturno' },
  scruta: { label: 'Scopre se qualcuno è una coga', ask: 'Su chi reciti is brebus?', verb: 'Recita is brebus' },
  identifica: { label: 'Scopre il ruolo esatto di qualcuno', ask: 'Di chi vuoi scoprire il ruolo?', verb: 'Smaschera' },
  protegge: { label: 'Protegge qualcuno dagli attacchi', ask: 'Chi proteggi stanotte?', verb: 'Proteggi' },
  uccide: { label: 'Uccide qualcuno', ask: 'Chi vuoi eliminare?', verb: 'Colpisci' },
  blocca: { label: 'Blocca il potere di qualcuno per la notte', ask: 'Di chi blocchi il potere?', verb: 'Blocca' },
  zittisce: { label: 'Toglie il voto a qualcuno per il giorno dopo', ask: 'A chi togli il voto domani?', verb: 'Zittisci' },
  pedina: { label: 'Scopre se qualcuno ha usato un potere', ask: 'Chi vuoi pedinare?', verb: 'Pedina' },
  pozioni: { label: 'Una pozione per salvare e una per uccidere', ask: 'Vuoi usare l’erba sardonica?', verb: 'Avvelena' },
  lega: { label: 'Fa innamorare due giocatori', ask: 'Chi fai sposare? Scegline due.', verb: 'Combina', two: true },
  esuma: { label: 'Scopre il ruolo di un morto', ask: 'Passa sa Reula: quale anima vuoi riconoscere?', verb: 'Riconosci' },
  immola: { label: 'Muore al posto di chi protegge', ask: 'Su chi vegli stanotte?', verb: 'Veglia' },
  spia: { label: 'Spia le cogas', ask: 'Vuoi spiare le cogas?', aimless: 'Apri gli occhi e spia', no: 'Resta a dormire', hint: 'Vedrai due nomi e uno dei due è una coga. Una volta su tre, però, le cogas si accorgono di te.' },
  contagia: { label: 'Trasforma la vittima in coga', ask: 'Vuoi contagiare la vittima di stanotte?', aimless: 'Contagia la vittima', no: 'No, uccidila', hint: 'Se l’attacco riesce, la vittima non muore e diventa una coga. Puoi farlo una volta sola.' },
  imita: { label: 'Diventa come la persona scelta', ask: 'Chi vuoi imitare?', verb: 'Imita', must: true },
  ruba: { label: 'Ruba il ruolo a qualcuno', ask: 'A chi rubi il ruolo?', verb: 'Deruba', must: true },
  incanta: { label: 'Incanta due persone', ask: 'Chi incanti stanotte? Scegline due.', verb: 'Incanta', two: true },
  medium: { label: 'Scopre se l’ultimo messo al rogo era una coga' },
};

export const TEAMS = { villaggio: 'Paese', lupi: 'Cogas', solo: 'Solitario' };

export const role = (id, name, icon, desc, lore = '', x = {}) => ({
  id, name, icon, desc, lore, team: 'villaggio', pack: false, aura: false,
  power: 'nessuno', uses: 0, passive: [], win: 'squadra', group: 'classici', ...x,
});

// Gli id sono rimasti quelli del Lupus classico: cambiano solo nomi, testi e simboli.
export const ROLES = [
  role('lupo', 'Coga', 'coga', 'Ogni notte scegli con le altre cogas chi attaccare. Di giorno fingi di essere una persona qualunque.', 'Le cogas, o surbiles, sono le streghe vampiro della tradizione sarda: di giorno vivono in paese come tutti, di notte cambiano forma e cercano sangue.', { team: 'lupi', pack: true, aura: true }),
  role('contadino', 'Pastore', 'pastore', 'Non hai poteri: ascolta, ragiona e convinci il paese a mandare al rogo le cogas.', 'I pastori sono i protagonisti di quasi tutte le leggende dell’isola: di notte, da soli con il gregge, le incontrano per primi.'),
  role('veggente', 'Guaritrice', 'guaritrice', 'Ogni notte reciti is brebus su una persona e scopri se è una coga.', 'Chi cura il malocchio con sa mexina de s’ogu recita sottovoce is brebus, parole segrete tramandate soprattutto da donna a donna.', { power: 'scruta' }),
  role('medium', 'Attittadora', 'attittadora', 'Ogni notte canti per l’ultima persona finita al rogo e scopri se era una coga.', 'Le attittadoras erano le donne che piangevano i morti improvvisando versi durante la veglia funebre.', { power: 'medium' }),
  role('guardia', 'Barracello', 'barracello', 'Ogni notte fai la guardia a una casa e la proteggi dalle cogas. Non la tua, e mai la stessa due notti di fila.', 'I barracelli sono le guardie rurali volontarie che da secoli sorvegliano campagne e bestiame dei paesi sardi.', { power: 'protegge' }),
  role('massone', 'Mamuthone', 'mamuthone', 'Tu e gli altri mamuthones vi conoscete: siete tutti dalla parte del paese e potete fidarvi.', 'I Mamuthones di Mamoiada sfilano in gruppo, con maschera nera e campanacci sulla schiena, tutti allo stesso passo.', { passive: ['massone'], min: 2 }),
  role('mitomane', 'Maschinganna', 'maschinganna', 'Di notte, una volta sola, imiti una persona. Se è una coga diventi una coga, se è la guaritrice diventi guaritrice, altrimenti pastore.', 'Maschinganna è il burlone delle campagne: cambia aspetto di continuo per prendersi gioco dei pastori.', { power: 'imita', uses: 1 }),
  role('sapiente', 'Sa Filonzana', 'filonzana', 'Cacci con le cogas e ogni notte scopri il ruolo esatto di una persona.', 'Nel carnevale di Ottana è la vecchia filatrice vestita di nero, la maschera più temuta: ha in mano il filo della vita.', { team: 'lupi', pack: true, aura: true, power: 'identifica', group: 'branco' }),
  role('contagioso', 'Musca Macedda', 'musca', 'Cacci con le cogas. Una volta sola puoi trasformare la vittima in una coga invece di ucciderla.', 'È la mosca assassina chiusa in una botte accanto a un tesoro. Chi sbaglia botte la libera: forse è un ricordo della peste.', { team: 'lupi', pack: true, aura: true, power: 'contagia', uses: 1, group: 'branco' }),
  role('cucciolo', 'Su Vitellu', 'vitellu', 'Cacci con le cogas. Se muori, la notte dopo si vendicano e attaccano due persone.', 'Su mali ’e su vitellu è una maledizione cagliaritana: di notte trasforma in un vitello dal muggito che sembra un lamento.', { team: 'lupi', pack: true, aura: true, passive: ['cucciolo'], group: 'branco' }),
  role('brigante', 'Ammuntadore', 'ammuntadore', 'Vinci con le cogas, anche se non sai chi sono. Ogni notte opprimi il sonno di una persona e ne blocchi il potere.', 'L’ammuntadore è lo spirito dell’incubo: si siede sul petto di chi dorme e gli toglie il respiro.', { team: 'lupi', power: 'blocca', group: 'branco' }),
  role('indemoniato', 'Erchitu', 'erchitu', 'Porti una maledizione e tifi per le cogas: vinci con loro, anche se non sai chi sono. La guaritrice ti vede innocente.', 'Su Erchitu è un uomo condannato per una colpa grave: di notte diventa un bue bianco e i suoi tre muggiti annunciano una morte.', { team: 'lupi', group: 'branco' }),
  role('criceto', 'Jana', 'jana', 'Le cogas non possono ucciderti, ma svanisci se la guaritrice ti osserva. Se sei viva a fine partita vinci solo tu.', 'Le janas sono le fate minuscole che abitano le domus de janas, le tombe preistoriche scavate nella roccia.', { team: 'solo', passive: ['immune', 'fragile'], win: 'sopravvive', group: 'caotici' }),
  role('matto', 'Re Giorgio', 'giorgio', 'Vuoi finire al rogo. Se il paese ti condanna, vinci tu e la partita finisce.', 'Re Giorgio è il fantoccio del carnevale di Tempio: lo portano in trionfo, lo processano e lo bruciano in piazza.', { team: 'solo', win: 'rogo', group: 'caotici' }),
  role('assassino', 'Scultone', 'scultone', 'Ogni notte uccidi una persona. Non hai alleati: vinci se resti tra gli ultimi due.', 'S’Iscultone è il drago della Sardegna: può uccidere con lo sguardo o con il fiato.', { team: 'solo', power: 'uccide', win: 'ultimo', group: 'caotici' }),
  role('pifferaio', 'Suonatore di launeddas', 'launeddas', 'Ogni notte incanti due persone con la tua musica. Vinci quando tutti gli altri vivi sono incantati.', 'Le launeddas hanno tre canne e un suono che non si ferma mai. La tradizione vuole che le canne si taglino con la luna piena.', { team: 'solo', power: 'incanta', win: 'incanto', group: 'caotici' }),
  role('ladro', 'Mazzamureddu', 'mazzamureddu', 'Di notte, una volta sola, rubi il ruolo a una persona e giochi con quello. Chi derubi diventa pastore.', 'I mazzamureddus sono folletti dal berretto rosso che vivono nelle case e fanno incetta di tutto ciò che luccica.', { power: 'ruba', uses: 1, group: 'caotici' }),
  role('peloso', 'Urthu', 'urthu', 'Sei un innocente, solo coperto di pelli: la guaritrice ti scambia per una coga.', 'S’Urthu è la maschera di Fonni: un essere peloso tenuto alla catena, che si agita per liberarsi.', { aura: true, group: 'caotici' }),
  role('cacciatore', 'Cacciatore di cinghiali', 'cacciatore', 'Quando muori, spari un ultimo colpo e porti qualcuno con te.', 'La caccia grossa al cinghiale si fa in compagnia, con i battitori che spingono gli animali verso le poste.', { passive: ['vendetta'], group: 'speciali' }),
  role('strega', 'Fattucchiera', 'fattucchiera', 'Hai due rimedi, da usare una volta sola: il filu ’e ferru salva chi è stato attaccato, l’erba sardonica uccide chi vuoi.', 'L’erba sardonica è velenosa e contrae il viso in un ghigno: da lì, si dice, viene il riso sardonico.', { power: 'pozioni', group: 'speciali' }),
  role('cupido', 'Paralimpu', 'paralimpu', 'La prima notte combini un matrimonio tra due persone. Se una muore, muore anche l’altra.', 'Su paralimpu era il sensale che andava a chiedere la mano della sposa per conto della famiglia di lui.', { power: 'lega', uses: 1, group: 'speciali' }),
  role('oste', 'Oste de su zilleri', 'oste', 'Ogni notte offri Cannonau a qualcuno: chi beve non riesce a usare il suo potere.', 'Su zilleri è il bar di paese, dove rifiutare un giro è quasi un’offesa.', { power: 'blocca', group: 'speciali' }),
  role('sindaco', 'Su Componidori', 'componidori', 'Quando si vota per il rogo, il tuo voto vale doppio.', 'È il capocorsa della Sartiglia di Oristano: mascherato, né uomo né donna, decide chi può tentare la stella.', { passive: ['doppio'], group: 'speciali' }),
  role('spione', 'Pana', 'pana', 'Ogni notte osservi una persona dal fiume e scopri se ha usato un potere.', 'Le panas sono gli spiriti delle donne morte di parto: a notte fonda lavano i panni al fiume cantando una ninna nanna.', { power: 'pedina', group: 'speciali' }),
  role('detective', 'Maresciallo', 'maresciallo', 'Una volta sola, di notte, scopri il ruolo esatto di una persona.', 'In paese il maresciallo sa sempre tutto. Il difficile è trovare qualcuno disposto a confermarlo.', { power: 'identifica', uses: 1, group: 'speciali' }),
  role('giustiziere', 'Accabadora', 'accabadora', 'Una volta sola, di notte, puoi porre fine alla vita di una persona. Attenta a non colpire un innocente.', 'S’accabadora, «colei che finisce», nei racconti popolari metteva fine all’agonia dei moribondi. Se sia esistita davvero è discusso.', { power: 'uccide', uses: 1, group: 'speciali' }),
  role('vecchio', 'Centenario', 'centenario', 'Hai la pelle dura: sopravvivi al primo attacco delle cogas.', 'L’Ogliastra e la Barbagia sono famose nel mondo per quante persone superano i cento anni.', { passive: ['coriaceo'], group: 'speciali' }),
  role('bullo', 'Mommotti', 'mommotti', 'Ogni notte spaventi una persona, che il giorno dopo non può votare.', 'Mommotti è l’uomo nero dei bambini sardi: se non fai il bravo, viene a prenderti.', { power: 'zittisce', group: 'speciali' }),
  role('becchino', 'Videmortos', 'videmortos', 'Ogni notte guardi passare sa Reula, la processione dei morti, e scopri che ruolo aveva uno di loro.', 'Sa Reula è il corteo delle anime in pena, vestite di bianco, che attraversa i paesi tra mezzanotte e l’alba.', { power: 'esuma', group: 'speciali' }),
  role('principe', 'Giudicessa', 'giudicessa', 'La prima volta che il paese ti condanna ti salvi, ma tutti scoprono chi sei.', 'Eleonora d’Arborea, la giudicessa più celebre, promulgò la Carta de Logu, rimasta in vigore fino al 1827.', { passive: ['principe'], group: 'speciali' }),
  role('angelo', 'Balente', 'balente', 'Ogni notte vegli su una persona. Se qualcuno la attacca, muori tu al suo posto.', 'Il balente è l’uomo di valore: coraggioso, di parola, pronto a pagare di persona.', { power: 'immola', group: 'speciali' }),
  role('bambina', 'Mariedda', 'mariedda', 'Di notte puoi spiare le cogas: vedi due nomi, e uno è una coga. Ma rischi di farti scoprire.', 'A Ozieri si racconta di Mariedda, la bambina gentile con la cagnetta delle janas, che ne ebbe in cambio doni preziosi.', { power: 'spia', group: 'speciali' }),
];

export const GROUPS = {
  classici: 'Classici', branco: 'Dalla parte delle cogas', caotici: 'Caotici', speciali: 'Speciali',
};

// Mazzo consigliato per n giocatori.
export function suggestDeck(n) {
  const wolves = n <= 7 ? 1 : n <= 15 ? 2 : n <= 20 ? 3 : 4;
  const order = ['veggente', 'guardia', n <= 7 ? 'cacciatore' : 'medium', 'indemoniato', 'strega', 'cacciatore', 'cupido', 'criceto', 'matto', 'principe', 'becchino', 'detective'];
  const extras = [...new Set(order)].slice(0, Math.max(1, Math.min(n - 4, Math.floor(n * 0.55) - (n > 7 ? 1 : 0))));
  const deck = { lupo: wolves };
  for (const e of extras.slice(0, n - wolves)) deck[e] = 1;
  const left = n - wolves - Object.keys(deck).length + 1;
  if (left > 0) deck.contadino = left;
  return deck;
}
