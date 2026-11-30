// Spanish: texts of src/contest.js (party game: refusals, role message, log details).
export default {
  'contest.none': 'No hay juego: créalo en «Gestión».',
  'contest.exists': 'El juego ya está creado.',
  'contest.changed': 'Acaban de cambiar el juego. Revisa los roles e inténtalo de nuevo.',
  'contest.tooMany': 'Demasiados roles: máximo {max}.',
  'contest.itemLong': 'El rol n.º {n} tiene más de {max} caracteres.',
  'contest.noPlayers': 'No hay a quién repartir roles: el evento no tiene participantes o todos están marcados con «Dejar fuera».',
  'contest.fewItems': 'Roles: {items}; juegan: {players}. Debe haber al menos tantos roles como jugadores.',
  'contest.noRole': 'Este participante no tiene rol en el juego.',
  'contest.stale': 'Los roles se repartieron de nuevo: actualiza la pantalla.',
  // Message to whoever got a role - without the role text
  'contest.drawn': '🎭 <b>Juego de fiesta · {title}</b>\n\n¡Te ha tocado un rol! Está en la app, en la pestaña «Info».',
  'contest.redrawn': '🎭 <b>Juego de fiesta · {title}</b>\n\nLos roles se repartieron de nuevo: tienes un rol nuevo. Está en la app, en la pestaña «Info».',
  'contest.button': '🎭 Mi rol',
  // Log details - without role texts or the note
  'contest.audit.items': 'roles: {n}',
  'contest.audit.skips': 'fuera del juego: {n}',
  'contest.audit.drawn': 'recibieron rol: {n}',
};
