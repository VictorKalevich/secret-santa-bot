// Texts of src/contest.js (067): party game - refusals, role message, log details
export default {
  'contest.none': "Pas de jeu — crée-le dans « Gestion ».",
  'contest.exists': "Le jeu est déjà créé.",
  'contest.changed': "Le jeu vient d'être modifié. Vérifie les rôles et réessaie.",
  'contest.tooMany': "Trop de rôles : {max} au maximum.",
  'contest.itemLong': "Le rôle n° {n} dépasse {max} caractères.",
  'contest.noPlayers': "Personne à qui distribuer des rôles : l'événement n'a pas de participants, ou tous sont marqués « Laisser de côté ».",
  'contest.fewItems': "Rôles : {items}, joueurs : {players}. Il faut au moins autant de rôles que de joueurs.",
  'contest.noRole': "Ce participant n'a pas de rôle dans le jeu.",
  'contest.stale': "Les rôles ont été redistribués — actualise l'écran.",
  // Message to whoever got a role - without the role text
  'contest.drawn': "🎭 <b>Jeu de soirée · {title}</b>\n\nTu as reçu un rôle ! Il t'attend dans l'appli, dans l'onglet « Infos ».",
  'contest.redrawn': "🎭 <b>Jeu de soirée · {title}</b>\n\nLes rôles ont été redistribués — tu as un nouveau rôle. Il t'attend dans l'appli, dans l'onglet « Infos ».",
  'contest.button': "🎭 Mon rôle",
  // Log details - without role texts or the note
  'contest.audit.items': "rôles : {n}",
  'contest.audit.skips': "laissés de côté : {n}",
  'contest.audit.drawn': "rôles reçus : {n}",
};
