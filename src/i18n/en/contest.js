// Texts of src/contest.js (067, English): the party game - refusals, the role message, log details
export default {
  'contest.none': 'There’s no party game — create one in “Manage”.',
  'contest.exists': 'The party game has already been created.',
  'contest.changed': 'The party game was just changed. Check the roles and try again.',
  'contest.tooMany': 'Too many roles: {max} at most.',
  'contest.itemLong': 'Role #{n} is longer than {max} characters.',
  'contest.noPlayers': 'There’s no one to deal roles to: the event has no participants, or everyone is marked “Leave out”.',
  'contest.fewItems': 'Roles: {items}, playing: {players}. There must be at least as many roles as players.',
  'contest.noRole': 'This participant has no role in the party game.',
  'contest.stale': 'The roles were dealt again — refresh the screen.',
  // Message to whoever got a role - without the role text
  'contest.drawn': '🎭 <b>Party game · {title}</b>\n\nYou’ve got a role! It’s in the app, on the “Info” tab.',
  'contest.redrawn': '🎭 <b>Party game · {title}</b>\n\nThe roles were dealt again — you have a new role. It’s in the app, on the “Info” tab.',
  'contest.button': '🎭 My role',
  // Log details - without role texts or the note
  'contest.audit.items': 'roles: {n}',
  'contest.audit.skips': 'left out: {n}',
  'contest.audit.drawn': 'got a role: {n}',
};
