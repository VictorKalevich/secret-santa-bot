// Texts of src/contest.js (067): party game - refusals, role message, log details
export default {
  'contest.none': "Non c'è nessun gioco: crealo in «Gestione».",
  'contest.exists': "Il gioco è già stato creato.",
  'contest.changed': "Il gioco è appena stato modificato. Controlla i ruoli e riprova.",
  'contest.tooMany': "Troppi ruoli: al massimo {max}.",
  'contest.itemLong': "Il ruolo n. {n} supera i {max} caratteri.",
  'contest.noPlayers': "Non c'è nessuno a cui distribuire i ruoli: l'evento non ha partecipanti o sono tutti segnati con «Lascia fuori».",
  'contest.fewItems': "Ruoli: {items}, giocatori: {players}. I ruoli devono essere almeno quanti i giocatori.",
  'contest.noRole': "Questo partecipante non ha un ruolo nel gioco.",
  'contest.stale': "I ruoli sono stati ridistribuiti: aggiorna la schermata.",
  // Message to whoever got a role - without the role text
  'contest.drawn': "🎭 <b>Gioco della festa · {title}</b>\n\nTi è toccato un ruolo! Lo trovi nell'app, nella scheda «Info».",
  'contest.redrawn': "🎭 <b>Gioco della festa · {title}</b>\n\nI ruoli sono stati ridistribuiti: hai un nuovo ruolo. Lo trovi nell'app, nella scheda «Info».",
  'contest.button': "🎭 Il mio ruolo",
  // Log details - without role texts or the note
  'contest.audit.items': "ruoli: {n}",
  'contest.audit.skips': "lasciati fuori: {n}",
  'contest.audit.drawn': "con un ruolo: {n}",
};
