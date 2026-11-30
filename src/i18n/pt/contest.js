// Texts of src/contest.js (067): party game - refusals, role message, log details
export default {
  'contest.none': 'Não há jogo — crie um em “Gerenciar”.',
  'contest.exists': 'O jogo já foi criado.',
  'contest.changed': 'O jogo acabou de ser alterado. Confira os papéis e tente de novo.',
  'contest.tooMany': 'Papéis demais: no máximo {max}.',
  'contest.itemLong': 'O papel nº {n} tem mais de {max} caracteres.',
  'contest.noPlayers': 'Não há para quem distribuir papéis: o evento não tem participantes ou todos estão marcados com “Deixar de fora”.',
  'contest.fewItems': 'Papéis: {items}, jogam: {players}. É preciso ter pelo menos tantos papéis quanto jogadores.',
  'contest.noRole': 'Este participante não tem papel no jogo.',
  'contest.stale': 'Os papéis foram distribuídos de novo — atualize a tela.',
  // Message to whoever got a role - without the role text
  'contest.drawn': '🎭 <b>Jogo da festa · {title}</b>\n\nVocê recebeu um papel! Ele está no app, na aba “Info”.',
  'contest.redrawn': '🎭 <b>Jogo da festa · {title}</b>\n\nOs papéis foram distribuídos de novo — você tem um papel novo. Ele está no app, na aba “Info”.',
  'contest.button': '🎭 Meu papel',
  // Log details - without role texts or the note
  'contest.audit.items': 'papéis: {n}',
  'contest.audit.skips': 'deixados de fora: {n}',
  'contest.audit.drawn': 'receberam papel: {n}',
};
