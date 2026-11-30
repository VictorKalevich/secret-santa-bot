// Texts of src/contest.js (067, German): party game - refusals, role message, log details
export default {
  'contest.none': 'Es gibt kein Partyspiel – erstelle es in der «Verwaltung».',
  'contest.exists': 'Das Partyspiel ist bereits erstellt.',
  'contest.changed': 'Das Spiel wurde gerade geändert. Prüfe die Rollen und versuch es noch einmal.',
  'contest.tooMany': 'Zu viele Rollen: höchstens {max}.',
  'contest.itemLong': 'Rolle Nr. {n} ist länger als {max} Zeichen.',
  'contest.noPlayers': 'Niemand bekommt eine Rolle: Die Runde hat keine Teilnehmer, oder alle sind mit «Auslassen» markiert.',
  'contest.fewItems': 'Rollen: {items}, Mitspieler: {players}. Es muss mindestens so viele Rollen wie Mitspieler geben.',
  'contest.noRole': 'Dieser Teilnehmer hat keine Rolle im Spiel.',
  'contest.stale': 'Die Rollen wurden neu verteilt – lade die Ansicht neu.',
  // Message to whoever got a role - without the role text
  'contest.drawn': '🎭 <b>Partyspiel · {title}</b>\n\nDu hast eine Rolle bekommen! Sie ist in der App im Tab «Info».',
  'contest.redrawn': '🎭 <b>Partyspiel · {title}</b>\n\nDie Rollen wurden neu verteilt – du hast eine neue Rolle. Sie ist in der App im Tab «Info».',
  'contest.button': '🎭 Meine Rolle',
  // Log details - without role texts or the note
  'contest.audit.items': 'Rollen: {n}',
  'contest.audit.skips': 'ausgelassen: {n}',
  'contest.audit.drawn': 'Rolle erhalten: {n}',
};
